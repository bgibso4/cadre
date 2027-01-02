import { findTodos } from '../clients/classifier';
import { capturesBetween, type Capture, type CaptureWarning } from '../clients/second-brain';
import { localTime } from '../dates';
import { openDb } from '../db';
import type { Env } from '../env';
import { describeError, LoggableError } from '../errors';
import { integer, listOf, object, text, type Infer } from '../gateways/schema';
import { readState, saveState } from '../gateways/state';
import { withDue } from '../services/due';
import { addFromCapture, hasTodosFrom } from '../services/todos';

/** Every capture up to this time has been picked up, or is in `RETRIES`. */
const CURSOR = 'pickup:cursor';
/** The captures to try again. */
const RETRIES = 'pickup:retries';
/** When a run last finished with nothing failing. */
const SUCCEEDED = 'pickup:succeeded';

const timeSchema = integer();
/** `failures` counts the runs in which it failed while others succeeded. */
const retriesSchema = listOf(
  object({ id: text(), createdAt: integer(), failingSince: integer(), failures: integer() }),
);
type Retry = Infer<typeof retriesSchema>[number];

/** A capture is stamped before it finishes saving, so the newest ones wait for the next run. */
const SETTLING_MS = 60_000;
/** Progress is saved when a run ends, so a run must end well before Cloudflare's 15-minute limit. */
const MAX_PER_RUN = 200;
const STOP_AFTER_MS = 10 * 60_000;
/** A capture is given up once it has kept failing this long, and this often while others succeeded. */
const GIVE_UP_AFTER_MS = 24 * 60 * 60_000;
const GIVE_UP_AFTER_FAILURES = 5;

const log = (entry: object) => JSON.stringify({ job: 'pickup', ...entry });

/** When a run last finished with nothing failing, or null if none has. */
export const lastSuccess = (env: Env): Promise<number | null> => readState(env.STATE, SUCCEEDED, timeSchema);

/**
 * Turns the to-dos in new captures into rows, oldest capture first. If a capture fails, the rest still go ahead,
 * and the next runs try the failed one again. The first run only notes the time: older captures are left alone.
 */
export async function runPickup(env: Env, now: number): Promise<{ read: number; added: number }> {
  const until = now - SETTLING_MS;
  const cursor = await readState(env.STATE, CURSOR, timeSchema);
  if (cursor === null) {
    await saveState(env.STATE, CURSOR, until);
    await saveState(env.STATE, SUCCEEDED, now);
    return { read: 0, added: 0 };
  }

  const { captures: waiting, warnings } = await capturesBetween(env, cursor + 1, until);
  logWarnings(warnings);
  const retries = await readRetries(env);
  const isRetry = ({ id }: Capture) => retries.some((retry) => retry.id === id);
  const fresh = waiting.slice(0, MAX_PER_RUN);
  const again = await readAgain(env, retries);
  // New captures go first, so that slow failing ones can't use up every run.
  const captures = [...fresh.filter((capture) => !isRetry(capture)), ...again.captures];

  const { added, read, failed: failedNow, succeeded } = await pickUpAll(env, captures);
  const unread = captures.slice(read);
  const failed = [...failedNow, ...again.unreadable];

  // When nothing succeeds, the fault isn't the captures', so progress stays put and none is nearer to being given up.
  if (failed.length === 0 || succeeded) {
    const failing = failed.map(({ id, createdAt }): Retry => {
      const before = retries.find((retry) => retry.id === id);
      return { id, createdAt, failingSince: before?.failingSince ?? now, failures: (before?.failures ?? 0) + 1 };
    });
    const isGivenUp = ({ failingSince, failures }: Retry) =>
      failingSince < now - GIVE_UP_AFTER_MS && failures >= GIVE_UP_AFTER_FAILURES;
    for (const { id } of failing.filter(isGivenUp)) console.warn(log({ memory_id: id, warning: 'Gave up on this capture' }));

    // Read again, because a run that overlaps this one may have added some. Those this run didn't settle are kept.
    const isUnsettled = ({ id }: Retry) =>
      unread.some((capture) => capture.id === id) || ![...retries, ...captures].some((known) => known.id === id);
    const unsettled = (await readRetries(env)).filter(isUnsettled);
    // Saved before the cursor, so a run that dies between the two forgets no capture.
    if (retries.length + failed.length > 0) {
      await saveState(env.STATE, RETRIES, [...unsettled, ...failing.filter((retry) => !isGivenUp(retry))]);
    }

    // Stops just before the first capture still to read, so that others made in the same millisecond are read again.
    const next = unread.find((capture) => !isRetry(capture)) ?? waiting[MAX_PER_RUN];
    const reached = next ? next.createdAt - 1 : fresh.at(-1)?.createdAt;
    if (reached !== undefined && reached > cursor) await saveState(env.STATE, CURSOR, reached);
  }

  if (failed.length > 0) throw new LoggableError(`${failed.length} of ${read + again.unreadable.length} captures failed`);
  await saveState(env.STATE, SUCCEEDED, now);
  return { read, added };
}

const readRetries = async (env: Env): Promise<Retry[]> => (await readState(env.STATE, RETRIES, retriesSchema)) ?? [];

function logWarnings(warnings: CaptureWarning[]) {
  for (const warning of warnings) console.warn(log(warning));
}

/** The captures to try again, without any deleted since, and the retries whose captures can't be read. */
async function readAgain(env: Env, retries: Retry[]): Promise<{ captures: Capture[]; unreadable: Retry[] }> {
  const found: Capture[] = [];
  const unreadable: Retry[] = [];
  for (const retry of retries) {
    const { captures, warnings } = await capturesBetween(env, retry.createdAt, retry.createdAt);
    found.push(...captures.filter(({ id }) => id === retry.id));
    const ownWarnings = warnings.filter(({ memory_id }) => memory_id === retry.id);
    logWarnings(ownWarnings);
    if (ownWarnings.length > 0) unreadable.push(retry);
  }
  return { captures: found, unreadable };
}

/**
 * Stores the to-dos in each capture, until time is up. `read` is how many it got to, and `succeeded` says whether
 * the model read any of them and its to-dos were stored.
 */
async function pickUpAll(
  env: Env,
  captures: Capture[],
): Promise<{ added: number; read: number; failed: Capture[]; succeeded: boolean }> {
  const stopAt = Date.now() + STOP_AFTER_MS;
  const db = openDb(env.DB);
  const failed: Capture[] = [];
  let added = 0;
  let read = 0;
  let succeeded = false;
  for (const capture of captures) {
    if (Date.now() >= stopAt) break;
    read += 1;
    const { id, content, createdAt } = capture;
    try {
      // Reading a capture twice must not add to-dos twice, and the model may word them differently each time.
      if (await hasTodosFrom(db, id)) continue;
      const madeAt = localTime(createdAt, env.TIME_ZONE);
      const { todos, warnings } = await findTodos(env.AI, content, madeAt);
      for (const warning of warnings) console.warn(log({ memory_id: id, warning }));
      added += await addFromCapture(db, 'pickup', { memoryId: id, createdAt }, todos.map((todo) => withDue(todo, madeAt)));
      succeeded = true;
    } catch (error) {
      failed.push(capture);
      console.error(log({ memory_id: id, error: describeError(error) }));
    }
  }
  return { added, read, failed, succeeded };
}
