import { html } from "./dom.ts";
import type { Chart } from "./view.ts";
import { readValue } from "./words.ts";

export function number(): Chart {
  const element = html("p", { class: "number", "data-summary": true });
  return {
    element,
    draw({ answer, format }) { element.textContent = readValue(answer, 0, format); },
    summary: () => "", // The number speaks for itself.
  };
}
