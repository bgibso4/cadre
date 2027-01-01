import { expect, it, vi } from 'vitest';
import { createServer } from '../../src/gateways/http';
import { logRequest } from '../../src/middleware/logging';

it('logs where an unexpected error came from, but not its message, which could quote a note', async () => {
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  const server = createServer<object>({
    routes: [{
      method: 'get', path: '/boom', responses: {},
      handle: async function explode() { throw new TypeError('private note text\n    at private second line'); },
    }],
    guard: { path: '/v1/*', check: async () => ({ client: 'nobody' }) },
    log: logRequest,
  });

  const res = await server.fetch(new Request('https://hub.test/boom'), {});

  expect(res.status).toBe(500);
  expect(spy).toHaveBeenCalledTimes(1);
  const line = String(spy.mock.calls[0]![0]);
  expect(JSON.parse(line).error).toMatchObject({ name: 'TypeError', stack: expect.stringContaining('explode') });
  expect(line).not.toContain('private');
  spy.mockRestore();
});
