import { useState } from "react";
import { Castle, Cat, Crown, Gamepad2, Ghost, Rocket, Skull, Sword, type LucideIcon } from "lucide-react";
import type { Profile, ProfileColor, ProfilePicture } from "../../shared/types";

export const PICTURES: Record<Exclude<ProfilePicture, "steam">, { icon: LucideIcon; label: string }> = {
  gamepad: { icon: Gamepad2, label: "Gamepad" },
  sword: { icon: Sword, label: "Sword" },
  rocket: { icon: Rocket, label: "Rocket" },
  ghost: { icon: Ghost, label: "Ghost" },
  castle: { icon: Castle, label: "Castle" },
  cat: { icon: Cat, label: "Cat" },
  crown: { icon: Crown, label: "Crown" },
  skull: { icon: Skull, label: "Skull" },
};

/** The colours themselves are set in theme.css. */
export const COLORS: Record<ProfileColor, { label: string; fill: string; from: string }> = {
  violet: { label: "Violet", fill: "bg-player-violet", from: "from-player-violet" },
  blue: { label: "Blue", fill: "bg-player-blue", from: "from-player-blue" },
  teal: { label: "Teal", fill: "bg-player-teal", from: "from-player-teal" },
  green: { label: "Green", fill: "bg-player-green", from: "from-player-green" },
  amber: { label: "Amber", fill: "bg-player-amber", from: "from-player-amber" },
  rose: { label: "Rose", fill: "bg-player-rose", from: "from-player-rose" },
};

type Look = Pick<Profile, "picture" | "image" | "color">;

/** A person's picture. Always shown beside their name, so screen readers skip it. */
export function Picture({ person, size = 40, className = "" }: { person: Look; size?: number; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const { image, color } = person;
  const box = `inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full text-white ${COLORS[color].fill} ${className}`;
  const Icon = PICTURES[person.picture === "steam" ? "gamepad" : person.picture].icon;
  return (
    <span aria-hidden className={box} style={{ width: size, height: size }}>
      {image && failed !== image ? (
        // The colour stays visible as a ring around the photo.
        <img src={image} alt="" className="size-[calc(100%-4px)] rounded-full object-cover" onError={() => setFailed(image)} />
      ) : (
        <Icon size={Math.round(size * 0.56)} />
      )}
    </span>
  );
}

/** "Alex", "Alex and Sam" or "Alex, Sam and 3 others". */
export function nameList(names: string[]): string {
  if (names.length <= 2) return names.join(" and ");
  return names.length === 3
    ? `${names[0]}, ${names[1]} and ${names[2]}`
    : `${names[0]}, ${names[1]} and ${names.length - 2} others`;
}
