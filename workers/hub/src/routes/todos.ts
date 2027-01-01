import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../app';
import { openDb, todoStatusSchema, type Todo } from '../db';
import { DEFAULT_LIMIT, list, markSynced, MAX_LIMIT } from '../services/todos';

const todoJson = z
  .object({
    id: z.string(),
    memory_id: z.string(),
    title: z.string(),
    status: todoStatusSchema,
    reminder_list: z.string().nullable(),
    reminder_id: z.string().nullable(),
    synced_at: z.number().int().nullable(),
    created_at: z.number().int(),
  })
  .openapi('Todo');

const errorJson = z.object({ error: z.string() }).openapi('Error');

const json = <T extends z.ZodType>(description: string, schema: T) => ({
  description,
  content: { 'application/json': { schema } },
});

const refusals = {
  400: json('The request is invalid', errorJson),
  401: json('The token is missing or wrong', errorJson),
  429: json('Too many failed sign-ins', errorJson),
};

const listRoute = createRoute({
  method: 'get',
  path: '/',
  request: {
    query: z.object({
      status: todoStatusSchema.optional(),
      limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
    }),
  },
  responses: { 200: json('To-dos, oldest first', z.object({ todos: z.array(todoJson) })), ...refusals },
});

/** Some clients label an empty body as JSON. Dropping the label makes it count as no body, not as broken JSON. */
const allowEmptyJson = createMiddleware<AppEnv>(async (c, next) => {
  if ((await c.req.raw.clone().text()) === '') {
    const headers = new Headers(c.req.raw.headers);
    headers.delete('Content-Type');
    c.req.raw = new Request(c.req.raw.url, { method: c.req.method, headers });
  }
  await next();
});

const syncedRoute = createRoute({
  method: 'post',
  path: '/{id}/synced',
  middleware: allowEmptyJson,
  request: {
    params: z.object({ id: z.string() }),
    body: {
      content: {
        'application/json': {
          schema: z.object({
            reminder_list: z.string().max(200).optional(),
            reminder_id: z.string().max(200).optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: json('The to-do as it now stands', todoJson),
    404: json('No such to-do', errorJson),
    ...refusals,
  },
});

export const todoRoutes = new OpenAPIHono<AppEnv>({
  // Names the field but not its value, which could be note text.
  defaultHook: (result, c) => {
    if (!result.success) {
      return c.json({ error: `Invalid ${result.error.issues[0]?.path.join('.') || 'request'}` }, 400);
    }
  },
});

todoRoutes.openapi(listRoute, async (c) => {
  const todos = await list(openDb(c.env.DB), c.req.valid('query'));
  return c.json({ todos: todos.map(toJson) }, 200);
});

todoRoutes.openapi(syncedRoute, async (c) => {
  const body = c.req.valid('json');
  const todo = await markSynced(openDb(c.env.DB), c.get('client'), c.req.valid('param').id, {
    list: body.reminder_list,
    id: body.reminder_id,
  });
  return todo ? c.json(toJson(todo), 200) : c.json({ error: 'Not found' }, 404);
});

function toJson(todo: Todo): z.infer<typeof todoJson> {
  return {
    id: todo.id,
    memory_id: todo.memoryId,
    title: todo.title,
    status: todo.status,
    reminder_list: todo.reminderList,
    reminder_id: todo.reminderId,
    synced_at: todo.syncedAt,
    created_at: todo.createdAt,
  };
}
