import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../../src/db';
import { addFromCapture, hasTodosFrom, list, markSynced } from '../../src/services/todos';
import { auditRows, emptyDatabase, setStatus } from '../database';
import { undated } from '../todos';

const db = openDb(env.DB);
const capture = { memoryId: 'm1', createdAt: 1_000 };

beforeEach(emptyDatabase);

describe('addFromCapture', () => {
  it('stores one new to-do per title, each with an audit row', async () => {
    const before = Date.now();
    expect(await addFromCapture(db, 'pickup', capture, undated('Call Mum', 'Buy milk'))).toBe(2);

    const blank = { memoryId: 'm1', status: 'new', reminderList: null, reminderId: null, syncedAt: null, createdAt: 1_000, due: null };
    expect(await list(db, {})).toEqual([
      { id: 'm1.0', title: 'Call Mum', ...blank },
      { id: 'm1.1', title: 'Buy milk', ...blank },
    ]);
    const audit = await auditRows();
    expect(audit).toEqual([
      { client: 'pickup', action: 'create', entity: 'todo', entity_id: 'm1.0', at: expect.any(Number) },
      { client: 'pickup', action: 'create', entity: 'todo', entity_id: 'm1.1', at: expect.any(Number) },
    ]);
    expect(audit[0]!.at).toBeGreaterThanOrEqual(before);
  });

  it('adds nothing the second time', async () => {
    await addFromCapture(db, 'pickup', capture, undated('Call Mum', 'Buy milk'));
    expect(await addFromCapture(db, 'pickup', capture, undated('Call Mum', 'Buy milk'))).toBe(0);
    expect(await list(db, {})).toHaveLength(2);
    expect(await auditRows()).toHaveLength(2);
  });

  it('keeps the first of a repeated to-do, whatever its capitals, and both when the times differ', async () => {
    const at = (title: string, due: string | null) => ({ title, due });
    await addFromCapture(db, 'pickup', capture, [
      at('Take a pill', '2027-01-02T09:00'), at('take a Pill', '2027-01-02T09:00'), at('Take a pill', '2027-01-02T17:00'),
    ]);
    expect((await list(db, {})).map(({ id, title, due }) => ({ id, title, due }))).toEqual([
      { id: 'm1.0', title: 'Take a pill', due: '2027-01-02T09:00' },
      { id: 'm1.1', title: 'Take a pill', due: '2027-01-02T17:00' },
    ]);
  });

  it('adds nothing when another run has just stored fewer to-dos for the same capture', async () => {
    await addFromCapture(db, 'pickup', capture, undated('Call Mum'));
    expect(await addFromCapture(db, 'pickup', capture, undated('Ring Mum', 'Buy milk'))).toBe(0);
    expect((await list(db, {})).map((t) => t.title)).toEqual(['Call Mum']);
    expect(await auditRows()).toHaveLength(1);
  });

  it('stores all of the to-dos or none', async () => {
    await env.DB.prepare(
      "INSERT INTO todos (id, memory_id, title, status, created_at) VALUES ('m1.1', 'm1', 'Buy milk', 'new', 1000)",
    ).run();
    expect(await addFromCapture(db, 'pickup', capture, undated('Call Mum', 'Buy bread'))).toBe(0);
    expect((await list(db, {})).map((t) => t.id)).toEqual(['m1.1']);
    expect(await auditRows()).toEqual([]);
  });

  it('stores when a to-do is due', async () => {
    await addFromCapture(db, 'pickup', capture, [{ title: 'Call Mum', due: '2027-01-02T09:00' }]);
    expect((await list(db, {}))[0]!.due).toBe('2027-01-02T09:00');
  });

  it('adds nothing for a capture without to-dos', async () => {
    expect(await addFromCapture(db, 'pickup', capture, [])).toBe(0);
  });
});

it('hasTodosFrom tells whether a capture already has to-dos', async () => {
  expect(await hasTodosFrom(db, 'm1')).toBe(false);
  await addFromCapture(db, 'pickup', capture, undated('Call Mum'));
  expect(await hasTodosFrom(db, 'm1')).toBe(true);
  expect(await hasTodosFrom(db, 'm')).toBe(false);
});

describe('list', () => {
  it('returns the oldest first, filtered by status', async () => {
    await addFromCapture(db, 'pickup', { memoryId: 'late', createdAt: 3_000 }, undated('Late'));
    await addFromCapture(db, 'pickup', { memoryId: 'early', createdAt: 1_000 }, undated('Early'));
    await addFromCapture(db, 'pickup', { memoryId: 'gone', createdAt: 2_000 }, undated('Gone'));
    await setStatus('gone.0', 'dismissed');

    expect((await list(db, { status: 'new' })).map((t) => t.id)).toEqual(['early.0', 'late.0']);
    expect((await list(db, {})).map((t) => t.id)).toEqual(['early.0', 'gone.0', 'late.0']);
  });

  it('returns 50 by default and never more than 100', async () => {
    await addFromCapture(db, 'pickup', capture, undated(...Array.from({ length: 101 }, (_, i) => `To-do ${i}`)));
    expect(await list(db, {})).toHaveLength(50);
    expect(await list(db, { limit: 2 })).toHaveLength(2);
    expect(await list(db, { limit: 500 })).toHaveLength(100);
  });

  it('refuses a row whose status the hub does not know', async () => {
    await addFromCapture(db, 'pickup', capture, undated('Call Mum'));
    await setStatus('m1.0', 'bogus');
    await expect(list(db, {})).rejects.toThrow();
  });
});

describe('markSynced', () => {
  beforeEach(async () => {
    await addFromCapture(db, 'pickup', capture, undated('Call Mum'));
  });

  it('marks a new to-do with its reminder and adds one audit row', async () => {
    const before = Date.now();
    const todo = await markSynced(db, 'sync-shortcut', 'm1.0', { list: 'Inbox', id: 'r1' });

    expect(todo).toMatchObject({ id: 'm1.0', status: 'synced', reminderList: 'Inbox', reminderId: 'r1' });
    expect(todo!.syncedAt).toBeGreaterThanOrEqual(before);
    expect(await list(db, {})).toEqual([todo]);
    expect((await auditRows()).slice(1)).toEqual([
      { client: 'sync-shortcut', action: 'sync', entity: 'todo', entity_id: 'm1.0', at: todo!.syncedAt },
    ]);
  });

  it('changes nothing when repeated', async () => {
    const first = await markSynced(db, 'sync-shortcut', 'm1.0', { list: 'Inbox' });
    expect(await markSynced(db, 'sync-shortcut', 'm1.0', { list: 'Other', id: 'r2' })).toEqual(first);
    expect(await auditRows()).toHaveLength(2);
  });

  it.each(['done', 'dismissed'])('leaves a %s to-do as it is', async (status) => {
    await setStatus('m1.0', status);
    expect(await markSynced(db, 'sync-shortcut', 'm1.0', { list: 'Inbox' })).toMatchObject({
      status, reminderList: null, syncedAt: null,
    });
    expect(await auditRows()).toHaveLength(1);
  });

  it('returns null for an unknown id', async () => {
    expect(await markSynced(db, 'sync-shortcut', 'nope.0', {})).toBeNull();
    expect(await auditRows()).toHaveLength(1);
  });
});
