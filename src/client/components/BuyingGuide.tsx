import { createPortal } from "react-dom";
import { PictureInPicture2, X } from "lucide-react";
import { canFloat, endGuide, endTour, floatPanel, saveGuide, showSteam, turnTo, useGuide } from "../lib/guideWindows";
import { GuidePanel } from "./GuidePanel";
import { SteamPagesPanel } from "./SteamPagesPanel";

/** Leads through a group on Steam, or through the pages of one game, in a floating panel where the browser has one. */
export function BuyingGuide() {
  const { guide, panel, tour } = useGuide();
  if (tour && panel) return createPortal(<SteamPagesPanel key={tour.appid} tour={tour} onTurn={turnTo} onEnd={endTour} buying={guide !== null} />, panel.document.body);
  if (!guide) return null;
  const actions = { guide, onSave: saveGuide, onOpen: showSteam, onEnd: endGuide };
  if (panel) return createPortal(<GuidePanel {...actions} />, panel.document.body);
  const controls = (
    <>
      {canFloat() && (
        <button className="btn btn-quiet btn-icon" onClick={() => void floatPanel()} aria-label="Float above Steam" title="Float above Steam">
          <PictureInPicture2 size={20} aria-hidden />
        </button>
      )}
      <button className="btn btn-quiet btn-icon" onClick={endGuide} aria-label="Close the guide">
        <X size={20} aria-hidden />
      </button>
    </>
  );
  return (
    <aside aria-label="Buying guide" className="fixed inset-y-0 left-0 z-40 w-full border-line bg-page shadow-2xl sm:w-[384px] sm:border-r">
      <GuidePanel {...actions} controls={controls} />
    </aside>
  );
}
