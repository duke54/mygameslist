import { createPortal } from "react-dom";
import { PictureInPicture2, Gamepad2, X } from "lucide-react";
import { addedGames } from "../lib/guide";
import { canFloat, endGuide, endTour, floatPanel, resumeGuide, returnToSite, saveGuide, showSteam, turnTo, useGuide } from "../lib/guideWindows";
import { GuidePanel } from "./GuidePanel";
import { SteamPagesPanel } from "./SteamPagesPanel";

/** Leads through a group on Steam, or through the pages of one game, in a floating panel where the browser has one. */
export function BuyingGuide() {
  const { guide, panel, tour, away } = useGuide();
  if (tour && panel) return createPortal(<SteamPagesPanel key={tour.appid} tour={tour} onTurn={turnTo} onEnd={endTour} buying={guide !== null} />, panel.document.body);
  if (!guide) return null;
  const actions = { guide, onSave: saveGuide, onOpen: showSteam, onEnd: endGuide, onReturn: returnToSite };
  if (panel) return createPortal(<GuidePanel {...actions} />, panel.document.body);
  if (away) {
    return (
      <aside aria-label="Guide in progress" className="fixed bottom-[calc(var(--nav)+68px)] left-4 z-40 flex max-w-[calc(100vw-32px)] items-center gap-1 rounded-control border border-link bg-raised p-1.5 shadow-lg">
        <button className="btn btn-primary min-w-0" onClick={() => void resumeGuide()}>
          <Gamepad2 size={18} className="shrink-0" aria-hidden />
          <span className="truncate">
            Continue getting games ({addedGames(guide).length} of {guide.games.length} added)
          </span>
        </button>
        <button className="btn btn-quiet btn-icon" onClick={endGuide} aria-label="End the guide" title="End the guide">
          <X size={18} aria-hidden />
        </button>
      </aside>
    );
  }
  const controls = (
    <>
      {canFloat() && (
        <button className="btn btn-quiet btn-icon" onClick={() => void floatPanel()} aria-label="Float above Steam" title="Float above Steam">
          <PictureInPicture2 size={20} aria-hidden />
        </button>
      )}
      <button className="btn btn-quiet btn-icon" onClick={returnToSite} aria-label="Return to site" title="Return to site">
        <X size={20} aria-hidden />
      </button>
    </>
  );
  return (
    <aside aria-label="Getting games" className="fixed inset-y-0 left-0 z-40 w-full border-line bg-page shadow-2xl sm:w-[384px] sm:border-r">
      <GuidePanel {...actions} controls={controls} />
    </aside>
  );
}
