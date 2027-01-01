// The only file that talks to D1 or imports Drizzle's client. Rules about to-dos live in src/services.
import { and, asc, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { z } from 'zod';
import { auditLog, TODO_STATUSES, todos } from './schema';

export const todoStatusSchema = z.enum(TODO_STATUSES);
export type TodoStatus = z.infer<typeof todoStatusSchema>;

const todoSchema = z.object({
  id: z.string(),
  memoryId: z.string(),
  title: z.string(),
  status: todoStatusSchema,
  reminderList: z.string().nullable(),
  reminderId: z.string().nullable(),
  syncedAt: z.number().int().nullable(),
  createdAt: z.number().int(),
});
export type Todo = z.infer<typeof todoSchema>;

/** Who made a write, what it was, and when. */
export type Audit = { client: string; action: string; at: number };

export interface Db {
  /** Adds the to-dos whose ids are new, and returns how many that was. */
  insertTodos(rows: Todo[], audit: Audit): Promise<number>;
  /** Oldest first. */
  findTodos(filter: { status?: TodoStatus; limit: number }): Promise<Todo[]>;
  /** Changes the to-do if its status is still `from`. Returns it as it now stands, or null if there is none. */
  updateTodo(id: string, from: TodoStatus, changes: Partial<Todo>, audit: Audit): Promise<Todo | null>;
}

export function openDb(d1: D1Database): Db {
  const db = drizzle(d1);

  /** Goes straight after a write in the same batch, and adds a row only if that write changed something. */
  const auditPreviousWrite = (todoId: string, { client, action, at }: Audit) =>
    db.insert(auditLog).select(
      sql`select null, ${client}, ${action}, 'todo', ${todoId}, ${at} where changes() > 0`,
    );

  return {
    async insertTodos(rows, audit) {
      const [first, ...rest] = rows.flatMap((row) => [
        db.insert(todos).values(row).onConflictDoNothing(),
        auditPreviousWrite(row.id, audit),
      ]);
      if (!first) return 0;
      const results = await db.batch([first, ...rest]);
      return results.filter((result, i) => i % 2 === 0 && result.meta.changes > 0).length;
    },

    async findTodos({ status, limit }) {
      const rows = await db
        .select()
        .from(todos)
        .where(status && eq(todos.status, status))
        .orderBy(asc(todos.createdAt), asc(todos.id))
        .limit(limit);
      return rows.map((row) => todoSchema.parse(row));
    },

    async updateTodo(id, from, changes, audit) {
      const [, , rows] = await db.batch([
        db.update(todos).set(changes).where(and(eq(todos.id, id), eq(todos.status, from))),
        auditPreviousWrite(id, audit),
        db.select().from(todos).where(eq(todos.id, id)),
      ]);
      return rows[0] ? todoSchema.parse(rows[0]) : null;
    },
  };
}
