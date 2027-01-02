import { openDb, todoStatusSchema, type Todo } from '../db';
import type { Env } from '../env';
import { route } from '../gateways/http';
import { integer, integerFromText, listOf, object, text, type Infer } from '../gateways/schema';
import { list, markSynced, MAX_LIMIT } from '../services/todos';
import { errorJson, refusals } from './refusals';

const todoJson = object({
  id: text(),
  memory_id: text(),
  title: text(),
  due: text().nullable(),
  status: todoStatusSchema,
  reminder_list: text().nullable(),
  reminder_id: text().nullable(),
  synced_at: integer().nullable(),
  created_at: integer(),
});

const listTodos = route<Env>()({
  method: 'get',
  path: '/v1/todos',
  query: object({
    status: todoStatusSchema.optional(),
    limit: integerFromText({ min: 1, max: MAX_LIMIT }).optional(),
  }),
  responses: {
    200: { description: 'To-dos, oldest first', schema: object({ todos: listOf(todoJson) }) },
    ...refusals,
  },
  handle: async ({ env, query }) => {
    const todos = await list(openDb(env.DB), query);
    return { status: 200, body: { todos: todos.map(toJson) } };
  },
});

const markTodoSynced = route<Env>()({
  method: 'post',
  path: '/v1/todos/{id}/synced',
  params: object({ id: text() }),
  body: object({
    reminder_list: text({ max: 200 }).optional(),
    reminder_id: text({ max: 200 }).optional(),
  }),
  responses: {
    200: { description: 'The to-do as it now stands', schema: todoJson },
    404: { description: 'No such to-do', schema: errorJson },
    415: { description: 'The body is not JSON', schema: errorJson },
    ...refusals,
  },
  handle: async ({ env, client, params, body }) => {
    const reminder = { list: body.reminder_list, id: body.reminder_id };
    const todo = await markSynced(openDb(env.DB), client, params.id, reminder);
    return todo ? { status: 200, body: toJson(todo) } : { status: 404, body: { error: 'Not found' } };
  },
});

export const todoRoutes = [listTodos, markTodoSynced];

function toJson(todo: Todo): Infer<typeof todoJson> {
  return {
    id: todo.id,
    memory_id: todo.memoryId,
    title: todo.title,
    due: todo.due,
    status: todo.status,
    reminder_list: todo.reminderList,
    reminder_id: todo.reminderId,
    synced_at: todo.syncedAt,
    created_at: todo.createdAt,
  };
}
