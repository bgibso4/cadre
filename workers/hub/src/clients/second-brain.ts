// The gateway to the second brain: the only file that knows its API. It is reached over a service binding.
import type { Env } from '../env';
import { LoggableError } from '../errors';
import { integer, listOf, object, text } from '../gateways/schema';

export type Capture = { id: string; content: string; createdAt: number };

/** The second brain refused a request or can't be read. Never quotes what it answered. */
export class SecondBrainError extends LoggableError {
  override name = 'SecondBrainError';
}

/** The most `GET /list` returns at once. */
const PAGE_SIZE = 100;
/**
 * What it collects by itself, which is not a capture: its own digests and coding-session transcripts, which repeat
 * notes, and copies of mail, calendars and files. The names are in its src/constants.ts.
 */
const AUTOMATIC_SOURCES = new Set([
  'system',
  'claude-code', 'codex-session', 'cursor-session', 'devin-session', 'opencode-session',
  'calendar-google', 'calendar-outlook', 'calendar-icloud', 'email-gmail', 'email-icloud',
  'notion', 'git-hook', 'obsidian',
]);

const pageSchema = listOf(object({ id: text(), content: text(), source: text(), created_at: integer() }));

/** Every capture made from `afterMs` to `beforeMs`, both included, oldest first. */
export async function capturesBetween(env: Env, afterMs: number, beforeMs: number): Promise<Capture[]> {
  const found = new Map<string, Capture & { source: string }>();
  let before = beforeMs;
  for (;;) {
    const page = await fetchPage(env, afterMs, before);
    const known = found.size;
    for (const { created_at: createdAt, ...row } of page) {
      found.set(row.id, { ...row, createdAt });
      before = Math.min(before, createdAt);
    }
    if (page.length < PAGE_SIZE) break;
    // The next page starts on this one's last millisecond, which another capture may share.
    if (found.size === known) throw new SecondBrainError(`Over ${PAGE_SIZE} captures share one millisecond`);
  }
  return [...found.values()]
    .filter(({ source }) => !AUTOMATIC_SOURCES.has(source))
    .map(({ id, content, createdAt }) => ({ id, content, createdAt }))
    .sort((a, b) => a.createdAt - b.createdAt);
}

/** Newest first. */
async function fetchPage(env: Env, after: number, before: number) {
  const response = await env.SECOND_BRAIN.fetch(
    `https://second-brain/list?n=${PAGE_SIZE}&after=${after}&before=${before}`,
    { headers: { Authorization: `Bearer ${env.SECOND_BRAIN_TOKEN}` } },
  );
  if (!response.ok) throw new SecondBrainError(`Second brain answered ${response.status}`);
  return pageSchema.parse(await response.json());
}
