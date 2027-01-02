import { findTodos } from '../clients/classifier';
import { capturesBetween } from '../clients/second-brain';
import { openDb } from '../db';
import type { Env } from '../env';
import { LoggableError } from '../errors';
import { readTime, saveTime } from '../gateways/state';
import { addFromCapture, hasTodosFrom } from '../services/todos';

/** The time of the last capture that was picked up. */
const CURSOR = 'pickup:cursor';
/** A capture is stamped before it finishes saving, so the newest ones wait for the next run. */
const SETTLING_MS = 60_000;

/**
 * Turns the to-dos in new captures into rows, oldest capture first. A failure stops the run, and the next one
 * resumes from the capture that failed. The first run only notes the time: older captures are left alone.
 */
export async function runPickup(env: Env, now: number): Promise<{ read: number; added: number }> {
  const db = openDb(env.DB);
  const until = now - SETTLING_MS;
  const cursor = await readTime(env.STATE, CURSOR);
  if (cursor === null) {
    await saveTime(env.STATE, CURSOR, until);
    return { read: 0, added: 0 };
  }

  const captures = await capturesBetween(env, cursor + 1, until);
  let added = 0;
  let reached = cursor;
  try {
    for (const [i, { id, content, createdAt }] of captures.entries()) {
      try {
        // Reading a capture twice must not add to-dos twice, and the model may word them differently each time.
        if (!(await hasTodosFrom(db, id))) {
          const titles = await findTodos(env.AI, content);
          if (!titles) console.warn(JSON.stringify({ job: 'pickup', memory_id: id, warning: 'Unusable answer' }));
          added += await addFromCapture(db, 'pickup', { memoryId: id, createdAt }, titles ?? []);
        }
      } catch (cause) {
        throw new LoggableError(`Stopped at capture ${id}`, { cause });
      }
      // The next run starts a millisecond later, so captures that share one are passed together.
      if (captures[i + 1]?.createdAt !== createdAt) reached = createdAt;
    }
  } finally {
    if (reached > cursor) await saveTime(env.STATE, CURSOR, reached);
  }
  return { read: captures.length, added };
}
