// Shows one chart at a time as large as the window. It moves into a dialog, which keeps focus inside and closes with Escape.
import { html, remOf } from "./dom.ts";
import type { View } from "./view.ts";

export class Full {
  readonly dialog = html("dialog", { class: "full" });
  private now?: { view: View; place: HTMLElement };
  /** Stays in sight, because people hear and read what a filter did there. */
  private status: HTMLElement;
  /** The window and text size it was last drawn for. The observer also calls once as it starts, when nothing has changed. */
  private size = "";
  private sizes = new ResizeObserver(() => { if (this.size !== this.sizeNow()) this.fit(); });
  /** A page that takes the dashboard out and puts it back leaves the dialog open, but Escape no longer closes it. */
  private onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !this.dialog.matches(":modal")) this.close(); };

  constructor(status: HTMLElement) {
    this.status = status;
    // Escape puts the chart back before the dialog closes, so focus is never lost on the way.
    this.dialog.addEventListener("cancel", event => { event.preventDefault(); this.close(); });
    this.dialog.addEventListener("close", () => this.close());
  }

  toggle(view: View) { if (this.now) this.close(); else this.open(view); }

  private open(view: View) {
    const { element } = view, { offsetHeight } = element, place = html("div", { class: "view" });
    // Something the same size keeps its place, so the page doesn't jump.
    for (const name of ["data-width", "class"]) if (element.hasAttribute(name)) place.setAttribute(name, element.getAttribute(name)!);
    place.style.height = `${offsetHeight}px`; place.style.visibility = "hidden";
    this.now = { view, place };
    element.replaceWith(place);
    this.dialog.setAttribute("aria-label", view.title);
    this.dialog.replaceChildren(element, this.status);
    this.dialog.showModal();
    this.fit();
    view.setFull(true);
    this.sizes.observe(this.dialog); document.addEventListener("keydown", this.onKey);
  }

  /** Puts everything back where it was. */
  close() {
    if (!this.now) return;
    const { view, place } = this.now;
    this.now = undefined;
    this.sizes.disconnect(); document.removeEventListener("keydown", this.onKey);
    place.replaceWith(view.element);
    this.dialog.before(this.status);
    this.dialog.close();
    view.fit();
    view.setFull(false);
  }

  private hasRoom = () => this.dialog.scrollHeight <= this.dialog.clientHeight;
  private sizeNow = () => `${this.dialog.offsetWidth} ${this.dialog.offsetHeight} ${remOf()}`;
  fit() { if (this.now) { this.size = this.sizeNow(); this.now.view.fit(this.hasRoom); } }
  /** After a filter. A chart that still fits stays the size it is, so it can move to its new numbers. */
  update() { if (this.now && !this.hasRoom()) this.fit(); }
}
