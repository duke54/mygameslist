import { useState } from "react";
import { Bell, LogOut, Pencil, Trash2, Users } from "lucide-react";
import type { Me } from "../../shared/types";
import { api, explain } from "../lib/api";
import { forgetDevice } from "../lib/push";
import { COLLECTION } from "../lib/useLibrary";
import { VISIT } from "../lib/visits";
import { Picture } from "./Person";
import { REPORT_URL, isTestSite } from "../site";
import { Dialog, Link, plural } from "./ui";

/** A number beside an icon. On phones it sits on the corner of the icon, where it takes no width. */
const COUNT = "rounded-full bg-deal px-2 text-sm font-bold text-on-deal max-sm:absolute max-sm:top-0 max-sm:right-0 max-sm:px-1.5 max-sm:text-xs";

export function Logo() {
  return (
    <Link to="/" className="flex min-h-11 items-center gap-2.5 whitespace-nowrap font-display text-lg max-[359px]:gap-1.5 max-[359px]:text-sm text-ink">
      <img src="/favicon.svg" alt="" width={30} height={30} />
      My Games List
      {isTestSite(import.meta.env.MODE) && <span className="rounded-control border border-dynamic px-1.5 py-0.5 font-body text-xs font-semibold text-dynamic max-[359px]:hidden">Test</span>}
    </Link>
  );
}

export function Header({ me, say }: { me: Me | null; say: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-page">
      <div className="page flex h-16 items-center justify-between gap-4">
        <Logo />
        {me && (
          <div className="flex items-center gap-1">
            <Link to="/alerts" className="btn btn-quiet relative max-sm:min-w-11 max-sm:px-2">
              <Bell size={20} aria-hidden />
              <span className="max-sm:sr-only">Alerts</span>
              {me.newNotices > 0 && (
                <span className={COUNT}>
                  {me.newNotices}
                  <span className="sr-only"> new</span>
                </span>
              )}
            </Link>
            <Link to={me.newRecommendations ? "/recommended" : "/friends"} className="btn btn-quiet relative max-sm:min-w-11 max-sm:px-2">
              <Users size={20} aria-hidden />
              <span className="max-sm:sr-only">Friends</span>
              {me.newRecommendations > 0 && (
                <span className={COUNT}>
                  {me.newRecommendations}
                  <span className="sr-only"> new {plural(me.newRecommendations, "recommendation").replace(/^\S+ /, "")}</span>
                </span>
              )}
            </Link>
            <button className="btn btn-quiet max-sm:min-w-11 max-sm:px-1" onClick={() => setOpen(true)}>
              <Picture person={me.profile} size={30} />
              <span className="max-sm:sr-only">Account</span>
            </button>
          </div>
        )}
      </div>
      {me && open && <AccountDialog me={me} say={say} onClose={() => setOpen(false)} />}
    </header>
  );
}

function AccountDialog({ me, say, onClose }: { me: Me; say: (message: string) => void; onClose: () => void }) {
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
            <p>The profile, friends, recommendations, groups, alerts, purchase history, shared links and custom tags will be permanently deleted. The Steam wishlist is not affected.</p>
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
  return (
    <footer className="mt-16 border-t border-line py-8 text-sm text-soft">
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
          <Link to="/privacy" className="underline hover:text-ink">
            Privacy
          </Link>
        </p>
      </div>
    </footer>
  );
}
