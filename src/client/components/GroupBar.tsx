import { useMemo, useState } from "react";
import { FolderInput, Merge, Send, Shapes, Gamepad2, Trash2, X } from "lucide-react";
import { LIMITS, type Group } from "../../shared/types";
import { branch, canLieIn, pathTo, tree } from "../../shared/tree";
import { pathName, WISHLIST_ALL } from "../lib/folders";
import { total, type Entry } from "../lib/games";
import { outermost, useGroupSelection } from "../lib/groupSelection";
import { navigate } from "../lib/router";
import { useBuying } from "../lib/useBuying";
import type { Library } from "../lib/useLibrary";
import { groupChoices } from "./GroupDialogs";
import { IconDialog } from "./IconDialog";
import { PickDialog } from "./PickDialog";
import { RecommendDialog } from "./RecommendDialog";
import { Dialog, plural, type Say } from "./ui";

const TOP = "top";

/** What can be done with all selected groups at once. It stays at the bottom of the window. */
export function GroupBar({ library, current, say }: { library: Library; /** The group on the page. */ current: string | null; say: Say }) {
  const { groups, branches, actions, money } = library;
  const { ids, clear, setOn } = useGroupSelection();
  const [dialog, setDialog] = useState<"move" | "merge" | "icon" | "recommend" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  /** In the order of the tree, so that a group comes before those inside it. */
  const chosen = useMemo(() => tree(groups).flatMap(({ group }) => (ids.has(group.id) ? group : [])), [groups, ids]);
  const roots = useMemo(() => outermost(groups, ids), [groups, ids]);
  const games = useMemo(() => [...new Map(roots.flatMap((g) => branches.get(g.id) ?? []).map((e) => [e.appid, e] as const)).values()] as Entry[], [roots, branches]);
  const buying = useBuying(chosen.length === 1 ? chosen[0]!.name : plural(chosen.length, "folder"), games, say);
  if (chosen.length === 0) return null;

  const sum = total(games);
  const close = () => setDialog(null);
  const done = () => {
    setOn(false);
    close();
  };
  const names = (list: Group[]) => (list.length <= 6 ? list.map((g) => `"${g.name}"`).join(", ") : `${list.slice(0, 5).map((g) => `"${g.name}"`).join(", ")} and ${list.length - 5} more`);

  /** Deletes groups from the top down, so that what they hold moves up once and not through each of them. */
  const remove = async (list: Group[]) => {
    const gone = new Set(list.map((g) => g.id));
    // A page of a deleted group makes way for the nearest one that stays.
    if (current && gone.has(current)) navigate(`/${pathTo(groups, current).filter((g) => !gone.has(g.id)).slice(-1).map((g) => `folders/${g.id}`).join("")}`);
    let deleted = 0;
    for (const g of list) {
      if (!(await actions.deleteGroup(g.id))) break;
      deleted += 1;
    }
    return deleted;
  };
  const merge = async (target: string, name: string) => {
    const all = roots.flatMap((g) => branch(groups, g.id)).filter((g) => g.id !== target);
    const deleted = await remove(all);
    if (deleted === all.length) say(`${plural(games.length, "game")} are together in "${name}" now.`);
    done();
    navigate(`/folders/${target}`);
    return true;
  };
  const button = "btn icon-only max-sm:min-w-11";
  return (
    <section data-still aria-label="Selected folders" className="border-t border-link bg-raised">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 max-[359px]:px-2">
        <p className="font-semibold">
          {plural(chosen.length, "folder")} selected, {plural(games.length, "game")}, <span className="text-lg font-bold">{money(sum.final)}</span>
          {sum.regular > sum.final && <span className="text-soft"> (saves {money(sum.regular - sum.final)})</span>}
        </p>
        <div className="flex flex-wrap items-center gap-2 max-[359px]:gap-1.5">
          <button className={`${button} btn-primary`} disabled={buying.count === 0} onClick={buying.start} title="Get the games of these folders">
            <Gamepad2 size={18} aria-hidden />
            <span className="max-sm:sr-only">Get games</span>
          </button>
          <button className={button} onClick={() => setDialog("move")} title="Move into a folder">
            <FolderInput size={18} aria-hidden />
            <span className="max-xl:sr-only">Move into…</span>
          </button>
          <button className={button} disabled={chosen.length < 2} onClick={() => setDialog("merge")} title="Merge into one folder">
            <Merge size={18} aria-hidden />
            <span className="max-xl:sr-only">Merge</span>
          </button>
          <button className={button} onClick={() => setDialog("icon")} title="Change the icon">
            <Shapes size={18} aria-hidden />
            <span className="max-xl:sr-only">Icon</span>
          </button>
          <button className={button} disabled={games.length === 0} onClick={() => setDialog("recommend")} title="Recommend the games to friends">
            <Send size={18} aria-hidden />
            <span className="max-xl:sr-only">Recommend</span>
          </button>
          <button className={button} onClick={() => setDialog("delete")} title="Delete">
            <Trash2 size={18} aria-hidden />
            <span className="max-sm:sr-only">Delete</span>
          </button>
          <button className="btn btn-quiet btn-icon icon-only" onClick={() => setOn(false)} aria-label="Clear the selection" title="Clear the selection">
            <X size={18} aria-hidden />
          </button>
        </div>
      </div>

      {dialog === "move" && (
        <PickDialog
          title={`Move ${plural(roots.length, "folder")} into`}
          note={roots.length < chosen.length ? "Folders inside another selected one stay in it." : undefined}
          choices={[
            ...(roots.some((g) => g.parent !== null) ? [{ key: TOP, name: WISHLIST_ALL, note: "In no other folder" }] : []),
            ...tree(groups)
              .filter(({ group: g }) => roots.every((r) => canLieIn(groups, r.id, g.id)) && roots.some((r) => r.parent !== g.id))
              .map(({ group: g }) => ({ key: g.id, name: pathName(groups, g.id), note: plural(branches.get(g.id)?.length ?? 0, "game") })),
          ]}
          onPick={async (key) => {
            const to = key === TOP ? null : key;
            for (const g of roots) if (g.parent !== to && !(await actions.placeGroup(g.id, to, null))) return null;
            say(to === null ? `${plural(roots.length, "folder")} moved directly under "${WISHLIST_ALL}".` : `${plural(roots.length, "folder")} moved into "${groups.find((g) => g.id === to)?.name}".`);
            clear();
            return true;
          }}
          onClose={close}
        />
      )}
      {dialog === "merge" && (
        <PickDialog
          title={`Merge ${plural(chosen.length, "folder")}`}
          note={`All ${plural(games.length, "game")} go into one folder. The selected folders, and those inside them, are deleted with their alerts and shared links. The folder that is chosen stays.`}
          newLabel="New folder"
          maxLength={LIMITS.nameLength}
          choices={groupChoices(library, { wishlist: false })}
          onCreate={async (name) => {
            const made = await actions.createGroup(name, games.map((e) => e.appid));
            return made && merge(made.id, made.name);
          }}
          onPick={async (key) => (await actions.moveGames(games.map((e) => e.appid), key)) && merge(key, groups.find((g) => g.id === key)!.name)}
          onClose={close}
        />
      )}
      {dialog === "icon" && (
        <IconDialog
          title={`Icon for ${plural(chosen.length, "folder")}`}
          icon={chosen.every((g) => g.icon === chosen[0]!.icon) ? chosen[0]!.icon : null}
          onSave={async (icon) => {
            for (const g of chosen) if (!(await actions.updateGroup(g.id, { icon }))) return null;
            clear();
            return true;
          }}
          onClose={close}
        />
      )}
      {dialog === "recommend" && <RecommendDialog library={library} appids={games.map((e) => e.appid)} say={say} onDone={clear} onClose={close} />}
      {dialog === "delete" && (
        <Dialog title={`Delete ${plural(chosen.length, "folder")}?`} onClose={close}>
          <p>{names(chosen)}</p>
          <p className="mt-2 text-soft">
            The {chosen.length === 1 ? "folder is" : "folders are"} removed with {chosen.length === 1 ? "its alert and shared link" : "their alerts and shared links"}. {chosen.length === 1 ? "Its" : "Their"} games and the folders inside that are not selected move up to the folder around {chosen.length === 1 ? "it" : "them"}, or to the wishlist. This cannot be undone.
          </p>
          <button
            className="btn mt-5 w-full border-deal"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const deleted = await remove(chosen);
              setBusy(false);
              if (deleted) say(`${plural(deleted, "folder")} deleted.`);
              if (deleted === chosen.length) done();
            }}
          >
            <Trash2 size={18} aria-hidden />
            Delete {plural(chosen.length, "folder")}
          </button>
        </Dialog>
      )}
    </section>
  );
}
