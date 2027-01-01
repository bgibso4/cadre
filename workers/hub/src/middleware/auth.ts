import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../app';

/** Lets in the Sync to-dos Shortcut, by its token. Without a configured token, nobody gets in. */
export const syncTokenAuth = createMiddleware<AppEnv>(async (c, next) => {
  const given = c.req.header('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!given || !c.env.SYNC_TOKEN || !(await sameSecret(given, c.env.SYNC_TOKEN))) {
    // Only failures count, so a long sync never locks the Shortcut out.
    const address = c.req.header('CF-Connecting-IP') ?? 'unknown';
    const { success } = await c.env.FAILED_SIGN_INS.limit({ key: address });
    return success ? c.json({ error: 'Unauthorized' }, 401) : c.json({ error: 'Too many attempts' }, 429);
  }

  c.set('client', 'sync-shortcut');
  await next();
});

/** Compares digests, which have equal lengths, so timing reveals nothing about the secret. */
async function sameSecret(a: string, b: string): Promise<boolean> {
  const digest = (text: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return crypto.subtle.timingSafeEqual(await digest(a), await digest(b));
}
