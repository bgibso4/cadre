import type { Env } from '../env';
import { route } from '../gateways/http';
import { flag, integer, object } from '../gateways/schema';
import { lastSuccess } from '../jobs/pickup';
import { refusals } from './refusals';

/** The pickup runs every 15 minutes, so this is a few failed or missed runs in a row. */
const LATE_AFTER_MS = 60 * 60_000;

/** Lets the Shortcut tell its owner when to-dos have stopped arriving. */
export const statusRoute = route<Env>()({
  method: 'get',
  path: '/v1/status',
  responses: {
    200: {
      description: 'Whether the pickup has succeeded in the last hour',
      schema: object({ pickup: object({ ok: flag(), last_success_at: integer().nullable() }) }),
    },
    ...refusals,
  },
  handle: async ({ env }) => {
    const at = await lastSuccess(env);
    const ok = at !== null && Date.now() - at <= LATE_AFTER_MS;
    return { status: 200, body: { pickup: { ok, last_success_at: at } } };
  },
});
