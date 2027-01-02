/** The Worker's bindings and secrets. */
export interface Env {
  DB: D1Database;
  FAILED_SIGN_INS: RateLimit;
  SECOND_BRAIN: Fetcher;
  AI: Ai;
  /** Where jobs keep their place between runs. */
  STATE: KVNamespace;
  /** The owner's time zone. Decides what "tomorrow" means in a note. */
  TIME_ZONE: string;
  /** The Sync to-dos Shortcut's token. Missing until `wrangler secret put SYNC_TOKEN`. */
  SYNC_TOKEN?: string;
  /** Lets the hub read the second brain. Missing until `wrangler secret put SECOND_BRAIN_TOKEN`. */
  SECOND_BRAIN_TOKEN?: string;
}
