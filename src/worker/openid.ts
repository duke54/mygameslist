const STEAM_LOGIN = "https://steamcommunity.com/openid/login";
const NS = "http://specs.openid.net/auth/2.0";
const SELECT = `${NS}/identifier_select`;
const CLAIMED_ID = /^https?:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/;
const MUST_BE_SIGNED = ["op_endpoint", "claimed_id", "identity", "return_to", "response_nonce"];

/** Builds the Steam sign-in address. `state` ties the answer to the browser that asked. */
export function signInUrl(origin: string, state: string): string {
  return `${STEAM_LOGIN}?${new URLSearchParams({
    "openid.ns": NS,
    "openid.mode": "checkid_setup",
    "openid.return_to": returnTo(origin, state),
    "openid.realm": origin,
    "openid.identity": SELECT,
    "openid.claimed_id": SELECT,
  })}`;
}

function returnTo(origin: string, state: string): string {
  return `${origin}/auth/steam/callback?state=${state}`;
}

/** Returns the Steam ID when Steam confirms the sign-in, otherwise null. */
export async function verifySignIn(callback: URL, state: string): Promise<string | null> {
  const q = callback.searchParams;
  if (q.get("openid.mode") !== "id_res") return null;
  if (q.get("openid.op_endpoint") !== STEAM_LOGIN) return null;
  if (q.get("state") !== state) return null;
  if (q.get("openid.return_to") !== returnTo(callback.origin, state)) return null;

  const signed = new Set((q.get("openid.signed") ?? "").split(","));
  if (!MUST_BE_SIGNED.every((field) => signed.has(field))) return null;

  const steamId = CLAIMED_ID.exec(q.get("openid.claimed_id") ?? "")?.[1];
  if (!steamId || q.get("openid.identity") !== q.get("openid.claimed_id")) return null;

  const check = new URLSearchParams();
  for (const [key, value] of q) if (key.startsWith("openid.")) check.set(key, value);
  check.set("openid.mode", "check_authentication");
  const res = await fetch(STEAM_LOGIN, {
    method: "POST",
    body: check,
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return null;
  const lines = (await res.text()).split("\n");
  return lines.some((line) => line.trim() === "is_valid:true") ? steamId : null;
}
