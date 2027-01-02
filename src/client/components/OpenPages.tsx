import { ExternalLink, Gamepad2 } from "lucide-react";
import { OPEN_AT_ONCE, type Buying } from "../lib/useBuying";
import { Dialog, getText, plural } from "./ui";

/** Asks before a click that opens many tabs, and goes on where the browser or the limit stopped. */
export function OpenPages({ buying }: { buying: Buying }) {
  const { pages, count } = buying;
  if (!pages) return null;
  const { left, opened, blocked } = pages;
  const next = Math.min(left.length, OPEN_AT_ONCE);
  const title = blocked ? `The browser blocked ${plural(left.length, "page")}` : opened ? `${opened} of ${count} pages are open` : `Open ${count} store pages?`;
  return (
    <Dialog title={title} onClose={buying.closePages}>
      {blocked ? (
        <>
          <p>{opened ? `${opened} of ${count} pages opened.` : "No page opened."} Browsers allow a site one new tab for each click, unless pop-ups are allowed for it.</p>
          <ol className="mt-3 grid list-decimal gap-1.5 pl-5 text-soft">
            <li>Choose the sign for blocked pop-ups, at the end of the address bar or right below it.</li>
            <li>Allow pop-ups for this site. The browser remembers it.</li>
            <li>Come back here and open the others.</li>
          </ol>
        </>
      ) : opened ? (
        <p className="text-soft">The remaining {plural(left.length, "page")} can follow once the first ones have loaded.</p>
      ) : (
        <p className="text-soft">
          Every page takes a tab of its own, and so many can slow a computer down.{count > OPEN_AT_ONCE && ` They open in steps of at most ${OPEN_AT_ONCE}.`} "{getText(count)}" shows the games one after another in a single tab instead.
        </p>
      )}
      <div className="mt-5 grid gap-2.5">
        <button className="btn btn-primary" onClick={() => buying.openPages(next)}>
          <ExternalLink size={18} aria-hidden />
          {left.length === 1 ? "Open the last page" : next === left.length ? `Open ${opened ? "the other" : "all"} ${next} pages` : `Open the ${opened ? "next" : "first"} ${next} pages`}
        </button>
        {blocked && left.length > 1 && (
          <button className="btn h-auto min-h-11 whitespace-normal" onClick={() => buying.openPages(1)}>
            Open only the next one: {left[0]!.name}
          </button>
        )}
        <button
          className="btn"
          onClick={() => {
            buying.closePages();
            buying.start();
          }}
        >
          <Gamepad2 size={18} aria-hidden />
          Get the games in one tab
        </button>
      </div>
    </Dialog>
  );
}
