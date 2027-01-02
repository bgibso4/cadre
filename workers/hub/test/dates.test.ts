import { expect, it } from 'vitest';
import { daysFrom, findDay, localTime } from '../src/dates';

it.each([
  ['2027-01-02T00:30:00Z', '2027-01-01T19:30'],
  ['2027-07-02T04:00:00Z', '2027-07-02T00:00'], // summer time, and midnight is 00:00, not 24:00
])('gives the local time of %s', (utc, local) => {
  expect(localTime(Date.parse(utc), 'America/New_York')).toBe(local);
});

it('counts days across a year and a clock change', () => {
  expect(daysFrom('2026-12-31', 2)).toEqual([
    { date: '2026-12-31', name: 'Thursday December 31' },
    { date: '2027-01-01', name: 'Friday January 1' },
  ]);
  expect(daysFrom('2027-03-13', 3).at(-1)).toEqual({ date: '2027-03-15', name: 'Monday March 15' });
});

it.each([
  ['Wednesday January 6', '2027-01-06'],
  ['Wednesday February 3', '2027-02-03'],
  ['Wednesday January 5', '2028-01-05'], // January 5 2027 has passed, and was a Tuesday
  ['Thursday February 3', null],
  ['Monday February 30', null],
  ['February 3', null],
  ['', null],
])('from January 6 2027, findDay(%j) is %j', (name, expected) => expect(findDay(name, '2027-01-06')).toBe(expected));
