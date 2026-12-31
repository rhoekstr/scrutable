// The box that opens over a chart when someone points at it, taps it or moves to it with the keyboard.
// WCAG 1.4.13 asks for three things: Escape closes it, the pointer can move onto it, and it stays until people move on.
import { quiet, html, newId } from "./dom.ts";
import { cornersOf, GAP, middleOf, placeBeside, type Kind, type Point } from "./place.ts";

/** What it points at. Without `k`, it's every name on that date. `shape` is what the box must never cover, and `at` is the pointer. */
export type Spot = { d: number; k?: number; /** Which column of small charts it's in. */ c?: number; /** One of the marks there, such as a target. */ mark?: MarkName; shape: Point[]; at?: Point | undefined; kind?: Kind; /** Another place that's worth keeping in sight. */ clear?: Point };
/** Which setting a mark comes from. An earlier period is something to compare with. */
export type MarkName = "min" | "max" | "compare" | "before";
/** The spot for a name, from its row in a list. The rows over and under it are other names, so the box goes to a side. */
export function spotFor(part: Element, at?: Point, d = 0): Spot {
  const item = part.parentElement!;
  return { d, k: [...item.parentElement!.children].indexOf(item), shape: cornersOf(part.getBoundingClientRect()), at, kind: "name" };
}
/** For a chart whose only parts to point at are its marks. */
export const findMark = (target: Element, at?: Point): Spot | undefined => {
  const mark = target.closest<SVGElement>("[data-mark]");
  return mark ? { d: 0, k: 0, mark: mark.dataset.mark as MarkName, shape: cornersOf(mark.getBoundingClientRect()), at } : undefined;
};
/** What a chart needs so people can point at it. */
export type Pointed = {
  /** What's here, if anything. Without a place, the target has focus. */
  find(target: Element, place: Point | undefined, isAll: boolean): Spot | undefined;
  /** Marks the spot on the chart, or takes the mark away. */
  mark?(spot?: Spot): void;
  /** For a chart that shows more of itself where the pointer is, which the box would cover. So the box waits for a click. Without a target, the pointer has left. */
  hover?(target?: Element, at?: Point): void;
  /** Moves along the dates. It's the keyboard's way to every number. */
  slider?: HTMLInputElement;
  /** A sample of the line, to go beside its name. */
  sample?(k: number): Element;
};
/** `lines` are the numbers, and `more` is what goes with them, such as a target. */
export type Words = { title: string; about?: string; lines: { name: string; value: string; note?: string; k: number }[]; more: [name: string, value: string][] };

const keyOf = ({ d, k, c, mark }: Spot) => `${d} ${k} ${c} ${mark}`;
/** Time to move the pointer from the chart onto the box, in milliseconds. */
const LINGER = 250;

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
  private from?: { target: Element; place?: Point };
  /** What Escape closed. It stays closed until people move to something else. */
  private closed = "";
  private showing = "";
  /** A press on something without a number, such as a place that's filtered out. If the press brings it back, the box opens. */
  private pressed?: { target: Element; place: Point } | undefined;
  private described?: Element;

  constructor(chart: Element, at: Pointed, isAll: boolean, read: (spot: Spot) => Words) {
    this.chart = chart; this.at = at; this.isAll = isAll; this.read = read;
    const point = (event: Event) => {
      const { clientX: x, clientY: y } = event as PointerEvent, target = event.target as Element, place = { x, y }, isPress = event.type === "pointerdown";
      this.pressed = isPress && !at.find(target, place, isAll) ? { target, place } : undefined;
      if (at.hover) {
        at.hover(target, place);
        // A name's own click filters. Anywhere else, a click opens the box, which stays while people are on what it's about.
        const spot = isPress && target.closest("button") ? undefined : at.find(target, place, isAll);
        if (!isPress || !spot) { if (spot && keyOf(spot) === this.showing) this.stay(); else if (!this.closing) this.closeSoon(); return; }
        this.closed = ""; // A click asks for it, even after Escape.
      }
      this.open(target, place);
    };
    chart.addEventListener("pointermove", point);
    chart.addEventListener("pointerdown", point);
    // A finger that lifts isn't moving on. For touch, tapping anywhere else closes it.
    const leave = (event: Event) => { if ((event as PointerEvent).pointerType !== "touch") { this.pressed = undefined; at.hover?.(); this.closeSoon(); } };
    chart.addEventListener("pointerleave", leave);
    // A finger that scrolls the page, or a mouse that's dragged away, didn't choose anything.
    chart.addEventListener("pointercancel", () => { this.pressed = undefined; });
    this.element.addEventListener("pointerleave", leave);
    this.element.addEventListener("pointerenter", () => this.stay());
    chart.addEventListener("focusin", event => { if (!quiet.isOn && (event.target as Element).matches(":focus-visible")) this.open(event.target as Element); });
    // A press opens it before focus moves to the same thing.
    chart.addEventListener("focusout", event => { if (!this.from?.place || !chart.contains((event as FocusEvent).relatedTarget as Node | null)) this.close(); });
    at.slider?.addEventListener("input", () => { this.tell(); this.open(at.slider!); });
  }

  private open(target: Element, place?: Point) {
    const spot = this.at.find(target, place, this.isAll || target === this.at.slider);
    if (!spot) { this.closeSoon(); return; }
    this.stay();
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
    const { left, top } = placeBeside(spot.shape, element.getBoundingClientRect(), spot.at ?? middleOf(spot.shape),
      { left: Math.max(0, board.left), right: Math.min(document.documentElement.clientWidth, board.right), top: 0, bottom: innerHeight }, { kind: spot.kind, clear: spot.clear, gap: GAP * scale });
    element.style.left = `${(left - box.left) / scale - card.clientLeft}px`; element.style.top = `${(top - box.top) / scale - card.clientTop}px`;
  }
  private describe(target?: Element, by: string[] = []) {
    this.described?.removeAttribute("aria-describedby");
    this.described = target;
    if (by.length) target?.setAttribute("aria-describedby", by.join(" "));
  }

  close() {
    this.stay();
    this.closed = "";
    if (this.element.hidden) return;
    this.element.hidden = true; this.from = undefined;
    this.at.mark?.(); this.describe();
    document.removeEventListener("keydown", this.escape, true); document.removeEventListener("pointerdown", this.outside, true);
  }
  /** Stops it from closing soon. `closing` is 0 when nothing is going to close it. */
  private stay() { clearTimeout(this.closing); this.closing = 0; }
  private closeSoon() { this.stay(); this.closing = window.setTimeout(() => this.close(), LINGER); }
  /** Works wherever focus is, because the pointer may have opened it. */
  private escape = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.stopPropagation(); event.preventDefault();
    this.close();
    this.closed = this.showing;
  };
  private outside = (event: Event) => { const path = event.composedPath(); if (!path.includes(this.chart) && !path.includes(this.element)) { this.close(); this.at.hover?.(); } };

  /** After the chart is drawn again, for the new numbers. */
  update() {
    this.tell();
    const { pressed } = this;
    this.pressed = undefined;
    const back = pressed?.target.isConnected && this.at.find(pressed.target, pressed.place, this.isAll);
    if (back) { this.stay(); this.closed = ""; this.from = pressed; this.show(back); return; }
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
  /** The slider says all that the tooltip does. */
  private tell() {
    const { slider } = this.at;
    if (!slider || slider.hidden) return;
    const { title, about, lines, more } = this.read({ d: Number(slider.value), shape: [] });
    slider.setAttribute("aria-valuetext", [title, ...(about ? [about] : []), ...lines.map(({ name, value, note }) => `${name}: ${value}${note ? `, ${note}` : ""}`), ...more.map(([name, value]) => `${name}: ${value}`)].join(". "));
  }
}
