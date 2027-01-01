/** An error whose message never quotes a note, so it may be logged. Any other error is logged without its message. */
export class LoggableError extends Error {}
