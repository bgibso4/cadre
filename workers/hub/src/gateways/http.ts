// The gateway to Hono and its OpenAPI library: the only file that imports them. The rest of the hub describes its
// routes with the types below, and deals in standard Requests and Responses.
import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import type { Context, MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { zodOf, type Infer, type Schema } from './schema';

export type Reply = { status: number; body: unknown };

type Responses = Record<number, { description: string; schema: Schema<unknown> }>;
/** A reply whose status is declared and whose body fits that status. */
type DeclaredReply<R extends Responses> = {
  [S in keyof R]: { status: S; body: R[S] extends { schema: infer Declared } ? Infer<Declared> : never };
}[keyof R];

export interface Route<Env, Params = unknown, Query = unknown, Body = unknown, R extends Responses = Responses> {
  method: 'get' | 'post';
  /** Parameters are in braces: `/v1/todos/{id}`. */
  path: string;
  params?: Schema<Params>;
  query?: Schema<Query>;
  /** JSON. Without a body, the handler gets `{}`. */
  body?: Schema<Body>;
  responses: R;
  handle(call: { env: Env; client: string; params: Params; query: Query; body: Body }): Promise<DeclaredReply<R>>;
}

/** Checks a route's handler against its schemas, then lets it join a list of routes. */
export const route =
  <Env>() =>
  <Params, Query, Body, const R extends Responses>(definition: Route<Env, Params, Query, Body, R>): Route<Env> =>
    definition as unknown as Route<Env>;

/** One finished request. `error` is there when something unexpected failed. */
export type RequestLog = { method: string; path: string; status: number; durationMs: number; error?: Error };

export interface Server<Env> {
  fetch(request: Request, env: Env): Response | Promise<Response>;
}

export function createServer<Env extends object>(options: {
  routes: Route<Env>[];
  /** Runs before every route under `path`, and names the client or refuses the request. */
  guard: { path: string; check(request: Request, env: Env): Promise<{ client: string } | Reply> };
  log(entry: RequestLog): void;
}): Server<Env> {
  type HonoEnv = { Bindings: Env; Variables: { client: string } };

  const app = new OpenAPIHono<HonoEnv>({
    // Names the field but not its value, which could be note text.
    defaultHook: (result, c) => {
      if (!result.success) {
        return send(c, { status: 400, body: { error: `Invalid ${result.error.issues[0]?.path.join('.') || 'request'}` } });
      }
    },
  });

  app.use('*', async (c, next) => {
    const start = Date.now();
    await next();
    const { status } = c.res;
    options.log({
      method: c.req.method,
      path: c.req.path,
      status,
      durationMs: Date.now() - start,
      ...(status >= 500 && c.error && { error: c.error }),
    });
  });

  app.notFound((c) => send(c, { status: 404, body: { error: 'Not found' } }));
  app.onError((error, c) =>
    // Hono's own refusals, such as a body that isn't JSON, are the client's to fix. Anything else is ours.
    error instanceof HTTPException && error.status < 500
      ? send(c, { status: error.status, body: { error: error.message } })
      : send(c, { status: 500, body: { error: 'Internal error' } }),
  );

  app.use(options.guard.path, async (c, next) => {
    const result = await options.guard.check(c.req.raw, c.env);
    if ('status' in result) return send(c, result);
    c.set('client', result.client);
    await next();
  });

  for (const { method, path, params, query, body, responses, handle } of options.routes) {
    const definition = createRoute({
      method,
      path,
      middleware: body ? [allowEmptyJson] : [],
      request: {
        ...(params && { params: zodOf(params) as never }),
        ...(query && { query: zodOf(query) as never }),
        ...(body && { body: { content: { 'application/json': { schema: zodOf(body) } } } }),
      },
      responses: Object.fromEntries(
        Object.entries(responses).map(([status, { description, schema }]) => [
          status,
          { description, content: { 'application/json': { schema: zodOf(schema) } } },
        ]),
      ),
    });
    app.openapi(definition, async (c) => {
      const valid = (part: string): unknown => c.req.valid(part as never);
      const reply = await handle({
        env: c.env,
        client: c.get('client'),
        params: valid('param'),
        query: valid('query'),
        body: valid('json'),
      });
      return send(c, reply);
    });
  }

  return { fetch: (request, env) => app.fetch(request, env) };
}

const send = (c: Context, reply: Reply) => c.json(reply.body as object, reply.status as 200);

/** Some clients label an empty body as JSON. Dropping the label makes it count as no body, not as broken JSON. */
const allowEmptyJson: MiddlewareHandler = async (c, next) => {
  if ((await c.req.raw.clone().text()) === '') {
    const headers = new Headers(c.req.raw.headers);
    headers.delete('Content-Type');
    c.req.raw = new Request(c.req.raw.url, { method: c.req.method, headers });
  }
  await next();
};
