// The box that opens over a chart when someone points at it, taps it or moves to it with the keyboard.
// WCAG 1.4.13 asks for three things: Escape closes it, the pointer can move onto it, and it stays until people move on.
import { html, newId } from "./dom.ts";

/** What it points at. Without `k`, it's every name on that date. The rest are places on the screen. It opens under `bottom`, or over `top` when there's no room. With `beside`, it opens next to `x` when there's room, so it isn't in the way of a pointer moving up or down. */
export type Spot = { d: number; k?: number; /** One of the marks there, such as a target. */ mark?: MarkName; x: number; top: number; bottom: number; beside?: boolean };
/** Which setting a mark comes from. An earlier period is something to compare with. */
export type MarkName = "min" | "max" | "compare" | "before";
type Place = { x: number; y: number };
/** The spot for a name, from the part of the chart that stands for it. With a pointer, it's beside that. */
export function spotFor(part: Element, place?: Place, d = 0): Spot {
  const { left, width, top, bottom } = part.getBoundingClientRect(), item = part.parentElement!;
  return { d, k: [...item.parentElement!.children].indexOf(item), beside: !!place, x: place?.x ?? left + width / 2, top, bottom };
}
/** For a chart whose only parts to point at are its marks. */
export const findMark = (target: Element, place?: Place): Spot | undefined => {
  const mark = target.closest<SVGElement>("[data-mark]");
  if (!mark) return;
  const { left, width, top, bottom } = mark.getBoundingClientRect();
  return { d: 0, k: 0, mark: mark.dataset.mark as MarkName, beside: true, x: place?.x ?? left + width / 2, top, bottom };
};
/** What a chart needs so people can point at it. */
export type Pointed = {
  /** What's here, if anything. Without a place, the target has focus. */
  find(target: Element, place: Place | undefined, isAll: boolean): Spot | undefined;
  /** Marks the spot on the chart, or takes the mark away. */
  mark?(spot?: Spot): void;
  /** Moves along the dates. It's the keyboard's way to every number. */
  slider?: HTMLInputElement;
  /** A sample of the line, to go beside its name. */
  sample?(k: number): Element;
};
/** `lines` are the numbers, and `more` is what goes with them, such as a target. */
export type Words = { title: string; about?: string; lines: { name: string; value: string; note?: string; k: number }[]; more: [name: string, value: string][] };

const keyOf = ({ d, k, mark }: Spot) => `${d} ${k} ${mark}`;
/** Time to move the pointer from the chart onto the box, in milliseconds. */
const LINGER = 250, GAP = 4, BESIDE = 14;

export class Tip {
  readonly element = html("div", { class: "tip", role: "tooltip", hidden: true });
  private more = html("dl", { id: newId() });
  private noteId = newId();
  private chart: Element;
  private at: Pointed;
  private read: (spot: Spot) => Words;
  private isAll: boolean;
  private closing = 0;
  /** What it was opened from, to find the same thing again when the numbers change. */
  private from?: { target: Element; place?: Place };
  /** What Escape closed. It stays closed until people move to something else. */
  private closed = "";
  private showing = "";
  private described?: Element;

  constructor(chart: Element, at: Pointed, isAll: boolean, read: (spot: Spot) => Words) {
    this.chart = chart; this.at = at; this.isAll = isAll; this.read = read;
    const point = (event: Event) => {
      const { clientX: x, clientY: y } = event as PointerEvent;
      this.open(event.target as Element, { x, y });
    };
    chart.addEventListener("pointermove", point);
    chart.addEventListener("pointerdown", point);
    // A finger that lifts isn't moving on. For touch, tapping anywhere else closes it.
    const leave = (event: Event) => { if ((event as PointerEvent).pointerType !== "touch") this.closeSoon(); };
    chart.addEventListener("pointerleave", leave);
    this.element.addEventListener("pointerleave", leave);
    this.element.addEventListener("pointerenter", () => clearTimeout(this.closing));
    chart.addEventListener("focusin", event => { if ((event.target as Element).matches(":focus-visible")) this.open(event.target as Element); });
    chart.addEventListener("focusout", () => this.close());
    at.slider?.addEventListener("input", () => { this.tell(); this.open(at.slider!); });
  }

  private open(target: Element, place?: Place) {
    const spot = this.at.find(target, place, this.isAll || target === this.at.slider);
    if (!spot) { this.closeSoon(); return; }
    clearTimeout(this.closing);
    const key = keyOf(spot);
    // It holds still while people stay on the same thing, or the pointer could never reach it.
    if (key === this.closed || key === this.showing && !this.element.hidden && !!place === !!this.from?.place) return;
    this.closed = ""; this.from = { target, place };
    this.show(spot, place ? undefined : target);
  }

  private show(spot: Spot, focused?: Element) {
    const { title, about, lines, more } = this.read(spot), { element } = this;
    this.showing = keyOf(spot);
    this.more.replaceChildren(...more.map(([name, value]) => html("div", {}, html("dt", {}, name), html("dd", {}, value))));
    element.replaceChildren(html("p", { class: "tip-title" }, title), ...(about ? [html("p", { class: "soft" }, about)] : []),
      html("ul", {}, ...lines.map(({ name, value, note, k }) => html("li", {}, html("span", { class: "tip-line" }, spot.k === undefined && this.at.sample?.(k), html("span", { class: "tip-name" }, name), html("strong", {}, value)), note && html("span", { class: "soft", ...(lines.length === 1 && { id: this.noteId }) }, note)))),
      ...(more.length ? [this.more] : []));
    if (element.hidden) { document.addEventListener("keydown", this.escape, true); document.addEventListener("pointerdown", this.outside, true); }
    element.hidden = false;
    this.at.mark?.(spot);
    // A button already says its name and number, so only what's new is read after it.
    this.describe(focused === this.at.slider ? undefined : focused, [...(lines.length === 1 && lines[0]!.note ? [this.noteId] : []), ...(more.length ? [this.more.id] : [])]);

    // It never leaves the dashboard, and stays on the screen when it can.
    const card = element.offsetParent!, box = card.getBoundingClientRect(), scale = box.width / (card as HTMLElement).offsetWidth || 1, board = card.closest(".board")!.getBoundingClientRect();
    element.style.left = "0"; element.style.top = "0"; // Its width depends on where it is.
    const { width, height } = element.getBoundingClientRect(), above = spot.top - height - GAP * scale, below = spot.bottom + GAP * scale;
    // It must never cover what's being pointed at, or a tap would land on it instead.
    const side = spot.beside && [spot.x + BESIDE, spot.x - BESIDE - width].find(left => left >= board.left && left + width <= board.right), isBeside = typeof side === "number";
    const left = isBeside ? side : Math.max(board.left, Math.min(spot.x - width / 2, board.right - width));
    const top = isBeside ? Math.max(0, Math.min((spot.top + spot.bottom - height) / 2, innerHeight - height)) : below + height > innerHeight && above >= 0 ? above : below;
    element.style.left = `${(left - box.left) / scale - card.clientLeft}px`; element.style.top = `${(top - box.top) / scale - card.clientTop}px`;
  }
  private describe(target?: Element, by: string[] = []) {
    this.described?.removeAttribute("aria-describedby");
    this.described = target;
    if (by.length) target?.setAttribute("aria-describedby", by.join(" "));
  }

  close() {
    clearTimeout(this.closing);
    this.closed = "";
    if (this.element.hidden) return;
    this.element.hidden = true; this.from = undefined;
    this.at.mark?.(); this.describe();
    document.removeEventListener("keydown", this.escape, true); document.removeEventListener("pointerdown", this.outside, true);
  }
  private closeSoon() { clearTimeout(this.closing); this.closing = window.setTimeout(() => this.close(), LINGER); }
  /** Works wherever focus is, because the pointer may have opened it. */
  private escape = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.stopPropagation(); event.preventDefault();
    this.close();
    this.closed = this.showing;
  };
  private outside = (event: Event) => { const path = event.composedPath(); if (!path.includes(this.chart) && !path.includes(this.element)) this.close(); };

  /** After the chart is drawn again, for the new numbers. */
  update() {
    this.tell();
    if (this.element.hidden) return;
    if (!this.chart.checkVisibility()) { this.close(); return; } // Nothing has a place while the page hides the charts.
    const { target: was, place } = this.from!;
    // Lines and pieces are drawn again each time, so this finds the new one in the same place.
    const target = was.isConnected || !place ? was : (this.chart.getRootNode() as ShadowRoot).elementFromPoint(place.x, place.y);
    const spot = target?.isConnected ? this.at.find(target, place, this.isAll || target === this.at.slider) : undefined;
    if (!target || !spot) { this.close(); return; }
    this.from = { target, place };
    this.show(spot, place ? undefined : target);
  }
  /** What the slider says is every number on its date. */
  private tell() {
    const { slider } = this.at;
    if (!slider || slider.hidden) return;
    const { title, lines, more } = this.read({ d: Number(slider.value), x: 0, top: 0, bottom: 0 });
    slider.setAttribute("aria-valuetext", [title, ...lines.map(({ name, value, note }) => `${name}: ${value}${note ? `, ${note}` : ""}`), ...more.map(([name, value]) => `${name}: ${value}`)].join(". "));
  }
}
