import { afterEach, expect, it, vi } from 'vitest';
import { LoggableError } from '../../src/errors';
import { runJob } from '../../src/jobs/run';
import { captureLogs } from '../logs';

afterEach(() => vi.restoreAllMocks());

it("logs a finished job's counts", async () => {
  const logs = captureLogs();
  await runJob('pickup', async () => ({ read: 3, added: 1 }));
  expect(logs.map(({ line }) => JSON.parse(line))).toEqual([
    { job: 'pickup', read: 3, added: 1, duration_ms: expect.any(Number) },
  ]);
});

it('logs why a job failed and where, without a note in the log or in what it throws', async () => {
  const logs = captureLogs();
  const thrown = await runJob('pickup', async () => {
    throw new LoggableError('Stopped at m1', { cause: new TypeError('private note text') });
  }).catch((e) => e);

  expect(logs).toHaveLength(1);
  expect(logs[0]!.level).toBe('error');
  expect(JSON.parse(logs[0]!.line)).toMatchObject({
    job: 'pickup',
    error: { message: 'Stopped at m1', stack: expect.stringContaining('run.test'), cause: { name: 'TypeError' } },
  });
  expect(logs[0]!.line).not.toContain('private');
  expect(thrown).toBeInstanceOf(Error);
  expect(thrown.cause).toBeUndefined();
  expect(String(thrown.stack)).not.toContain('private');
});
