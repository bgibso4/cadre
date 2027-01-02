import type { Env } from '../env';
import { route } from '../gateways/http';
import { object, oneOf } from '../gateways/schema';

export const healthRoute = route<Env>()({
  method: 'get',
  path: '/health',
  responses: { 200: { description: 'The hub is up', schema: object({ status: oneOf(['ok']) }) } },
  handle: async () => ({ status: 200, body: { status: 'ok' } }),
});
