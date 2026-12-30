import { keyList, marksOf, sayMark } from "./dial.ts";
import { showChange } from "./extras.ts";
import { html } from "./dom.ts";
import type { Chart, Shown } from "./view.ts";
import { readValue } from "./words.ts";

/** The number itself, with how it changed or how far it is from its target. */
export function figure(note: (shown: Shown) => string = ({ answer, extras, format, isRate }) => showChange(answer.values[0]!, extras, format, isRate)) {
  // The summary says the change in full.
  const amount = html("p", { class: "number", "data-summary": true }), change = html("p", { class: "change", "aria-hidden": "true" });
  return {
    element: html("div", { class: "figure" }, amount, change),
    draw(shown: Shown) {
      amount.textContent = readValue(shown.answer, 0, shown.format);
      change.textContent = note(shown);
      change.hidden = !change.textContent;
    },
  };
}
/** Under it is what it's held up against. */
export function number(): Chart {
  const { element, draw } = figure(), key = keyList();
  return {
    element: html("div", {}, element, key.list),
    draw(shown) { draw(shown); key.draw(marksOf(shown).map(mark => ({ words: sayMark(mark, shown.format) }))); },
  };
}
