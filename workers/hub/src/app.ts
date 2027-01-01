import { Hono } from 'hono';
import type { Env } from './env';
import { loggingMiddleware } from './middleware/logging';

export type AppEnv = { Bindings: Env; Variables: { client: string } };

export function createApp(): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use('*', loggingMiddleware);
  app.notFound((c) => c.json({ error: 'Not found' }, 404));
  // The message may quote a note, so it reaches neither the client nor the logs.
  app.onError((_error, c) => c.json({ error: 'Internal error' }, 500));

  app.get('/health', (c) => c.json({ status: 'ok' }));

  return app;
}
