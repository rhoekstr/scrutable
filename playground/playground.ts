// The playground page. It uses the same built file that an app would, and nothing from inside Scrutable but the shapes of the states.
import { dashboard, PALETTES, SpecError, table, type Dashboard, type DashboardSpec, type Look, type Table } from "scrutable";
import { usStates } from "scrutable/us-states";
import { SAMPLES, type Sample } from "./samples.ts";

const MOST_CHARTS = 24, PALE = "#ffe680";
const get = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const make = <T extends keyof HTMLElementTagNameMap>(tag: T, props: { className?: string; value?: string; type?: string; name?: string } = {}, ...children: (Node | string)[]) => { const e = document.createElement(tag); Object.assign(e, props); e.append(...children); return e; };
const form = get<HTMLFormElement>("setup"), adding = get<HTMLFormElement>("add"), accent = get<HTMLInputElement>("accent"), said = get("said");
/** A size that isn't the usual one, so the code people see stays short. */
const size = (name: string, usual: string) => { const { value } = get<HTMLSelectElement>(name); return value === usual ? {} : { [name]: value }; };
const kind = get<HTMLSelectElement>("kind"), value = get<HTMLSelectElement>("value"), by = get<HTMLSelectElement>("by"), along = get<HTMLSelectElement>("along"), then = get<HTMLSelectElement>("then"), palette = get<HTMLSelectElement>("palette");

let sample = SAMPLES[0]!, views = [...sample.views], board: Dashboard | undefined;
const tables = new Map<Sample, Table>();
/** Scrutable's own accent is a little lighter in dark mode, so the page only sends one that someone chose. */
let ownAccent = false;
const dark = matchMedia("(prefers-color-scheme: dark)"), contrast = matchMedia("(prefers-contrast: more)");
function look(): Look {
  const chosen = new FormData(form);
  return { mode: chosen.get("mode") as Look["mode"], ...(palette.value !== "violet" && { palette: palette.value as Look["palette"] }), ...(ownAccent && { accent: accent.value }), ...(chosen.has("contrast") && { contrast: "high" }), ...(chosen.has("textures") && { textures: true }), ...(chosen.has("still") && { motion: "reduced" }) };
}

function settings(views: DashboardSpec["views"]): DashboardSpec {
  if (!tables.has(sample)) tables.set(sample, table(sample.spec, sample.data()));
  return { title: sample.title, table: tables.get(sample)!, filters: sample.filters, look: look(), worker: "scrutable-worker.js", views };
}

/** Everyone waits for the same load, so charts are drawn in the order people asked. Two imports of one file can finish in either order. */
let counties: Promise<typeof import("scrutable/us-counties")> | undefined;
/** The counties are a large file, so they only load for a map that zooms in to them. */
async function withCounties(views: DashboardSpec["views"]): Promise<DashboardSpec["views"]> {
  const { usCounties } = await (counties ??= import("scrutable/us-counties").catch(error => { counties = undefined; throw error; })); // The next one tries again.
  return views.map(v => "levels" in v && v.levels ? { ...v, levels: [usStates, usCounties] } : v);
}

/** The settings as an app would write them. */
function showCode() {
  const write = (o: object) => `{ ${Object.entries(o).map(([k, v]) => `${k}: ${k === "places" ? "usStates" : k === "levels" ? "[usStates, usCounties]" : JSON.stringify(v)}`).join(", ")} }`;
  get("code").textContent = `const board = await dashboard(document.getElementById("charts"), {
  title: ${JSON.stringify(sample.title)},
  table: ${sample.name.toLowerCase().replace(/ (.)/, (_, c: string) => c.toUpperCase())}, // Made with table(spec, columns)
  filters: ${JSON.stringify(sample.filters)},
  look: ${write(look())},
  worker: "scrutable-worker.js",
  views: [
${views.map(v => `    ${write(v)},`).join("\n")}
  ],
});`;
}

/** The newest charts asked for. They become `views` once they're on the page, and the ones a refusal leaves out never do. */
let wanted = views, turn = 0, drawn = 0;
async function draw(next: typeof views, message: string | (() => string)) {
  const mine = ++turn, before = wanted;
  wanted = next;
  try {
    const ready = next.some(v => "levels" in v) ? await withCounties(next) : next;
    if (mine < drawn) return; // Something newer was drawn while the counties were on their way.
    drawn = mine;
    board = await dashboard(get("charts"), settings(ready));
  } catch (error) {
    if ((error as Error).name === "AbortError") return; // Something newer is on its way.
    if (wanted === next) wanted = before;
    said.textContent = error instanceof SpecError ? error.message : "The charts couldn't be drawn. Reload the page to try again.";
    return;
  }
  views = next;
  Object.assign(window, { board }); // To try from the browser's console.
  showCode();
  if (turn === mine) said.textContent = typeof message === "string" ? message : message();
}

/** Fills the menus with what this sample has. */
function showSample() {
  const { columns, rates = {} } = sample.spec, option = ([name, { label }]: [string, { label: string }]) => make("option", { value: name }, label);
  const all = Object.entries(columns);
  const numbers = () => [...all.filter(([name, c]) => c.type === "number" && name !== "lat" && name !== "lon"), ...Object.entries(rates)].map(option);
  value.replaceChildren(...numbers()); along.replaceChildren(...numbers());
  const splits = () => all.filter(([, c]) => c.type === "category" || c.type === "groups").map(option);
  by.replaceChildren(...splits()); then.replaceChildren(...splits());
  then.selectedIndex = Math.min(1, then.length - 1); // The same column twice would be refused.
  // These need two columns to split by, or two numbers.
  for (const option of kind.options) if (PAIRS.includes(option.value)) option.hidden = option.disabled = then.length < 2; else if (TWO.includes(option.value)) option.hidden = option.disabled = along.length < 2;
  for (const option of kind.options) if (option.value === "map") option.hidden = option.disabled = !Object.hasOwn(columns, "state");
  if (kind.selectedOptions[0]!.disabled) kind.value = "bars";
  showFields();
  get("ideas").replaceChildren(...[...sample.ideas, "Choose the grid at the top of a chart to see its table, then again for the chart.", "Put the mouse away. Tab moves, Space and Enter choose, and Escape closes a menu."].map(idea => make("li", {}, idea)));
}

get("samples").append(...SAMPLES.map((s, i) => {
  const input = make("input", { type: "radio", name: "sample", value: String(i) });
  input.defaultChecked = i === 0;
  input.addEventListener("change", () => { sample = s; showSample(); void draw([...s.views], `Showing ${s.name}.`); });
  return make("label", {}, input, ` ${s.name}`);
}));

function changeLook(message = "") {
  const { mode, contrast: asked } = look();
  if (mode === "auto") delete document.documentElement.dataset.mode; else document.documentElement.dataset.mode = mode;
  // The charts follow this attribute too.
  if (asked === "high" || contrast.matches) document.documentElement.dataset.contrast = "high"; else delete document.documentElement.dataset.contrast;
  if (!ownAccent) accent.value = PALETTES[palette.value as keyof typeof PALETTES][mode === "dark" || mode === "auto" && dark.matches ? "dark" : "light"][0];
  board?.look({ accent: undefined, palette: undefined, contrast: "auto", textures: false, motion: "auto", ...look() });
  showCode();
  said.textContent = message;
}
for (const radio of form.querySelectorAll("[name=mode], [name=contrast], [name=textures], [name=still]")) radio.addEventListener("change", () => changeLook());
for (const device of [dark, contrast]) device.addEventListener("change", () => changeLook(said.textContent!));
palette.append(...Object.keys(PALETTES).map(name => make("option", { value: name }, name[0]!.toUpperCase() + name.slice(1))));
// Choosing a palette brings its own accent.
palette.addEventListener("change", () => { ownAccent = false; changeLook(); });
accent.addEventListener("input", () => { ownAccent = true; changeLook(); });
get("pale").addEventListener("click", () => {
  accent.value = PALE; ownAccent = true;
  changeLook();
  const fix = board?.check().find(r => r.rule === "Accent color" && r.result === "fixed");
  said.textContent = fix ? `Scrutable fixed it: ${fix.detail}` : `The accent is now ${PALE}, which is easy to see here, so nothing had to change.`;
});

/** Kinds that show whole numbers, so there's nothing to split. */
const WHOLE = ["number", "gauge", "level", "dual", "lines"], TWO = ["density", "dual", "lines"], PAIRS = ["sankey", "names"], TILED = ["hexagons", "circles", "squares"], GROUNDED = ["trend", "dual", "lines", "change", "multiples", "distribution", "density"];
function showFields() {
  get("split").hidden = [...WHOLE, "map"].includes(kind.value); get("across").hidden = !TWO.includes(kind.value); get("next").hidden = !PAIRS.includes(kind.value); get("ground").hidden = !GROUNDED.includes(kind.value);
  get("beside").textContent = kind.value === "names" ? "Across" : "Then by";
  get("joined").textContent = kind.value === "density" ? "Against" : "And";
  // One scale can't hold dollars and people, so only what fits beside the first number can be chosen.
  const { columns, rates = {} } = sample.spec, unit = (name: string) => (("format" in (columns[name] ?? {}) ? (columns[name] as { format: string }) : rates[name])?.format ?? "").replace(/[^$%]/g, "");
  for (const option of along.options) option.hidden = option.disabled = option.value === value.value || kind.value === "lines" && unit(option.value) !== unit(value.value);
  if (along.selectedOptions[0]?.disabled !== false) along.selectedIndex = [...along.options].findIndex(o => !o.disabled);
}
kind.addEventListener("change", showFields); value.addEventListener("change", showFields);
adding.addEventListener("submit", event => {
  event.preventDefault();
  if (wanted.length >= MOST_CHARTS) { said.textContent = `That's ${MOST_CHARTS} charts, which is plenty for one page. Choose Start over to clear them.`; return; }
  const name = (select: HTMLSelectElement) => select.selectedOptions[0]?.text ?? "", plain = name(value);
  const split = { trend: `${plain} over time by ${name(by).toLowerCase()}`, bars: `${plain} by ${name(by).toLowerCase()}`, upright: `${plain} by ${name(by).toLowerCase()}`, change: `${plain}, before and after`, multiples: `${plain} over time, for each ${name(by).toLowerCase()}`, number: plain, gauge: plain, level: `${plain} against the prior year`, overlap: `How ${name(by).toLowerCase()} overlap, by ${plain.toLowerCase()}`, distribution: `${plain}, spread out by ${name(by).toLowerCase()}`, density: `${plain} against ${name(along).toLowerCase()}`, dual: `${plain} and ${name(along).toLowerCase()}`, lines: `${plain} and ${name(along).toLowerCase()} on one scale`, sankey: `${plain}, from ${name(by).toLowerCase()} to ${name(then).toLowerCase()}`, heat: `${plain} in each ${name(by).toLowerCase()}`, map: `${plain} on a map`, names: `${plain}, by ${name(by).toLowerCase()} and ${name(then).toLowerCase()}`, tiles: `${plain}, a tile for each ${name(by).toLowerCase()}` };
  const tiles = TILED.includes(kind.value) && kind.value, chosen = (tiles ? "tiles" : kind.value) as keyof typeof split, onMap = chosen === "map" || tiles && by.value === "state", asked = get<HTMLSelectElement>("zero").value, zero = GROUNDED.includes(chosen) && asked ? { zero: asked === "true" } : {};
  const chart = { kind: chosen === "upright" ? "bars" : chosen === "names" ? "heat" : tiles ? "map" : chosen, title: split[chosen], ...(chosen === "dual" || chosen === "lines" ? { values: [value.value, along.value] } : chosen === "multiples" ? { chart: { kind: "trend", value: value.value, ...zero } } : { value: value.value }), ...(chosen !== "multiples" && zero), ...(chosen === "sankey" ? { stages: [by.value, then.value] } : !WHOLE.includes(chosen) && { by: chosen === "map" ? "state" : by.value }), ...(onMap && { places: usStates }), ...(tiles && { tiles }), ...(chosen === "upright" && { upright: true }), ...(chosen === "names" && { across: then.value }), ...(chosen === "density" && { along: along.value }), ...(chosen === "level" && { earlier: true }), ...size("width", "half"), ...size("height", "medium") } as DashboardSpec["views"][number];
  void draw([...wanted, chart], () => `Added ${split[chosen]}, at the end. The filters are off again.${chosen === "level" ? " If it has nothing to compare with, choose a later From date." : ""}${chosen === "upright" && !get("charts").shadowRoot!.querySelector(".view:last-child .upright") ? " There isn't room here for every name under its own bar, so the bars lie across. Try a wider window, or split by something with fewer or shorter names." : ""}`);
});
get("reset").addEventListener("click", () => { void draw([...sample.views], "The sample is back to how it started."); });

get("check").addEventListener("click", () => { board?.showCheck(); });

showSample();
changeLook(); // A browser can bring back old choices after a reload.
await draw(views, "");
