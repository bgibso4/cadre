import type { Env } from '../env';
import type { Reply } from '../gateways/http';
import { withinLimit } from '../gateways/rate-limit';

/** Lets in the Sync to-dos Shortcut, by its token. Without a configured token, nobody gets in. */
export async function checkSyncToken(request: Request, env: Env): Promise<{ client: string } | Reply> {
  const given = request.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (given && env.SYNC_TOKEN && (await sameSecret(given, env.SYNC_TOKEN))) return { client: 'sync-shortcut' };

  // Only failures count, so a long sync never locks the Shortcut out.
  const address = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  return (await withinLimit(env.FAILED_SIGN_INS, address))
    ? { status: 401, body: { error: 'Unauthorized' } }
    : { status: 429, body: { error: 'Too many attempts' } };
}

/** Compares digests, which have equal lengths, so timing reveals nothing about the secret. */
async function sameSecret(a: string, b: string): Promise<boolean> {
  const digest = (value: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return crypto.subtle.timingSafeEqual(await digest(a), await digest(b));
}
