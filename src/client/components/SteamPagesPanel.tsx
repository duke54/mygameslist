import { useState } from "react";
import { ArrowLeft, ChevronRight, ExternalLink } from "lucide-react";
import type { Tour } from "../lib/guideWindows";
import { PAGE_KEYS, STEAM_PAGES, type SteamPage } from "../lib/steamPages";
import { Art } from "./ui";

/** Floats above Steam while its pages about one game are read. */
export function SteamPagesPanel({ tour, onTurn, onEnd, buying }: { tour: Tour; onTurn: (page: SteamPage) => boolean; onEnd: () => void; /** A purchase waits below. */ buying: boolean }) {
  const [blocked, setBlocked] = useState(false);
  const turn = (page: SteamPage) => setBlocked(!onTurn(page));
  const here = STEAM_PAGES[tour.page];
  return (
    <div className="flex h-dvh flex-col">
      <header className="border-b border-line bg-panel p-4">
        <button className="btn btn-primary w-full" onClick={onEnd}>
          <ArrowLeft size={18} aria-hidden />
          Back to My Games List
        </button>
        {buying && <p className="mt-2 text-sm text-soft">The purchase continues in this panel afterwards.</p>}
        <div className="mt-4 flex items-center gap-3">
          <Art src={tour.art} name="" className="aspect-[460/215] w-[92px] shrink-0 rounded-control" />
          <div className="min-w-0">
            <h1 className="line-clamp-2 text-lg break-words">{tour.name}</h1>
            {tour.started && (
              <p role="status" className="text-sm text-soft">
                On Steam: {here.name}
              </p>
            )}
          </div>
        </div>
        {!tour.started && (
          <button className="btn btn-primary mt-4 w-full" onClick={() => turn(tour.page)}>
            <ExternalLink size={18} aria-hidden />
            Open {here.name.toLowerCase()} on Steam
          </button>
        )}
        {blocked && (
          <p role="alert" className="mt-3 text-negative">
            The browser blocked Steam's page. Allow pop-ups for this site, then try again.
          </p>
        )}
      </header>
      <nav aria-label="Steam pages of this game" className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {PAGE_KEYS.map((key) => {
          const active = tour.started && key === tour.page;
          return (
            <button
              key={key}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-12 w-full items-center gap-3 border-b border-line/60 px-4 py-2 text-left hover:bg-raised ${active ? "bg-raised font-semibold" : ""}`}
              onClick={() => turn(key)}
            >
              <span className="min-w-0 flex-1">{STEAM_PAGES[key].name}</span>
              {active && <ChevronRight size={18} className="text-link" aria-hidden />}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
