import { findTodos } from '../clients/classifier';
import { capturesBetween } from '../clients/second-brain';
import { localTime } from '../dates';
import { openDb } from '../db';
import type { Env } from '../env';
import { describeError, LoggableError } from '../errors';
import { readTime, saveTime } from '../gateways/state';
import { withDue } from '../services/due';
import { addFromCapture, hasTodosFrom } from '../services/todos';

/** Every capture up to this time has been picked up. */
const CURSOR = 'pickup:cursor';
/** A capture is stamped before it finishes saving, so the newest ones wait for the next run. */
const SETTLING_MS = 60_000;
/** Progress is saved when a run ends, so a run must end well before Cloudflare's 15-minute limit. */
const MAX_PER_RUN = 200;
/** How long a capture that keeps failing is tried again, while others succeed. */
const GIVE_UP_AFTER_MS = 24 * 60 * 60_000;

const log = (entry: object) => JSON.stringify({ job: 'pickup', ...entry });

/**
 * Turns the to-dos in new captures into rows, oldest capture first. If a capture fails, the rest still go ahead,
 * and the next run starts again from the failed one. The first run only notes the time: older captures are left alone.
 */
export async function runPickup(env: Env, now: number): Promise<{ read: number; added: number }> {
  const db = openDb(env.DB);
  const until = now - SETTLING_MS;
  const cursor = await readTime(env.STATE, CURSOR);
  if (cursor === null) {
    await saveTime(env.STATE, CURSOR, until);
    return { read: 0, added: 0 };
  }

  const waiting = await capturesBetween(env, cursor + 1, until);
  const captures = waiting.slice(0, MAX_PER_RUN);
  const failed: typeof captures = [];
  let added = 0;
  let anySucceeded = false;
  for (const capture of captures) {
    const { id, content, createdAt } = capture;
    try {
      // Reading a capture twice must not add to-dos twice, and the model may word them differently each time.
      if (await hasTodosFrom(db, id)) continue;
      const madeAt = localTime(createdAt, env.TIME_ZONE);
      const found = await findTodos(env.AI, content, madeAt);
      if (!found) console.warn(log({ memory_id: id, warning: 'Unusable answer' }));
      const todos = (found ?? []).map((todo) => withDue(todo, madeAt));
      added += await addFromCapture(db, 'pickup', { memoryId: id, createdAt }, todos);
      anySucceeded = true;
    } catch (error) {
      failed.push(capture);
      console.error(log({ memory_id: id, error: describeError(error) }));
    }
  }

  // When nothing succeeds, the fault isn't the capture's, so it is never given up.
  const givenUp = failed.filter(({ createdAt }) => anySucceeded && createdAt < now - GIVE_UP_AFTER_MS);
  for (const { id } of givenUp) console.warn(log({ memory_id: id, warning: 'Gave up on this capture' }));

  // Stops just before the first capture still to do, so that others made in the same millisecond are read again.
  const next = failed.find((capture) => !givenUp.includes(capture)) ?? waiting[MAX_PER_RUN];
  const reached = next ? next.createdAt - 1 : captures.at(-1)?.createdAt;
  if (reached !== undefined && reached > cursor) await saveTime(env.STATE, CURSOR, reached);

  if (failed.length > 0) throw new LoggableError(`${failed.length} of ${captures.length} captures failed`);
  return { read: captures.length, added };
}
