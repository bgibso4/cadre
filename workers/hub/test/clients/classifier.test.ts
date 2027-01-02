import { describe, expect, it } from 'vitest';
import { ClassifierError, findTodos } from '../../src/clients/classifier';
import { fakeAi } from '../classifier';

const answering = (response: unknown) => fakeAi(() => response).ai;
const failing = (message: string) => fakeAi(() => { throw new Error(message); }).ai;

describe('findTodos', () => {
  it("returns the model's titles", async () => {
    expect(await findTodos(answering({ todos: ['Call Mum', 'Buy milk'] }), 'note')).toEqual(['Call Mum', 'Buy milk']);
  });

  it('reads an answer that arrives as text', async () => {
    expect(await findTodos(answering('{"todos":["Call Mum"]}'), 'note')).toEqual(['Call Mum']);
  });

  it('keeps one of a repeated title', async () => {
    expect(await findTodos(answering({ todos: ['Call Mum', 'Call Mum'] }), 'note')).toEqual(['Call Mum']);
  });

  it('asks for the answer it will accept, with room for the longest one', async () => {
    const { ai, calls } = fakeAi(() => ({ todos: [] }));
    await findTodos(ai, 'I need to call Mum');

    const { model, input } = calls[0]!;
    expect(model).toBe('@cf/meta/llama-3.3-70b-instruct-fp8-fast');
    expect(input.messages.at(-1)).toEqual({ role: 'user', content: 'I need to call Mum' });
    expect(input.response_format.type).toBe('json_schema');
    expect(input.response_format.json_schema).toMatchObject({
      type: 'object',
      required: ['todos'],
      properties: { todos: { type: 'array', maxItems: 10, items: { type: 'string', minLength: 1, maxLength: 200 } } },
    });
    // 10 titles of 200 characters are about 500 tokens. The model's default limit is 256.
    expect(input.max_tokens).toBeGreaterThanOrEqual(1_000);
  });

  it('cuts a note too long for the model', async () => {
    const { ai, calls } = fakeAi(() => ({ todos: [] }));
    await findTodos(ai, 'x'.repeat(100_000));
    expect(calls[0]!.input.messages.at(-1).content).toHaveLength(20_000);
  });

  it.each([
    ['not JSON', 'Sure! Here are your to-dos'],
    ['no list', {}],
    ['a title that is not text', { todos: [1] }],
    ['an empty title', { todos: [''] }],
    ['a title over 200 characters', { todos: ['x'.repeat(201)] }],
    ['over 10 titles', { todos: Array.from({ length: 11 }, (_, i) => `To-do ${i}`) }],
    ['nothing', undefined],
  ])('returns null for an unusable answer: %s', async (_, response) => {
    expect(await findTodos(answering(response), 'note')).toBeNull();
  });

  it('returns null when the model could not answer in JSON', async () => {
    expect(await findTodos(failing("5024: JSON Mode couldn't be met"), 'note')).toBeNull();
  });

  it("throws when the call fails, with Cloudflare's error code and not its message", async () => {
    const error = await findTodos(failing('3040: Capacity exceeded for private note text'), 'note').catch((e) => e);
    expect(error).toBeInstanceOf(ClassifierError);
    expect(error.message).toContain('3040');
    expect(error.message).not.toContain('private');
  });
});
