const LOOPBACK = /^(::1|(::ffff:)?127\.\d+\.\d+\.\d+)$/;

/** True when a request for Cloudflare's local tools comes from another device. */
export function isPrivateTool(url: string, remoteAddress: string | undefined): boolean {
  if (remoteAddress && LOOPBACK.test(remoteAddress)) return false;
  // Any path that mentions the tools is refused, so unusual spellings of the address do not help.
  try {
    return decodeURIComponent(url.split("?")[0]!).toLowerCase().includes("cdn-cgi");
  } catch {
    return true;
  }
}
