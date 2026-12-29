// Makes the pair of keys that signs notifications, for the PUSH_KEYS secret of the published site.
//   npm run push-keys
import { createECDH } from "node:crypto";
import { pathToFileURL } from "node:url";

export function newPushKeys() {
  const pair = createECDH("prime256v1");
  pair.generateKeys();
  // Node drops leading zeros, but the private key must always be 32 bytes long.
  const secret = Buffer.concat([Buffer.alloc(32), pair.getPrivateKey()]).subarray(-32);
  return `${pair.getPublicKey("base64url")}.${secret.toString("base64url")}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(newPushKeys());
