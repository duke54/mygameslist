export interface Env {
  DB: D1Database;
  /** Signs the session cookie. */
  SESSION_SECRET: string;
  /** IsThereAnyDeal API key, or "off" to work without imported price history. */
  ITAD_API_KEY: string;
  /** Signs phone notifications, or "off". `npm run push-keys` makes a pair. */
  PUSH_KEYS: string;
}

export function itadKey(env: Env): string | null {
  return env.ITAD_API_KEY && env.ITAD_API_KEY !== "off" ? env.ITAD_API_KEY : null;
}

/** The keys that sign phone notifications, or null when the site works without them. */
export function pushKeys(env: Env): string | null {
  return /^[\w-]{87}\.[\w-]{43}$/.test(env.PUSH_KEYS ?? "") ? env.PUSH_KEYS : null;
}
