import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { capturesBetween, SecondBrainError } from '../../src/clients/second-brain';
import { fakeSecondBrain, memory } from '../second-brain';

const envWith = (SECOND_BRAIN: Fetcher) => ({ ...env, SECOND_BRAIN, SECOND_BRAIN_TOKEN: 'sb-token' });
const answering = (response: () => Response) => envWith({ fetch: async () => response() } as unknown as Fetcher);

describe('capturesBetween', () => {
  it('signs in and returns only the captures in the range, both ends included', async () => {
    const brain = fakeSecondBrain([1, 2, 3, 4].map((at) => memory({ id: `m${at}`, created_at: at })));

    expect(await capturesBetween(envWith(brain.fetcher), 2, 3)).toEqual({
      captures: [
        { id: 'm2', content: 'Note m2', createdAt: 2 },
        { id: 'm3', content: 'Note m3', createdAt: 3 },
      ],
      warnings: [],
    });
    expect(brain.requests[0]!.headers.get('Authorization')).toBe('Bearer sb-token');
  });

  it('returns all of 250 captures once, oldest first, even when some share a millisecond', async () => {
    const brain = fakeSecondBrain(
      Array.from({ length: 250 }, (_, i) => memory({ id: `m${i}`, created_at: 1_000 + Math.floor(i / 3) })),
    );

    const { captures } = await capturesBetween(envWith(brain.fetcher), 0, 9_999);

    expect(new Set(captures.map((c) => c.id)).size).toBe(250);
    expect(captures).toHaveLength(250);
    const times = captures.map((c) => c.createdAt);
    expect(times).toEqual(times.toSorted((a, b) => a - b));
  });

  it.each([100, 101])('goes on past %i captures in one millisecond, and says some may be missing', async (count) => {
    const brain = fakeSecondBrain([
      memory({ id: 'before', created_at: 4 }),
      ...Array.from({ length: count }, (_, i) => memory({ id: `m${i}`, created_at: 5 })),
    ]);
    const { captures, warnings } = await capturesBetween(envWith(brain.fetcher), 0, 9);
    expect(captures).toHaveLength(101);
    expect(captures[0]!.id).toBe('before');
    expect(warnings).toEqual([{ warning: '100 or more captures share the millisecond 5, so some may be missing' }]);
  });

  it.each([
    'system', 'claude-code', 'codex-session', 'cursor-session', 'devin-session', 'opencode-session', 'calendar-google',
    'calendar-outlook', 'calendar-icloud', 'email-gmail', 'email-icloud', 'notion', 'git-hook', 'obsidian',
  ])(
    'leaves out what the second brain collects by itself: %s',
    async (source) => {
      const brain = fakeSecondBrain([
        memory({ id: 'note', created_at: 1 }),
        memory({ id: 'automatic', created_at: 2, source }),
      ]);
      expect((await capturesBetween(envWith(brain.fetcher), 0, 9)).captures.map((c) => c.id)).toEqual(['note']);
    },
  );

  it.each([401, 500])('reports a %i by its status, without the body', async (status) => {
    const error = await capturesBetween(answering(() => new Response('private note text', { status })), 0, 9).catch((e) => e);

    expect(error).toBeInstanceOf(SecondBrainError);
    expect(error.message).toContain(String(status));
    expect(error.message).not.toContain('private');
  });

  it.each([
    ['no content', { content: undefined }, 'bad'],
    ['a fractional time', { created_at: 1.5 }, 'bad'],
    ['no id', { id: undefined }, 'unknown'],
  ])('leaves out a row with %s, and says which', async (_, fields, memory_id) => {
    const rows = [memory({ id: 'good', created_at: 2 }), { ...memory({ id: 'bad', created_at: 1 }), ...fields }];
    const { captures, warnings } = await capturesBetween(answering(() => Response.json(rows)), 0, 9);
    expect(captures.map((c) => c.id)).toEqual(['good']);
    expect(warnings).toEqual([{ memory_id, warning: 'Unreadable capture' }]);
  });

  it('refuses an answer that is not a list', async () => {
    await expect(capturesBetween(answering(() => Response.json({})), 0, 9)).rejects.toThrow();
  });
});
