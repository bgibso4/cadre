import { env } from 'cloudflare:workers';
import { expect, it } from 'vitest';
import { createApp } from '../../src/app';

const MINUTE = 60_000;
const status = (token = 't') =>
  createApp().fetch(
    new Request('https://hub.test/v1/status', { headers: { Authorization: `Bearer ${token}` } }),
    { ...env, SYNC_TOKEN: 't' },
  );

it('says the pickup is not ok before it has ever succeeded', async () => {
  await env.STATE.delete('pickup:succeeded');
  const res = await status();
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ pickup: { ok: false, last_success_at: null } });
});

it.each([[59, true], [61, false]])('last succeeded %i minutes ago: ok is %s', async (minutes, ok) => {
  const at = Date.now() - minutes * MINUTE;
  await env.STATE.put('pickup:succeeded', String(at));
  expect(await (await status()).json()).toEqual({ pickup: { ok, last_success_at: at } });
});

it('needs the token', async () => expect((await status('wrong')).status).toBe(401));
