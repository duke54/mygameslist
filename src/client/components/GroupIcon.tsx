import { lazy, Suspense } from "react";
import { Folder, FolderOpen } from "lucide-react";

/** The colours that an icon can have. Without one, it has the colour of links. */
export const ICON_COLORS = { blue: "#6ea8ff", teal: "#38d9d0", green: "#4ade80", amber: "#fbbf24", orange: "#fb923c", red: "#ff5d73", pink: "#f58ad8", silver: "#c5cbe0" } as const;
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
