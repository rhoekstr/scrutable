// The results of the 508 check, as a table. A bar shows how close each number is to what it needs, and a pill says whether it passed.
import type { Result } from "../check/check508.ts";
import { button, html } from "./dom.ts";
import { pillOf, type Look } from "./pill.ts";

const WORDS: Record<Result["result"], [look: Look, word: string, heading: string]> = {
  failed: ["no", "Fail", "failed"], unknown: ["unknown", "Not known", "not known"], fixed: ["yes", "Fixed", "fixed"], included: ["yes", "Included", "included"], passed: ["yes", "Pass", "passed"],
};
const KINDS = Object.keys(WORDS) as Result["result"][];
/** What went wrong comes first, and then what has a number. */
const placeOf = ({ result, measure }: Result) => result === "failed" ? 0 : result === "unknown" ? 1 : measure ? 2 : 3;

export function checkTable(found: Result[], caption: string): HTMLElement[] {
  const rows = [...found].sort((a, b) => placeOf(a) - placeOf(b)).map(result => {
    const { rule, detail, standard, in508, measure } = result, [look, words] = WORDS[result.result], why = html("span", { class: "soft why" }, `${detail} ${standard}${in508 ? "" : ", beyond Section 508"}.`);
    // Reasons that ask for something are always there. The others can be opened.
    if (["failed", "unknown", "fixed"].includes(result.result)) why.classList.add("needed");
    const cell = html("td", { role: "cell" });
    if (measure) {
      const { value, target, said, needs } = measure, fill = html("span", { class: "fill", "data-decoration": true });
      // What it needs is in the same place in every row, halfway along.
      fill.style.width = `${Math.min(1, value / target / 2) * 100}%`;
      cell.append(html("span", { class: "meter", "aria-hidden": "true" }, ...value ? [fill] : [], html("span", { class: "goal", "data-decoration": true })), html("span", { class: "soft" }, html("strong", {}, said), `, ${needs}`));
    }
    cell.append(why);
    return html("tr", { role: "row" }, html("th", { scope: "row", role: "rowheader" }, rule), html("td", { role: "cell" }, pillOf({ look, words })), cell);
  });
  const table = html("table", { class: "checked", role: "table" }, html("caption", {}, caption),
    html("thead", { role: "rowgroup" }, html("tr", { role: "row" }, ...["Check", "Result", "What it found"].map(name => html("th", { scope: "col", role: "columnheader" }, name)))),
    html("tbody", { role: "rowgroup" }, ...rows));
  const details = button(() => { const on = table.classList.toggle("open"); details.setAttribute("aria-pressed", String(on)); }, { class: "small", "aria-pressed": "false" }, "Show every detail");
  return [
    html("p", {}, html("strong", {}, "508 check: "), KINDS.flatMap(kind => { const n = found.filter(r => r.result === kind).length; return n ? [`${n} ${WORDS[kind][2]}`] : []; }).join(", "), "."),
    table,
    html("p", { class: "soft" }, `The line on each bar is what's needed. "Included" means it's there, and not that it's good. This checks only the charts, and passing doesn't prove that a page meets Section 508.`),
    details,
  ];
}
