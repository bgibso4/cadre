import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';

/** Everything written to any console method, one string per call. */
function captureLogs(): string[] {
  const lines: string[] = [];
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => {
      lines.push(args.map(String).join(' '));
    });
  }
  return lines;
}

afterEach(() => vi.restoreAllMocks());

describe('app', () => {
  it('answers /health without credentials', async () => {
    const res = await createApp().request('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('answers an unknown path with a JSON 404', async () => {
    const res = await createApp().request('/nope');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Not found' });
  });

  it('hides the message of an unexpected error from the response and the logs', async () => {
    const lines = captureLogs();
    const app = createApp();
    app.get('/boom', () => {
      throw new Error('private note text');
    });

    const res = await app.request('/boom');

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Internal error' });
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]!)).toMatchObject({ path: '/boom', status: 500 });
    expect(lines.join('\n')).not.toContain('private note text');
  });

  it('logs the method, path, status and duration, and not the query', async () => {
    const lines = captureLogs();
    await createApp().request('/health?q=secret');

    expect(lines).toHaveLength(1);
    const entry = JSON.parse(lines[0]!);
    expect(Object.keys(entry)).toEqual(['method', 'path', 'status', 'duration_ms']);
    expect(entry).toMatchObject({ method: 'GET', path: '/health', status: 200 });
    expect(entry.duration_ms).toBeTypeOf('number');
  });
});
