// The gateway to the second brain: the only file that knows its API. It is reached over a service binding.
import type { Env } from '../env';
import { LoggableError } from '../errors';
import { integer, object, parseEach, text } from '../gateways/schema';

export type Capture = { id: string; content: string; createdAt: number };
/** Something that may have been missed. Safe to log: it never quotes a note. */
export type CaptureWarning = { memory_id?: string; warning: string };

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

const rowSchema = object({ id: text(), content: text(), source: text(), created_at: integer() });
const idSchema = object({ id: text() });

/** Every capture made from `afterMs` to `beforeMs`, both included, oldest first. */
export async function capturesBetween(
  env: Env,
  afterMs: number,
  beforeMs: number,
): Promise<{ captures: Capture[]; warnings: CaptureWarning[] }> {
  const found = new Map<string, Capture & { source: string }>();
  const warnings: CaptureWarning[] = [];
  let before = beforeMs;
  while (before >= afterMs) {
    const { good, bad } = await fetchPage(env, afterMs, before);
    for (const row of bad) warnings.push({ memory_id: idOf(row), warning: 'Unreadable capture' });
    const known = found.size;
    for (const { created_at: createdAt, ...row } of good) {
      found.set(row.id, { ...row, createdAt });
      before = Math.min(before, createdAt);
    }
    if (good.length + bad.length < PAGE_SIZE) break;
    if (good.length === 0) throw new SecondBrainError(`None of ${PAGE_SIZE} captures can be read`);
    // The next page starts on this one's last millisecond, which another capture may share. If that brings nothing
    // new, the millisecond fills a page by itself, and what is past the page can't be asked for.
    if (found.size === known) {
      warnings.push({ warning: `${PAGE_SIZE} or more captures share the millisecond ${before}, so some may be missing` });
      before -= 1;
    }
  }
  const captures = [...found.values()]
    .filter(({ source }) => !AUTOMATIC_SOURCES.has(source))
    .map(({ id, content, createdAt }) => ({ id, content, createdAt }))
    .sort((a, b) => a.createdAt - b.createdAt);
  return { captures, warnings };
}

/** Newest first. */
async function fetchPage(env: Env, after: number, before: number) {
  const response = await env.SECOND_BRAIN.fetch(
    `https://second-brain/list?n=${PAGE_SIZE}&after=${after}&before=${before}`,
    { headers: { Authorization: `Bearer ${env.SECOND_BRAIN_TOKEN}` } },
  );
  if (!response.ok) throw new SecondBrainError(`Second brain answered ${response.status}`);
  return parseEach(rowSchema, await response.json());
}

const idOf = (row: unknown): string => parseEach(idSchema, [row]).good[0]?.id ?? 'unknown';
