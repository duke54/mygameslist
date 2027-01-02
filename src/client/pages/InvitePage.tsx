import { useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { Picture } from "../components/Person";
import { Link, Notice } from "../components/ui";
import { api, ApiError, explain, type Inviter } from "../lib/api";
import { navigate } from "../lib/router";
import type { Library } from "../lib/useLibrary";

/** Loads who sent an invitation link. "gone" means the link was replaced or is incomplete. */
export function useInviter(code: string | undefined): Inviter | "loading" | "gone" | Error {
  const [state, setState] = useState<Inviter | "loading" | "gone" | Error>("loading");
  useEffect(() => {
    if (!code) return;
    api.inviter(code).then(setState, (e) => setState(e instanceof ApiError && e.status === 404 ? "gone" : (e as Error)));
  }, [code]);
  return state;
}

/** What a signed-in person sees after opening an invitation link. */
export function InvitePage({ library, code, say }: { library: Library; code: string; say: (message: string) => void }) {
  const inviter = useInviter(code);
  const [busy, setBusy] = useState(false);
  if (inviter === "loading") {
    return (
      <p role="status" className="page py-10 text-soft">
        Loading the invitation…
      </p>
    );
  }
  if (inviter === "gone" || inviter instanceof Error) {
    return (
      <main>
        <Notice
          title={inviter === "gone" ? "This invitation no longer works" : "The invitation could not be loaded"}
          action={
            <Link to="/friends" className="btn btn-primary">
              Go to friends
            </Link>
          }
        >
          {inviter === "gone" ? "The link may have been replaced. The friend who sent it can share the current one." : explain(inviter)}
        </Notice>
      </main>
    );
  }
  const accept = async () => {
    setBusy(true);
    const done = await library.actions.acceptInvite(code);
    setBusy(false);
    if (!done) return;
    say(`${inviter.name} is now a friend.`);
    navigate("/friends");
  };
  return (
    <main>
      <section className="panel mx-auto my-12 max-w-[520px] p-8 text-center max-sm:mx-4">
        <Picture person={inviter} size={96} />
        <h1 className="mt-4 break-words text-2xl">Become friends with {inviter.name}?</h1>
        <p className="mt-3 text-soft">Friends can recommend games to each other and see each other's profile. Wishlists, folders and tags stay private.</p>
        <button className="btn btn-primary mt-6 w-full" disabled={busy} onClick={accept}>
          <UserPlus size={18} aria-hidden />
          Add {inviter.name.length > 20 ? "friend" : inviter.name}
        </button>
        <Link to="/" className="btn btn-quiet mt-2 w-full">
          Not now
        </Link>
      </section>
    </main>
  );
}
