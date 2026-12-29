import "@fontsource/chakra-petch/latin-500.css";
import "@fontsource/chakra-petch/latin-600.css";
import "@fontsource/chakra-petch/latin-700.css";
import "@fontsource/russo-one/latin-400.css";
import "./panel.css";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { GuidePanel } from "../client/components/GuidePanel";
import { load, onSaved, save, show, type Saved } from "./browser";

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
        <h1 className="text-2xl">Buying guide</h1>
        <p className="mt-3 text-soft">Open a group on My Games List and choose "Buy with the extension". The games then appear here one at a time.</p>
      </main>
    );
  }
  const open = async (url: string) => {
    const tab = await show(url, guide.tab);
    const now = await load();
    if (now && now.tab !== tab) await save({ ...now, tab });
    return true;
  };
  return <GuidePanel guide={guide} onSave={(next) => void save({ ...next, tab: guide.tab })} onOpen={open} onEnd={() => void save(null)} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Panel />
  </StrictMode>,
);
