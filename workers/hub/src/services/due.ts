import type { FoundTodo } from '../clients/classifier';
import { anHourAfter, findDay, readClock } from '../dates';
import type { NewTodo } from './todos';

/** When to remind of something due on a day without a time. */
const DEFAULT_TIME = '09:00';
/** When to remind of something due today, if its time had passed when the note was made. */
const LATER_TODAY = '19:00';

/** Settles when a to-do is due. What can't be read as a date or time goes back in the title, in the speaker's words. */
export function withDue({ title, when, date, time }: FoundTodo, madeAt: string): NewTodo {
  if (!when) return { title, due: null };
  const saysWhen = title.toLowerCase().includes(when.toLowerCase());
  const titleWithWhen = saysWhen ? title : `${title} (${when})`;

  const today = madeAt.slice(0, 10);
  const day = findDay(date, today);
  if (!day) return { title: titleWithWhen, due: null };

  const clock = readClock(time);
  const due = `${day}T${clock ?? DEFAULT_TIME}`;
  return {
    title: time && !clock ? titleWithWhen : title,
    due: due > madeAt ? due : latest(`${today}T${LATER_TODAY}`, anHourAfter(madeAt)),
  };
}

const latest = (a: string, b: string) => (a > b ? a : b);
