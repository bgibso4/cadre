import type { Env } from './env';
import { createServer, type Server } from './gateways/http';
import { checkSyncToken } from './middleware/auth';
import { logRequest } from './middleware/logging';
import { healthRoute } from './routes/health';
import { statusRoute } from './routes/status';
import { todoRoutes } from './routes/todos';

export function createApp(): Server<Env> {
  return createServer<Env>({
    routes: [healthRoute, statusRoute, ...todoRoutes],
    guard: { path: '/v1/*', check: checkSyncToken },
    log: logRequest,
  });
}
