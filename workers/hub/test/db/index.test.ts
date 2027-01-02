import { env } from 'cloudflare:workers';
import { expect, it } from 'vitest';
import { DatabaseError, openDb } from '../../src/db';
import { addFromCapture } from '../../src/services/todos';
import { undated } from '../todos';

it('a failed query gives the reason and none of the values', async () => {
  const todos = undated('private note text', null as unknown as string);
  const error = await addFromCapture(openDb(env.DB), 'pickup', { memoryId: 'm1', createdAt: 1 }, todos).catch((e) => e);

  expect(error).toBeInstanceOf(DatabaseError);
  expect(error.message).toContain('NOT NULL constraint failed: todos.title');
  expect(error.message).not.toContain('private');
});
