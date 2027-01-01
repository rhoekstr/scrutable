// A row that opens to a set of charts.
import { fail } from "../data/error.ts";
import { Expand } from "../draw/expand.ts";
import { only } from "../draw/grid.ts";
import { KINDS, kindsThat } from "../draw/kinds.ts";
import { addPart } from "../draw/parts.ts";
import type { AnyView } from "../draw/view.ts";
import { checkSmall, SMALL_STYLE } from "./small-charts.ts";

const STYLE = `
/* Words, then small charts, then the button. A narrow card has the charts under the words. */
.face { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .5rem .75rem; align-items: center; } .face:has(> .chart) { grid-template-columns: minmax(0, 2fr) minmax(0, 5fr) auto; }
.face:has(> .chart) > .tools { min-width: 3.75rem; } .about { overflow-wrap: anywhere; } .about > * + * { margin-top: .125rem; } .view > .face > .chart { margin-block: 0; } .glance { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); gap: .5rem 1rem; } .glance .cell.plain { padding-inline-start: .5rem; text-align: start; } .glance .plain .amount:not(:has(*)) { font-size: 1.375rem; font-weight: 600; } .glance .column { display: block; padding-inline-start: .5rem; font-size: .8125rem; }
.opens svg { transition: rotate .2s; } .opens[aria-expanded=true] svg { rotate: 180deg; }
.opened { container-type: inline-size; } .expand > .opened { margin: .875rem -.125rem 0; padding: min(1rem, 3%); background: var(--ground); border-radius: .625rem; } .expand > .opened .views { gap: 1rem; } .full > .opened > .head { margin-bottom: 1rem; }
@container (max-width: 56rem) { .face:has(> .chart) { grid-template-columns: minmax(0, 1fr) auto; } .face > .chart { grid-row: 2; grid-column: 1 / -1; } }
`;

function check(view: AnyView) {
  const { title, text, columns, views, opens, width, height } = view;
  if (!Array.isArray(views) || !views.length) fail(`"${title}" needs views: [...], with the charts it opens to.`);
  const wrong = (views as { kind?: string; title?: string }[]).find(view => view?.kind === "expand" || view?.kind === "title");
  if (wrong) fail(`"${title}" has ${wrong.kind === "title" ? `the heading "${wrong.title}"` : `another Expanding Card, "${wrong.title}",`} in its views. Use only charts there.`);
  if (text !== undefined && (typeof text !== "string" || !text.trim())) fail(`"${title}" has text that isn't words. Use words, or leave it out.`);
  if (opens !== undefined && !["down", "popup"].includes(opens)) fail(`"${title}" has opens: "${opens}". Use down or popup.`);
  if (width ?? height) fail(`"${title}" has a ${width ? "width" : "height"}, and an Expanding Card is always as wide as the dashboard. Leave it out.`);
  checkSmall(view);
  const crowded = columns!.find(({ kind }) => KINDS[kind].by === "always");
  if (crowded) fail(`"${title}" can't have ${KINDS[crowded.kind].name} in its row, because that compares several names and a row has none. Put it in views, or use ${kindsThat(kind => kind.isSmall && kind.by !== "always")}.`);
}

addPart("expand", { styles: [SMALL_STYLE, STYLE], grid: { Grid: Expand, only }, check });
