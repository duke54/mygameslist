import type { IconColor } from "./GroupIcon";
import Drawing, { iconName, SECTIONS } from "./IconSet";

/** Every icon in its section, or those that a search finds. */
export default function IconChoices({ text, chosen, color, onChoose }: { text: string; chosen: string; color: IconColor | null; onChoose: (name: string) => void }) {
  const wanted = text.trim().toLowerCase();
  const sections = SECTIONS.map(({ title, icons }) => {
    const all = Object.entries(icons);
    // A search for "animals" shows that whole section.
    const hits = !wanted || title.toLowerCase().includes(wanted) ? all : all.filter(([, { label }]) => (wanted.length === 1 ? label.toLowerCase().split(" ").includes(wanted) : label.toLowerCase().includes(wanted)));
    return { title, hits };
  }).filter(({ hits }) => hits.length > 0);
  if (sections.length === 0) return <p className="p-3 text-soft">No icon has this name.</p>;
  return sections.map(({ title, hits }) => (
    <section key={title} aria-label={title} className="mb-3 last:mb-0">
      <h3 className="px-1 pb-1 font-body text-sm font-semibold text-soft">{title}</h3>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1">
        {hits.map(([key, { label, painted }]) => {
          const name = iconName(title, key);
          return (
            <button
              key={key}
              type="button"
              title={label}
              aria-label={label}
              aria-pressed={chosen === name}
              className={`flex h-11 items-center justify-center rounded-control border ${chosen === name ? "border-link bg-tint text-on-tint" : "border-transparent hover:border-line hover:bg-raised"}`}
              onClick={() => onChoose(name)}
            >
              <Drawing icon={color && !painted ? `${name}.${color}` : name} size={26} />
            </button>
          );
        })}
      </div>
    </section>
  ));
}
