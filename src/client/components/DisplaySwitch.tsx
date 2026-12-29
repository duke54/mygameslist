import { GalleryHorizontal, LayoutGrid, Rows3, Shrink, Table2, Tags } from "lucide-react";
import { LAYOUTS, type Display, type Layout } from "../lib/display";

const ICONS = { rows: Rows3, cards: LayoutGrid, tiles: GalleryHorizontal, grid: Table2, chips: Tags } satisfies Record<Layout, unknown>;

export function DisplaySwitch({ display, onChange }: { display: Display; onChange: (part: Partial<Display>) => void }) {
  const look = (on: boolean) => (on ? "border-primary bg-primary/25 text-ink" : "border-transparent text-soft hover:text-ink");
  const item = "flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-control border px-2 text-sm font-semibold touch:min-h-11 touch:min-w-11";
  return (
    <div className="flex w-full items-center justify-end gap-2">
      {/* Names the choice where the buttons have room for icons only. */}
      <span aria-hidden className="mr-auto pl-3 text-sm leading-tight text-soft max-[359px]:hidden xl:hidden">
        {LAYOUTS[display.layout]}
        {display.compact && <span className="block">compact</span>}
      </span>
      <div role="group" aria-label="Layout" className="flex rounded-control border border-line bg-panel p-0.5">
        {(Object.keys(LAYOUTS) as Layout[]).map((layout) => {
          const Icon = ICONS[layout];
          const on = display.layout === layout;
          return (
            <button key={layout} className={`${item} ${look(on)}`} aria-pressed={on} aria-label={LAYOUTS[layout]} title={LAYOUTS[layout]} onClick={() => onChange({ layout })}>
              <Icon size={18} aria-hidden />
              <span className="max-xl:hidden">{LAYOUTS[layout]}</span>
            </button>
          );
        })}
      </div>
      <button className={`${item} border-line! bg-panel ${display.compact ? "border-primary! bg-primary/25" : "text-soft hover:text-ink"}`} aria-pressed={display.compact} aria-label="Compact" title="Compact" onClick={() => onChange({ compact: !display.compact })}>
        <Shrink size={18} aria-hidden />
        <span className="max-xl:hidden">Compact</span>
      </button>
    </div>
  );
}
