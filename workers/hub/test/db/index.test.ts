import { env } from 'cloudflare:workers';
import { expect, it } from 'vitest';
import { DatabaseError, openDb } from '../../src/db';
import { addFromCapture } from '../../src/services/todos';
import { undated } from '../todos';

it('a failed query gives the reason and none of the values', async () => {
  const capture = { memoryId: 'm1', createdAt: null as unknown as number };
  const error = await addFromCapture(openDb(env.DB), 'pickup', capture, undated('private note text')).catch((e) => e);

  expect(error).toBeInstanceOf(DatabaseError);
  expect(error.message).toContain('NOT NULL constraint failed: todos.created_at');
  expect(error.message).not.toContain('private');
});
