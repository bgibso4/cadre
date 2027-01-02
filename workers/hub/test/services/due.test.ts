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

it.each([
  ['7:30', '07:30'],
  ['3:00 PM', '15:00'],
  ['3 pm', '15:00'],
  ['12:30 a.m.', '00:30'],
  ['12pm', '12:00'],
])('reads the time %s, although the model was asked for HH:MM', (time, clock) => {
  expect(dated({ when: 'tomorrow', date: 'Saturday January 2', time })).toEqual({ title: 'Call Mum', due: `2027-01-02T${clock}` });
});

it.each(['25:00', '13 pm', '0 am', 'noonish'])('uses 9 am for the unreadable time %s, and keeps the words in the title', (time) => {
  expect(dated({ when: 'tomorrow around noon', date: 'Saturday January 2', time })).toEqual({
    title: 'Call Mum (tomorrow around noon)', due: '2027-01-02T09:00',
  });
});

it.each([
  ['before 9 am, for 9 am', '2027-01-01T08:00', '', '2027-01-01T09:00'],
  ['after 9 am, for 7 pm', '2027-01-01T10:15', '', '2027-01-01T19:00'],
  ['after 6 pm, for an hour later', '2027-01-01T19:05', '', '2027-01-01T20:05'],
  ['near midnight, for an hour later', '2027-01-01T23:30', '', '2027-01-02T00:30'],
  ['as "tonight" after 7 pm, for an hour later', '2027-01-01T20:00', '19:00', '2027-01-01T21:00'],
])('reminds of something due today, said %s', (_, madeAt, time, due) => {
  expect(withDue(found('Buy flowers', { when: 'today', date: 'Friday January 1', time }), madeAt).due).toBe(due);
});
