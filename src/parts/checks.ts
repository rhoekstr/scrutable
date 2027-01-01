// Checks that more than one of these charts needs.
import { fail, list } from "../data/error.ts";
import type { Table } from "../data/table.ts";
import { isList, type AnyView } from "../draw/view.ts";

/** The second category of a heat table, or of a map. `without` says what leaving it out does. */
export function checkAcross(title: string, by: string, across: unknown, { spec }: Table, without = "") {
  if (typeof across !== "string" || !across) fail(`"${title}" has an across that isn't the name of a column. Name a category column, or leave it out${without}.`);
  if (across === spec.date) fail(`"${title}" has across: "${across}", which is the dates. Leave it out${without}.`);
  if (across === by) fail(`"${title}" uses "${by}" both ways. Use two different columns.`);
}
/** The order of a heat table's columns, or of a process. `what` says what's in it. Without `names`, the column is refused later. */
export function checkOrder({ title, order }: AnyView, what: string, column: string, names = order) {
  if (order === undefined) return;
  if (!isList(order)) return fail(`"${title}" has an order that isn't a list of different names. Use order: ["...", "..."].`);
  const known = new Set(names), lost = order.filter(name => !known.has(name));
  if (lost.length) fail(`"${title}" lists ${what} that aren't in "${column}": ${list(lost)}. Check how they're written.`);
}
