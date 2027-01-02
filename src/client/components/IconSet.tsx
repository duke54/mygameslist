import type { ReactNode } from "react";
import {
  Anchor, Armchair, Axe, Ban, Beer, Bell, Binoculars, Biohazard, Bomb, Bookmark, BookOpen, Bot, BowArrow, Brain, Bug, Building2, CandyCane, Car, Castle, Check, ChessKnight, ChessQueen, Church, Clapperboard, Clock, CloudRain, Club, Coffee, Coins, Compass, CookingPot, Crosshair, Crown, Diamond, Dices, Download, Drone, Drum, Dumbbell, Egg, Eye, Factory, Fingerprint, Fish, FishingRod, Flag, Flame, Flower2, Footprints, Gamepad2, Gem, Ghost, Gift, Globe, Hammer, Handshake, Headset, Heart, HeartCrack, Helicopter, Hourglass, Joystick, Landmark, Leaf, Lock, Map as MapIcon, Medal, Moon, Mountain, Music, Orbit, Palette, PartyPopper, Pause, PawPrint, Pickaxe, Pin, Pizza, Plane, Play, Plus, Puzzle, Radar, Radiation, RadioTower, RectangleGoggles, RefreshCw, Rocket, Satellite, Scroll, Search, Settings, Shield, ShieldCheck, Ship, ShipWheel, ShoppingCart, Siren, Skull, Snowflake, Spade, Sparkles, Sprout, Star, Sun, Sword, Swords, Syringe, Target, Telescope, TentTree, Theater, ThumbsDown, ThumbsUp, Tractor, TreePine, Trophy, Umbrella, UserRound, UsersRound, Volleyball, WandSparkles, Waves, Wheat, Wrench, Zap, type LucideIcon,
} from "lucide-react";
import { ICON_COLORS, iconParts } from "./GroupIcon";

/** One icon: its name for people, which the search looks through, and its drawing. */
interface Drawn {
  label: string;
  draw: LucideIcon | ReactNode;
  /** True for drawings with colours of their own. */
  painted?: boolean;
}

// Small shapes for the drawings, all on a square of 24 by 24 ----------------------------------------------

const INK = "#2b2140";
const o = (cx: number, cy: number, r: number, fill = "currentColor", key?: string | number) => <circle key={key ?? `${cx} ${cy} ${r}`} cx={cx} cy={cy} r={r} fill={fill} />;
const e = (cx: number, cy: number, rx: number, ry: number, fill: string, turn = 0) => <ellipse key={`${cx} ${cy} ${rx}`} cx={cx} cy={cy} rx={rx} ry={ry} fill={fill} transform={turn ? `rotate(${turn} ${cx} ${cy})` : undefined} />;
const p = (d: string, fill: string) => <path key={d} d={d} fill={fill} />;
const l = (d: string, stroke = INK, width = 1.3) => <path key={d} d={d} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />;
/** A line drawing in the manner of the other icons. */
const line = (...ds: string[]) => (
  <g fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    {ds.map((d) => (
      <path key={d} d={d} />
    ))}
  </g>
);

// Signs ----------------------------------------------------------------------------------------------------

/** Letters and numbers on a coloured tile. */
const sign = (text: string, serif = false) => (
  <>
    <rect x={1} y={1} width={22} height={22} rx={5} fill="currentColor" />
    <text x={12} y={serif ? 16.8 : 18.2} textAnchor="middle" className={`fill-page ${serif ? "" : "font-display"}`} fontSize={serif ? [15, 14, 12.5, 9.5][text.length - 1] : 17} fontWeight={serif ? 700 : 400} fontFamily={serif ? "Georgia, 'Times New Roman', serif" : undefined}>
      {text}
    </text>
  </>
);

/** The block numbers of college sports shirts, drawn as one line with an outline around it. */
const VARSITY = ["M10 4h4l3 3v10l-3 3h-4l-3-3V7z", "M8.5 7l3.5-3v16M8 20h8", "M7 8V7l3-3h4l3 3v3L7 17.5V20h10", "M7 6l2-2h5l3 3v2l-2.5 3 2.5 3v2l-3 3H9l-2-2M10.5 12h4", "M14 20V4L6.5 15H18", "M17 4H8v7h6l3 3v3l-3 3H9l-2-2", "M17 6l-2-2h-5L7 7v10l3 3h4l3-3v-3l-3-3H7", "M7 4h10v2l-5.5 14", "M10 4h4l3 3v2l-3 3h-4l-3-3V7zM10 12l-3 3v2l3 3h4l3-3v-2l-3-3", "M7 18l2 2h5l3-3V7l-3-3h-4L7 7v3l3 3h7"];
const varsity = (d: string) => (
  <g fill="none" strokeLinejoin="miter" strokeLinecap="square">
    <path d={d} stroke="currentColor" strokeWidth={6.4} />
    <path d={d} className="stroke-page" strokeWidth={4.2} />
    <path d={d} stroke="currentColor" strokeWidth={2.6} />
  </g>
);

// Smileys ----------------------------------------------------------------------------------------------------

const DOTS = [o(8.5, 10, 1.4, INK), o(15.5, 10, 1.4, INK)];
const SHUT = [l("M6.8 10.5q1.7-2 3.4 0"), l("M13.8 10.5q1.7-2 3.4 0")];
const smiley = (...parts: ReactNode[]) => (
  <>
    {o(12, 12, 10.5, "#ffd23f")}
    {parts}
  </>
);
const HEART = (x: number, y: number) => p(`M${x} ${y + 2.6}l-2.5-2.4a1.5 1.5 0 0 1 2.5-1.7 1.5 1.5 0 0 1 2.5 1.7z`, "#f0384f");

// Animals ----------------------------------------------------------------------------------------------------

/** A round head. Ears lie behind it, the rest on top. */
const animal = (coat: string, ears: ReactNode[], ...face: ReactNode[]) => (
  <>
    {ears}
    {o(12, 13, 9, coat, "head")}
    {face}
  </>
);
const EYES = [o(8.6, 12.2, 1.35, INK, "left"), o(15.4, 12.2, 1.35, INK, "right"), o(9, 11.8, 0.45, "#fff", "glint 1"), o(15.8, 11.8, 0.45, "#fff", "glint 2")];
const CHEEKS = [o(6.4, 15.2, 1.3, "#ff9db0", "cheek 1"), o(17.6, 15.2, 1.3, "#ff9db0", "cheek 2")];
const SMILE = l("M9.9 16.6q1 1.2 2.1 0q1.1 1.2 2.1 0", INK, 1.1);
const NOSE = e(12, 15, 1.3, 0.95, INK);
const pointed = (coat: string, inner: string) => [p("M4 10L4.5 1.8 11 5.5z", coat), p("M20 10L19.5 1.8 13 5.5z", coat), p("M5.5 7.5l.4-3.3 2.8 1.6z", inner), p("M18.5 7.5l-.4-3.3-2.8 1.6z", inner)];
const round = (coat: string, inner: string, r = 3.2) => [o(5.2, 6.2, r, coat), o(18.8, 6.2, r, coat), o(5.2, 6.2, r * 0.55, inner), o(18.8, 6.2, r * 0.55, inner)];

// The collection -------------------------------------------------------------------------------------------------

const DIGITS = [..."0123456789"];
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
const i = (label: string, draw: LucideIcon | ReactNode): Drawn => ({ label, draw });
const painted = (label: string, draw: ReactNode): Drawn => ({ label, draw, painted: true });

export const SECTIONS: { title: string; icons: Record<string, Drawn> }[] = [
  { title: "Numbers", icons: Object.fromEntries(DIGITS.map((d) => [`digit-${d}`, i(`Number ${d}`, sign(d))])) },
  { title: "Letters", icons: Object.fromEntries([..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((c) => [`letter-${c.toLowerCase()}`, i(`Letter ${c}`, sign(c))])) },
  { title: "Collegiate numerals", icons: Object.fromEntries(DIGITS.map((d) => [`varsity-${d}`, i(`Collegiate ${d}`, varsity(VARSITY[Number(d)]!))])) },
  { title: "Roman numerals", icons: Object.fromEntries(ROMAN.map((r, n) => [`roman-${n + 1}`, i(`Roman ${n + 1} (${r})`, sign(r, true))])) },
  {
    title: "Actions",
    icons: {
      play: i("Play now", Play), pause: i("On hold", Pause), done: i("Finished", Check), add: i("Add", Plus), buy: i("Cart", ShoppingCart), gift: i("Gift idea", Gift), star: i("Favourite, star", Star), heart: i("Love, heart", Heart), bookmark: i("Bookmark", Bookmark), flag: i("Flag", Flag), pin: i("Pin", Pin), bell: i("Reminder, bell", Bell), later: i("Later, clock", Clock), hourglass: i("Waiting, hourglass", Hourglass), watch: i("Watch, eye", Eye), search: i("Look into, search", Search), download: i("Download", Download), refresh: i("Play again, refresh", RefreshCw), like: i("Like, thumb up", ThumbsUp), dislike: i("Dislike, thumb down", ThumbsDown), ban: i("Never, ban", Ban), lock: i("Lock", Lock), settings: i("Settings", Settings), wrench: i("Repair, wrench", Wrench),
    },
  },
  {
    title: "Smileys",
    icons: {
      smile: painted("Smile", smiley(DOTS, l("M7.5 14q4.5 5 9 0"))),
      grin: painted("Grin", smiley(DOTS, p("M6.8 13.5h10.4a5.2 5.2 0 0 1-10.4 0z", INK), p("M7.4 13.5h9.2v1.5H7.4z", "#fff"))),
      laugh: painted("Laugh", smiley(SHUT, p("M6.8 13h10.4a5.2 5.5 0 0 1-10.4 0z", INK), e(12, 17, 2.6, 1.3, "#f0384f"))),
      wink: painted("Wink", smiley(DOTS[0], l("M13.8 10.2h3.4"), l("M7.5 14q4.5 5 9 0"))),
      love: painted("In love", smiley(HEART(8.3, 9), HEART(15.7, 9), l("M7.5 14.5q4.5 4.5 9 0"))),
      cool: painted("Cool, sunglasses", smiley(p("M4.5 8h15v1.5q-.5 4-3.8 4-2.7 0-3.2-3.5h-1q-.5 3.5-3.2 3.5-3.3 0-3.8-4z", INK), l("M8.5 16q3.5 2.5 7 0"))),
      tongue: painted("Tongue out", smiley(DOTS, p("M10.5 15h4v2.6a2 2 0 0 1-4 0z", "#f0384f"), l("M7.5 14.5q4.5 2 9 0"))),
      star: painted("Star eyes", smiley(p("M8.3 6.8l.9 2 2.1.2-1.6 1.5.5 2.1-1.9-1.1-1.9 1.1.5-2.1L5.3 9l2.1-.2z", "#e8590c"), p("M15.7 6.8l.9 2 2.1.2-1.6 1.5.5 2.1-1.9-1.1-1.9 1.1.5-2.1L12.7 9l2.1-.2z", "#e8590c"), p("M7.5 14h9a4.5 4.5 0 0 1-9 0z", INK))),
      calm: painted("Relaxed", smiley(l("M6.8 9.8q1.7 2 3.4 0"), l("M13.8 9.8q1.7 2 3.4 0"), l("M8.5 14.8q3.5 3 7 0"))),
      neutral: painted("Neutral", smiley(DOTS, l("M8 15.5h8"))),
      thinking: painted("Thinking", smiley(DOTS, l("M6.8 7.2q1.5-1.3 3.2-.3"), l("M8.5 15.8q3-1.6 6 0"))),
      surprised: painted("Surprised", smiley(DOTS, e(12, 16, 1.9, 2.4, INK))),
      sad: painted("Sad", smiley(DOTS, l("M8 17q4-4 8 0"))),
      cry: painted("Crying", smiley(DOTS, l("M8.5 17q3.5-3 7 0"), p("M6.5 12.5q2.4 3.6 0 4.8-2.4-1.2 0-4.8z", "#3b9eff"))),
      angry: painted("Angry", <>{o(12, 12, 10.5, "#ff6b4a")}{[l("M6.3 7.5l4 2"), l("M17.7 7.5l-4 2")]}{[o(8.7, 11, 1.3, INK), o(15.3, 11, 1.3, INK)]}{l("M8.5 17q3.5-3 7 0")}</>),
      sleepy: painted("Asleep", smiley(l("M6.8 11h3.4"), l("M13.8 11h3.4"), e(12, 16, 1.4, 1.1, INK), l("M17 2.5h3.5L17 6.5h3.5", "#7c9cff", 1.5))),
    },
  },
  {
    title: "Animals",
    icons: {
      cat: painted("Cat", animal("#f6a13c", pointed("#f6a13c", "#ffc9a3"), EYES, e(12, 14.8, 1.1, 0.8, "#e0526e"), SMILE, l("M3 14.5l3.4.4M3.4 17.5l3-.8M21 14.5l-3.4.4M20.6 17.5l-3-.8", "#8a4a12", 0.8))),
      dog: painted("Dog", animal("#d9a066", [], e(4, 11, 2.7, 5.5, "#8a5a2b", 14), e(20, 11, 2.7, 5.5, "#8a5a2b", -14), e(12, 16.4, 4.4, 3.6, "#fbe9d0"), EYES, NOSE, l("M12 16v1.2M10 17.8q2 1.5 4 0", INK, 1.1))),
      fox: painted("Fox", animal("#f0702c", pointed("#f0702c", INK), p("M3.2 14.5Q8 13.5 12 18q4-4.5 8.8-3.5A9 9 0 0 1 3.2 14.5z", "#fff"), EYES, e(12, 17, 1.3, 1, INK))),
      bear: painted("Bear", animal("#a06a3c", round("#a06a3c", "#e0b088"), e(12, 16, 3.8, 3, "#e8c39c"), EYES, NOSE, SMILE)),
      panda: painted("Panda", animal("#fff", round(INK, INK), e(8.3, 12.4, 2.3, 2.8, INK, 25), e(15.7, 12.4, 2.3, 2.8, INK, -25), o(8.8, 12, 0.9, "#fff"), o(15.2, 12, 0.9, "#fff"), NOSE, SMILE)),
      koala: painted("Koala", animal("#9aa7b8", round("#9aa7b8", "#f3c6d3", 4.4), EYES, e(12, 14.6, 1.7, 2.5, INK), l("M10.2 18.5q1.8 1 3.6 0", INK, 1.1))),
      rabbit: painted("Rabbit", animal("#f4f0f7", [e(8.3, 5, 2.1, 5, "#f4f0f7", -8), e(15.7, 5, 2.1, 5, "#f4f0f7", 8), e(8.3, 5, 1, 3.6, "#ffb3c4", -8), e(15.7, 5, 1, 3.6, "#ffb3c4", 8)], EYES, CHEEKS, e(12, 14.8, 1.1, 0.8, "#e0526e"), SMILE)),
      mouse: painted("Mouse", animal("#b8bccb", round("#b8bccb", "#ffb3c4", 4.2), EYES, CHEEKS, e(12, 15.4, 1.2, 0.9, "#e0526e"), l("M10.5 17.8q1.5 1 3 0", INK, 1.1))),
      lion: painted("Lion", <>{Array.from({ length: 12 }, (_, n) => o(12 + 8.2 * Math.cos((n * Math.PI) / 6), 12.6 + 8.2 * Math.sin((n * Math.PI) / 6), 3, "#b8601c", n))}{o(12, 12.8, 7.6, "#fbbf4d", "head")}{EYES}{NOSE}{SMILE}</>),
      tiger: painted("Tiger", animal("#fb9a2c", round("#fb9a2c", "#fff"), l("M12 4.5v3.2M9.3 5l.7 2.4M14.7 5l-.7 2.4M3.3 13l2.6.5M4 16.7l2.4-.5M20.7 13l-2.6.5M20 16.7l-2.4-.5", INK, 1.3), e(12, 16.3, 3.6, 2.7, "#fff"), EYES, NOSE, SMILE)),
      monkey: painted("Monkey", animal("#8a5a3b", [o(3.3, 13, 2.8, "#8a5a3b"), o(20.7, 13, 2.8, "#8a5a3b"), o(3.3, 13, 1.5, "#f0c7a0"), o(20.7, 13, 1.5, "#f0c7a0")], o(9, 11.8, 3.4, "#f0c7a0"), o(15, 11.8, 3.4, "#f0c7a0"), e(12, 16.3, 5, 4, "#f0c7a0"), EYES, l("M11.3 15v.1M12.7 15v.1M9.5 17.5q2.5 2 5 0", INK, 1.1))),
      pig: painted("Pig", animal("#ffa6bd", [p("M4.5 9.5L5 3l6 3.5z", "#f07f9d"), p("M19.5 9.5L19 3l-6 3.5z", "#f07f9d")], EYES, e(12, 15.5, 3.3, 2.4, "#f07f9d"), o(10.8, 15.5, 0.7, INK), o(13.2, 15.5, 0.7, INK), l("M10.2 19.3q1.8 1 3.6 0", INK, 1.1))),
      cow: painted("Cow", animal("#fff", [e(3.5, 10, 3, 1.7, "#d9cfe0", 20), e(20.5, 10, 3, 1.7, "#d9cfe0", -20), l("M7.5 5.5Q6 4 6.5 2M16.5 5.5Q18 4 17.5 2", "#e8c98a", 2)], p("M4 9.5A9 9 0 0 1 11 4.1Q11.5 10 7.5 13 4.5 13 4 9.5z", INK), o(8.6, 11.7, 1.5, "#fff"), o(8.8, 12, 1, INK), o(15.4, 12, 1.3, INK), e(12, 17.3, 5, 3.4, "#ffb3c4"), o(10.3, 17, 0.7, INK), o(13.7, 17, 0.7, INK))),
      frog: painted("Frog", animal("#57c84d", [o(6.5, 6, 3.4, "#57c84d"), o(17.5, 6, 3.4, "#57c84d")], o(6.5, 6, 2.1, "#fff"), o(17.5, 6, 2.1, "#fff"), o(6.8, 6.2, 1.2, INK), o(17.2, 6.2, 1.2, INK), CHEEKS, l("M6.8 14.5q5.2 5 10.4 0"))),
      chick: painted("Chick", animal("#ffdc4a", [l("M12 4.5V2M12 4.5L9.8 2.7M12 4.5l2.2-1.8", "#f0a020", 1.4)], EYES, CHEEKS, p("M9.8 14.5h4.4L12 17.6z", "#fb8c1e"))),
      penguin: painted("Penguin", animal("#2f3550", [], p("M12 9.2Q9 6.5 6.3 9.5 4.6 12.5 6 16.5 8.5 20.5 12 20.5t6-4q1.4-4-.3-7Q15 6.5 12 9.2z", "#fff"), EYES, CHEEKS, p("M10 14.3h4l-2 2.7z", "#fb8c1e"))),
      owl: painted("Owl", animal("#9b6b43", [p("M4 9.5L4.3 2.5 10 5.5z", "#9b6b43"), p("M20 9.5L19.7 2.5 14 5.5z", "#9b6b43")], o(8.3, 11.8, 3.7, "#fbe9d0"), o(15.7, 11.8, 3.7, "#fbe9d0"), o(8.6, 11.8, 1.9, INK), o(15.4, 11.8, 1.9, INK), o(9.2, 11.2, 0.6, "#fff"), o(16, 11.2, 0.6, "#fff"), p("M10.7 14h2.6L12 17z", "#fb8c1e"))),
      unicorn: painted("Unicorn", animal("#fdf7ff", [p("M12 .5l1.7 6h-3.4z", "#fbbf24"), ...pointed("#fdf7ff", "#ffb3c4")], p("M12 4Q5 3.5 3.3 11 6 11 8 8.5q2.5 1 4-1.5z", "#c77dff"), p("M12 4q3 0 4.5 1.5Q15 8 12 7z", "#ff8ac5"), EYES, CHEEKS, l("M10.2 16.8q1.8 1.5 3.6 0", INK, 1.1))),
    },
  },
  {
    title: "Modern warfare",
    icons: {
      tank: i("Tank", line("M4 14h15.5a2.5 2.5 0 0 1 0 5H4a2.5 2.5 0 0 1 0-5z", "M6 14v-2.5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2V14", "M15 10.8h7.5", "M6.5 16.5h0M11.7 16.5h0M17 16.5h0")),
      jet: i("Fighter jet", line("M12 2l2 7 7.5 6v2L14 15l-.7 4.5 2.2 1.5v1h-7v-1l2.2-1.5L10 15l-7.5 2v-2L10 9z")),
      helicopter: i("Helicopter", Helicopter), drone: i("Drone", Drone),
      missile: i("Missile", line("M12 2c2 2 3 4.5 3 7v9H9V9c0-2.5 1-5 3-7z", "M9 13l-3.5 3.5V20L9 18", "M15 13l3.5 3.5V20L15 18", "M12 21v1", "M9 9.5h6")),
      grenade: i("Grenade", line("M10 21a6 6 0 1 0 0-12 6 6 0 0 0 0 12z", "M8 9V6h4v3", "M12 6h4l3 5", "M8 4.5h5", "M4 15h12M10 9v12")),
      bomb: i("Bomb", Bomb),
      bullet: i("Bullet", line("M8.5 22V11c0-4 1.7-7.5 3.5-9 1.8 1.5 3.5 5 3.5 9v11z", "M8.5 11h7M8.5 18.5h7")),
      helmet: i("Combat helmet", line("M3 15a9 9 0 0 1 18 0z", "M2 15h20", "M6 15c0 3 2 5.5 5 5.5", "M12 6v3")),
      tags: i("Dog tags", line("M11 9h2a4 4 0 0 1 4 4v5a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4v-5a4 4 0 0 1 4-4z", "M12 12.5C7 7 8 2 12 2s5 5 0 10.5", "M10 16.5h4M10 19h4")),
      submarine: i("Submarine", line("M8 10h9a5 5 0 0 1 0 10H8a5 5 0 0 1 0-10z", "M10 10V6h4v4", "M12 6V3h3", "M1.5 12v6", "M9 15h0M13 15h0M17 15h0")),
      parachute: i("Parachute", line("M2 11a10 9 0 0 1 20 0", "M2 11c1.5-2 3.5-2 5 0 1.5-2 3.5-2 5 0 1.5-2 3.5-2 5 0 1.5-2 3.5-2 5 0", "M2 11l9 9M22 11l-9 9M7 11l5 8M17 11l-5 8", "M10.5 20h3v2h-3z")),
      crosshair: i("Crosshair", Crosshair), target: i("Target", Target), radar: i("Radar", Radar), radio: i("Radio tower", RadioTower), satellite: i("Satellite", Satellite), binoculars: i("Binoculars", Binoculars), radiation: i("Radiation", Radiation), biohazard: i("Biohazard", Biohazard), siren: i("Alarm, siren", Siren), medal: i("Medal", Medal),
    },
  },
  {
    title: "Medieval warfare",
    icons: {
      sword: i("Sword", Sword), swords: i("Crossed swords", Swords), shield: i("Shield", Shield), castle: i("Castle", Castle),
      tower: i("Tower", line("M7 22V9H4.5V3H8v2.5h2.5V3h3v2.5H16V3h3.5v6H17v13z", "M10 22v-4a2 2 0 0 1 4 0v4", "M12 11.5v1.5")),
      helm: i("Knight's helmet", line("M5 10.5a7 7.5 0 0 1 14 0V17l-4 4.5H9L5 17z", "M5 12h14", "M12 12v9.5", "M8 15.5h1M15 15.5h1M8.5 18.3h.5M15 18.3h.5")),
      crown: i("Crown", Crown), axe: i("Axe", Axe), bow: i("Bow and arrow", BowArrow),
      mace: i("Mace", line("M15.5 12.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M12.7 11.3L3 21", "M15.5 1.5v3M22.5 8.5h-3M15.5 15.5v-3M20.5 3.5l-2.1 2.1M10.5 3.5l2.1 2.1M20.5 13.5l-2.1-2.1")),
      catapult: i("Catapult", line("M2 18.5h20", "M6 18.5l5-8 5 8", "M7 15L19 5.5", "M16.5 4a3.2 3.2 0 0 0 5 4.5", "M5 22a1.7 1.7 0 1 0 0-3.5A1.7 1.7 0 0 0 5 22zM19 22a1.7 1.7 0 1 0 0-3.5 1.7 1.7 0 0 0 0 3.5z")),
      banner: i("Banner", line("M3 3h18", "M5.5 3v17l6.5-4.5 6.5 4.5V3", "M12 6.5v5M9.5 9h5")),
      knight: i("Horse, chess knight", ChessKnight), queen: i("Chess queen", ChessQueen), scroll: i("Scroll", Scroll), key: i("Old key", line("M16.5 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z", "M13.3 10.7L3 21", "M4.5 19.5l3 3M8 16l2.5 2.5")), beer: i("Tavern, beer", Beer), church: i("Church", Church), gem: i("Treasure, gem", Gem), coins: i("Gold, coins", Coins),
    },
  },
  {
    title: "Steam tags and categories",
    icons: {
      action: i("Action", Zap), adventure: i("Adventure, compass", Compass), rpg: i("Role-playing (RPG), magic", WandSparkles), strategy: i("Strategy, brain", Brain), puzzle: i("Puzzle", Puzzle), simulation: i("Simulation, factory", Factory), city: i("City builder", Building2), sports: i("Sports", Volleyball), fitness: i("Fitness", Dumbbell), racing: i("Racing, car", Car), horror: i("Horror, ghost", Ghost), souls: i("Souls-like, skull", Skull), scifi: i("Science fiction, robot", Bot), space: i("Space, rocket", Rocket), planet: i("Planets, orbit", Orbit), survival: i("Survival, camp", TentTree), crafting: i("Crafting, hammer", Hammer), mining: i("Mining", Pickaxe), farming: i("Farming, tractor", Tractor), cooking: i("Cooking", CookingPot), fishing: i("Fishing", FishingRod), openworld: i("Open world, globe", Globe), exploration: i("Exploration, map", MapIcon), walking: i("Walking simulator, footprints", Footprints), mystery: i("Mystery, detective", Fingerprint), story: i("Story rich, book", BookOpen), visual: i("Visual novel, theater", Theater), movie: i("Cinematic", Clapperboard), rhythm: i("Rhythm, music", Music), drum: i("Drum", Drum), dice: i("Board game, dice", Dices), spade: i("Card game, spade", Spade), club: i("Club", Club), diamond: i("Diamond", Diamond), pirates: i("Pirates, ship wheel", ShipWheel), naval: i("Naval, anchor", Anchor), ship: i("Ship", Ship), flight: i("Flight", Plane), underwater: i("Underwater, waves", Waves), history: i("Historical", Landmark), art: i("Art, palette", Palette), hacking: i("Bugs, hacking", Bug), medical: i("Medical", Syringe), nature: i("Nature, mountain", Mountain), stars: i("Astronomy", Telescope),
    },
  },
  {
    title: "Ways to play",
    icons: {
      gamepad: i("Controller", Gamepad2), joystick: i("Arcade, joystick", Joystick), vr: i("Virtual reality", RectangleGoggles), headset: i("Voice chat, headset", Headset), single: i("Single-player", UserRound), multi: i("Multiplayer", UsersRound), coop: i("Co-op, handshake", Handshake), couch: i("Couch play", Armchair), trophy: i("Achievements, trophy", Trophy), verified: i("Verified, safe", ShieldCheck),
    },
  },
  {
    title: "Moods and seasons",
    icons: {
      sparkles: i("New, sparkles", Sparkles), fire: i("Hot, fire", Flame), broken: i("Disappointed, broken heart", HeartCrack), party: i("Party", PartyPopper), coffee: i("Cozy, coffee", Coffee), pizza: i("Weekend, pizza", Pizza), paw: i("Pets, paw", PawPrint), fish: i("Fish", Fish), sun: i("Summer, sun", Sun), moon: i("Night, moon", Moon), rain: i("Rainy day", CloudRain), umbrella: i("Umbrella", Umbrella), leaf: i("Autumn, leaf", Leaf), wheat: i("Harvest", Wheat), snow: i("Winter, snow", Snowflake), pine: i("Tree, Christmas", TreePine), candy: i("Holidays, candy cane", CandyCane), egg: i("Easter, egg", Egg), flower: i("Spring, flower", Flower2), sprout: i("Sprout", Sprout),
    },
  },
];

/** Names inside a section are short, so the section stands in front of them: "smileys-star" and "actions-star". */
const slug = (title: string) => title.toLowerCase().split(" ")[0]!;
export const iconName = (title: string, key: string) => `${slug(title)}-${key}`;

export const ICONS = new Map(SECTIONS.flatMap(({ title, icons }) => Object.entries(icons).map(([key, drawn]) => [iconName(title, key), drawn] as const)));

const isPart = (draw: Drawn["draw"]): draw is LucideIcon => typeof draw === "object" && draw !== null && "render" in draw;

export default function Drawing({ icon, size, className = "", fallback = null }: { icon: string; size: number; className?: string; fallback?: ReactNode }) {
  const [name, color] = iconParts(icon);
  const found = ICONS.get(name);
  if (!found) return fallback;
  const { draw: Part } = found;
  const look = { className: `shrink-0 text-link ${className}`, style: color ? { color: ICON_COLORS[color] } : undefined, "aria-hidden": true };
  return isPart(Part) ? (
    <Part size={size} {...look} />
  ) : (
    <svg viewBox="0 0 24 24" width={size} height={size} {...look}>
      {Part}
    </svg>
  );
}
