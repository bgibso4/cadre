import type { FoundTodo } from '../clients/classifier';
import { findDay } from '../dates';
import type { NewTodo } from './todos';

/** When to remind of something due on a day without a time. */
const DEFAULT_TIME = '09:00';

/** Settles when a to-do is due. If its date can't be used, the speaker's own words go back in the title. */
export function withDue({ title, when, date, time }: FoundTodo, madeAt: string): NewTodo {
  if (!when) return { title, due: null };
  const day = findDay(date, madeAt.slice(0, 10));
  if (day) {
    return { title, due: `${day}T${/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : DEFAULT_TIME}` };
  }
  const saysWhen = title.toLowerCase().includes(when.toLowerCase());
  return { title: saysWhen ? title : `${title} (${when})`, due: null };
}
