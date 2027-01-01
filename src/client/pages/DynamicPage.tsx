import { useMemo, useState } from "react";
import { ListFilter, Pencil, Trash2 } from "lucide-react";
import type { DynamicGroup } from "../../shared/types";
import { Dashboard } from "../components/Dashboard";
import { Folder } from "../components/Folder";
import { RenameDialog } from "../components/RenameDialog";
import { Dialog, type Say } from "../components/ui";
import { navigate } from "../lib/router";
import type { Library } from "../lib/useLibrary";

/** A list of every game that meets its filters. A new one is made in components/NewListDialog.tsx. */
export function DynamicPage({ library, group, say }: { library: Library; group: DynamicGroup; say: Say }) {
  const { entries, folders, actions } = library;
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null);
  const listed = useMemo(() => [...entries.values()].filter((e) => e.wishlist || folders.has(e.appid) || e.recs.length > 0), [entries, folders]);
  const close = () => setDialog(null);
  return (
    <>
      <Folder
        library={library}
        path={`/dynamic/${group.id}`}
        current={`dynamic:${group.id}`}
        dynamic={{ group }}
        header={(games, state) => (
          <Dashboard
            library={library}
            name={group.name}
            icon={<ListFilter size={24} className="shrink-0 text-dynamic" aria-hidden />}
            games={games}
            state={state}
            buy
            actions={[
              { label: "Rename", Icon: Pencil, run: () => setDialog("rename"), direct: true },
              { label: "Delete", Icon: Trash2, run: () => setDialog("delete") },
            ]}
            say={say}
          >
            Defined by its filters. Games join and leave by themselves, and sorting changes nothing about the list.
          </Dashboard>
        )}
        listed={listed}
        say={say}
        empty={<p className="text-lg font-semibold">There are no games to choose from yet</p>}
      />
      {dialog === "rename" && <RenameDialog what="list" name={group.name} onSave={(name) => actions.updateDynamic(group.id, { name })} onClose={close} />}
      {dialog === "delete" && (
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
