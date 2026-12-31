import { lazy, Suspense } from "react";
import { Folder, FolderOpen } from "lucide-react";

/** The colours that an icon can have. Without one, it has the colour of links. */
export const ICON_COLORS = {
  blue: "light-dark(#2f80ed, #6ea8ff)",
  teal: "light-dark(#0d9488, #38d9d0)",
  green: "light-dark(#15924a, #4ade80)",
  amber: "light-dark(#a87700, #fbbf24)",
  orange: "light-dark(#e2620e, #fb923c)",
  red: "light-dark(#e11d48, #ff5d73)",
  pink: "light-dark(#d13fae, #f58ad8)",
  silver: "light-dark(#717a96, #c5cbe0)",
} as const;
export type IconColor = keyof typeof ICON_COLORS;

/** Takes "cat.red" apart. */
export function iconParts(icon: string): [name: string, color: IconColor | null] {
  const [name = "", color = ""] = icon.split(".");
  return [name, Object.hasOwn(ICON_COLORS, color) ? (color as IconColor) : null];
}

// The drawings are loaded with the first group that has one, or with the window to choose from.
const Drawing = lazy(() => import("./IconSet"));

interface Props {
  icon: string | null;
  size?: number;
  /** For folders that show the groups inside them in the column. */
  open?: boolean;
  className?: string;
}

/** The icon that was chosen for a group, or a folder. */
export function GroupIcon({ icon, size = 18, open = false, className = "" }: Props) {
  const Shape = open ? FolderOpen : Folder;
  const folder = <Shape size={size} className={`shrink-0 fill-link/20 text-link ${className}`} aria-hidden />;
  if (!icon) return folder;
  return (
    <Suspense fallback={folder}>
      <Drawing icon={icon} size={size} className={className} fallback={folder} />
    </Suspense>
  );
}
