import { showChange } from "./extras.ts";
import { html } from "./dom.ts";
import type { Chart, Shown } from "./view.ts";
import { readValue } from "./words.ts";

/** The number itself, with how it changed or how far it is from its target. */
export function figure(note: (shown: Shown) => string = ({ answer, extras, format, isRate }) => showChange(answer.values[0]!, extras, format, isRate)) {
  // The sentence under the chart says the change in full.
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
export const number = (): Chart => ({ ...figure(), summary: () => "" }); // The number speaks for itself.
