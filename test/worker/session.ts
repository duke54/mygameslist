import { Hono } from "hono";
import { setSignedCookie } from "hono/cookie";

/** The cookie of a signed-in person, for tests that are not about signing in. */
export async function signedCookie(steamId: string, secret: string): Promise<string> {
  const app = new Hono();
  app.get("/", async (c) => {
    await setSignedCookie(c, "session", `${steamId}.${Math.floor(Date.now() / 1000) + 86_400}`, secret);
    return c.body(null, 204);
  });
  return (await app.request("/")).headers.getSetCookie()[0]!.split(";")[0]!;
}
