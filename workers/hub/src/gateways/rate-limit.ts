// The gateway to Cloudflare's rate limiter. The limit itself is set in wrangler.jsonc.

/** Counts one attempt by `key`, and says whether it is still within the limit. */
export async function withinLimit(limiter: RateLimit, key: string): Promise<boolean> {
  return (await limiter.limit({ key })).success;
}
