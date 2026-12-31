import { keyList, marksOf, sayMark } from "./dial.ts";
import { showChange } from "./extras.ts";
import { html, measure, remOf } from "./dom.ts";
import type { Chart, Shown } from "./view.ts";
import { nameItem, readValue, sayEnds } from "./words.ts";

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
/** How large the number usually is, in rem. */
const SIZE = 2.5;
/** Under it is what it's held up against. */
export function number(): Chart {
  const { element, draw } = figure(), key = keyList();
  return {
    element, key: key.list,
    fitsWidth: true,
    // In a table there's one for each name. A number on its own already says everything.
    summary: ({ answer, splits, format }) => splits.length ? sayEnds(answer, format, k => nameItem(answer.items[k]!)) : "",
    draw(shown) {
      draw(shown);
      // It grows as far as it fits on one line.
      const { tall } = shown, width = tall > 1 ? measure(element)(element.firstElementChild!.textContent!, SIZE * remOf(), 500) : 0;
      element.style.setProperty("--big", String(tall > 1 ? Math.max(1, Math.min(tall, element.clientWidth / width || 1)) : tall));
      key.draw(marksOf(shown).map(mark => ({ words: sayMark(mark, shown.format) })));
    },
  };
}
