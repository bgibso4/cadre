import { describe, expect, it } from 'vitest';
import { ClassifierError, findTodos } from '../../src/clients/classifier';
import { fakeAi } from '../classifier';
import { found } from '../todos';

const MADE_AT = '2027-01-01T19:05'; // a Friday

const answering = (response: unknown) => fakeAi(() => response).ai;
const failing = (message: string) => fakeAi(() => { throw new Error(message); }).ai;

describe('findTodos', () => {
  it("returns the model's titles", async () => {
    expect(await findTodos(answering({ todos: [found('Call Mum'), found('Buy milk')] }), 'note', MADE_AT)).toEqual([found('Call Mum'), found('Buy milk')]);
  });

  it('reads an answer that arrives as text', async () => {
    expect(await findTodos(answering(JSON.stringify({ todos: [found('Call Mum')] })), 'note', MADE_AT)).toEqual([found('Call Mum')]);
  });

  it('keeps one of a repeated to-do, and both when the times differ', async () => {
    const at = (time: string) => found('Take a pill', { when: 'today', date: 'Friday January 1', time });
    expect(await findTodos(answering({ todos: [at('09:00'), at('17:00'), at('09:00')] }), 'note', MADE_AT))
      .toEqual([at('09:00'), at('17:00')]);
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
      properties: { todos: { type: 'array', maxItems: 10, items: {
        type: 'object',
        required: ['title', 'when', 'date', 'time'],
        properties: { title: { type: 'string', minLength: 1, maxLength: 200 } },
      } } },
    });
    // 10 full to-dos are about 1,200 tokens. The model's default limit is 256.
    expect(input.max_tokens).toBeGreaterThanOrEqual(1_500);
  });

  it('tells the model when the note was made, and the dates after it', async () => {
    const { ai, calls } = fakeAi(() => ({ todos: [] }));
    await findTodos(ai, 'note', MADE_AT);
    const instructions = calls[0]!.input.messages[0].content;
    expect(instructions).toContain('Friday January 1 at 19:05');
    expect(instructions).toContain('Saturday January 2 (tomorrow)');
  });

  it('cuts a note too long for the model', async () => {
    const { ai, calls } = fakeAi(() => ({ todos: [] }));
    await findTodos(ai, 'x'.repeat(100_000), MADE_AT);
    expect(calls[0]!.input.messages.at(-1).content).toHaveLength(20_000);
  });

  it.each([
    ['not JSON', 'Sure! Here are your to-dos'],
    ['no list', {}],
    ['a title that is not text', { todos: [1] }],
    ['an empty title', { todos: [found('')] }],
    ['a title over 200 characters', { todos: [found('x'.repeat(201))] }],
    ['over 10 titles', { todos: Array.from({ length: 11 }, (_, i) => found(`To-do ${i}`)) }],
    ['nothing', undefined],
  ])('returns null for an unusable answer: %s', async (_, response) => {
    expect(await findTodos(answering(response), 'note', MADE_AT)).toBeNull();
  });

  it('returns null when the model could not answer in JSON', async () => {
    expect(await findTodos(failing("5024: JSON Mode couldn't be met"), 'note', MADE_AT)).toBeNull();
  });

  it("throws when the call fails, with Cloudflare's error code and not its message", async () => {
    const error = await findTodos(failing('3040: Capacity exceeded for private note text'), 'note', MADE_AT).catch((e) => e);
    expect(error).toBeInstanceOf(ClassifierError);
    expect(error.message).toContain('3040');
    expect(error.message).not.toContain('private');
  });
});
