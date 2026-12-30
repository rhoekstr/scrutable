import { html } from "./dom.ts";
import type { Chart } from "./view.ts";

export function number(): Chart {
  const element = html("p", { class: "number", "data-summary": true });
  return {
    element,
    draw({ answer, format }) { element.textContent = format.short(answer.values[0]!); },
    summary: ({ answer }) => Number.isNaN(answer.values[0]!) ? "Nothing matches these filters." : "", // The number speaks for itself.
  };
}
