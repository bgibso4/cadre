import { createMiddleware } from 'hono/factory';

/** One line per request. Nothing else is logged: no query, no body, no error text. */
export const loggingMiddleware = createMiddleware(async (c, next) => {
  const start = Date.now();
  await next();

  console.log(JSON.stringify({
    method: c.req.method,
    path: c.req.path,
    status: c.res.status,
    duration_ms: Date.now() - start,
  }));
});
