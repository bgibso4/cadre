import type { Db, Todo, TodoStatus } from '../db';

const DEFAULT_LIMIT = 50;
export const MAX_LIMIT = 100;

/** `due` is a local time, `YYYY-MM-DDTHH:MM`. */
export type NewTodo = { title: string; due: string | null };

const todoId = (memoryId: string, index: number) => `${memoryId}.${index}`;

/** Stores the to-dos found in a capture and returns how many were added: none if it already has some. */
export async function addFromCapture(
  db: Db,
  client: string,
  capture: { memoryId: string; createdAt: number },
  found: NewTodo[],
): Promise<number> {
  const rows = withoutRepeats(found).map(({ title, due }, index): Todo => ({
    id: todoId(capture.memoryId, index),
    memoryId: capture.memoryId,
    title,
    due,
    status: 'new',
    reminderList: null,
    reminderId: null,
    syncedAt: null,
    createdAt: capture.createdAt,
  }));
  return db.insertTodos(rows, { client, action: 'create', at: Date.now() });
}

/** The same task at two times is two to-dos; the same task twice is one. */
function withoutRepeats(todos: NewTodo[]): NewTodo[] {
  const seen = new Set<string>();
  return todos.filter(({ title, due }) => {
    const key = JSON.stringify([title.toLowerCase(), due]);
    return !seen.has(key) && seen.add(key);
  });
}

/** Whether a capture's to-dos are already stored. */
export async function hasTodosFrom(db: Db, memoryId: string): Promise<boolean> {
  return db.hasTodo(todoId(memoryId, 0));
}

/** Oldest first. */
export async function list(db: Db, filter: { status?: TodoStatus; limit?: number }): Promise<Todo[]> {
  return db.findTodos({ status: filter.status, limit: Math.min(filter.limit ?? DEFAULT_LIMIT, MAX_LIMIT) });
}

/**
 * Records that a to-do is in Reminders, and returns it, or null if there is none. Only a new to-do changes,
 * so the Shortcut can safely repeat the call.
 */
export async function markSynced(
  db: Db,
  client: string,
  id: string,
  reminder: { list?: string; id?: string },
): Promise<Todo | null> {
  const at = Date.now();
  return db.updateTodo(
    id,
    'new',
    { status: 'synced', reminderList: reminder.list ?? null, reminderId: reminder.id ?? null, syncedAt: at },
    { client, action: 'sync', at },
  );
}
