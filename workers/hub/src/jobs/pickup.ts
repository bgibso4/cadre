import { findTodos } from '../clients/classifier';
import { capturesBetween, type Capture } from '../clients/second-brain';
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
const retriesSchema = listOf(object({ id: text(), createdAt: integer(), failingSince: integer() }));
type Retry = Infer<typeof retriesSchema>[number];

/** A capture is stamped before it finishes saving, so the newest ones wait for the next run. */
const SETTLING_MS = 60_000;
/** Progress is saved when a run ends, so a run must end well before Cloudflare's 15-minute limit. */
const MAX_PER_RUN = 200;
/** How long a capture that keeps failing is tried again, while others succeed. */
const GIVE_UP_AFTER_MS = 24 * 60 * 60_000;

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

  const retries = (await readState(env.STATE, RETRIES, retriesSchema)) ?? [];
  const { captures: waiting, warnings } = await capturesBetween(env, cursor + 1, until);
  for (const warning of warnings) console.warn(log(warning));
  const fresh = waiting.slice(0, MAX_PER_RUN);
  const captures = [
    ...(await readAgain(env, retries)),
    ...fresh.filter(({ id }) => !retries.some((retry) => retry.id === id)),
  ];

  const { added, failed, succeeded } = await pickUpAll(env, captures);

  // When nothing succeeds, the fault isn't the captures', so progress stays put and none is nearer to being given up.
  if (failed.length === 0 || succeeded) {
    const stillFailing = failed.map(({ id, createdAt }): Retry => ({
      id, createdAt, failingSince: retries.find((retry) => retry.id === id)?.failingSince ?? now,
    }));
    const givenUp = stillFailing.filter(({ failingSince }) => failingSince < now - GIVE_UP_AFTER_MS);
    for (const { id } of givenUp) console.warn(log({ memory_id: id, warning: 'Gave up on this capture' }));
    // Saved before the cursor, so a run that dies between the two forgets no capture.
    if (retries.length + failed.length > 0) {
      await saveState(env.STATE, RETRIES, stillFailing.filter((retry) => !givenUp.includes(retry)));
    }

    // Stops just before the first capture still to read, so that others made in the same millisecond are read again.
    const next = waiting[MAX_PER_RUN];
    const reached = next ? next.createdAt - 1 : fresh.at(-1)?.createdAt;
    if (reached !== undefined && reached > cursor) await saveState(env.STATE, CURSOR, reached);
  }

  if (failed.length > 0) throw new LoggableError(`${failed.length} of ${captures.length} captures failed`);
  await saveState(env.STATE, SUCCEEDED, now);
  return { read: captures.length, added };
}

/** The captures to try again, without any deleted since. */
async function readAgain(env: Env, retries: Retry[]): Promise<Capture[]> {
  const found: Capture[] = [];
  for (const { id, createdAt } of retries) {
    const { captures } = await capturesBetween(env, createdAt, createdAt);
    found.push(...captures.filter((capture) => capture.id === id));
  }
  return found;
}

/** Stores the to-dos in each capture. `succeeded` says whether any capture was read by the model and stored. */
async function pickUpAll(env: Env, captures: Capture[]): Promise<{ added: number; failed: Capture[]; succeeded: boolean }> {
  const db = openDb(env.DB);
  const failed: Capture[] = [];
  let added = 0;
  let succeeded = false;
  for (const capture of captures) {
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
  return { added, failed, succeeded };
}
