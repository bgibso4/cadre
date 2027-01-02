import { describeError } from '../errors';
import type { RequestLog } from '../gateways/http';

/** One line per request: never a query, a body or note text. An unexpected failure also says what broke, and where. */
export function logRequest({ method, path, status, durationMs, error }: RequestLog): void {
  const entry = { method, path, status, duration_ms: durationMs };
  if (error) console.error(JSON.stringify({ ...entry, error: describeError(error) }));
  else console.log(JSON.stringify(entry));
}
