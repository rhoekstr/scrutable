import { showChange } from "./extras.ts";
import { html } from "./dom.ts";
import type { Chart } from "./view.ts";
import { readValue } from "./words.ts";

export function number(): Chart {
  // The sentence under the chart says the change in full.
  const amount = html("p", { class: "number", "data-summary": true }), change = html("p", { class: "change", "aria-hidden": "true" });
  return {
    element: html("div", { class: "figure" }, amount, change),
    draw({ answer, format, extras, isRate }) {
      amount.textContent = readValue(answer, 0, format);
      change.textContent = showChange(answer.values[0]!, extras, format, isRate);
      change.hidden = !change.textContent;
    },
    summary: () => "", // The number speaks for itself.
  };
}
