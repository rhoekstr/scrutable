// Files and copies that carry the title, dates, filters and source with them.
import { html, tableParts } from "./dom.ts";

export type Cell = string | number;
/** A shorter table that goes with the main one. */
export type Named = { name: string; rows: Cell[][] };

/** Spreadsheets run text that starts with one of these as a formula. A quote mark in front stops that. Pasting can also start a new cell at a tab, a line break or a semicolon. A plain difference such as "+$5.0M" is only a number, so it's left alone. */
const safe = (cell: Cell) => typeof cell !== "string" || /^\+\$?\d[\d,.]*[KMB]?( points?)?$/.test(cell) ? String(cell) : cell.replace(/(^|[\t\r\n;])(?=[ "]*[=+\-@＝＋－＠])/g, "$1'");

/** Numbers in full, with a shorter table and the notes after the main one, so the first row is always its column names. */
export function toCsv(rows: Cell[][], notes: [string, string][], more?: Named): Blob {
  const line = (cells: Cell[]) => cells.map(c => { const text = safe(c); return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; }).join(",");
  // The mark at the start tells Excel that the text is UTF-8.
  return new Blob(["\ufeff", [...rows, [], ...(more ? [[more.name], ...more.rows, []] : []), ...notes].map(line).join("\r\n"), "\r\n"], { type: "text/csv;charset=utf-8" });
}

/** Copies a real table for documents and email, and plain text for everything else. */
export async function copyTable(rows: string[][], notes: [string, string][], more?: Named) {
  const cells = rows.map(r => r.map(safe)), next = more?.rows.map(r => r.map(safe)) ?? [], after = notes.map(([name, text]) => safe(`${name}: ${text}`));
  const whole = html("div", {}, html("table", {}, ...tableParts(safe(notes[0]![1]), cells)), ...(next.length ? [html("table", {}, ...tableParts(more!.name, next))] : []), ...after.slice(1).map(t => html("p", {}, t)));
  const lines = (all: string[][]) => all.map(r => r.map(c => c.replace(/[\t\r\n]+/g, " ")).join("\t")), plain = [...lines(cells), "", ...(next.length ? [more!.name, ...lines(next), ""] : []), ...after].join("\n");
  await navigator.clipboard.write([new ClipboardItem({
    "text/html": new Blob([whole.outerHTML], { type: "text/html" }), "text/plain": new Blob([plain], { type: "text/plain" }),
  })]);
}

/** Names come from the data, so none of them can turn into a link, a mention, a picture or a heading where this is pasted. A space with no width breaks up addresses. */
const plainly = (text: string) => text.replace(/\s+/g, " ").replace(/[\\`*_[\]<>|!#~&]/g, "\\$&").replace(/@|:\/\/|www\./gi, "$&\u200b");
/** The same table as text, for Markdown. */
export async function copyMarkdown(rows: string[][], notes: [string, string][], more?: Named) {
  const line = (cells: string[]) => `| ${cells.map(plainly).join(" | ")} |`;
  const table = ([head, ...body]: string[][]) => head ? [line(head), `| ${head.map((_, i) => i ? "---:" : "---").join(" | ")} |`, ...body.map(line), ""] : [];
  await navigator.clipboard.writeText([`**${plainly(notes[0]![1])}**`, "", ...table(rows), ...(more ? [`**${plainly(more.name)}**`, "", ...table(more.rows as string[][])] : []), ...notes.slice(1).map(([name, text]) => `- ${name}: ${plainly(text)}`), ""].join("\n"));
}

/** The browser gets the promise, because it may only allow copying right after a click. */
export const copyPng = (picture: Promise<Blob>) => navigator.clipboard.write([new ClipboardItem({ "image/png": picture })]);

/** How long the title in a file's name can be. A title can have a name from the data in it. */
const LONGEST = 100;
export function download(file: Blob, title: string, date: string, ending: string) {
  const name = title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, LONGEST).replace(/^-|-$/g, "") || "chart", address = URL.createObjectURL(file);
  html("a", { href: address, download: `${name}-${date}.${ending}` }).click();
  setTimeout(() => URL.revokeObjectURL(address), 10_000);
}
