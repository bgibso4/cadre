import { env } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';

/** Everything written to any console method, one entry per call. */
function captureLogs(): { level: string; line: string }[] {
  const logs: { level: string; line: string }[] = [];
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, level).mockImplementation((...args) => {
      logs.push({ level, line: args.map(String).join(' ') });
    });
  }
  return logs;
}

const get = (path: string, bindings = env, headers = {}) =>
  createApp().fetch(new Request(`https://hub.test${path}`, { headers }), bindings);

afterEach(() => vi.restoreAllMocks());

describe('app', () => {
  it('answers /health without credentials', async () => {
    const res = await get('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('answers an unknown path with a JSON 404', async () => {
    const res = await get('/nope');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Not found' });
  });

  it('logs the method, path, status and duration, and not the query', async () => {
    const logs = captureLogs();
    await get('/health?q=secret');

    expect(logs).toHaveLength(1);
    const entry = JSON.parse(logs[0]!.line);
    expect(Object.keys(entry)).toEqual(['method', 'path', 'status', 'duration_ms']);
    expect(entry).toMatchObject({ method: 'GET', path: '/health', status: 200 });
    expect(entry.duration_ms).toBeTypeOf('number');
  });

  /** Signed in, with a database that fails the way `error` says. */
  const getWithBrokenDatabase = (error: Error) => {
    const DB = { prepare: () => { throw error; } } as unknown as D1Database;
    return get('/v1/todos', { ...env, DB, SYNC_TOKEN: 't' }, { Authorization: 'Bearer t' });
  };

  it('logs why a request failed, as an error, and tells the client nothing', async () => {
    const logs = captureLogs();
    const res = await getWithBrokenDatabase(new Error('D1_ERROR: no such table: todos'));

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Internal error' });
    expect(logs).toHaveLength(1);
    expect(logs[0]!.level).toBe('error');
    const entry = JSON.parse(logs[0]!.line);
    expect(entry).toMatchObject({
      path: '/v1/todos', status: 500,
      error: { name: 'DatabaseError', message: 'D1_ERROR: no such table: todos' },
    });
    expect(entry.error.stack).toContain('findTodos');
  });
});
