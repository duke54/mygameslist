import type { ReactNode } from "react";
import { ChevronDown, GalleryHorizontal, LayoutGrid, Maximize2, SunMoon, Moon, PanelBottom, PanelLeft, PanelTop, Rows3, Shrink, Sun, Swords, Table2, Tags } from "lucide-react";
import { LAYOUTS, useDisplay, type Layout } from "../lib/display";
import { changeTheme, CHOICES, THEMES, useTheme, type Theme } from "../lib/theme";
import { ACTION_PLACES, useActionsPlace, type ActionsPlace } from "../lib/actionsPlace";
import { PLACES, useTray, type TrayPlace } from "../lib/tray";
import { Menu, MENU_ITEM } from "./Menu";

const LAYOUT_ICONS = { rows: Rows3, cards: LayoutGrid, tiles: GalleryHorizontal, grid: Table2, chips: Tags } satisfies Record<Layout, unknown>;
const THEME_ICONS = { system: SunMoon, light: Sun, dark: Moon, inventory: Swords } satisfies Record<Theme, unknown>;
const PLACE_ICONS = { bottom: PanelBottom, left: PanelLeft } satisfies Record<TrayPlace, unknown>;
const ACTION_ICONS = { bottom: PanelBottom, top: PanelTop } satisfies Record<ActionsPlace, unknown>;

/** A line of a menu that chooses one of several things. */
function Choice({ on, icon, name, onPick }: { on: boolean; icon: ReactNode; name: string; onPick: () => void }) {
  return (
    <button role="menuitemradio" aria-checked={on} className={`${MENU_ITEM} ${on ? "bg-tint text-on-tint" : ""}`} onClick={onPick}>
      {icon}
      {name}
    </button>
  );
}

function Part({ title, className = "", children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className={className}>
      <p className="px-3 pt-2 pb-1 text-sm font-semibold text-soft">{title}</p>
      {children}
    </div>
  );
}

function LayoutChoices() {
  const [display, change] = useDisplay();
  return (
    <>
      {(Object.keys(LAYOUTS) as Layout[]).map((layout) => {
        const Icon = LAYOUT_ICONS[layout];
        return <Choice key={layout} on={display.layout === layout} icon={<Icon size={18} aria-hidden />} name={LAYOUTS[layout]} onPick={() => change({ layout })} />;
      })}
      <hr className="my-1.5 border-line" />
      <Choice on={!display.compact} icon={<Maximize2 size={18} aria-hidden />} name="Full size" onPick={() => change({ compact: false })} />
      <Choice on={display.compact} icon={<Shrink size={18} aria-hidden />} name="Compact" onPick={() => change({ compact: true })} />
    </>
  );
}

/** One button for the look of a list: its layout and the size of the games. */
export function DisplayMenu() {
  const [display] = useDisplay();
  const Now = LAYOUT_ICONS[display.layout];
  return (
    <Menu
      name={`Display: ${LAYOUTS[display.layout]}, ${display.compact ? "compact" : "full size"}`}
      className="btn btn-small gap-1 px-2.5"
      label={
        <>
          <Now size={18} aria-hidden />
          <ChevronDown size={14} aria-hidden />
        </>
      }
    >
      <div role="menu" className="grid w-44">
        <LayoutChoices />
      </div>
    </Menu>
  );
}

/** Everything about the look of the site. `lists` adds what only the lists of a member have. */
export function ViewMenu({ lists, className, ...rest }: { lists: boolean; className: string; label?: ReactNode; align?: "left" | "right"; accessKey?: string }) {
  const theme = useTheme();
  const [tray, changeTray] = useTray();
  const [actions, placeActions] = useActionsPlace();
  return (
    <Menu name="View" className={className} label="View" align="right" {...rest}>
      <div role="menu" className="max-h-[calc(100dvh-80px)] w-60 overflow-y-auto pb-1">
        <Part title="Appearance">
          {CHOICES.map((t) => {
            const Icon = THEME_ICONS[t];
            return <Choice key={t} on={theme === t} icon={<Icon size={18} aria-hidden />} name={THEMES[t]} onPick={() => changeTheme(t)} />;
          })}
        </Part>
        {lists && (
          <Part title="Lists">
            <LayoutChoices />
          </Part>
        )}
        {lists && (
          <Part title="Actions for selected games" className="max-lg:hidden">
            {(Object.keys(ACTION_PLACES) as ActionsPlace[]).map((place) => {
              const Icon = ACTION_ICONS[place];
              return <Choice key={place} on={actions === place} icon={<Icon size={18} aria-hidden />} name={ACTION_PLACES[place]} onPick={() => placeActions(place)} />;
            })}
          </Part>
        )}
        {lists && (
          <Part title="Place of the intentions" className="max-lg:hidden">
            {(Object.keys(PLACES) as TrayPlace[]).map((place) => {
              const Icon = PLACE_ICONS[place];
              return <Choice key={place} on={tray.place === place} icon={<Icon size={18} aria-hidden />} name={PLACES[place]} onPick={() => changeTray({ place })} />;
            })}
          </Part>
        )}
      </div>
    </Menu>
  );
}
