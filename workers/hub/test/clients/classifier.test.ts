import { describe, expect, it, vi } from 'vitest';
import { ClassifierError, findTodos } from '../../src/clients/classifier';
import { fakeAi } from '../classifier';
import { found } from '../todos';

const MADE_AT = '2027-01-01T19:05'; // a Friday

const answering = (response: unknown) => fakeAi(() => response).ai;
const failing = (message: string) => fakeAi(() => { throw new Error(message); }).ai;

describe('findTodos', () => {
  it("returns the model's titles", async () => {
    expect(await findTodos(answering({ todos: [found('Call Mum'), found('Buy milk')] }), 'note', MADE_AT)).toEqual({ todos: [found('Call Mum'), found('Buy milk')], warnings: [] });
  });

  it('reads an answer that arrives as text', async () => {
    expect(await findTodos(answering(JSON.stringify({ todos: [found('Call Mum')] })), 'note', MADE_AT)).toEqual({ todos: [found('Call Mum')], warnings: [] });
  });

  it.each([
    ['an empty title', found('')],
    ['a blank title', found('  ')],
    ['a title that is not text', 1],
  ])('leaves out an entry with %s, keeps the rest, and says so', async (_, bad) => {
    expect(await findTodos(answering({ todos: [found('Call Mum'), bad, found('Buy milk')] }), 'note', MADE_AT)).toEqual({
      todos: [found('Call Mum'), found('Buy milk')], warnings: ['Unusable entries left out: 1'],
    });
  });

  it.each([
    ['a null date and time', { title: 'Call Mum', when: '', date: null, time: null }, {}],
    ['no date or time', { title: 'Call Mum', when: 'soon' }, { when: 'soon' }],
    ['long ones', found('Call Mum', { when: 'w'.repeat(101), date: 'd'.repeat(31), time: 't'.repeat(21) }),
      { when: 'w'.repeat(101), date: 'd'.repeat(31), time: 't'.repeat(21) }],
  ])('keeps a to-do with %s', async (_, entry, fields) => {
    expect(await findTodos(answering({ todos: [entry] }), 'note', MADE_AT)).toEqual({ todos: [found('Call Mum', fields)], warnings: [] });
  });

  it('keeps a title longer than it asked for', async () => {
    expect((await findTodos(answering({ todos: [found('x'.repeat(201))] }), 'note', MADE_AT)).todos).toHaveLength(1);
  });

  it('gives up on a call that hangs', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const hanging = { run: () => new Promise(() => {}) } as unknown as Ai;
      const error = findTodos(hanging, 'note', MADE_AT).catch((e) => e);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(await Promise.race([error, Promise.resolve().then(() => 'still waiting')])).toBeInstanceOf(ClassifierError);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([30, 31])('keeps the first 30 of %i to-dos, and says some may be missing', async (count) => {
    const all = Array.from({ length: count }, (_, i) => found(`To-do ${i}`));
    expect(await findTodos(answering({ todos: all }), 'note', MADE_AT)).toEqual({
      todos: all.slice(0, 30), warnings: ['Reached the limit of 30 to-dos, so some may be missing'],
    });
  });

  it('asks for the answer it will accept, with room for the longest one', async () => {
    const { ai, calls } = fakeAi(() => ({ todos: [] }));
    await findTodos(ai, 'I need to call Mum', MADE_AT);

    const { model, input } = calls[0]!;
    expect(model).toBe('@cf/meta/llama-3.3-70b-instruct-fp8-fast');
    expect(input.messages.at(-1)).toEqual({ role: 'user', content: 'I need to call Mum' });
    expect(input.response_format.type).toBe('json_schema');
    expect(input.response_format.json_schema).toMatchObject({
      type: 'object',
      required: ['todos'],
      properties: { todos: { type: 'array', maxItems: 30, items: {
        type: 'object',
        required: ['title', 'when', 'date', 'time'],
        properties: { title: { type: 'string', minLength: 1, maxLength: 200 } },
      } } },
    });
    // 30 full to-dos are about 3,600 tokens. The model's default limit is 256.
    expect(input.max_tokens).toBeGreaterThanOrEqual(3_600);
  });

  it('tells the model when the note was made, and the dates after it', async () => {
    const { ai, calls } = fakeAi(() => ({ todos: [] }));
    await findTodos(ai, 'note', MADE_AT);
    const instructions = calls[0]!.input.messages[0].content;
    expect(instructions).toContain('Friday January 1 at 19:05');
    expect(instructions).toContain('Saturday January 2 (tomorrow)');
  });

  it('cuts a note too long for the model, and says so', async () => {
    const { ai, calls } = fakeAi(() => ({ todos: [] }));
    const { warnings } = await findTodos(ai, 'x'.repeat(100_000), MADE_AT);
    expect(warnings).toEqual(['Only read the first 20000 characters']);
    expect(calls[0]!.input.messages.at(-1).content).toHaveLength(20_000);
  });

  it.each([
    ['not JSON', 'Sure! Here are your to-dos'],
    ['no list', {}],
    ['nothing', undefined],
  ])('finds nothing in an unusable answer, and says so: %s', async (_, response) => {
    expect(await findTodos(answering(response), 'note', MADE_AT)).toEqual({ todos: [], warnings: ['Unusable answer'] });
  });

  it('finds nothing when the model could not answer in JSON', async () => {
    expect(await findTodos(failing("5024: JSON Mode couldn't be met"), 'note', MADE_AT)).toEqual({ todos: [], warnings: ['Unusable answer'] });
  });

  it("throws when the call fails, with Cloudflare's error code and not its message", async () => {
    const error = await findTodos(failing('3040: Capacity exceeded for private note text'), 'note', MADE_AT).catch((e) => e);
    expect(error).toBeInstanceOf(ClassifierError);
    expect(error.message).toContain('3040');
    expect(error.message).not.toContain('private');
  });
});
