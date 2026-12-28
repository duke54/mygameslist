export interface Env {
  DB: D1Database;
  /** Signs the session cookie. */
  SESSION_SECRET: string;
  /** IsThereAnyDeal API key, or "off" to work without imported price history. */
  ITAD_API_KEY: string;
}

export function itadKey(env: Env): string | null {
  return env.ITAD_API_KEY && env.ITAD_API_KEY !== "off" ? env.ITAD_API_KEY : null;
}
