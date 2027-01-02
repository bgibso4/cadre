// Days are `YYYY-MM-DD`. Local times are `YYYY-MM-DDTHH:MM`, with no zone: they mean that time wherever the phone is.

const DAY_MS = 24 * 60 * 60_000;

/** What a clock in `timeZone` shows at a moment. */
export function localTime(ms: number, timeZone: string): string {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  });
  const { year, month, day, hour, minute } = Object.fromEntries(format.formatToParts(ms).map((p) => [p.type, p.value]));
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

/** `count` days in a row, starting with `day`, each with a name such as "Sunday January 10". */
export function daysFrom(day: string, count: number): { date: string; name: string }[] {
  const format = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
  return Array.from({ length: count }, (_, i) => {
    const ms = Date.parse(`${day}T00:00:00Z`) + i * DAY_MS;
    return { date: new Date(ms).toISOString().slice(0, 10), name: format.format(ms).replace(',', '') };
  });
}

/** The day with this name in the year after `from`, or null if there is none, as when the weekday is wrong. */
export function findDay(name: string, from: string): string | null {
  return daysFrom(from, 366).find((day) => day.name === name)?.date ?? null;
}
