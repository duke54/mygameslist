import { ExternalLink } from "lucide-react";
import { canFloat } from "../lib/guideWindows";
import { isTouchDevice } from "../lib/links";
import { PAGE_KEYS, STEAM_PAGES, type SteamPage } from "../lib/steamPages";

/** The parts of Steam that can only be read on Steam. */
export function CommunityTab({ onVisit }: { onVisit: (page: SteamPage) => void }) {
  return (
    <section aria-labelledby="community-title">
      <h3 id="community-title" className="text-xl">
        On Steam
      </h3>
      <p className="mt-2 max-w-[70ch] text-soft">
        Steam does not let other sites show these pages.{" "}
        {canFloat()
          ? "They open in one Steam tab, with a small panel above it that changes the page and leads back here."
          : isTouchDevice()
            ? "Each opens in a new tab. Closing that tab leads back here."
            : "They open in one Steam window beside this one, and each choice here changes its page."}
      </p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {PAGE_KEYS.map((key) => (
          <li key={key}>
            <button className="flex min-h-16 w-full items-center gap-3 rounded-control border border-line bg-raised/50 px-4 py-2 text-left hover:border-link" onClick={() => onVisit(key)}>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{STEAM_PAGES[key].name}</span>
                <span className="block text-sm text-soft">{STEAM_PAGES[key].about}</span>
              </span>
              <ExternalLink size={18} className="shrink-0 text-soft" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
