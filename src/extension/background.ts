import { GUIDE_START } from "../shared/guide";
import { begin } from "../client/lib/guide";
import { storeUrl } from "../client/lib/links";
import { load, PANEL_PORT, save, show, showSite } from "./browser";
import { readRequest } from "./request";

const PANEL = "panel.html";

// The toolbar icon opens the panel too.
chrome.sidePanel?.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

// The panel says nothing when it is closed with its X, but its connection ends.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== PANEL_PORT) return;
  port.onDisconnect.addListener(() => {
    // After the last game the person may be paying on Steam, so that page stays in front.
    void load().then((guide) => (guide?.current ? showSite(guide.site) : undefined));
  });
});

/** Opens the panel beside the page, or in a small window where the browser has no side panel. */
async function openPanel(windowId: number | undefined) {
  try {
    await chrome.sidePanel.open({ windowId: windowId! });
  } catch {
    await chrome.windows.create({ url: PANEL, type: "popup", width: 400, height: 720 });
  }
}

chrome.runtime.onMessage.addListener((message: { type?: string; request?: unknown }, sender, reply) => {
  const request = message.type === GUIDE_START ? readRequest(message.request) : null;
  if (!request || !sender.tab) {
    reply(false);
    return;
  }
  // The browser opens the panel only as a direct result of a click, so this comes before any waiting.
  const panel = openPanel(sender.tab.windowId);
  const start = async () => {
    const guide = { ...begin(request), started: true, tab: null, site: sender.tab!.id ?? null };
    await save(guide);
    await panel;
    await save({ ...guide, tab: await show(storeUrl(guide.current!), null) });
  };
  start().then(
    () => reply(true),
    () => reply(false),
  );
  return true;
});
