// Files and copies that carry the title, dates, filters and source with them.
import { html } from "./dom.ts";

export type Cell = string | number;

/** Spreadsheets run text that starts with one of these as a formula. A quote mark in front stops that. */
const safe = (cell: Cell) => typeof cell === "string" && /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : String(cell);

/** Numbers in full, with the notes after the table so its first row is always the column names. */
export function toCsv(rows: Cell[][], notes: [string, string][]): Blob {
  const line = (cells: Cell[]) => cells.map(c => { const text = safe(c); return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; }).join(",");
  // The mark at the start tells Excel that the text is UTF-8.
  return new Blob(["\ufeff", [...rows, [], ...notes].map(line).join("\r\n"), "\r\n"], { type: "text/csv;charset=utf-8" });
}

/** Copies a real table for documents and email, and plain text for everything else. */
export async function copyTable(rows: string[][], notes: [string, string][]) {
  const [head, ...body] = rows.map(r => r.map(safe)), after = notes.map(([name, text]) => `${name}: ${text}`);
  const table = html("table", {}, html("caption", {}, notes[0]![1]), html("thead", {}, html("tr", {}, ...head!.map(c => html("th", { scope: "col" }, c)))),
    html("tbody", {}, ...body.map(([first, ...rest]) => html("tr", {}, html("th", { scope: "row" }, first), ...rest.map(c => html("td", {}, c))))));
  const whole = html("div", {}, table, ...after.slice(1).map(t => html("p", {}, t)));
  const plain = [...[head!, ...body].map(r => r.join("\t")), "", ...after].join("\n");
  await navigator.clipboard.write([new ClipboardItem({
    "text/html": new Blob([whole.outerHTML], { type: "text/html" }), "text/plain": new Blob([plain], { type: "text/plain" }),
  })]);
}

export function download(file: Blob, title: string, date: string, ending: string) {
  const name = title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "chart", address = URL.createObjectURL(file);
  html("a", { href: address, download: `${name}-${date}.${ending}` }).click();
  setTimeout(() => URL.revokeObjectURL(address), 10_000);
}
