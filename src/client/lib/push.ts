import { useCallback, useEffect, useState } from "react";
import { api } from "./api";

/** Why notifications can or cannot be turned on in this browser. */
export type PushState =
  | "checking"
  | "on"
  | "off"
  /** The person refused them. Only the browser's own settings can change that. */
  | "blocked"
  /** An iPhone or iPad, where only sites on the Home Screen may send notifications. */
  | "needs-home-screen"
  /** Browsers allow notifications only at a secure address or on the computer that runs the site. */
  | "needs-https"
  | "unsupported";

const isApplePhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = () => matchMedia("(display-mode: standalone)").matches;

const worker = () => navigator.serviceWorker.register("/sw.js");
const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

function support(): PushState | null {
  if (!isSecureContext) return "needs-https";
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) return null;
  return isApplePhone() && !isInstalled() ? "needs-home-screen" : "unsupported";
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (support()) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

async function register(subscription: PushSubscription) {
  const { endpoint, keys } = subscription.toJSON();
  await api.addDevice({ endpoint: endpoint!, p256dh: keys!.p256dh!, auth: keys!.auth!, timeZone: timeZone() });
}

function sameKey(subscription: PushSubscription, publicKey: string): boolean {
  const used = subscription.options.applicationServerKey;
  if (!used) return true;
  const text = btoa(String.fromCharCode(...new Uint8Array(used))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  return text === publicKey;
}

/** Called before signing out, so that this device stops receiving messages about the account. */
export async function forgetDevice() {
  const subscription = await currentSubscription().catch(() => null);
  if (!subscription) return;
  await api.removeDevice(subscription.endpoint).catch(() => {});
  await subscription.unsubscribe().catch(() => {});
}

/** Notifications on this device. `publicKey` is null when the site has no keys to send them with. */
export function usePush(publicKey: string | null | undefined, onChange: () => void) {
  const [state, setState] = useState<PushState>("checking");

  useEffect(() => {
    if (publicKey === undefined) return;
    if (publicKey === null) return setState("unsupported");
    const problem = support();
    if (problem) return setState(problem);
    if (Notification.permission === "denied") return setState("blocked");
    currentSubscription().then(
      async (subscription) => {
        if (!subscription || !sameKey(subscription, publicKey)) return setState("off");
        // Browsers can replace the address, and the server may have dropped it, so it is sent again.
        await register(subscription);
        setState("on");
      },
    ).catch(() => setState("off"));
  }, [publicKey]);

  /** Must run directly after a tap, or browsers refuse to ask for permission. */
  const turnOn = useCallback(async () => {
    if (!publicKey) return;
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return setState(permission === "denied" ? "blocked" : "off");
    await worker();
    const registration = await navigator.serviceWorker.ready;
    const old = await registration.pushManager.getSubscription();
    if (old && !sameKey(old, publicKey)) await old.unsubscribe();
    await register(await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey }));
    setState("on");
    onChange();
  }, [publicKey, onChange]);

  const turnOff = useCallback(async () => {
    await forgetDevice();
    setState("off");
    onChange();
  }, [onChange]);

  return { state, turnOn, turnOff };
}
