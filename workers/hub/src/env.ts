/** The Worker's bindings and secrets. */
export interface Env {
  DB: D1Database;
  FAILED_SIGN_INS: RateLimit;
  /** The Sync to-dos Shortcut's token. Missing until `wrangler secret put SYNC_TOKEN`. */
  SYNC_TOKEN?: string;
}
