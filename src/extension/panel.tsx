import "../client/fonts";
import "./panel.css";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { GuidePanel } from "../client/components/GuidePanel";
import { startTheme } from "../client/lib/theme";
import { load, onSaved, PANEL_PORT, save, show, showSite, type Saved } from "./browser";

startTheme();
chrome.runtime.connect({ name: PANEL_PORT });

function Panel() {
  const [guide, setGuide] = useState<Saved | null | undefined>(undefined);
  useEffect(() => {
    void load().then(setGuide);
    return onSaved(setGuide);
  }, []);

  if (guide === undefined) return null;
  if (!guide) {
    return (
      <main className="p-5">
        <h1 className="text-2xl">Getting games</h1>
        <p className="mt-3 text-soft">Open a folder on My Games List and choose "Get games with the extension". The games then appear here one at a time.</p>
      </main>
    );
  }
  const open = async (url: string) => {
    const tab = await show(url, guide.tab);
    const now = await load();
    if (now && now.tab !== tab) await save({ ...now, tab });
    return true;
  };
  const back = async () => {
    await showSite(guide.site);
    // A complete purchase is over. Another one waits here until the panel is opened again.
    if (guide.current === null) await save(null);
    window.close();
  };
  return <GuidePanel guide={guide} onSave={(next) => void save({ ...next, tab: guide.tab, site: guide.site })} onOpen={open} onEnd={() => void save(null)} onReturn={() => void back()} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Panel />
  </StrictMode>,
);
