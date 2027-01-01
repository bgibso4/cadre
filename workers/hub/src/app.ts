import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { Env } from './env';
import { syncTokenAuth } from './middleware/auth';
import { loggingMiddleware } from './middleware/logging';
import { todoRoutes } from './routes/todos';

export type AppEnv = { Bindings: Env; Variables: { client: string } };

export function createApp(): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use('*', loggingMiddleware);
  app.notFound((c) => c.json({ error: 'Not found' }, 404));
  app.onError((error, c) => {
    // Hono's own refusals, such as a body that isn't JSON.
    if (error instanceof HTTPException && error.status < 500) {
      return c.json({ error: error.message }, error.status);
    }
    // The message may quote a note, so it reaches neither the client nor the logs.
    return c.json({ error: 'Internal error' }, 500);
  });

  app.get('/health', (c) => c.json({ status: 'ok' }));

  app.use('/v1/*', syncTokenAuth);
  app.route('/v1/todos', todoRoutes);

  return app;
}
