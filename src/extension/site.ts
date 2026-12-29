import { GUIDE_MARK, GUIDE_REPLY, GUIDE_START } from "../shared/guide";

// Runs on the website's own pages only, never on Steam. It passes a group on to the extension.
document.documentElement.setAttribute(GUIDE_MARK, "");

window.addEventListener("message", async (event) => {
  if (event.source !== window || event.origin !== location.origin || event.data?.type !== GUIDE_START) return;
  let ok = false;
  try {
    ok = (await chrome.runtime.sendMessage({ type: GUIDE_START, request: event.data.request })) === true;
  } catch {
    // The extension was updated or removed while the page was open.
  }
  window.postMessage({ type: GUIDE_REPLY, ok }, location.origin);
});
