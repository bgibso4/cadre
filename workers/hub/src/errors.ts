/** An error whose message never quotes a note, so it may be logged. Any other error is logged without its message. */
export class LoggableError extends Error {}

/** What may be logged about a failure: what broke, where, and what caused it. */
export function describeError(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) return { name: typeof error };
  return {
    name: error.name,
    ...(error instanceof LoggableError && { message: error.message }),
    stack: callSites(error),
    ...(error.cause !== undefined && { cause: describeError(error.cause) }),
  };
}

/** The stack without the message that starts it. */
function callSites({ stack = '', message }: Error): string {
  const afterMessage = stack.slice(Math.max(0, stack.indexOf(message)) + message.length);
  return afterMessage.split('\n').filter((line) => /^\s+at .*:\d+:\d+\)?$/.test(line)).map((line) => line.trim()).join('\n');
}
