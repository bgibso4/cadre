import { env } from 'cloudflare:workers';
import { afterEach, expect, it, vi } from 'vitest';
import hub from '../src/index';
import { captureLogs } from './logs';

afterEach(() => vi.restoreAllMocks());

it('runs the pickup on schedule', async () => {
  const logs = captureLogs();
  await hub.scheduled(null, env);
  expect(JSON.parse(logs[0]!.line)).toMatchObject({ job: 'pickup', read: 0, added: 0 });
  expect(Number(await env.STATE.get('pickup:cursor'))).toBeGreaterThan(Date.now() - 120_000);
});
