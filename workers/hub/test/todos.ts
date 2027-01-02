import type { FoundTodo } from '../src/clients/classifier';

/** To-dos as the service stores them, without a date. */
export const undated = (...titles: string[]) => titles.map((title) => ({ title, due: null }));

/** A to-do as the model answers it, without a date unless `fields` gives one. */
export const found = (title: string, fields: Partial<FoundTodo> = {}): FoundTodo =>
  ({ title, when: '', date: '', time: '', ...fields });
