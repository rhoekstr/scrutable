// A box that opens under a button or a search field, over the charts.
import { html, newId, write } from "./dom.ts";

/** A labeled button that opens something, such as "Department" over "All". Its name is both. */
export function opener(label: string) {
  const ids = [newId(), newId()] as const, text = html("span", { id: ids[1], class: "picked" });
  return { button: html("button", { type: "button", class: "opener", "aria-labelledby": ids.join(" ") }, text), label: html("span", { id: ids[0] }, label), say: (words: string) => write(text, words) };
}
const ENDS = ["pointerup", "pointercancel"];
const holdsFocus = (part: HTMLElement) => part.contains((part.getRootNode() as Document | ShadowRoot).activeElement);

export class Drop {
  readonly element: HTMLElement;
  readonly box: HTMLElement;
  protected opener: HTMLElement;
  /** Makes what's inside, each time it opens. */
  protected fill() {}
  /** After it closes. */
  protected closed() {}
  /** What Up and Down go through. */
  protected get stops(): HTMLElement[] { return []; }

  constructor(label: string, opener: HTMLElement) {
    const id = newId();
    this.opener = opener; opener.setAttribute("aria-controls", id);
    this.box = html("div", { class: "drop-box", id, role: "group", "aria-label": label, tabindex: -1, hidden: true });
    this.element = html("div", { class: "drop" }, opener, this.box);
    this.element.addEventListener("keydown", event => this.press(event));
    this.element.addEventListener("pointerdown", event => { this.inside = event; }, true);
    // Focus is nowhere for a moment while it moves, so this waits to see where it lands.
    this.element.addEventListener("focusout", () => setTimeout(() => { if (this.isOpen && !holdsFocus(this.element)) this.close(); }));
    if (this.isButton) opener.addEventListener("click", () => { if (this.isOpen) this.close(); else this.open(); });
    this.mark();
  }

  get isOpen() { return !this.box.hidden; }
  /** A search field can't say that it's open, so only buttons do. */
  private get isButton() { return this.opener.matches("button"); }
  private mark() { if (this.isButton) this.opener.setAttribute("aria-expanded", String(this.isOpen)); }
  /** Whether the down arrow opens it. */
  protected get canOpen() { return true; }

  open() {
    if (this.isOpen) return;
    this.box.hidden = false;
    this.fill();
    this.mark(); this.place();
    addEventListener("pointerdown", this.outside, true);
  }
  /** It starts under its button, and moves left when it would go past the edge. On a narrow screen, the styles give it the whole width. */
  place() {
    if (!this.isOpen) return;
    this.box.style.left = "0px";
    const all = this.element.closest(".filters")!.getBoundingClientRect(), { left, right } = this.box.getBoundingClientRect(), over = right - all.right;
    if (over > 0) this.box.style.left = `${-Math.min(over, left - all.left)}px`;
  }
  close(isPress = false) {
    if (!this.isOpen) return;
    if (holdsFocus(this.box)) this.opener.focus({ preventScroll: true });
    this.box.hidden = true;
    this.mark();
    removeEventListener("pointerdown", this.outside, true);
    if (!isPress) { this.closed(); return; }
    // What closing changes can move the page, so it waits until the press has landed.
    const up = () => { for (const name of ENDS) removeEventListener(name, up, true); setTimeout(() => { if (!this.isOpen) this.closed(); }); };
    for (const name of ENDS) addEventListener(name, up, true);
  }
  /** Tapping a part of the page that can't have focus doesn't take it away. */
  private outside = (event: Event) => { setTimeout(() => { if (this.inside !== event) this.close(true); }); };
  /** The last press in here. The window can't see where one was in a closed shadow root. */
  private inside: Event | undefined;

  private press(event: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key], at = event.composedPath()[0] as HTMLElement;
    if (event.key === "Escape" && this.isOpen) { event.preventDefault(); event.stopPropagation(); this.close(); return; }
    if (!step || event.altKey || at.matches("[type=range]")) return;
    if (!this.isOpen) { if (step < 0 || !this.canOpen) return; event.preventDefault(); this.open(); return; }
    const { stops } = this, next = stops[stops.indexOf(at) + step];
    if (!stops.length) return;
    event.preventDefault();
    (next ?? (step < 0 ? this.opener : at)).focus();
  }
}
