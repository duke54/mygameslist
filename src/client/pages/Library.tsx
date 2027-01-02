import { useEffect, type ReactNode } from "react";
import type { Me } from "../../shared/types";
import { INVITE, redirect } from "../lib/router";
import { COLLECTION_ID } from "../lib/intentions";
import { askNew, useNewItem } from "../lib/newItem";
import { changeTray } from "../lib/tray";
import { Footer } from "../components/Header";
import { Link, Notice, type Say } from "../components/ui";
import { GameWindow } from "../components/GameWindow";
import { NewGroupDialog } from "../components/GroupDialogs";
import { AreaDialog } from "../components/Intentions";
import { NewListDialog } from "../components/NewListDialog";
import { Workspace } from "../components/Workspace";
import { PRIVACY_SETTINGS_URL } from "../lib/links";
import { useLibrary, type Library as Loaded } from "../lib/useLibrary";
import { AlertsPage } from "./AlertsPage";
import { BudgetPage } from "./BudgetPage";
import { DynamicPage } from "./DynamicPage";
import { FriendPage } from "./FriendPage";
import { FriendsPage } from "./FriendsPage";
import { GroupPage } from "./GroupPage";
import { IntentionPage } from "./IntentionPage";
import { InvitePage } from "./InvitePage";
import { ProfilePage } from "./ProfilePage";
import { SavingsPage } from "./SavingsPage";
import { RecommendedPage, WishlistPage } from "./WishlistPage";

interface Props {
  me: Me;
  path: string;
  say: Say;
  onMe: (part: Partial<Me>) => void;
}

/** Holds the loaded wishlist and groups, so moving between pages does not load them again. */
export function Library(props: Props) {
  const library = useLibrary(props.me, props.say);
  const asked = useNewItem();
  const making = library.status === "ready" ? asked : null;
  const close = () => askNew(null);
  return (
    <>
      <Pages {...props} library={library} />
      {library.status === "ready" && <GameWindow library={library} say={props.say} />}
      {making === "folder" && <NewGroupDialog library={library} parent={null} say={props.say} onClose={close} />}
      {making === "list" && <NewListDialog library={library} say={props.say} onClose={close} />}
      {making === "intention" && <AreaDialog library={library} area={null} say={props.say} onClose={close} />}
    </>
  );
}

/** Leads to the wishlist, and does something there. */
function ToWishlist({ and }: { and?: () => void }) {
  useEffect(() => {
    redirect("/");
    and?.();
  }, []);
  return null;
}

function Pages({ me, path, say, onMe, library }: Props & { library: Loaded }) {
  const whole = (page: ReactNode) => (
    <>
      {page}
      <Footer />
    </>
  );

  if (library.status === "loading") {
    return whole(
      <main className="page py-10" aria-busy="true">
        <p role="status" className="text-soft">
          Loading the wishlist from Steam…
        </p>
        <div className="mt-6 grid gap-3">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="h-[52px] rounded-card bg-panel animate-pulse" />
          ))}
        </div>
      </main>,
    );
  }
  if (library.status === "failed") {
    return whole(
      <main>
        <Notice
          title="The wishlist could not be loaded"
          action={
            <button className="btn btn-primary" onClick={library.retry}>
              Try again
            </button>
          }
        >
          {library.error}
        </Notice>
      </main>,
    );
  }

  /** Lists of games share one frame, which stays in place while the list inside it changes. */
  const framed = (current: string | null, page: ReactNode) => (
    <Workspace library={library} current={current} say={say}>
      {page}
    </Workspace>
  );
  // Messages about intentions lead here: to the wishlist, with the intentions open.
  if (path === "/intentions") return framed("all", <ToWishlist and={() => changeTray({ open: true })} />);
  const areaId = /^\/intentions\/([\w-]+)$/.exec(path)?.[1];
  if (areaId) {
    const area = library.areas.find((a) => a.id === areaId);
    if (area || areaId === COLLECTION_ID) return framed(`area:${areaId}`, <IntentionPage key={areaId} library={library} area={area ?? null} say={say} />);
    // The intention was deleted.
    return framed("all", <ToWishlist />);
  }
  const groupId = /^\/folders\/([\w-]+)$/.exec(path)?.[1];
  const group = library.groups.find((g) => g.id === groupId);
  if (group) return framed(group.id, <GroupPage key={group.id} library={library} group={group} say={say} />);
  const dynamicId = /^\/dynamic\/([\w-]+)$/.exec(path)?.[1];
  const dynamic = library.dynamicGroups.find((g) => g.id === dynamicId);
  if (dynamic) return framed(`dynamic:${dynamic.id}`, <DynamicPage key={dynamic.id} library={library} group={dynamic} say={say} />);
  if (path === "/dynamic") return framed("all", <ToWishlist and={() => askNew("list")} />);
  const invite = INVITE.exec(path)?.[1];
  if (invite) return whole(<InvitePage key={invite} library={library} code={invite} say={say} />);
  if (path === "/profile") return whole(<ProfilePage library={library} me={me} say={say} onSaved={(profile) => onMe({ profile })} />);
  if (path === "/budget") return framed("budget", <BudgetPage library={library} say={say} />);
  if (path === "/savings") return framed("savings", <SavingsPage library={library} say={say} />);
  if (path === "/alerts") return framed("alerts", <AlertsPage library={library} say={say} onSeen={() => onMe({ newNotices: 0 })} />);
  if (path === "/friends") return whole(<FriendsPage library={library} me={me} say={say} />);
  const friendId = /^\/friends\/(\w+)$/.exec(path)?.[1];
  const friend = library.friends.find((f) => f.id === friendId);
  if (friend) return whole(<FriendPage key={friend.id} library={library} friend={friend} say={say} />);
  if (path === "/recommended") {
    return framed("recommended", <RecommendedPage key={path} library={library} say={say} onSeen={() => onMe({ newRecommendations: 0 })} />);
  }
  if (path !== "/" && path !== "/unsorted") {
    return whole(
      <main>
        <Notice
          title="This page does not exist"
          action={
            <Link to="/" className="btn btn-primary">
              Go to the wishlist
            </Link>
          }
        >
          The folder may have been deleted, the friend may have been removed, or the address may be incomplete.
        </Notice>
      </main>,
    );
  }
  if (library.wishlist.length === 0 && library.groups.length === 0) {
    return whole(
      <main>
        <Notice
          title="No wishlist games were found"
          action={
            <>
              <a className="btn btn-primary" href={PRIVACY_SETTINGS_URL} target="_blank" rel="noopener">
                Open Steam privacy settings
              </a>
              <button className="btn" onClick={library.retry}>
                Check again
              </button>
            </>
          }
        >
          <p>
            The wishlist is either empty or private. Steam gives the same answer in both cases. To make it visible, set
            "Game details" to "Public" in the Steam privacy settings.
          </p>
        </Notice>
      </main>,
    );
  }
  const unsorted = path === "/unsorted";
  return framed(unsorted ? null : "all", <WishlistPage key={path} library={library} unsorted={unsorted} say={say} />);
}
