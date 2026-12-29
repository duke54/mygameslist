import { useMemo, useState } from "react";
import { ListFilter, Pencil, Trash2 } from "lucide-react";
import type { DynamicGroup } from "../../shared/types";
import { Folder } from "../components/Folder";
import { GroupSummary } from "../components/GroupSummary";
import { RenameDialog } from "../components/RenameDialog";
import { Dialog, type Say } from "../components/ui";
import { navigate } from "../lib/router";
import type { Library } from "../lib/useLibrary";

/** A group that holds every game that meets its criteria, or without `group` the page on which a new one is made. */
export function DynamicPage({ library, group, say }: { library: Library; group: DynamicGroup | null; say: Say }) {
  const { entries, folders, money, actions } = library;
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null);
  const listed = useMemo(() => [...entries.values()].filter((e) => e.wishlist || folders.has(e.appid) || e.recs.length > 0), [entries, folders]);
  const close = () => setDialog(null);
  const badge = (
    <p className="mb-1 flex items-center gap-2 font-semibold text-dynamic">
      <ListFilter size={18} aria-hidden />
      Dynamic group
    </p>
  );

  return (
    <>
      <Folder
        library={library}
        path={group ? `/dynamic/${group.id}` : "/dynamic"}
        current={group ? `dynamic:${group.id}` : "dynamic"}
        dynamic={{ group }}
        header={(games) =>
          group ? (
            <GroupSummary boxed above={badge} name={group.name} games={games} money={money} say={say}>
              <p className="mt-2 max-w-[60ch] text-soft">Games join and leave by themselves as prices, reviews, tags and folders change.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button className="btn" onClick={() => setDialog("rename")}>
                  <Pencil size={18} aria-hidden />
                  Rename
                </button>
                <button className="btn" onClick={() => setDialog("delete")}>
                  <Trash2 size={18} aria-hidden />
                  Delete
                </button>
              </div>
            </GroupSummary>
          ) : (
            <section className="panel border-l-4 border-l-dynamic p-5 sm:p-7">
              {badge}
              <h1 className="text-[clamp(1.9rem,4.2vw,3.1rem)]">New dynamic group</h1>
              <p className="mt-2 max-w-[60ch] sm:text-lg">Choose filters and sorting below, then save them. The group fills itself with every game that meets the criteria, from the wishlist and all groups.</p>
            </section>
          )
        }
        listed={listed}
        say={say}
        empty={<p className="text-lg font-semibold">There are no games to choose from yet</p>}
      />
      {group && dialog === "rename" && <RenameDialog name={group.name} onSave={(name) => actions.updateDynamic(group.id, { name })} onClose={close} />}
      {group && dialog === "delete" && (
        <Dialog title={`Delete "${group.name}"?`} onClose={close}>
          <p className="text-soft">Only the saved criteria are removed. The games stay in the folders they are in.</p>
          <button
            className="btn mt-5 w-full border-deal"
            onClick={async () => {
              if (await actions.deleteDynamic(group.id)) {
                navigate("/");
                say(`Dynamic group "${group.name}" deleted.`);
              }
            }}
          >
            <Trash2 size={18} aria-hidden />
            Delete dynamic group
          </button>
        </Dialog>
      )}
    </>
  );
}
