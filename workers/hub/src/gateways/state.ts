// The gateway to KV, where jobs keep their place between runs.
import { LoggableError } from '../errors';
import { integerFromText } from './schema';

/** KV failed, or holds something that isn't a time. It only ever holds times, so its message is safe to log. */
export class StateError extends LoggableError {
  override name = 'StateError';
}

const timeSchema = integerFromText({ min: 0, max: Number.MAX_SAFE_INTEGER });

/** The time saved under `key`, in Unix milliseconds, or null if there is none. */
export const readTime = (kv: KVNamespace, key: string): Promise<number | null> =>
  run(async () => {
    const saved = await kv.get(key);
    return saved === null ? null : timeSchema.parse(saved);
  });

/** KV takes one write a second to a key. */
export const saveTime = (kv: KVNamespace, key: string, time: number): Promise<void> =>
  run(() => kv.put(key, String(time)));

async function run<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    throw new StateError(error instanceof Error ? error.message : 'KV failed');
  }
}
