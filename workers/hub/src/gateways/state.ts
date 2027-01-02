// The gateway to KV, where jobs keep their place between runs.
import { LoggableError } from '../errors';
import type { Schema } from './schema';

/** KV failed, or holds something unexpected. It only ever holds times and ids, so its message is safe to log. */
export class StateError extends LoggableError {
  override name = 'StateError';
}

/** What is saved under `key`, or null if there is nothing. */
export const readState = <T>(kv: KVNamespace, key: string, schema: Schema<T>): Promise<T | null> =>
  run(async () => {
    const saved = await kv.get(key);
    return saved === null ? null : schema.parse(JSON.parse(saved));
  });

/** KV takes one write a second to a key. */
export const saveState = (kv: KVNamespace, key: string, value: unknown): Promise<void> =>
  run(() => kv.put(key, JSON.stringify(value)));

async function run<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    throw new StateError(error instanceof Error ? error.message : 'KV failed');
  }
}
