// The charts that are loaded on their own. Each one's import adds it here, so a page has only the ones it uses.
import type { Question } from "../data/answer.ts";
import type { atlasOf } from "../data/places.ts";
import type { Table } from "../data/table.ts";
import type { Grid, only } from "./grid.ts";
import { KINDS } from "./kinds.ts";
import type { coloredIn, onlyLed } from "./leaders.ts";
import type { Small } from "./mini.ts";
import type { aboveOf, answerIn, heldWith, trailOf, wheresIn, withLayers } from "./stack.ts";
import type { AnyView, Chart, Made, ViewSpec } from "./view.ts";

/** What a chart brings with it. */
export type Part = {
  /** Its styles. Two charts can share some, and the page gets those once. */
  styles: string[];
  /** Builds the chart. The kinds made of small charts have `grid` instead. */
  make?(spec: Made): Chart;
  /** Writes out a view's short forms, and adds what it can leave out. */
  fill?(view: AnyView): AnyView;
  /** Adds columns that it works out from the others, and settings that depend on which ones there are. */
  derive?(view: AnyView, table: Table): { view: AnyView; table: Table };
  /** Refuses mistakes that only this kind can have, and gives back what the question needs besides the usual. */
  check?(view: AnyView, table: Table): Partial<Question> | void;
  /** What it asks besides that, for showing what happens from date to date. With any, it gets a play button, and its answer has these in `more`. */
  asks?(view: AnyView): Question[];
  /** How it's drawn in a table of charts, or beside others like it. */
  small?: Small;
  /** For the kinds made of small charts: a table of them, one for each name, or a row that opens. */
  grid?: { Grid: typeof Grid; only: typeof only };
  /** What only maps need from the dashboard. */
  map?: MapPart;
};
type MapPart = { withSpots(view: AnyView, table: Table): AnyView; atlasOf: typeof atlasOf; withLayers: typeof withLayers; wheresIn: typeof wheresIn; answerIn: typeof answerIn; heldWith: typeof heldWith; aboveOf: typeof aboveOf; trailOf: typeof trailOf; coloredIn: typeof coloredIn; onlyLed: typeof onlyLed };
type Kind = ViewSpec["kind"];

const PARTS = new Map<Kind, Part>();
export const addPart = (kind: Kind, part: Part) => { PARTS.set(kind, part); };
export const partOf = (kind: Kind) => PARTS.get(kind);
/** Only maps ask for this, and they've been checked by then. */
export const mapPart = () => PARTS.get("map")!.map!;
/** The styles of every part, always in the same order, whichever was loaded first. */
export const partStyles = () => [...new Set((Object.keys(KINDS) as Kind[]).flatMap(kind => PARTS.get(kind)?.styles ?? [])), setup?.style ?? ""];
/** What to do about something that isn't there until it's imported. */
export const sayAlone = (name: string) => `loaded on its own. Add this line to your code: import "@awrylabs/scrutable/${name}";`;
/** Such as: is a map, which is loaded on its own. */
export const sayMissing = (kind: Kind) => `is ${KINDS[kind].name}, which is ${sayAlone(kind)}`;

/** What the setup code is made from: the settings as the app sent them. */
export type Asked = { table: Table; views: ViewSpec[]; inside: (number | undefined)[]; each?: string | undefined };
export type Setup = {
  style: string;
  /** Gives back what a chart's Menu shows, from the chart's place in `views`. `small` is the title of a small chart in it that someone opened. */
  make(asked: Asked): (view: number, say: (text: string) => void, small?: string) => HTMLElement[];
};
let setup: Setup | undefined;
export const addSetup = (made: Setup) => { setup = made; };
export const setupPart = () => setup;

let font: (() => Promise<void>) | undefined;
export const addFont = (load: () => Promise<void>) => { font = load; };
/** Without a font of its own, the page's `look.font` is used, or the device's usual one. */
export const loadFont = () => font?.();
