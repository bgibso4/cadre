import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb } from '../../src/db';
import { lastSuccess, runPickup } from '../../src/jobs/pickup';
import { list } from '../../src/services/todos';
import { fakeAi } from '../classifier';
import { auditRows, emptyDatabase } from '../database';
import { captureLogs } from '../logs';
import { fakeSecondBrain, memory, type Memory } from '../second-brain';
import { found } from '../todos';

const MINUTE = 60_000;
const START = 1_000 * MINUTE;

/** Every "todo:" line of a note is a to-do. */
const todoLines = (content: string) => ({
  todos: content.split('\n').filter((line) => line.startsWith('todo:')).map((line) => found(line.slice(5))),
});

/** The pickup over these notes, `minutes` after the first run. */
const pickUp = (memories: Memory[], { minutes = 15, answer = todoLines as (content: string) => unknown } = {}) => {
  const { ai, calls } = fakeAi(answer);
  const run = runPickup(
    { ...env, AI: ai, SECOND_BRAIN: fakeSecondBrain(memories).fetcher, SECOND_BRAIN_TOKEN: 't' },
    START + minutes * MINUTE,
  );
  return Object.assign(run, { read: () => calls.map(({ input }) => input.messages.at(-1).content as string) });
};
const ids = async () => (await list(openDb(env.DB), {})).map((todo) => todo.id);

const note = (id: string, minutes: number, content = `todo:${id}`) =>
  memory({ id, content, created_at: START + Math.round(minutes * MINUTE) });

beforeEach(async () => {
  await emptyDatabase();
  for (const { name } of (await env.STATE.list()).keys) await env.STATE.delete(name);
});
afterEach(() => vi.restoreAllMocks());

describe('the first run', () => {
  it('adds nothing, and leaves older captures alone for good', async () => {
    const old = [note('old', -10)];
    expect(await pickUp(old, { minutes: 0 })).toEqual({ read: 0, added: 0 });
    expect(await pickUp(old)).toEqual({ read: 0, added: 0 });
    expect(await ids()).toEqual([]);
  });
});

describe('later runs', () => {
  beforeEach(async () => {
    await pickUp([], { minutes: 0 });
  });

  it('adds each to-do of a capture, and none for a plain note', async () => {
    const notes = [note('a', 1, 'todo:Call Mum\ntodo:Buy milk'), note('b', 2, 'The sky was pink')];
    expect(await pickUp(notes)).toEqual({ read: 2, added: 2 });

    const todos = await list(openDb(env.DB), {});
    expect(todos.map(({ id, title, createdAt }) => ({ id, title, createdAt }))).toEqual([
      { id: 'a.0', title: 'Call Mum', createdAt: START + MINUTE },
      { id: 'a.1', title: 'Buy milk', createdAt: START + MINUTE },
    ]);
    expect((await auditRows()).map((row) => row.client)).toEqual(['pickup', 'pickup']);
  });

  it('works a date out from when the note was made, in the time zone of the hub', async () => {
    const made = Date.parse('2027-01-02T02:00:00Z'); // still Friday evening, January 1, in New York
    await env.STATE.put('pickup:cursor', String(made - 1));
    const { ai, calls } = fakeAi(() => ({ todos: [found('Return the trousers', { when: 'tomorrow', date: 'Saturday January 2' })] }));
    const brain = fakeSecondBrain([memory({ id: 'a', created_at: made })]);

    await runPickup({ ...env, TIME_ZONE: 'America/New_York', AI: ai, SECOND_BRAIN: brain.fetcher }, made + 3 * 24 * 60 * MINUTE);

    expect(calls[0]!.input.messages[0].content).toContain('Friday January 1 at 21:00');
    expect(await list(openDb(env.DB), {})).toMatchObject([{ title: 'Return the trousers', due: '2027-01-02T09:00' }]);
  });

  it('does not read a capture again', async () => {
    const notes = [note('a', 1), note('b', 2, 'The sky was pink')];
    await pickUp(notes);
    expect(await pickUp(notes, { minutes: 30 })).toEqual({ read: 0, added: 0 });
  });

  it('leaves a capture made 30 seconds ago for the next run', async () => {
    const notes = [note('a', 14.5)];
    expect(await pickUp(notes)).toEqual({ read: 0, added: 0 });
    expect(await pickUp(notes, { minutes: 30 })).toEqual({ read: 1, added: 1 });
  });

  const failOn = (bad: string) => (content: string) => {
    if (content === `todo:${bad}`) throw new Error('3040: out of capacity');
    return todoLines(content);
  };
  const DAY = 24 * 60;

  it('picks up the captures around a failed one, and tries that one again', async () => {
    const logs = captureLogs();
    const notes = [note('a', 1), note('b', 2), note('c', 3)];
    await expect(pickUp(notes, { answer: failOn('b') })).rejects.toThrow('1 of 3');
    expect(await ids()).toEqual(['a.0', 'c.0']);
    expect(JSON.parse(logs[0]!.line)).toMatchObject({
      job: 'pickup', memory_id: 'b', error: { name: 'ClassifierError', message: expect.stringContaining('3040') },
    });

    const next = pickUp(notes, { minutes: 30 });
    expect(await next).toEqual({ read: 1, added: 1 });
    expect(next.read()).toEqual(['todo:b']);
    expect(await ids()).toEqual(['a.0', 'b.0', 'c.0']);
  });

  it('does not skip a failed capture that shares its millisecond with another', async () => {
    captureLogs();
    const notes = [note('a', 1), note('b', 1), note('c', 1)];
    await expect(pickUp(notes, { answer: failOn('b') })).rejects.toThrow();
    await pickUp(notes, { minutes: 30 });
    expect(await ids()).toEqual(['a.0', 'b.0', 'c.0']);
  });

  it('reads only the failed capture again, and not the plain notes after it', async () => {
    captureLogs();
    const notes = [note('a', 1), note('b', 2, 'The sky was pink')];
    await expect(pickUp(notes, { answer: failOn('a') })).rejects.toThrow('1 of 2');

    const next = pickUp([...notes, note('c', 16)], { minutes: 30 });
    await next;
    expect(next.read()).toEqual(['todo:a', 'todo:c']);
    expect(await pickUp(notes, { minutes: 45 })).toEqual({ read: 0, added: 0 });
  });

  it('gives up on a capture that has failed for a day while others succeed, and says which', async () => {
    const logs = captureLogs();
    const notes = [note('a', 1), note('b', 2), note('c', DAY + 20)];
    const gaveUp = () => logs.map(({ line }) => JSON.parse(line)).filter((entry) => entry.warning);
    await expect(pickUp(notes, { answer: failOn('a') })).rejects.toThrow();
    expect(gaveUp()).toEqual([]);

    await expect(pickUp(notes, { minutes: DAY + 30, answer: failOn('a') })).rejects.toThrow();
    expect(gaveUp()).toEqual([{ job: 'pickup', memory_id: 'a', warning: 'Gave up on this capture' }]);
    expect(await pickUp(notes, { minutes: DAY + 45 })).toEqual({ read: 0, added: 0 });
  });

  it('tries an old capture for a full day when it first fails after a long outage', async () => {
    captureLogs();
    const notes = [note('a', 1), note('b', 2)];
    await expect(pickUp(notes, { minutes: 3 * DAY, answer: failOn('a') })).rejects.toThrow('1 of 2');
    expect(await pickUp(notes, { minutes: 3 * DAY + 15 })).toEqual({ read: 1, added: 1 });
    expect(await ids()).toEqual(['a.0', 'b.0']);
  });

  it('forgets a failed capture that has since been deleted', async () => {
    captureLogs();
    await expect(pickUp([note('a', 1), note('b', 2)], { answer: failOn('a') })).rejects.toThrow();
    expect(await pickUp([note('b', 2)], { minutes: 30 })).toEqual({ read: 0, added: 0 });
  });

  it('gives up on nothing while everything fails, however long that lasts', async () => {
    captureLogs();
    const notes = [note('a', 1), note('b', 2)];
    const down = () => { throw new Error('3040: out of capacity'); };
    await expect(pickUp(notes, { minutes: 3 * DAY, answer: down })).rejects.toThrow('2 of 2');
    expect(await pickUp(notes, { minutes: 3 * DAY + 15 })).toEqual({ read: 2, added: 2 });
  });

  it('spreads a long backlog over several runs, skipping none', async () => {
    const notes = Array.from({ length: 250 }, (_, i) => note(`n${i}`, 1 + Math.floor(i / 3) / 100, 'plain'));
    const first = await pickUp(notes);
    expect(first.read).toBe(200);
    const second = pickUp(notes, { minutes: 30 });
    // The 199th to 201st share a millisecond, so the two already read are read again.
    expect((await second).read).toBe(52);
    expect(await pickUp(notes, { minutes: 45 })).toEqual({ read: 0, added: 0 });
  });

  it('adds nothing to a capture read twice, even when the model now answers differently', async () => {
    const notes = [note('a', 1)];
    await pickUp(notes);
    await env.STATE.put('pickup:cursor', String(START)); // as if the last run died before saving its progress

    const again = pickUp(notes, { answer: () => ({ todos: [found('Something else'), found('And more')] }) });
    expect(await again).toEqual({ read: 1, added: 0 });
    expect(again.read()).toEqual([]);
    expect(await ids()).toEqual(['a.0']);
  });

  it('passes over an unusable answer, logging the id and not the note', async () => {
    const logs = captureLogs();
    const notes = [note('a', 1, 'private note text'), note('b', 2)];
    const answer = (content: string) => (content.startsWith('private') ? 'private nonsense' : todoLines(content));

    expect(await pickUp(notes, { answer })).toEqual({ read: 2, added: 1 });
    expect(logs).toHaveLength(1);
    expect(JSON.parse(logs[0]!.line)).toMatchObject({ job: 'pickup', memory_id: 'a' });
    expect(logs[0]!.line).not.toContain('private');
  });

  it('logs what may have been missed, by id', async () => {
    const logs = captureLogs();
    const broken = { ...note('broken', 1), content: 7 as unknown as string };
    expect(await pickUp([broken, note('a', 2)], { answer: () => ({ todos: [found('a'), found('')] }) })).toEqual({ read: 1, added: 1 });
    expect(logs.map(({ line }) => JSON.parse(line))).toEqual([
      { job: 'pickup', memory_id: 'broken', warning: 'Unreadable capture' },
      { job: 'pickup', memory_id: 'a', warning: 'Unusable entries left out: 1' },
    ]);
  });
});

it('remembers when it last succeeded', async () => {
  captureLogs();
  expect(await lastSuccess(env)).toBeNull();
  await pickUp([], { minutes: 0 });
  expect(await lastSuccess(env)).toBe(START);
  await expect(pickUp([note('a', 1)], { answer: () => { throw new Error('3040: busy'); } })).rejects.toThrow();
  expect(await lastSuccess(env)).toBe(START);
});
