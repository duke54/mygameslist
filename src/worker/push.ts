/**
 * Web Push: encrypts a message for one browser (RFC 8291) and signs the request (RFC 8292).
 * Every browser maker runs its own delivery service, and all of them follow these standards.
 */

export interface Device {
  endpoint: string;
  /** The browser's public key and shared secret, in base64url. */
  p256dh: string;
  auth: string;
  site: string;
}

/** "publicKey.privateKey", both in base64url. Made by scripts/setup.mjs. */
export type PushKeys = string;

export const publicKey = (keys: PushKeys) => keys.split(".")[0]!;

type Bytes = Uint8Array<ArrayBuffer>;
const text = (value: string) => new TextEncoder().encode(value) as Bytes;

export function toBase64(bytes: ArrayBuffer | Bytes): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function fromBase64(value: string): Bytes {
  return Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
}

function join(...parts: (ArrayBuffer | Bytes)[]): Bytes {
  const all = parts.map((p) => new Uint8Array(p));
  const out = new Uint8Array(all.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of all) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** Only the delivery services of browser makers are contacted, whatever address a visitor supplies. */
const SERVICES = [
  /^fcm\.googleapis\.com$/,
  /^jmt17\.google\.com$/,
  /^([\w-]+\.)*push\.services\.mozilla\.com$/,
  /^([\w-]+\.)*push\.apple\.com$/,
  /^([\w-]+\.)*notify\.windows\.com$/,
];

export function isPushAddress(value: string): boolean {
  if (value.length > 1000 || !URL.canParse(value)) return false;
  const { protocol, hostname, port, username } = new URL(value);
  return protocol === "https:" && !port && !username && SERVICES.some((s) => s.test(hostname));
}

/** True when the keys have the form that encryption needs. */
export async function areBrowserKeys(p256dh: string, auth: string): Promise<boolean> {
  try {
    await importPublic(fromBase64(p256dh));
    return fromBase64(auth).length === 16;
  } catch {
    return false;
  }
}

const importPublic = (raw: Bytes) => crypto.subtle.importKey("raw", raw, { name: "ECDH", namedCurve: "P-256" }, false, []);

async function derive(salt: BufferSource, secret: BufferSource, info: Bytes, length: number): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8);
}

const newPair = () => crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as Promise<CryptoKeyPair>;

/** `pair` and `salt` are random. They can be supplied so that a test can compare a known result. */
export async function encrypt(message: string, to: Pick<Device, "p256dh" | "auth">, pair?: CryptoKeyPair, salt?: Bytes): Promise<Bytes> {
  pair ??= await newPair();
  salt ??= crypto.getRandomValues(new Uint8Array(16));
  const theirs = fromBase64(to.p256dh);
  const ours = (await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer;
  // Cloudflare's type definitions name this field "$public", but the standard name is the one that works.
  const algorithm = { name: "ECDH", public: await importPublic(theirs) } as unknown as Parameters<SubtleCrypto["deriveBits"]>[0];
  const shared = await crypto.subtle.deriveBits(algorithm, pair.privateKey, 256);
  const secret = await derive(fromBase64(to.auth), shared, join(text("WebPush: info\0"), theirs, ours), 32);
  const [key, nonce] = await Promise.all([
    derive(salt, secret, text("Content-Encoding: aes128gcm\0"), 16),
    derive(salt, secret, text("Content-Encoding: nonce\0"), 12),
  ]);
  const aes = await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]);
  // The 2 marks the end of the only record.
  const body = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, join(text(message), new Uint8Array([2])));
  const recordSize = new Uint8Array([0, 0, 16, 0]); // 4096
  return join(salt, recordSize, new Uint8Array([ours.byteLength]), ours, body);
}

/** Proves to the delivery service that this site is the one the browser agreed to. */
export async function authorization(keys: PushKeys, endpoint: string, site: string, now: number): Promise<string> {
  const [pub = "", secret = ""] = keys.split(".");
  const raw = fromBase64(pub);
  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", x: toBase64(raw.slice(1, 33)), y: toBase64(raw.slice(33, 65)), d: secret },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const part = (value: unknown) => toBase64(text(JSON.stringify(value)));
  const claims = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: now + 12 * 3600, sub: site })}`;
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, text(claims));
  return `vapid t=${claims}.${toBase64(signature)}, k=${pub}`;
}

export interface PushMessage {
  title: string;
  body: string;
  /** Path of the page to open. */
  url: string;
}

/** "gone" means that the browser no longer accepts messages, so the device should be forgotten. */
export async function sendPush(keys: PushKeys, device: Device, message: PushMessage, now: number): Promise<"sent" | "gone" | "failed"> {
  try {
    const res = await fetch(device.endpoint, {
      method: "POST",
      headers: {
        Authorization: await authorization(keys, device.endpoint, device.site, now),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(12 * 3600),
        Urgency: "normal",
      },
      body: await encrypt(JSON.stringify(message), device),
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return "sent";
    if (res.status === 404 || res.status === 410) return "gone";
    console.error(`${new URL(device.endpoint).hostname} answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  } catch (error) {
    console.error(error);
  }
  return "failed";
}
