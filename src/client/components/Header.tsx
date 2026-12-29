import { useState } from "react";
import { LogOut, Trash2, UserRound } from "lucide-react";
import type { Me } from "../../shared/types";
import { api, explain } from "../lib/api";
import { Dialog, Link } from "./ui";

export function Logo() {
  return (
    <Link to="/" className="flex min-h-11 items-center gap-2.5 whitespace-nowrap font-display text-lg max-[359px]:text-base text-ink">
      <img src="/favicon.svg" alt="" width={30} height={30} />
      My Games List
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
          <button className="btn btn-quiet" onClick={() => setOpen(true)}>
            <UserRound size={18} aria-hidden />
            Account
          </button>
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
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-soft">Steam ID</dt>
        <dd>{me.steamId}</dd>
        <dt className="text-soft">Price region</dt>
        <dd>{new Intl.DisplayNames("en", { type: "region" }).of(me.country)}</dd>
      </dl>
      <div className="mt-6 grid gap-3">
        <button className="btn" onClick={() => leave(api.signOut())}>
          <LogOut size={18} aria-hidden />
          Sign out
        </button>
        {confirming ? (
          <div className="rounded-control border border-deal p-4">
            <p>All groups, shared links and custom tags will be permanently deleted. The Steam wishlist is not affected.</p>
            <button className="btn mt-3 w-full border-deal" onClick={() => leave(api.deleteAccount())}>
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
        <Link to="/privacy" className="underline hover:text-ink">
          Privacy
        </Link>
      </div>
    </footer>
  );
}
