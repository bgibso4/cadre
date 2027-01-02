import { expect, it } from 'vitest';
import { withDue } from '../../src/services/due';
import { found } from '../todos';

const MADE_AT = '2027-01-01T19:05';
const dated = (fields: object) => withDue(found('Call Mum', fields), MADE_AT);

it('keeps a to-do without a date as it is', () => {
  expect(dated({})).toEqual({ title: 'Call Mum', due: null });
});

it('uses 9 am when the speaker gave a day but no time', () => {
  expect(dated({ when: 'tomorrow', date: 'Saturday January 2' })).toEqual({ title: 'Call Mum', due: '2027-01-02T09:00' });
});

it('uses the time the speaker gave', () => {
  expect(dated({ when: 'tomorrow at 3', date: 'Saturday January 2', time: '15:00' })).toEqual({ title: 'Call Mum', due: '2027-01-02T15:00' });
});

it('accepts the day of the note', () => {
  expect(dated({ when: 'tonight', date: 'Friday January 1', time: '21:00' }).due).toBe('2027-01-01T21:00');
});

it.each([
  ['there is none', ''],
  ['it does not exist', 'Tuesday February 30'],
  ['it is before the note', 'Thursday December 31'],
  ['its weekday is wrong, so the model misread the calendar', 'Sunday January 9'],
  ['it has no weekday to check', 'January 9'],
])('puts the words back in the title when the date is unusable: %s', (_, date) => {
  expect(dated({ when: 'some time next month', date })).toEqual({ title: 'Call Mum (some time next month)', due: null });
});

it('does not repeat words that are still in the title', () => {
  expect(withDue(found('Call Mum every Monday', { when: 'every monday' }), MADE_AT).title).toBe('Call Mum every Monday');
});

it('ignores a date the speaker never mentioned', () => {
  expect(dated({ date: 'Friday January 1', time: '10:00' })).toEqual({ title: 'Call Mum', due: null });
});

it('falls back to 9 am for a time that does not exist', () => {
  expect(dated({ when: 'tomorrow', date: 'Saturday January 2', time: '25:00' }).due).toBe('2027-01-02T09:00');
});
