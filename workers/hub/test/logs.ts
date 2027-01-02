import { vi } from 'vitest';

/** Everything written to any console method, one entry per call. */
export function captureLogs(): { level: string; line: string }[] {
  const logs: { level: string; line: string }[] = [];
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, level).mockImplementation((...args) => {
      logs.push({ level, line: args.map(String).join(' ') });
    });
  }
  return logs;
}
