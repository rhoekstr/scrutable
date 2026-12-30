// The 508 checker. It tests what is really on the page, fixes what it can, and says what a person still has to test.
import { contrast, nudge, writeHex, type RGB } from "../look/color.ts";
import { SHAPE, TEXT, type Fix } from "../look/theme.ts";

export type Result = {
  /** "fixed" means Scrutable changed something so that it passes. "person" means no automatic check can tell. */
  result: "passed" | "fixed" | "failed" | "person";
  rule: string;
  /** The WCAG 2.2 success criterion. */
  standard: string;
  detail: string;
};

/** Checks a dashboard that's on the page. With `fix`, it repairs contrast and target sizes first. */
export function check508(root: ShadowRoot, { fix = true, fixes = [] as Fix[] } = {}): Result[] {
  const results: Result[] = fixes.map(f => ({ result: "fixed", rule: f.what, standard: "1.4.3, 1.4.11 Contrast", detail: `${f.why}, so ${f.from} became ${f.to}.` }));
  const all = [...root.querySelectorAll<HTMLElement | SVGElement>("*")].filter(isShown);
  const report = (rule: string, standard: string, bad: string[], good: string, fixed: string[] = []) => {
    if (fixed.length) results.push({ result: "fixed", rule, standard, detail: some(fixed) });
    results.push(bad.length ? { result: "failed", rule, standard, detail: some(bad) } : { result: "passed", rule, standard, detail: good });
  };

  // Contrast, after transparency, against whatever is really behind each thing.
  const colors = (items: Element[], property: (e: Element) => "color" | "backgroundColor" | "stroke" | "fill", least: (e: Element) => number) => {
    const bad: string[] = [], fixed: string[] = [];
    for (const item of items) {
      const name = property(item), color = readColor(getComputedStyle(item)[name]);
      const behind = backdrop(name === "backgroundColor" ? parentOf(item) : item);
      if (!color || !behind) { bad.push(`${describe(item)}: its color can't be read`); continue; }
      const seen = over(color.rgb, color.alpha * fade(item), behind), ratio = contrast(seen, behind);
      if (ratio >= least(item)) continue;
      const better = nudge(writeHex(seen), writeHex(behind), least(item));
      if (fix && fade(item) === 1) { (item as HTMLElement).style[name] = better; fixed.push(`${describe(item)} was ${ratio.toFixed(2)} to 1, and became ${better}`); }
      else bad.push(`${describe(item)} is ${ratio.toFixed(2)} to 1, and needs ${least(item)}`);
    }
    return { bad, fixed };
  };
  const words = all.filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()) && !(e instanceof HTMLStyleElement));
  const text = colors(words, e => e instanceof SVGElement ? "fill" : "color", e => isLarge(e) ? 3 : TEXT);
  report("Text contrast", "1.4.3 Contrast (minimum)", text.bad, `${words.length} pieces of text pass.`, text.fixed);
  const shapes = all.filter(e => e.matches("[data-shape]"));
  const shape = colors(shapes, e => e instanceof SVGElement ? (e.matches(".path") ? "stroke" : "fill") : "backgroundColor", () => SHAPE);
  report("Shape contrast", "1.4.11 Non-text contrast", shape.bad, `${shapes.length} shapes pass.`, shape.fixed);

  // Controls.
  const controls = all.filter(e => e.matches("a[href], button, select, input, textarea, summary, [tabindex]")) as HTMLElement[];
  report("Control names", "4.1.2 Name, role, value", controls.filter(c => !nameOf(c, root)).map(describe), `${controls.length} controls have names.`);
  const small = controls.filter(c => { const { width, height } = c.getBoundingClientRect(); return width < 24 || height < 24; }), resized: string[] = [];
  if (fix) for (const c of small) { c.style.minWidth = c.style.minHeight = "24px"; resized.push(describe(c)); }
  report("Target size", "2.5.8 Target size (minimum)", fix ? [] : small.map(describe), "Every control is at least 24 by 24 pixels.", resized);
  report("Keyboard order", "2.4.3 Focus order", controls.filter(c => c.tabIndex > 0).map(describe), "Focus follows the page's own order.");
  const mouseOnly = all.filter(e => (e.hasAttribute("onclick") || /button|link/.test(e.getAttribute("role") ?? "")) && !controls.includes(e as HTMLElement));
  report("Keyboard reach", "2.1.1 Keyboard", mouseOnly.map(describe), "Everything that can be clicked can be reached by keyboard.");

  // Structure.
  const headings = all.filter(e => /^H[1-6]$/.test(e.tagName)), levels = headings.map(h => Number(h.tagName[1]));
  report("Heading order", "1.3.1 Info and relationships", headings.filter((_, i) => i && levels[i]! > levels[i - 1]! + 1).map(describe), `${headings.length} headings, with no level skipped.`);
  const views = all.filter(e => e.matches("[data-view]"));
  const incomplete = views.flatMap(v => {
    const table = v.querySelector("table"), lacks = [
      !nameOf(v, root) && "a name", !v.querySelector("[data-summary]")?.textContent?.trim() && "a summary",
      !table && "a table", table && !table.caption?.textContent?.trim() && "a table caption",
      table && ![...table.querySelectorAll("thead th")].every(h => h.getAttribute("scope") === "col") && "column headers",
      table && [...table.tBodies].some(b => [...b.rows].some(r => r.cells[0]?.getAttribute("scope") !== "row")) && "row headers",
    ].filter(Boolean);
    return lacks.length ? [`${describe(v)} needs ${lacks.join(", ")}`] : [];
  });
  report("Every chart in words and as a table", "1.1.1 Non-text content", views.length ? incomplete : ["There are no charts"], `${views.length} charts have a name, a summary and a full table.`);
  const ids = [...root.querySelectorAll("[id]")].map(e => e.id), missing = all.flatMap(e => ["aria-labelledby", "aria-describedby"].flatMap(a => (e.getAttribute(a) ?? "").split(/\s+/).filter(id => id && !ids.includes(id))));
  report("Labels that point somewhere", "1.3.1 Info and relationships", [...ids.filter((id, i) => ids.indexOf(id) !== i).map(id => `"${id}" is used twice`), ...missing.map(id => `"${id}" doesn't exist`)], "Every label points to something real.");
  const status = root.querySelectorAll("[role=status]").length;
  report("Announcements", "4.1.3 Status messages", status === 1 ? [] : [`There are ${status} places for announcements, and there should be 1`], "Changes are announced from one place.");
  const board = root.host as HTMLElement;
  report("Fits its space", "1.4.10 Reflow", board.scrollWidth > board.clientWidth + 1 ? [`It's ${board.scrollWidth - board.clientWidth} pixels too wide`] : [], "Nothing needs sideways scrolling at this width.");

  for (const [rule, standard, detail] of PERSON) results.push({ result: "person", rule, standard, detail });
  return results;
}

const PERSON = [
  ["Screen reader use", "Section 508, 302.1", "Someone who uses a screen reader every day should try it."],
  ["Summaries make sense", "1.1.1 Non-text content", "Read each summary without looking at the chart."],
  ["The rest of the page", "Section 508, E205", "This covers only this dashboard, and not the page around it."],
] as const;

const some = (items: string[]) => items.slice(0, 5).join(". ") + (items.length > 5 ? `. And ${items.length - 5} more` : "") + ".";
const describe = (e: Element) => {
  const words = (e.getAttribute("aria-label") ?? e.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  return `<${e.tagName.toLowerCase()}>${words ? ` "${words}"` : ""}`;
};
const isShown = (e: Element) => e.checkVisibility() && e.getClientRects().length > 0;
const isLarge = (e: Element) => { const { fontSize, fontWeight } = getComputedStyle(e), px = parseFloat(fontSize); return px >= 24 || px >= 18.66 && Number(fontWeight) >= 700; };

function nameOf(e: Element, root: ShadowRoot): string {
  const by = e.getAttribute("aria-labelledby");
  if (by) return by.split(/\s+/).map(id => root.getElementById(id)?.textContent ?? "").join(" ").trim();
  const labels = "labels" in e ? [...(e as HTMLSelectElement).labels ?? []].map(l => l.textContent).join(" ") : "";
  const own = e.matches("button, a, summary") ? e.textContent ?? "" : "";
  return (e.getAttribute("aria-label") ?? "").trim() || labels.trim() || own.trim();
}

function readColor(css: string): { rgb: RGB; alpha: number } | undefined {
  const parts = /^rgba?\(([^)]+)\)$/.exec(css)?.[1]!.split(/[\s,/]+/).map(Number);
  return parts && parts.length >= 3 && !parts.some(Number.isNaN) ? { rgb: parts.slice(0, 3) as RGB, alpha: parts[3] ?? 1 } : undefined;
}
const over = (top: RGB, alpha: number, under: RGB) => top.map((v, i) => v * alpha + under[i]! * (1 - alpha)) as RGB;
const parentOf = (e: Element): Element | null => e.parentElement ?? ((e.getRootNode() as ShadowRoot).host ?? null);

/** How see-through a thing is, counting everything it's inside. */
function fade(e: Element | null) {
  let result = 1;
  for (; e; e = parentOf(e)) result *= Number(getComputedStyle(e).opacity);
  return result;
}
function backdrop(e: Element | null): RGB | undefined {
  const layers: { rgb: RGB; alpha: number }[] = [];
  for (; e; e = parentOf(e)) {
    const color = readColor(getComputedStyle(e).backgroundColor);
    if (!color) return undefined;
    if (color.alpha) layers.push(color);
    if (color.alpha === 1) break;
  }
  return layers.reduceRight<RGB>((under, layer) => over(layer.rgb, layer.alpha, under), [255, 255, 255]);
}
