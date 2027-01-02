// The gateway to D1 and Drizzle: nothing outside src/db uses them. Rules about to-dos live in src/services.
import { and, asc, DrizzleQueryError, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { LoggableError } from '../errors';
import { integer, object, oneOf, text, type Infer } from '../gateways/schema';
import { auditLog, TODO_STATUSES, todos } from './schema';

export const todoStatusSchema = oneOf(TODO_STATUSES);
export type TodoStatus = Infer<typeof todoStatusSchema>;

const todoSchema = object({
  id: text(),
  memoryId: text(),
  title: text(),
  due: text().nullable(),
  status: todoStatusSchema,
  reminderList: text().nullable(),
  reminderId: text().nullable(),
  syncedAt: integer().nullable(),
  createdAt: integer(),
});
export type Todo = Infer<typeof todoSchema>;

/** Who made a write, what it was, and when. */
export type Audit = { client: string; action: string; at: number };

export interface Db {
  /** Adds the to-dos and returns how many that was. If one's id is taken, it adds none of them. */
  insertTodos(rows: Todo[], audit: Audit): Promise<number>;
  hasTodo(id: string): Promise<boolean>;
  /** Oldest first. */
  findTodos(filter: { status?: TodoStatus; limit: number }): Promise<Todo[]>;
  /** Changes the to-do if its status is still `from`. Returns it as it now stands, or null if there is none. */
  updateTodo(id: string, from: TodoStatus, changes: Partial<Todo>, audit: Audit): Promise<Todo | null>;
}

/** A query failed. The message is the database's own reason, without the values in the query. */
export class DatabaseError extends LoggableError {
  override name = 'DatabaseError';
}

/** Drizzle's message lists the query's values, which include titles, so only the reason beneath it is kept. */
async function run<T>(query: PromiseLike<T>): Promise<T> {
  try {
    return await query;
  } catch (error) {
    const reason = error instanceof DrizzleQueryError ? error.cause : error;
    throw new DatabaseError(reason instanceof Error ? reason.message : 'Query failed');
  }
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
        db.insert(todos).values(row),
        auditPreviousWrite(row.id, audit),
      ]);
      if (!first) return 0;
      try {
        // A batch is one transaction, so a taken id undoes all of it, and two runs can't mix their to-dos.
        await run(db.batch([first, ...rest]));
        return rows.length;
      } catch (error) {
        if (error instanceof DatabaseError && error.message.includes('UNIQUE constraint failed: todos.id')) return 0;
        throw error;
      }
    },

    async hasTodo(id) {
      const rows = await run(db.select({ id: todos.id }).from(todos).where(eq(todos.id, id)));
      return rows.length > 0;
    },

    async findTodos({ status, limit }) {
      const rows = await run(
        db
          .select()
          .from(todos)
          .where(status && eq(todos.status, status))
          .orderBy(asc(todos.createdAt), asc(todos.id))
          .limit(limit),
      );
      return rows.map((row) => todoSchema.parse(row));
    },

    async updateTodo(id, from, changes, audit) {
      const [, , rows] = await run(
        db.batch([
          db.update(todos).set(changes).where(and(eq(todos.id, id), eq(todos.status, from))),
          auditPreviousWrite(id, audit),
          db.select().from(todos).where(eq(todos.id, id)),
        ]),
      );
      return rows[0] ? todoSchema.parse(rows[0]) : null;
    },
  };
}
