import { useState, type ReactNode } from "react";
import { Bell, CircleHelp, Gift, Heart, ListPlus, LogOut, Maximize, Minimize, Pencil, PiggyBank, ShieldCheck, Target, Wallet } from "lucide-react";
import { askNewList } from "../../lib/newList";
import { useTitle } from "../../lib/status";
import { turnWindow, useFull } from "../../lib/windowSize";
import { PrivacyText } from "../../pages/Privacy";
import { isTestSite, testName } from "../../site";
import { AccountDialog, Pages, type BarProps } from "../Header";
import { Picture } from "../Person";
import { Dialog, Link } from "../ui";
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
  const [open, setOpen] = useState<"account" | "privacy" | "about" | null>(null);
  const close = () => setOpen(null);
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
            <button className="btn btn-icon btn-small" onClick={() => setOpen("account")} aria-label="Account" title="Account">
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
          <Pages
            name="File"
            label={keyed("", "F", "ile")}
            accessKey="f"
            className={ENTRY}
            links={[
              { to: () => askNewList(true), label: "New dynamic list", Icon: ListPlus },
              { to: "/profile", label: "Edit profile", Icon: Pencil },
              { to: () => setOpen("account"), label: "Account and sign-out", Icon: LogOut },
            ]}
          />
        )}
        <ViewMenu lists={me !== null} label={keyed("", "V", "iew")} accessKey="v" align="left" className={ENTRY} />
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
              ]}
            />
            <Pages
              name="Prices"
              label={keyed("", "P", "rices")}
              accessKey="p"
              className={ENTRY}
              links={[
                { to: "/alerts", label: "Alerts", Icon: Bell },
                { to: "/budget", label: "Budget planner", Icon: Wallet },
                { to: "/savings", label: "Savings", Icon: PiggyBank },
              ]}
            />
            <Link to="/friends" className={ENTRY}>
              Friends
            </Link>
          </>
        )}
        <Pages
          name="Help"
          label={keyed("", "H", "elp")}
          accessKey="h"
          className={ENTRY}
          links={[
            { to: () => setOpen("privacy"), label: "Privacy", Icon: ShieldCheck },
            { to: () => setOpen("about"), label: "About My Games List", Icon: CircleHelp },
          ]}
        />
        {me && (
          <Link to="/profile" className={`${ENTRY} ml-auto max-w-64`} title="Edit profile">
            <Picture person={me.profile} size={20} />
            <span className="truncate">{me.profile.name}</span>
          </Link>
        )}
      </nav>
      {me && open === "account" && <AccountDialog me={me} say={say} onClose={close} />}
      {open === "privacy" && (
        <Dialog title="Privacy" size="wide" onClose={close}>
          <PrivacyText />
        </Dialog>
      )}
      {open === "about" && (
        <Dialog title="About My Games List" onClose={close}>
          <div className="flex gap-4">
            <img src="/favicon.svg" alt="" width={48} height={48} className="self-start" />
            <div className="grid gap-3">
              <p>Sorts a Steam wishlist into folders, keeps an intention for each game, and shows when the price is right.</p>
              <p className="text-sm">Game data and artwork come from Steam. This site is not affiliated with or endorsed by Valve. Steam is a trademark of Valve Corporation.</p>
            </div>
          </div>
          <div className="mt-5 flex justify-end">
            <button className="btn btn-primary min-w-24" onClick={(e) => e.currentTarget.closest("dialog")?.close()}>
              OK
            </button>
          </div>
        </Dialog>
      )}
    </header>
  );
}
