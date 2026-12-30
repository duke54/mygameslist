import { useMemo, useState } from "react";
import { ListFilter, Pencil, Trash2 } from "lucide-react";
import type { DynamicGroup } from "../../shared/types";
import { Dashboard } from "../components/Dashboard";
import { Folder } from "../components/Folder";
import { RenameDialog } from "../components/RenameDialog";
import { Dialog, type Say } from "../components/ui";
import { navigate } from "../lib/router";
import type { Library } from "../lib/useLibrary";

/** A list of every game that meets its filters, or without `group` the page on which a new one is made. */
export function DynamicPage({ library, group, say }: { library: Library; group: DynamicGroup | null; say: Say }) {
  const { entries, folders, actions } = library;
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null);
  const listed = useMemo(() => [...entries.values()].filter((e) => e.wishlist || folders.has(e.appid) || e.recs.length > 0), [entries, folders]);
  const close = () => setDialog(null);
  return (
    <>
      <Folder
        library={library}
        path={group ? `/dynamic/${group.id}` : "/dynamic"}
        current={group ? `dynamic:${group.id}` : "dynamic"}
        dynamic={{ group }}
        header={(games, state) => (
          <>
            <Dashboard
              library={library}
              name={group?.name ?? "New dynamic list"}
              icon={<ListFilter size={24} className="shrink-0 text-dynamic" aria-hidden />}
              dynamic
              games={games}
              state={state}
              buy={group !== null}
              actions={
                group
                  ? [
                      { label: "Rename", Icon: Pencil, run: () => setDialog("rename"), direct: true },
                      { label: "Delete", Icon: Trash2, run: () => setDialog("delete") },
                    ]
                  : []
              }
              say={say}
            >
              {group && "Defined by its filters. Games join and leave by themselves, and sorting changes nothing about the list."}
            </Dashboard>
            {!group && (
              <p className="mt-3 px-1">
                Choose filters <span className="xl:hidden">with the button "Filters"</span>
                <span className="max-xl:hidden">in the column on the right</span>, then save them. The list fills itself with every game that meets them, from the wishlist and all groups.
              </p>
            )}
          </>
        )}
        listed={listed}
        say={say}
        empty={<p className="text-lg font-semibold">There are no games to choose from yet</p>}
      />
      {group && dialog === "rename" && <RenameDialog what="list" name={group.name} onSave={(name) => actions.updateDynamic(group.id, { name })} onClose={close} />}
      {group && dialog === "delete" && (
        <Dialog title={`Delete "${group.name}"?`} onClose={close}>
          <p className="text-soft">Only the saved filters are removed. The games stay in the folders they are in.</p>
          <button
            className="btn mt-5 w-full border-deal"
            onClick={async () => {
              if (await actions.deleteDynamic(group.id)) {
                navigate("/");
                say(`Dynamic list "${group.name}" deleted.`);
              }
            }}
          >
            <Trash2 size={18} aria-hidden />
            Delete dynamic list
          </button>
        </Dialog>
      )}
    </>
  );
}
