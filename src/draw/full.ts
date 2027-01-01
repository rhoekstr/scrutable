// Shows one chart at a time as large as the window. It moves into a dialog, which keeps focus inside and closes with Escape.
import { html, remOf } from "./dom.ts";
import type { Card } from "./card.ts";

/** What it can show: a card, or a page of them. */
export type Shows = Pick<Card, "element" | "title" | "fit" | "setFull"> & { /** It's as long as it is, and isn't drawn to fit. */ scrolls?: true };

export class Full {
  readonly dialog = html("dialog", { class: "full" });
  /** `place` keeps its place on the page. A card that only shows here has `done` instead, which is called when it closes. Another card can be `under` it. */
  private now?: { view: Shows; place?: HTMLElement; done?(): void; under?: Full["now"] };
  /** Stays in sight, because people hear and read what a filter did there. */
  private status: HTMLElement;
  /** The window and text size it was last drawn for. The observer also calls once as it starts, when nothing has changed. A page can also hide the whole dashboard, such as in tabs, and an open dialog that nobody can see would keep the page from being used. */
  private size = "";
  private sizes = new ResizeObserver(() => { if (this.dialog.isConnected && !this.dialog.checkVisibility()) this.closeAll(); else if (this.size !== this.sizeNow()) this.fit(); });
  /** Each Escape closes one. Left to the browser, a second one right after the first would close everything, and none would close it after a page took the dashboard out and put it back. */
  private onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !event.defaultPrevented && !event.isComposing) { event.preventDefault(); this.close(); } };

  constructor(status: HTMLElement) {
    this.status = status;
    // Another way to go back, such as a phone's own button, puts the chart back before the dialog closes, so focus is never lost on the way.
    this.dialog.addEventListener("cancel", event => { event.preventDefault(); this.close(); });
    // The browser says so a moment later, when another chart may already be open.
    this.dialog.addEventListener("close", () => { if (!this.dialog.open) this.close(); });
  }

  toggle(view: Card) { if (this.now?.view === view) this.close(); else this.open(view); }

  private open(view: Shows) {
    const { element } = view, { offsetHeight } = element, place = html("div", { class: "view" });
    // Something the same size keeps its place, so the page doesn't jump.
    for (const name of ["data-width", "class"]) if (element.hasAttribute(name)) place.setAttribute(name, element.getAttribute(name)!);
    place.style.height = `${offsetHeight}px`; place.style.visibility = "hidden";
    this.now = { view, place, under: this.now };
    element.replaceWith(place);
    this.fill();
  }
  /** Shows a card that isn't on the page, over whatever is here. */
  visit(view: Shows, done: () => void) { this.now = { view, done, under: this.now }; this.fill(); }
  /** Its title can follow the filters. */
  rename() { if (this.now) this.dialog.setAttribute("aria-label", this.now.view.title); }
  /** Puts the newest card in the dialog, and opens it. */
  private fill() {
    const { view } = this.now!;
    this.rename();
    this.dialog.replaceChildren(view.element, this.status);
    if (!this.dialog.open) { this.dialog.showModal(); this.sizes.observe(this.dialog); document.addEventListener("keydown", this.onKey); }
    this.size = "";
    this.fit();
    view.setFull(true);
  }

  /** Puts everything back where it was. */
  close() {
    if (!this.now) return;
    const { view, place, done, under } = this.now;
    this.now = under;
    place?.replaceWith(view.element);
    if (under) this.fill();
    else {
      this.sizes.disconnect(); document.removeEventListener("keydown", this.onKey);
      this.dialog.before(this.status);
      this.dialog.close();
    }
    if (done) done(); else { view.fit(); view.setFull(false); }
    if (under) (done ? (this.dialog.getRootNode() as ShadowRoot).activeElement : view.element)?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }
  closeAll() { while (this.now) this.close(); }
  /** Closes any of these, and whatever was opened from them. */
  closeFrom(elements: Element[]) {
    const has = () => { for (let { now } = this; now; now = now.under) if (elements.includes(now.view.element)) return true; return false; }, had = has();
    while (has()) this.close();
    return had;
  }

  private hasRoom = () => this.dialog.scrollHeight <= this.dialog.clientHeight;
  private sizeNow = () => `${this.dialog.offsetWidth} ${!this.now?.view.scrolls && this.dialog.offsetHeight} ${remOf()}`;
  fit() {
    if (!this.now) return;
    const { view } = this.now, size = this.sizeNow();
    if (view.scrolls && size === this.size) return;
    this.size = size; view.fit(this.hasRoom);
  }
  /** After a filter. A chart that still fits stays the size it is, so it can move to its new numbers. */
  update() { if (this.now && !this.hasRoom()) this.fit(); }
}
