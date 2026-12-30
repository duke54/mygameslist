import { GAME_KINDS, SYSTEMS, type GameKind, type System } from "../../shared/types";

/** The choices of the filter column, with the names and the order that Steam's own search has. */

export const KIND_NAMES: Record<GameKind, string> = {
  game: "Games",
  software: "Software",
  dlc: "Downloadable Content",
  demo: "Demos",
  soundtrack: "Soundtracks",
  playtest: "Playtests",
  video: "Videos",
  mod: "Mods",
  hardware: "Hardware",
};
export const SYSTEM_NAMES: Record<System, string> = { windows: "Windows", mac: "macOS", linux: "SteamOS + Linux" };
export const DECK_NAMES = { verified: "Verified", playable: "Playable" } as const;
export type Deck = keyof typeof DECK_NAMES;

export const isKind = (value: string): value is GameKind => (GAME_KINDS as readonly string[]).includes(value);
export const isSystem = (value: string): value is System => (SYSTEMS as readonly string[]).includes(value);
export const isDeck = (value: string): value is Deck => Object.hasOwn(DECK_NAMES, value);

interface TraitSection {
  key: string;
  title: string;
  parts: { title?: string; options: [id: number, name: string][] }[];
}

export const VR_ONLY = 54;
export const VR_SUPPORTED = 53;

/** Steam's numbers for features, checked against the filters of its store on 30 December 2026. */
export const TRAIT_SECTIONS: TraitSection[] = [
  {
    key: "players",
    title: "Narrow by number of players",
    parts: [
      {
        options: [
          [2, "Single-player"], [1, "Multi-player"], [49, "PvP"], [36, "Online PvP"], [47, "LAN PvP"], [37, "Shared/Split Screen PvP"],
          [9, "Co-op"], [38, "Online Co-op"], [48, "LAN Co-op"], [39, "Shared/Split Screen Co-op"], [24, "Shared/Split Screen"], [27, "Cross-Platform Multiplayer"],
        ],
      },
    ],
  },
  {
    key: "features",
    title: "Narrow by feature",
    parts: [
      {
        options: [
          [50, "Additional High-Quality Audio"], [22, "Steam Achievements"], [52, "Tracked Controller Support"], [29, "Steam Trading Cards"], [30, "Steam Workshop"],
          [40, "SteamVR Collectibles"], [23, "Steam Cloud"], [16, "Includes Source SDK"], [41, "Remote Play on Phone"], [42, "Remote Play on Tablet"],
          [43, "Remote Play on TV"], [44, "Remote Play Together"], [61, "HDR available"], [62, "Family Sharing"], [63, "Steam Timeline"],
        ],
      },
    ],
  },
  {
    key: "controller",
    title: "Narrow by controller support",
    parts: [
      {
        options: [
          [60, "Gamepad Preferred"], [28, "Full Controller Support"], [18, "Xbox Controller Support"], [55, "DualShock Controller Support"],
          [57, "DualSense Controller Support"], [59, "Steam Input API Support"],
        ],
      },
    ],
  },
  {
    key: "accessibility",
    title: "Narrow by accessibility feature",
    parts: [
      { title: "Gameplay", options: [[78, "Adjustable Difficulty"], [79, "Save Anytime"]] },
      {
        title: "Visual",
        options: [
          [64, "Adjustable Text Size"], [65, "Subtitle Options"], [13, "Captions"], [66, "Color Alternatives"], [67, "Camera Comfort"],
          [81, "Playable without Vision"], [82, "Contrast Controls"],
        ],
      },
      { title: "Audio", options: [[68, "Custom Volume Controls"], [69, "Stereo Sound"], [70, "Surround Sound"], [71, "Narrated Game Menus"]] },
      {
        title: "Input",
        options: [
          [74, "Playable without Timed Input"], [75, "Keyboard Only Option"], [76, "Mouse Only Option"], [77, "Touch Only Option"],
          [72, "Chat Speech-to-text"], [73, "Chat Text-to-speech"], [80, "Playable at Your Own Pace"],
        ],
      },
    ],
  },
  { key: "vr", title: "Narrow by VR support", parts: [{ options: [[VR_ONLY, "VR Only"], [VR_SUPPORTED, "VR Supported"]] }] },
];

export const TRAIT_NAMES: Readonly<Record<number, string>> = Object.fromEntries(TRAIT_SECTIONS.flatMap((s) => s.parts.flatMap((p) => p.options)));

/** Choices for which Steam has more than one number, such as a controller by cable or by Bluetooth. */
const SAME: Record<number, number[]> = { 30: [30, 51], 55: [55, 56], 57: [57, 58], [VR_SUPPORTED]: [31, VR_SUPPORTED, VR_ONLY] };

/** True for a number that stands for several. */
export const isJoined = (id: number) => Object.hasOwn(SAME, id);

export const hasTrait = (traits: number[], id: number) => (SAME[id] ?? [id]).some((n) => traits.includes(n));

/** Prices that the slider stops at, in whole currency units: from free of charge to just above the dearest game. */
export function priceStops(highest: number): number[] {
  const rough = Math.max(highest / 100, 1) / 16;
  const ten = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].map((n) => n * ten).find((n) => n >= rough)!);
  return Array.from({ length: Math.ceil(highest / 100 / step) + 1 }, (_, i) => i * step);
}
