import { LoggableError } from '../errors';
import type { RequestLog } from '../gateways/http';

/** One line per request: never a query, a body or note text. An unexpected failure also says what broke, and where. */
export function logRequest({ method, path, status, durationMs, error }: RequestLog): void {
  const entry = { method, path, status, duration_ms: durationMs };
  if (error) console.error(JSON.stringify({ ...entry, error: describe(error) }));
  else console.log(JSON.stringify(entry));
}

function describe(error: Error) {
  return {
    name: error.name,
    ...(error instanceof LoggableError && { message: error.message }),
    stack: callSites(error),
  };
}

/** The stack without the message that starts it. */
function callSites({ stack = '', message }: Error): string {
  const afterMessage = stack.slice(Math.max(0, stack.indexOf(message)) + message.length);
  return afterMessage.split('\n').filter((line) => /^\s+at .*:\d+:\d+\)?$/.test(line)).map((line) => line.trim()).join('\n');
}
