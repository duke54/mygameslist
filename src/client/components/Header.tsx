import { useState, type ReactNode } from "react";
import { Bell, CircleHelp, FolderHeart, Gift, Heart, LayoutList, ListPlus, LogOut, Pencil, PiggyBank, ShieldCheck, Target, Trash2, Users, Wallet, type LucideIcon } from "lucide-react";
import type { Me } from "../../shared/types";
import { api, explain } from "../lib/api";
import { forgetDevice } from "../lib/push";
import { COLLECTION } from "../lib/useLibrary";
import { WISHLIST_ALL, WISHLIST_UNSORTED } from "../lib/folders";
import { askNew } from "../lib/newItem";
import { navigate } from "../lib/router";
import { useTray } from "../lib/tray";
import { VISIT } from "../lib/visits";
import { PrivacyText } from "../pages/Privacy";
import { Menu, MENU_ITEM } from "./Menu";
import { Picture } from "./Person";
import { REPORT_URL, isTestSite, testName } from "../site";
import { Dialog, Link } from "./ui";
import { ViewMenu } from "./ViewMenu";

/** A number beside a name. On phones it sits on the corner of the icon. */
const COUNT = "rounded-full bg-deal px-1.5 text-xs font-bold text-on-deal max-lg:absolute max-lg:top-0.5 max-lg:left-[calc(50%+6px)]";

export function Logo() {
  const { MODE } = import.meta.env;
  return (
    <Link to="/" className="mr-2 flex min-h-11 items-center gap-2.5 font-display text-base font-(weight:--weight-display) whitespace-nowrap text-ink max-[359px]:gap-1.5 max-[359px]:text-sm">
      <img src="/favicon.svg" alt="" width={24} height={24} />
      My Games List
      {isTestSite(MODE) && <span className="max-w-32 truncate rounded-control border border-dynamic px-1.5 py-0.5 font-body text-xs font-semibold text-dynamic max-[359px]:hidden">{testName(MODE)}</span>}
    </Link>
  );
}

const ENTRY = "btn btn-quiet btn-small px-3 text-ink";

interface PageLink {
  to: string | (() => void);
  label: string;
  Icon: LucideIcon;
}

/** The entries of both menus stand in the order of the left column, in both designs. */
export const LISTS_MENU: PageLink[] = [
  { to: "/", label: WISHLIST_ALL, Icon: Heart },
  { to: "/unsorted", label: WISHLIST_UNSORTED, Icon: FolderHeart },
  { to: () => askNew("list"), label: "New dynamic list", Icon: ListPlus },
  { to: "/intentions", label: "Intentions", Icon: Target },
  { to: "/recommended", label: "From friends", Icon: Gift },
];
export const PRICES_MENU: PageLink[] = [
  { to: "/alerts", label: "Alerts", Icon: Bell },
  { to: "/budget", label: "Budget planner", Icon: Wallet },
  { to: "/savings", label: "Savings", Icon: PiggyBank },
];

/** A menu of links to other pages, and of windows that open over this one. */
export function Pages({ name, links, ...rest }: { name: string; label?: ReactNode; className?: string; accessKey?: string; links: PageLink[] }) {
  return (
    <Menu label={name} className={ENTRY} align="left" closes {...rest}>
      <div className="grid min-w-52">
        {links.map(({ to, label, Icon }) => {
          const line = (
            <>
              <Icon size={18} className="shrink-0 text-soft" aria-hidden />
              {label}
            </>
          );
          return typeof to === "string" ? (
            <Link key={label} to={to} className={MENU_ITEM}>
              {line}
            </Link>
          ) : (
            <button key={label} className={MENU_ITEM} onClick={to}>
              {line}
            </button>
          );
        })}
      </div>
    </Menu>
  );
}

/** What the site is, and what it stores, in windows over the page. */
export function Help({ name = "Help", ...rest }: { name?: string; label?: ReactNode; className?: string; accessKey?: string }) {
  const [open, setOpen] = useState<"privacy" | "about" | null>(null);
  const close = () => setOpen(null);
  return (
    <>
      <Pages
        name={name}
        {...rest}
        links={[
          { to: () => setOpen("privacy"), label: "Privacy", Icon: ShieldCheck },
          { to: () => setOpen("about"), label: "About My Games List", Icon: CircleHelp },
        ]}
      />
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
    </>
  );
}

export const newCount = (count: number, what: string) =>
  count > 0 && (
    <span className={COUNT}>
      {count}
      <span className="sr-only"> new {what}</span>
    </span>
  );

export interface BarProps {
  me: Me | null;
  say: (message: string) => void;
  path: string;
}

/** The menu bar. Small screens have its links at the bottom, see BottomBar. */
export function Header({ me, say }: BarProps) {
  const [open, setOpen] = useState(false);
  return (
    <header data-bar className="sticky top-0 z-20 h-(--bar) border-b border-line bg-panel">
      <div className="flex h-full items-center gap-0.5 px-3 lg:px-4">
        <Logo />
        {me && (
          <div className="flex items-center gap-0.5 max-lg:hidden">
            <Pages name="Lists" links={LISTS_MENU} />
            <Pages name="Prices" links={PRICES_MENU} />
          </div>
        )}
        <span className={me ? "grow lg:hidden" : "grow"} />
        <ViewMenu lists={me !== null} className={ENTRY} />
        {me && (
          <span className="contents max-lg:hidden">
            <Help />
          </span>
        )}
        {me && (
          <div className="flex items-center gap-0.5 lg:ml-auto">
            <Link to="/alerts" className={`${ENTRY} max-lg:hidden`}>
              <Bell size={18} className="text-soft" aria-hidden />
              Alerts
              {newCount(me.newNotices, "alerts")}
            </Link>
            <Link to={me.newRecommendations ? "/recommended" : "/friends"} className={`${ENTRY} max-lg:hidden`}>
              <Users size={18} className="text-soft" aria-hidden />
              Friends
              {newCount(me.newRecommendations, "recommendations")}
            </Link>
            <button className={`${ENTRY} max-sm:min-w-11 max-sm:px-1`} onClick={() => setOpen(true)}>
              <Picture person={me.profile} size={26} />
              <span className="max-sm:sr-only">Account</span>
            </button>
          </div>
        )}
      </div>
      {me && open && <AccountDialog me={me} say={say} onClose={() => setOpen(false)} />}
    </header>
  );
}

/** The four places that matter most, within reach of a thumb. Wide screens have them in the menu bar and the columns. */
export function BottomBar({ me, path }: { me: Me; path: string }) {
  const [{ open }, change] = useTray();
  // Lists of games hold the intentions themselves. Other pages lead to them.
  const lists = /^\/($|unsorted|folders|dynamic|recommended|budget|savings|intentions|alerts)/.test(path);
  const covered = lists && open;
  const place = (active: boolean) => `relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-control text-xs font-semibold ${active ? "bg-tint text-on-tint" : "text-soft"}`;
  const close = () => change({ open: false });
  return (
    <nav aria-label="Main pages" className="fixed inset-x-0 bottom-0 z-20 flex h-(--nav) gap-1 border-t border-line bg-panel px-1.5 pt-1 pb-[max(4px,env(safe-area-inset-bottom))] lg:hidden">
      <Link to="/" className={place(lists && !covered && path !== "/alerts")} onGo={close}>
        <LayoutList size={22} aria-hidden />
        Games
      </Link>
      <button className={place(covered)} aria-expanded={covered} onClick={() => (lists ? change({ open: !open }) : navigate("/intentions"))}>
        <Target size={22} aria-hidden />
        Intentions
      </button>
      <Link to="/alerts" className={place(path === "/alerts" && !covered)} onGo={close}>
        <Bell size={22} aria-hidden />
        Alerts
        {newCount(me.newNotices, "alerts")}
      </Link>
      <Link to={me.newRecommendations ? "/recommended" : "/friends"} className={place(path.startsWith("/friends"))} onGo={close}>
        <Users size={22} aria-hidden />
        Friends
        {newCount(me.newRecommendations, "recommendations")}
      </Link>
    </nav>
  );
}

export function AccountDialog({ me, say, onClose }: { me: Me; say: (message: string) => void; onClose: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const leave = (request: Promise<void>) => request.then(() => location.assign("/"), (e) => say(explain(e)));
  return (
    <Dialog title="Account" onClose={onClose}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Picture person={me.profile} size={52} />
        <strong className="min-w-0 flex-1 truncate text-lg">{me.profile.name}</strong>
        <Link to="/profile" className="btn max-[400px]:w-full" onGo={onClose}>
          <Pencil size={18} aria-hidden />
          Edit profile
        </Link>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-soft">Steam ID</dt>
        <dd>{me.steamId}</dd>
        <dt className="text-soft">Price region</dt>
        <dd>{new Intl.DisplayNames("en", { type: "region" }).of(me.country)}</dd>
      </dl>
      <div className="mt-6 grid gap-3">
        <button className="btn" onClick={() => leave(forgetDevice().then(api.signOut))}>
          <LogOut size={18} aria-hidden />
          Sign out
        </button>
        {confirming ? (
          <div className="rounded-control border border-deal p-4">
            <p>The profile, friends, recommendations, folders, intentions, alerts, savings history, shared links and custom tags will be permanently deleted. The Steam wishlist is not affected.</p>
            <button className="btn mt-3 w-full border-deal" onClick={() => leave(forgetDevice().then(api.deleteAccount).then(() => [COLLECTION, VISIT].forEach((key) => localStorage.removeItem(key))))}>
              Permanently delete stored data
            </button>
          </div>
        ) : (
          <button className="btn btn-quiet" onClick={() => setConfirming(true)}>
            <Trash2 size={18} aria-hidden />
            Delete stored data
          </button>
        )}
      </div>
    </Dialog>
  );
}

export function Footer() {
  const [privacy, setPrivacy] = useState(false);
  return (
    <footer className="mt-10 border-t border-line py-6 text-sm text-soft">
      <div className="page flex flex-wrap justify-between gap-x-8 gap-y-2">
        <p>
          Game data and artwork come from Steam. This site is not affiliated with or endorsed by Valve. Steam is a
          trademark of Valve Corporation.
        </p>
        <p className="flex gap-x-5">
          {REPORT_URL && (
            <a href={REPORT_URL} target="_blank" rel="noopener" className="underline hover:text-ink">
              Report a problem
            </a>
          )}
          {/* The address still works by itself, such as in a new tab. */}
          <a href="/privacy" className="underline hover:text-ink touch:py-2" onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || location.pathname === "/privacy") return;
            e.preventDefault();
            setPrivacy(true);
          }}>
            Privacy
          </a>
        </p>
      </div>
      {privacy && (
        <Dialog title="Privacy" size="wide" onClose={() => setPrivacy(false)}>
          <PrivacyText />
        </Dialog>
      )}
    </footer>
  );
}
