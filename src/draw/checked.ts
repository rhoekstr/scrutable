// The results of the 508 check, as a table. A bar shows how close each number is to what it needs, and a pill says whether it passed.
import type { Result } from "../check/check508.ts";
import { html } from "./dom.ts";
import { pillOf, type Sign } from "./pill.ts";

const WORDS: Record<Result["result"], [look: Sign, word: string, heading: string]> = {
  failed: ["no", "Fail", "failed"], unknown: ["unknown", "Not known", "not known"], fixed: ["yes", "Fixed", "fixed"], included: ["yes", "Included", "included"], passed: ["yes", "Pass", "passed"],
};
const KINDS = Object.keys(WORDS) as Result["result"][];
/** What went wrong comes first, and then what has a number. */
const placeOf = ({ result, measure }: Result) => result === "failed" ? 0 : result === "unknown" ? 1 : measure ? 2 : 3;

/** Where the standard itself is. W3C names each part of its page after the rule, such as #contrast-minimum. */
const linkTo = (standard: string) => /^\d/.test(standard) ? `https://www.w3.org/TR/WCAG22/#${standard.replace(/^[\d.]+ /, "").toLowerCase().replace(/[(),]/g, "").replaceAll(" ", "-")}` : "https://www.access-board.gov/ict/#E205-content";

export function checkTable(found: Result[], caption: string): HTMLElement[] {
  const rows = [...found].sort((a, b) => placeOf(a) - placeOf(b)).map(({ rule, standard, result, measure }) => {
    const [look, words] = WORDS[result], score = html("td", { role: "cell" });
    if (measure) {
      const { value, target, said, needs } = measure, fill = html("span", { class: "fill", "data-decoration": true });
      // What it needs is in the same place in every row, halfway along.
      fill.style.width = `${Math.min(1, value / target / 2) * 100}%`;
      score.append(html("span", { class: "meter", "aria-hidden": "true" }, ...value ? [fill] : [], html("span", { class: "goal", "data-decoration": true })), html("span", { class: "soft" }, html("strong", {}, said), `, ${needs}`));
    }
    return html("tr", { role: "row" }, html("th", { scope: "row", role: "rowheader" }, rule), html("td", { role: "cell" }, pillOf({ look, words })), score,
      html("td", { role: "cell" }, html("a", { href: linkTo(standard), target: "_blank", rel: "noopener noreferrer", "aria-label": `Learn: ${standard}, in a new tab` }, "Learn")));
  });
  return [
    html("p", {}, html("strong", {}, "508 check: "), KINDS.flatMap(kind => { const n = found.filter(r => r.result === kind).length; return n ? [`${n} ${WORDS[kind][2]}`] : []; }).join(", "), "."),
    html("table", { class: "checked", role: "table" }, html("caption", {}, caption),
      html("thead", { role: "rowgroup" }, html("tr", { role: "row" }, ...["Standard", "Result", "Score", "Learn"].map(name => html("th", { scope: "col", role: "columnheader" }, name)))),
      html("tbody", { role: "rowgroup" }, ...rows)),
  ];
}

/** What to look at, for the person building the page. The table has only the scores. */
export const sayChecks = (found: Result[]) => found.filter(r => r.result === "failed" || r.result === "unknown").map(({ rule, result, detail, standard }) => `508 check, ${rule}: ${WORDS[result][1]}. ${detail} (${standard})`);
