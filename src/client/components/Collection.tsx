import { useState } from "react";
import { ChevronDown, ChevronUp, FolderPlus, Inbox, PanelRight, ShoppingCart, X } from "lucide-react";
import { hasExtension, startExtension } from "../lib/extension";
import { isAvailable, total } from "../lib/games";
import { startGuide } from "../lib/guideWindows";
import type { Library } from "../lib/useLibrary";
import { GameDialog } from "./GameDialog";
import { PricesDialog } from "./PricesDialog";
import { Art, plural, type Say } from "./ui";

export const DROP_COLLECTION = "collection";
/** The list below, where a held game can be put back. */
export const DROP_LIST = "list";

/**
 * A holding place at the top of every list, like the desk beside a filing cabinet. Games in it
 * are hidden from the lists, but still belong to their folder and return there when they are taken out. It keeps its place while the list scrolls below it.
 */
export function Collection({ library, onSave, onRecommend, say }: { library: Library; onSave: (appids: number[]) => void; onRecommend: (appid: number) => void; say: Say }) {
  const { collection, entries, money, actions, tagNames } = library;
  // Small screens need the room for the list, so there the games are hidden at first.
  const [closed, setClosed] = useState(() => matchMedia("(width < 64rem)").matches);
  const [open, setOpen] = useState<number | null>(null);
  const [prices, setPrices] = useState(false);
  const games = collection.flatMap((id) => entries.get(id) ?? []);
  const sum = total(games);
  const buyable = games.filter(isAvailable);
  const detail = open === null ? undefined : entries.get(open);
  const empty = games.length === 0;
  const useExtension = async () => {
    if (!(await startExtension("Collection", buyable))) say("The extension did not answer. Reload this page and try again.");
  };

  return (
    <div data-top data-still className={`z-10 mt-4 bg-page py-2 lg:sticky lg:top-16 ${empty ? "" : "max-lg:sticky max-lg:top-16"}`}>
      <section aria-label="Collection" data-drop={DROP_COLLECTION} data-says="Add to the Collection" className="rounded-card border-2 border-dashed border-line bg-panel/60 px-3 py-1.5">
        {empty ? (
          <p className="flex min-h-11 items-center gap-3 text-soft">
            <Inbox size={20} className="shrink-0" aria-hidden />
            <span>
              <strong className="text-ink">Collection</strong>
              <span className="touch:hidden">: drag games here to hold them, then buy them or save them as a group.</span>
              <span className="hidden touch:inline">: select games and choose "Collect" to hold them here.</span>
            </span>
          </p>
        ) : (
          <>
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <h2 className="font-body font-semibold">
                Collection<span className="font-medium text-soft">: {plural(games.length, "game")}, </span>
                {money(sum.final)}
                {sum.regular > sum.final && <span className="font-medium text-soft max-sm:hidden"> (saves {money(sum.regular - sum.final)})</span>}
              </h2>
              <div className="flex gap-1.5 max-sm:w-full max-sm:[&>.btn-word]:flex-auto max-sm:[&>.btn-word]:px-2 max-sm:[&>.btn-word>svg]:hidden">
                <button className="btn btn-word btn-small btn-primary px-3" disabled={buyable.length === 0} onClick={() => void startGuide("Collection", buyable)}>
                  <ShoppingCart size={16} aria-hidden />
                  Buy now
                </button>
                {hasExtension() && (
                  <button className="btn btn-icon btn-small" disabled={buyable.length === 0} onClick={() => void useExtension()} aria-label="Buy with the extension" title="Buy with the extension">
                    <PanelRight size={16} aria-hidden />
                  </button>
                )}
                <button className="btn btn-word btn-small px-3" onClick={() => onSave(games.map((g) => g.appid))}>
                  <FolderPlus size={16} aria-hidden />
                  <span>
                    Save<span className="max-[359px]:sr-only"> as group</span>
                  </span>
                </button>
                <button
                  className="btn btn-icon btn-small"
                  aria-label="Clear the collection"
                  title="Clear the collection"
                  onClick={() => {
                    actions.setCollection([]);
                    say("Collection cleared. The games are back in their lists.", { label: "Undo", run: () => actions.setCollection(collection) });
                  }}
                >
                  <X size={16} aria-hidden />
                </button>
                <button className="btn btn-quiet btn-icon btn-small" aria-expanded={!closed} aria-label={closed ? "Show the games" : "Hide the games"} title={closed ? "Show the games" : "Hide the games"} onClick={() => setClosed(!closed)}>
                  {closed ? <ChevronDown size={18} aria-hidden /> : <ChevronUp size={18} aria-hidden />}
                </button>
              </div>
            </div>
            {!closed && (
              // Small screens show one row that moves sideways, larger ones up to two rows.
              <ul data-scroll className="flex gap-2 py-1.5 max-lg:overflow-x-auto lg:max-h-[176px] lg:flex-wrap lg:overflow-y-auto">
                {games.map((g) => (
                  <li key={g.appid} data-held={g.appid} className="relative w-[92px] shrink-0 overflow-hidden rounded-control border border-line bg-raised lg:w-[116px]">
                    <Art src={g.header} name={g.name} className="aspect-[460/215] w-full cursor-grab" />
                    <button className="block w-full truncate px-1.5 py-0.5 text-left text-xs font-semibold hover:text-link hover:underline touch:py-2" title={g.name} onClick={() => {
                        setPrices(false);
                        setOpen(g.appid);
                      }}>
                      {g.name}
                    </button>
                    <button
                      data-remove
                      className="absolute right-0 top-0 flex size-6 items-center justify-center rounded-bl-control bg-page/85 text-soft hover:text-ink touch:size-9"
                      aria-label={`Put ${g.name} back in its list`}
                      title="Put back"
                      onClick={() => actions.setCollection(collection.filter((id) => id !== g.appid))}
                    >
                      <X size={14} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
      {detail && prices && <PricesDialog game={detail} money={money} onClose={() => setOpen(null)} />}
      {detail && !prices && (
        <GameDialog
          entry={detail}
          tagNames={tagNames}
          money={money}
          period={null}
          onPrices={() => setPrices(true)}
          onRecommend={(appid) => {
            setOpen(null);
            onRecommend(appid);
          }}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
