import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// Times are Unix milliseconds. After a change here, run `npm run db:generate`.

export const TODO_STATUSES = ['new', 'synced', 'done', 'dismissed'] as const;

export const todos = sqliteTable(
  'todos',
  {
    /** `<memory_id>.<index>`, so picking up a capture twice can't add a to-do twice. */
    id: text('id').primaryKey(),
    memoryId: text('memory_id').notNull(),
    title: text('title').notNull(),
    /** A local time, `YYYY-MM-DDTHH:MM`, or null if the speaker gave none. */
    due: text('due'),
    status: text('status', { enum: TODO_STATUSES }).notNull(),
    reminderList: text('reminder_list'),
    reminderId: text('reminder_id'),
    syncedAt: integer('synced_at'),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('todos_status_created_at').on(table.status, table.createdAt)],
);

export const auditLog = sqliteTable('audit_log', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  client: text('client').notNull(),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: text('entity_id').notNull(),
  at: integer('at').notNull(),
});
