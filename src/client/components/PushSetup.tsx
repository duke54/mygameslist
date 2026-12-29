import { useState } from "react";
import { Bell, BellOff, Send } from "lucide-react";
import type { AlertInfo } from "../../shared/types";
import { api, explain } from "../lib/api";
import { usePush, type PushState } from "../lib/push";

const PROBLEMS: Partial<Record<PushState, string>> = {
  blocked: "Notifications for this site are blocked in the browser. They can be allowed in the browser's site settings, followed by a reload of this page.",
  "needs-home-screen":
    'On an iPhone or iPad, notifications work once the site is on the Home Screen. In Safari, tap Share, then "Add to Home Screen". Open the site from there and return to this page.',
  "needs-https":
    "This device cannot receive notifications from this address. Browsers allow them only on the published site with a secure address, or on the computer that runs the site.",
  unsupported: "This browser cannot receive notifications from the site. Alerts still appear on the Alerts page.",
};

/** Turns notifications on this device on or off. `info` is null while it loads. */
export function PushSetup({ info, onChange, say, compact = false }: { info: AlertInfo | null; onChange: () => void; say: (message: string) => void; compact?: boolean }) {
  const { state, turnOn, turnOff } = usePush(info?.publicKey, onChange);
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      // Browsers report a failed registration in their own words, which help nobody.
      say(error instanceof DOMException ? "The browser could not turn notifications on. Please try again later." : explain(error));
    }
    setBusy(false);
  };
  const test = async () => {
    const { sent } = await api.testDevices();
    say(sent ? "A test notification is on its way." : "The test could not be delivered. Turning notifications off and on again may help.");
  };

  if (state === "checking") return <p className="text-soft">Checking this device…</p>;
  const problem = PROBLEMS[state];
  if (problem) return <p className="text-soft">{problem}</p>;
  if (state === "off") {
    return (
      <>
        <p className="text-soft">Notifications are off on this device. {compact ? "Without them, alerts appear on the Alerts page only." : "Turning them on asks the browser for permission."}</p>
        <button type="button" className="btn btn-primary mt-3 max-sm:w-full" disabled={busy} onClick={() => run(turnOn)}>
          <Bell size={18} aria-hidden />
          Turn on notifications
        </button>
      </>
    );
  }
  if (compact) return <p className="text-soft">Notifications are on for this device.</p>;
  return (
    <>
      <p>Notifications are on for this device.</p>
      <div className="mt-3 flex flex-wrap gap-2 max-sm:[&>.btn]:flex-1">
        <button type="button" className="btn" disabled={busy} onClick={() => run(test)}>
          <Send size={18} aria-hidden />
          Send a test
        </button>
        <button type="button" className="btn" disabled={busy} onClick={() => run(turnOff)}>
          <BellOff size={18} aria-hidden />
          Turn off
        </button>
      </div>
    </>
  );
}
