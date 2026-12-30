// What each kind of chart can do. A new kind has to answer all of this, so it can't quietly accept something it doesn't show.
import type { AnyView, ViewSpec } from "./view.ts";
import { DASHES } from "../look/theme.ts";

type Setting = Exclude<keyof AnyView, "kind" | "title" | "value" | "by">;
export type Kind = {
  /** What messages call it. */
  name: string;
  /** Shows one number, which is announced after a filter. */
  isOne: boolean;
  /** Has a place for every date. The others add the dates up, or use the latest. */
  eachDate: boolean;
  /** The most names it shows, counting "All others". */
  most?: number;
  by: "never" | "maybe" | "always";
  /** Moves when it loads or changes, so there are moving pictures of it. */
  moves: boolean;
  takes: Setting[];
};

const ONE = { isOne: true, eachDate: false, by: "never" } as const, SPLIT = { isOne: false, eachDate: false, by: "always" } as const, POINTED = ["tooltip", "description"] as const;
export const KINDS = {
  // Past this many lines there are no more dashes to tell them apart.
  trend: { name: "a trend", isOne: false, eachDate: true, most: DASHES.length, by: "maybe", moves: true, takes: ["target", "compare", "earlier", "projection", ...POINTED] },
  bars: { ...SPLIT, name: "a bar chart", most: 12, moves: true, takes: ["target", "compare", "earlier", "upright", ...POINTED] },
  overlap: { ...SPLIT, name: "a donut", moves: true, takes: [...POINTED] },
  number: { ...ONE, name: "one number", moves: false, takes: ["target", "compare", "earlier"] },
  gauge: { ...ONE, name: "a gauge", moves: true, takes: ["target", "compare", "earlier", "scale"] },
  level: { ...ONE, name: "a level", moves: true, takes: ["target", "compare", "earlier", "reach"] },
} satisfies Record<ViewSpec["kind"], Kind>;
export const kindOf = (name: ViewSpec["kind"]): Kind => KINDS[name];

const WORDS: Record<Setting, string> = {
  target: "a target", compare: "a comparison", earlier: "an earlier period", projection: "projections", upright: "upright bars", tooltip: "a tooltip", description: "a description", scale: "a scale", reach: "a reach",
};
export const SETTINGS = Object.keys(WORDS) as Setting[];
export const listOf = (names: string[], word = "or") => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ${word} ${names.at(-1)}`;
/** Such as: is a donut, which can't have a target. Use trend, bars, number, gauge or level. */
export const refuse = (kind: ViewSpec["kind"], setting: Setting) =>
  `is ${KINDS[kind].name}, which can't have ${WORDS[setting]}. Use ${listOf(Object.keys(KINDS).filter(name => kindOf(name as "bars").takes.includes(setting)))}.`;
