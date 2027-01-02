import { useEffect, useState } from "react";
import { Bell, Gift, Heart, ListPlus, PiggyBank, Target, UserRound, Users, Wallet } from "lucide-react";
import type { Me } from "../../../shared/types";
import { percentOff } from "../../../shared/money";
import { formatDate } from "../../lib/dates";
import { askNewList } from "../../lib/newList";
import { navigate } from "../../lib/router";
import { useStatusNow, useTitle } from "../../lib/status";
import { useTray } from "../../lib/tray";
import { BottomBar, newCount, Pages } from "../Header";
import { Link, plural } from "../ui";
import { windowTitle } from "./ClassicHeader";

/** Pages with the left column, which also hold the panel of the intentions. */
const LISTS = /^\/($|folders|dynamic|recommended|budget|savings|intentions|alerts)/;

/** The bottom of the screen: the status bar of the window, and the taskbar below it. */
export function Taskbar({ me, path }: { me: Me | null; path: string }) {
  const [{ open }, change] = useTray();
  const title = useTitle(path);
  const lists = LISTS.test(path);
  return (
    <>
      <div data-status-place>
        <StatusBar me={me} />
      </div>
      {me && <BottomBar me={me} path={path} />}
      <div data-taskbar className="max-lg:hidden">
        {me && (
          <Pages
            up
            name="Start"
            label={
              <>
                <img src="/favicon.svg" alt="" width={18} height={18} />
                <strong>Start</strong>
              </>
            }
            className="btn px-2.5"
            links={[
              { to: "/", label: "Wishlist", Icon: Heart },
              { to: "/recommended", label: "From friends", Icon: Gift },
              { to: "/intentions", label: "Intentions", Icon: Target },
              { to: () => askNewList(true), label: "New dynamic list", Icon: ListPlus },
              { to: "/budget", label: "Budget planner", Icon: Wallet },
              { to: "/savings", label: "Savings", Icon: PiggyBank },
              { to: "/alerts", label: "Alerts", Icon: Bell },
              { to: "/friends", label: "Friends", Icon: Users },
              { to: "/profile", label: "Edit profile", Icon: UserRound },
            ]}
          />
        )}
        <button className="btn min-w-0 max-w-[420px] justify-start px-3" data-pressed={!(lists && open) || undefined} onClick={() => (lists && open ? change({ open: false }) : scrollTo({ top: 0, behavior: "smooth" }))} title={lists && open ? "Close the intentions" : "Go to the top of the page"}>
          <strong className="truncate">{windowTitle(title)}</strong>
        </button>
        {me && (
          <button className="btn px-3" data-pressed={(lists && open) || undefined} aria-expanded={lists && open} onClick={() => (lists ? change({ open: !open }) : navigate("/intentions"))} title="Shows every intention side by side, to drag games between them">
            <Target size={18} aria-hidden />
            Intentions
          </button>
        )}
        <div data-corner>
          {me && (
            <>
              <Link to="/alerts" title="Alerts">
                <Bell size={18} aria-hidden />
                <span className="sr-only">Alerts</span>
                {newCount(me.newNotices, "alerts")}
              </Link>
              <Link to={me.newRecommendations ? "/recommended" : "/friends"} title="Friends">
                <Users size={18} aria-hidden />
                <span className="sr-only">Friends</span>
                {newCount(me.newRecommendations, "recommendations")}
              </Link>
            </>
          )}
          <Clock />
        </div>
      </div>
    </>
  );
}

/** The totals of the list on the page, where a desktop program has them. */
function StatusBar({ me }: { me: Me | null }) {
  const now = useStatusNow();
  if (!now) {
    return (
      <div data-status>
        <p className="flex-1">{me ? `Signed in as ${me.profile.name}` : "Not signed in"}</p>
      </div>
    );
  }
  const { games, unpriced, regular, final, money, ends } = now;
  const saved = regular - final;
  return (
    <div data-status role="region" aria-label="Totals of this list">
      <p className="flex-1">
        {plural(games, "game")}
        {unpriced > 0 && <span className="max-lg:hidden">, {unpriced.toLocaleString("en")} without a price</span>}
      </p>
      <p className="max-lg:hidden">
        Standard {saved > 0 ? <s>{money(regular)}</s> : money(regular)}
      </p>
      <p className="lg:min-w-40">
        <strong>Now {money(final)}</strong>
      </p>
      <p className="lg:min-w-52">
        Saves {money(saved)}
        {saved > 0 && ` (${percentOff(regular, final)}%)`}
      </p>
      {ends !== null && <p className="max-lg:hidden">First sale ends {formatDate(ends)}</p>}
    </div>
  );
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(timer);
  }, []);
  return (
    <time dateTime={now.toISOString()} title={now.toLocaleDateString("en", { dateStyle: "full" })}>
      {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
    </time>
  );
}
