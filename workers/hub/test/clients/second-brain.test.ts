import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { capturesBetween, SecondBrainError } from '../../src/clients/second-brain';
import { fakeSecondBrain, memory } from '../second-brain';

const envWith = (SECOND_BRAIN: Fetcher) => ({ ...env, SECOND_BRAIN, SECOND_BRAIN_TOKEN: 'sb-token' });
const answering = (response: () => Response) => envWith({ fetch: async () => response() } as unknown as Fetcher);

describe('capturesBetween', () => {
  it('signs in and returns only the captures in the range, both ends included', async () => {
    const brain = fakeSecondBrain([1, 2, 3, 4].map((at) => memory({ id: `m${at}`, created_at: at })));

    expect(await capturesBetween(envWith(brain.fetcher), 2, 3)).toEqual([
      { id: 'm2', content: 'Note m2', createdAt: 2 },
      { id: 'm3', content: 'Note m3', createdAt: 3 },
    ]);
    expect(brain.requests[0]!.headers.get('Authorization')).toBe('Bearer sb-token');
  });

  it('returns all of 250 captures once, oldest first, even when some share a millisecond', async () => {
    const brain = fakeSecondBrain(
      Array.from({ length: 250 }, (_, i) => memory({ id: `m${i}`, created_at: 1_000 + Math.floor(i / 3) })),
    );

    const captures = await capturesBetween(envWith(brain.fetcher), 0, 9_999);

    expect(new Set(captures.map((c) => c.id)).size).toBe(250);
    expect(captures).toHaveLength(250);
    const times = captures.map((c) => c.createdAt);
    expect(times).toEqual(times.toSorted((a, b) => a - b));
  });

  it('fails, and does not loop or skip, when one millisecond holds more captures than a page', async () => {
    const brain = fakeSecondBrain(Array.from({ length: 101 }, (_, i) => memory({ id: `m${i}`, created_at: 5 })));
    await expect(capturesBetween(envWith(brain.fetcher), 0, 9)).rejects.toThrow(SecondBrainError);
  });

  it.each(['system', 'claude-code', 'codex-session', 'email-gmail', 'calendar-google', 'notion'])(
    'leaves out what the second brain collects by itself: %s',
    async (source) => {
      const brain = fakeSecondBrain([
        memory({ id: 'note', created_at: 1 }),
        memory({ id: 'automatic', created_at: 2, source }),
      ]);
      expect((await capturesBetween(envWith(brain.fetcher), 0, 9)).map((c) => c.id)).toEqual(['note']);
    },
  );

  it.each([401, 500])('reports a %i by its status, without the body', async (status) => {
    const error = await capturesBetween(answering(() => new Response('private note text', { status })), 0, 9).catch((e) => e);

    expect(error).toBeInstanceOf(SecondBrainError);
    expect(error.message).toContain(String(status));
    expect(error.message).not.toContain('private');
  });

  it('refuses a row without content', async () => {
    const { content: _, ...row } = memory({ id: 'm1', created_at: 1 });
    await expect(capturesBetween(answering(() => Response.json([row])), 0, 9)).rejects.toThrow();
  });
});
