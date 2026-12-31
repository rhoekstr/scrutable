// The dates over the charts: a button that opens typed dates, a slider with two handles, and the ranges people ask for most.
import { rangesIn, readTyped } from "../data/find.ts";
import { readDate } from "../data/format.ts";
import { endOf, startOf } from "../data/periods.ts";
import { button, html, newId } from "./dom.ts";
import { Drop, opener } from "./drop.ts";
import { readRange } from "./words.ts";

type Range = { from: string; to: string };
type End = keyof Range;
const ENDS = ["from", "to"] as const, NAMES = { from: "From", to: "To" };

export class Dates extends Drop {
  readonly field: HTMLElement;
  private dates: string[];
  private pick: (range: Range) => void;
  private write: (words: string) => void;
  private range: Range;
  private typed: Record<End, HTMLInputElement>;
  private sliders: Record<End, HTMLInputElement>;
  private between = html("span", { class: "slid" });
  private wrong: HTMLElement;

  constructor(dates: string[], pick: (range: Range) => void) {
    const { button: opens, label, say } = opener("Dates"), wrong = newId();
    super("Dates", opens);
    this.field = html("div", { class: "field" }, label, this.element);
    this.dates = dates; this.pick = pick; this.write = say; this.range = { from: dates[0]!, to: dates.at(-1)! };
    this.wrong = html("p", { id: wrong, role: "alert", hidden: true });
    const both = (make: (end: End) => HTMLInputElement) => ({ from: make("from"), to: make("to") });
    this.typed = both(end => {
      const input = html("input", { type: "text", autocomplete: "off", spellcheck: "false", "aria-describedby": wrong });
      input.addEventListener("change", () => this.read(end));
      return input;
    });
    this.sliders = both(end => {
      const slider = html("input", { type: "range", min: 0, max: dates.length - 1, "aria-label": NAMES[end] });
      slider.addEventListener("input", () => this.slide(end));
      return slider;
    });
    this.box.append(
      html("div", { class: "pair" }, ...ENDS.map(end => html("label", {}, NAMES[end], this.typed[end]))), this.wrong,
      html("div", { class: "slider" }, this.between, this.sliders.from, this.sliders.to),
      html("div", { class: "quick" }, ...[...rangesIn(dates), { name: "All dates", ...this.range }].map(({ name, from, to }) => button(() => this.choose({ from, to }), { class: "small" }, name))));
    this.put(this.range);
  }

  /** Dates move to the nearest ones in the table. Ones that cross move together, so there's always at least one date showing. */
  private read(end: End) {
    const input = this.typed[end], { dates } = this, first = dates[0]!, last = dates.at(-1)!, asked = readTyped(input.value, end === "to");
    const at = asked && (end === "from" ? dates.find(d => endOf(d) >= asked) : dates.findLast(d => startOf(d) <= asked));
    if (!at) {
      input.setAttribute("aria-invalid", "true");
      this.wrong.textContent = asked ? `The dates go from ${readDate(first)} to ${readDate(last)}.` : `Type a date such as ${readDate(last)}.`; this.wrong.hidden = false;
      return;
    }
    const next = { ...this.range, [end]: at };
    this.choose(next.from > next.to ? { from: at, to: at } : next);
  }
  /** What was typed and couldn't be used doesn't wait for next time. */
  protected override closed() { this.put(this.range); }
  /** The same dates again aren't a change, and still have to be written out. */
  private choose(range: Range) { this.pick(range); this.put(this.range); }
  /** One handle stops at the other. */
  private slide(end: End) {
    const other = this.dates.indexOf(this.range[end === "from" ? "to" : "from"]), at = Number(this.sliders[end].value), stop = end === "from" ? Math.min(at, other) : Math.max(at, other);
    this.sliders[end].value = String(stop);
    if (this.dates[stop] !== this.range[end]) this.pick({ ...this.range, [end]: this.dates[stop]! });
  }

  /** Puts everything in step with the dates that charts show. */
  update(range: Range) {
    if (range.from !== this.range.from || range.to !== this.range.to) this.put(range); // Otherwise, someone may be typing.
  }
  private put(range: Range) {
    this.range = range; this.write(readRange(range.from, range.to));
    const last = Math.max(1, this.dates.length - 1), at = { from: this.dates.indexOf(range.from), to: this.dates.indexOf(range.to) };
    for (const end of ENDS) {
      const input = this.typed[end], slider = this.sliders[end], words = readDate(range[end]);
      input.value = words; input.removeAttribute("aria-invalid");
      slider.value = String(at[end]); slider.setAttribute("aria-valuetext", words);
    }
    this.wrong.hidden = true;
    // The two handles can be in one place. The one that still has room to move is on top.
    this.sliders.from.style.zIndex = at.from > last / 2 ? "1" : "";
    this.between.style.setProperty("--from", String(at.from / last)); this.between.style.setProperty("--to", String(at.to / last));
  }
}
