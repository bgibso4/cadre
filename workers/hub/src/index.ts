import { createApp } from './app';
import type { Env } from './env';
import { runPickup } from './jobs/pickup';
import { runJob } from './jobs/run';

export default {
  ...createApp(),
  /** Runs on the cron in wrangler.jsonc. */
  scheduled: (_event: unknown, env: Env) => runJob('pickup', () => runPickup(env, Date.now())),
};
