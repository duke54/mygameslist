import { useState, type ReactNode } from "react";
import { Bell, Gift, Heart, ListPlus, Maximize, Minimize, PiggyBank, Target, Users, Wallet } from "lucide-react";
import { askNewList } from "../../lib/newList";
import { useTitle } from "../../lib/status";
import { turnWindow, useFull } from "../../lib/windowSize";
import { isTestSite, testName } from "../../site";
import { AccountDialog, Help, newCount, Pages, type BarProps } from "../Header";
import { Picture } from "../Person";
import { Link } from "../ui";
import { ViewMenu } from "../ViewMenu";

const ENTRY = "menu-entry";

/** A name with the letter that opens the menu underlined, as in every program of that time. */
const keyed = (before: string, key: string, after: string): ReactNode => (
  <span>
    {before}
    <u>{key}</u>
    {after}
  </span>
);

/** "Winter picks - My Games List", in the title bar and on the taskbar. */
export function windowTitle(title: string | null) {
  const { MODE } = import.meta.env;
  return `${title ? `${title} - ` : ""}My Games List${isTestSite(MODE) ? ` (${testName(MODE)})` : ""}`;
}

/** The title bar and the menu bar of the window. Phones have the title bar only, with the two most important menus in it. */
export function ClassicHeader({ me, say, path }: BarProps) {
  const [open, setOpen] = useState(false);
  const title = windowTitle(useTitle(path));
  const full = useFull();
  return (
    <header data-bar className="sticky top-0 z-20 h-(--bar)">
      <div data-title-bar>
        <Link to="/" title="Go to the wishlist" className="flex min-w-0 flex-1 items-center gap-2">
          <img src="/favicon.svg" alt="" width={20} height={20} className="shrink-0" />
          <strong className="truncate">{title}</strong>
        </Link>
        <span className="contents lg:hidden">
          <ViewMenu lists={me !== null} className="btn btn-small px-3" />
          {me && (
            <button className="btn btn-icon btn-small" onClick={() => setOpen(true)} aria-label="Account" title="Account">
              <Picture person={me.profile} size={24} />
            </button>
          )}
        </span>
        <button className="btn title-button max-lg:hidden" onClick={turnWindow} aria-label={full ? "Show the window smaller" : "Fill the screen"} title={full ? "Show the window smaller" : "Fill the screen"}>
          {full ? <Minimize size={14} aria-hidden /> : <Maximize size={14} aria-hidden />}
        </button>
      </div>
      <nav aria-label="Menu bar" className="flex h-[30px] items-center px-1 max-lg:hidden">
        {me && (
          <>
            <Pages
              name="Lists"
              label={keyed("", "L", "ists")}
              accessKey="l"
              className={ENTRY}
              links={[
                { to: "/", label: "Wishlist", Icon: Heart },
                { to: "/recommended", label: "From friends", Icon: Gift },
                { to: "/intentions", label: "Intentions", Icon: Target },
                { to: () => askNewList(true), label: "New dynamic list", Icon: ListPlus },
              ]}
            />
            <Pages
              name="Prices"
              label={keyed("", "P", "rices")}
              accessKey="p"
              className={ENTRY}
              links={[
                { to: "/budget", label: "Budget planner", Icon: Wallet },
                { to: "/savings", label: "Savings", Icon: PiggyBank },
                { to: "/alerts", label: "Alerts", Icon: Bell },
              ]}
            />
          </>
        )}
        <ViewMenu lists={me !== null} label={keyed("", "V", "iew")} accessKey="v" align="left" className={ENTRY} />
        <Help label={keyed("", "H", "elp")} accessKey="h" className={ENTRY} />
        {me && (
          <>
            <Link to="/alerts" className={`${ENTRY} ml-auto`}>
              <Bell size={18} aria-hidden />
              Alerts
              {newCount(me.newNotices, "alerts")}
            </Link>
            <Link to={me.newRecommendations ? "/recommended" : "/friends"} className={ENTRY}>
              <Users size={18} aria-hidden />
              Friends
              {newCount(me.newRecommendations, "recommendations")}
            </Link>
            <button className={ENTRY} onClick={() => setOpen(true)}>
              <Picture person={me.profile} size={20} />
              Account
            </button>
          </>
        )}
      </nav>
      {me && open && <AccountDialog me={me} say={say} onClose={() => setOpen(false)} />}
    </header>
  );
}
