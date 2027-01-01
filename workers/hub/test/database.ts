import { env } from 'cloudflare:workers';

/** Storage is shared by the tests in a file, so each test starts by emptying it. */
export async function emptyDatabase(): Promise<void> {
  await env.DB.batch([env.DB.prepare('DELETE FROM todos'), env.DB.prepare('DELETE FROM audit_log')]);
}

export async function setStatus(id: string, status: string): Promise<void> {
  await env.DB.prepare('UPDATE todos SET status = ? WHERE id = ?').bind(status, id).run();
}

export async function auditRows(): Promise<Record<string, unknown>[]> {
  const { results } = await env.DB.prepare(
    'SELECT client, action, entity, entity_id, at FROM audit_log ORDER BY id',
  ).all();
  return results;
}
