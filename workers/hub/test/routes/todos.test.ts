import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { openDb } from '../../src/db';
import type { Env } from '../../src/env';
import { addFromCapture } from '../../src/services/todos';
import { auditRows, emptyDatabase } from '../database';
import { undated } from '../todos';

const TOKEN = 'test-token';
const app = createApp();

const send = (path: string, init: RequestInit, bindings: Env) =>
  app.fetch(new Request(`https://hub.test${path}`, init), bindings);

/** A request signed in as the Shortcut, unless `headers` or `token` say otherwise. */
function call(path: string, init: RequestInit = {}, token: string | undefined = TOKEN) {
  const headers = { Authorization: `Bearer ${TOKEN}`, ...(init.headers as Record<string, string>) };
  return send(path, { ...init, headers }, { ...env, SYNC_TOKEN: token });
}

const postJson = (body: string): RequestInit => ({
  method: 'POST', body, headers: { 'Content-Type': 'application/json' },
});

beforeEach(async () => {
  await emptyDatabase();
  await addFromCapture(openDb(env.DB), 'pickup', { memoryId: 'm1', createdAt: 1_000 }, undated('Call Mum', 'Buy milk'));
});

describe('GET /v1/todos', () => {
  it('lists to-dos with snake_case fields', async () => {
    const res = await call('/v1/todos?status=new&limit=1');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      todos: [{
        id: 'm1.0', memory_id: 'm1', title: 'Call Mum', due: null, status: 'new',
        reminder_list: null, reminder_id: null, synced_at: null, created_at: 1_000,
      }],
    });
  });

  it.each(['status=bogus', 'limit=0', 'limit=101', 'limit=x'])('refuses ?%s', async (query) => {
    const res = await call(`/v1/todos?${query}`);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: `Invalid ${query.split('=')[0]}` });
  });
});

describe('POST /v1/todos/{id}/synced', () => {
  it('needs no body', async () => {
    const res = await call('/v1/todos/m1.0/synced', { method: 'POST' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: 'm1.0', status: 'synced', reminder_list: null });
  });

  it('treats an empty body with a JSON content type as no body', async () => {
    const res = await call('/v1/todos/m1.0/synced', postJson(''));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: 'm1.0', status: 'synced', reminder_list: null });
  });

  it('refuses a body that is not JSON', async () => {
    const res = await call('/v1/todos/m1.0/synced', { method: 'POST', body: 'reminder_list=Inbox' });
    expect(res.status).toBe(415);
    expect(await res.json()).toEqual({ error: 'Unsupported Media Type' });
  });

  it('stores the reminder and records the Shortcut as the client', async () => {
    const res = await call('/v1/todos/m1.0/synced', postJson('{"reminder_list":"Inbox","reminder_id":"r1"}'));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ reminder_list: 'Inbox', reminder_id: 'r1' });
    expect((await auditRows()).at(-1)).toMatchObject({ client: 'sync-shortcut', entity_id: 'm1.0' });
  });

  it('answers 404 for an unknown id', async () => {
    const res = await call('/v1/todos/nope.0/synced', { method: 'POST' });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Not found' });
  });

  it.each(['{"reminder_list":5}', '{not json'])('answers 400 to the body %s', async (body) => {
    const res = await call('/v1/todos/m1.0/synced', postJson(body));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: expect.any(String) });
  });
});

describe('the sync token', () => {
  const refused = async (res: Response) => {
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Unauthorized' });
  };

  it('is required', async () => {
    await refused(await send('/v1/todos', {}, { ...env, SYNC_TOKEN: TOKEN }));
  });

  it('must match', async () => {
    await refused(await call('/v1/todos', { headers: { Authorization: 'Bearer wrong' } }));
  });

  it.each([undefined, ''])('refuses everyone when the secret is %j', async (secret) => {
    const bindings = { ...env, SYNC_TOKEN: secret };
    await refused(await send('/v1/todos', { headers: { Authorization: 'Bearer ' } }, bindings));
    await refused(await send('/v1/todos', { headers: { Authorization: 'Bearer undefined' } }, bindings));
  });

  it('slows down an address after 30 failures a minute, and only that address', async () => {
    const attempt = (ip: string) =>
      call('/v1/todos', { headers: { Authorization: 'Bearer wrong', 'CF-Connecting-IP': ip } });
    const statuses: number[] = [];
    for (let i = 0; i < 31; i++) statuses.push((await attempt('192.0.2.1')).status);

    expect(statuses.slice(0, 30)).toEqual(Array(30).fill(401));
    expect(statuses[30]).toBe(429);
    expect((await attempt('192.0.2.2')).status).toBe(401);
  });
});
