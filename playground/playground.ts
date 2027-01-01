// The playground page. It uses the same built file that an app would, and its data uses a few helpers from inside Scrutable.
import { dashboard, PALETTES, SpecError, table, type Dashboard, type DashboardSpec, type Look, type Places, type Table } from "scrutable";
import { usStates } from "scrutable/us-states";
import { COUNTIES, SAMPLES, TABS, type Sample } from "./samples.ts";
import { showChecked } from "./checks.ts";
import { showFacts } from "./facts.ts";

const MOST_CHARTS = 28, PALE = "#ffe680";
const get = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const make = <T extends keyof HTMLElementTagNameMap>(tag: T, props: { value?: string; type?: string; name?: string } = {}, ...children: (Node | string)[]) => { const e = document.createElement(tag); Object.assign(e, props); e.append(...children); return e; };
const form = get<HTMLFormElement>("setup"), adding = get<HTMLFormElement>("add"), accent = get<HTMLInputElement>("accent"), said = get("said"), told = get("told"), charts = get("charts");
/** A size that isn't the usual one, so the code people see stays short. */
const size = (name: string, usual: string) => { const { value } = get<HTMLSelectElement>(name); return value === usual ? {} : { [name]: value }; };
const kind = get<HTMLSelectElement>("kind"), value = get<HTMLSelectElement>("value"), by = get<HTMLSelectElement>("by"), along = get<HTMLSelectElement>("along"), then = get<HTMLSelectElement>("then"), each = get<HTMLSelectElement>("each"), palette = get<HTMLSelectElement>("palette");

let sample = SAMPLES[0]!, board: Dashboard | undefined;
const tables = new Map<Sample["data"], Table>();
/** Every dashboard on the page, so that a new look reaches all of them. */
const boards = new Map<string, Dashboard>();
/** Scrutable's own accent is a little lighter in dark mode, so the page only sends one that someone chose. */
let ownAccent = false;
const dark = matchMedia("(prefers-color-scheme: dark)"), contrast = matchMedia("(prefers-contrast: more)");
function look(): Look {
  const chosen = new FormData(form);
  return { mode: chosen.get("mode") as Look["mode"], ...(palette.value !== "violet" && { palette: palette.value as Look["palette"] }), ...(ownAccent && { accent: accent.value }), ...(chosen.has("contrast") && { contrast: "high" }), ...(chosen.has("textures") && { textures: true }), ...(chosen.has("still") && { motion: "reduced" }) };
}

/** How the dates are joined. It's left out when that's how they're sent. */
const step = () => each.value ? { each: each.value as NonNullable<DashboardSpec["each"]> } : {};
const tableOf = (sample: Sample, counties = COUNTIES) => tables.get(sample.data) ?? tables.set(sample.data, table(sample.spec, sample.data(counties))).get(sample.data)!; // Some samples show the same data.
function settings(sample: Sample, views: DashboardSpec["views"], counties?: Places): DashboardSpec {
  return { title: sample.title, table: tableOf(sample, counties), filters: sample.filters, ...step(), look: look(), menu: { setup: true }, worker: "scrutable-worker.js", views };
}

/** Everyone waits for the same load, so charts are drawn in the order people asked. Two imports of one file can finish in either order. */
let counties: Promise<typeof import("scrutable/us-counties")> | undefined, hasCounties = false;
type ViewSpec = DashboardSpec["views"][number];
/** The counties are a large file, so they only load for a map that shows them. */
const needsCounties = (view: ViewSpec) => "layers" in view && !!view.layers?.some(layer => layer.places === COUNTIES);
const withCounties = (view: ViewSpec, counties: Places) => !needsCounties(view) ? view : { ...view, layers: (view as { layers: { places?: Places }[] }).layers.map(layer => layer.places === COUNTIES ? { ...layer, places: counties } : layer) } as ViewSpec;
async function getCounties(): Promise<Places> {
  const { usCounties } = await (counties ??= import("scrutable/us-counties").catch(error => { counties = undefined; throw error; })); // The next one tries again.
  hasCounties = true;
  return usCounties;
}

/** The settings as an app would write them. */
function showCode() {
  const write = (o: object): string => `{ ${Object.entries(o).map(([k, v]) => `${k}: ${k === "places" ? v === COUNTIES ? "usCounties" : "usStates" : k === "layers" ? `[${(v as object[]).map(write).join(", ")}]` : JSON.stringify(v)}`).join(", ")} }`;
  get("code").textContent = `const board = await dashboard(document.getElementById("charts"), {
  title: ${JSON.stringify(sample.title)},
  table: ${sample.name.toLowerCase().replace(/ (.)/g, (_, c: string) => c.toUpperCase())}, // Made with table(spec, columns)
  filters: ${JSON.stringify(sample.filters)},${each.value && `\n  each: "${each.value}",`}
  look: ${write(look())},
  worker: "scrutable-worker.js",
  views: [
${onPage.map(v => `    ${write(v)},`).join("\n")}
  ],
});`;
}

/** The newest charts asked for, and the sample they're about. They become `onPage` once they're on the page, and the ones a refusal leaves out never do. */
let wanted: DashboardSpec["views"] = [...sample.views], about = sample, onPage = wanted, turn = 0, drawn = 0;
async function draw(next: typeof wanted, message: string | (() => string), place = said) {
  const mine = ++turn, own = sample, isSame = about === own, before = isSame ? wanted : next; // Another sample's charts can't be drawn from this one's data. Someone can also pick another sample while this one loads.
  wanted = next; about = own;
  if (isSame) charts.style.minHeight = `${charts.offsetHeight}px`; // So the page doesn't move while its charts are replaced.
  else if (!hasCounties && next.some(needsCounties)) { charts.classList.add("waiting"); if (isTab(shown)) said.textContent = "Loading the counties…"; }
  try {
    const counties = next.some(needsCounties) ? await getCounties() : undefined, ready = counties ? next.map(v => withCounties(v, counties)) : next;
    if (mine < drawn) return; // Something newer was drawn while the counties were on their way.
    drawn = mine;
    board = await dashboard(charts, settings(own, ready, counties));
    boards.set("charts", board);
  } catch (error) {
    if ((error as Error).name === "AbortError") return; // Something newer is on its way.
    if (wanted === next) wanted = before;
    if (isTab(shown)) place.textContent = error instanceof SpecError ? error.message : "The charts couldn't be drawn. Reload the page to try again.";
    return;
  } finally {
    if (turn === mine) { charts.style.minHeight = ""; charts.classList.remove("waiting"); }
  }
  onPage = next;
  showCode();
  if (!isTab(shown)) return; // Someone went to a tab without these charts while they were being drawn.
  Object.assign(window, { board }); // To try from the browser's console.
  if (turn !== mine) return;
  said.textContent = told.textContent = "";
  place.textContent = typeof message === "string" ? message : message();
}

const STEPS = ["day", "week", "month", "quarter", "year"] as const, upper = (word: string) => word[0]!.toUpperCase() + word.slice(1);
each.addEventListener("change", () => { void draw([...wanted], `Each date is a ${each.selectedOptions[0]!.text.toLowerCase()} now.`); });
/** Fills the menus with what this sample has. */
function showSample() {
  const { columns, rates = {} } = sample.spec, option = ([name, { label }]: [string, { label: string }]) => make("option", { value: name }, label);
  const all = Object.entries(columns);
  const numbers = () => [...all.filter(([name, c]) => c.type === "number" && name !== "lat" && name !== "lon"), ...Object.entries(rates)].map(option);
  value.replaceChildren(...numbers()); along.replaceChildren(...numbers());
  const splits = () => all.filter(([, c]) => c.type === "category" || c.type === "groups").map(option);
  by.replaceChildren(...splits()); then.replaceChildren(...splits());
  then.selectedIndex = Math.min(1, then.length - 1); // The same column twice would be refused.
  const isDated = sample.spec.date !== undefined, offer = (kinds: string[], isHere: boolean) => { for (const option of kind.options) if (kinds.includes(option.value)) option.hidden = option.disabled = !isHere; };
  // These need two columns to split by, or two numbers.
  offer(PAIRS, then.length > 1); offer(["density"], along.length > 1);
  offer(["map"], Object.hasOwn(columns, "state")); offer(["overlap"], all.some(([, c]) => c.type === "groups"));
  // Its lines need few names, and a number with few values, such as the amounts someone tried.
  offer(["curve"], sample.views.some(view => view.kind === "curve"));
  // Without dates, there's nothing over time, and no year before.
  offer(["change"], isDated && sample.hasPriorYear !== false); offer(["dual", "lines"], isDated && along.length > 1); offer(["trend", "heat", "multiples", "level"], isDated);
  if (kind.selectedOptions[0]!.disabled) kind.value = "bars";
  showFields();
  // Dates can be joined, and not split. The choice stays for the next sample when that one can have it too.
  const { value: chosen } = each, [own, ...longer] = STEPS.slice(STEPS.indexOf(sample.dates ?? "month"));
  each.replaceChildren(make("option", { value: "" }, upper(own!)), ...longer.map(name => make("option", { value: name }, upper(name))));
  each.value = isDated ? sample.each ?? (longer.some(name => name === chosen) ? chosen : "") : ""; each.disabled = !longer.length; get("step").hidden = !isDated;
  get("steps").replaceChildren(...sample.steps.map(text => make("li", {}, text)));
  get("ideas").replaceChildren(...[...sample.ideas, "Put the mouse away. Tab moves (Option and Tab in Safari on a Mac), Space and Enter choose, and Escape closes a menu."].map(idea => make("li", {}, idea)));
}

/** What each tab was showing, so it's still there after a look at another one. */
const left = new Map<string, { sample: Sample; views: DashboardSpec["views"] }>();
const isTab = (name: string) => Object.hasOwn(TABS, name);
for (const [tab, own] of Object.entries(TABS)) {
  left.set(tab, { sample: own[0]!, views: [...own[0]!.views] });
  get(tab).querySelector("fieldset")!.hidden = own.length < 2; // With one, there's nothing to pick.
  get(tab).querySelector(".choices")!.append(...own.map((s, i) => {
    const input = make("input", { type: "radio", name: tab, value: s.name });
    input.defaultChecked = i === 0;
    input.addEventListener("change", () => { sample = s; showSample(); void draw([...s.views], `Showing ${s.name}.`); });
    return make("label", {}, input, ` ${s.name}`);
  }));
}

const links = [...document.querySelectorAll<HTMLAnchorElement>(".tabs a")];
/** The charts on the last two tabs are drawn once, even if someone goes away and comes back while they load. */
const opened = new Map<string, Promise<void>>();
let shown = "";
/** Where the parts of the page used to be, for links that people already have. */
const MOVED: Record<string, string> = { "#general": "start", "#geographies": "maps", "#technical": "add-it" };
/** The part in the address, or the first one. An address that isn't a part's keeps the one that's showing. It's only compared, so it can say anything. */
const asked = () => links.some(link => link.hash === location.hash) ? location.hash.slice(1) : Object.hasOwn(MOVED, location.hash) ? MOVED[location.hash]! : location.hash && shown || "start";
/** The first dashboard on the tab that's showing. */
const first = () => shown === "508" ? "checked" : shown === "add-it" ? "sizes" : "charts";
async function showTab() {
  const name = asked(), before = shown;
  if (name === before) return;
  shown = name;
  for (const link of links) {
    const id = link.hash.slice(1);
    if (id === name) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    get(id).hidden = id !== name;
  }
  get("data").hidden = get("trying").hidden = !isTab(name); get("step").hidden = !isTab(name) || left.get(name)!.sample.spec.date === undefined; get("checks").hidden = name !== "508"; get("facts").hidden = name !== "add-it"; get("which").hidden = name !== "chart-types"; get("own-map").hidden = name !== "maps";
  said.textContent = told.textContent = "";
  if (!isTab(name)) charts.shadowRoot?.querySelector<HTMLElement>("[title=Pause]")?.click(); // Nobody could see it play.
  if (isTab(before)) left.set(before, { sample, views: wanted });
  if (isTab(name)) {
    const { sample: own, views } = left.get(name)!;
    if (own === sample && views === onPage) return void Object.assign(window, { board }); // Nothing else was drawn there since.
    sample = own;
    for (const input of get(name).querySelectorAll<HTMLInputElement>("input[type=radio]")) input.checked = input.value === own.name; // A browser can bring back an old choice.
    showSample();
    return draw([...views], before && `Showing ${own.name}.`);
  }
  if (!opened.has(name)) opened.set(name, (name === "508" ? showChecked : showFacts)(boards, tableOf(SAMPLES[0]!), look));
  await opened.get(name);
  if (shown === name) Object.assign(window, { board: boards.get(first()) });
}
addEventListener("hashchange", () => { void showTab(); });
// Following a link inside a page takes focus off it, so this changes the address instead, and the tab keeps its focus.
for (const list of [document.querySelector(".tabs")!, get("which")]) list.addEventListener("click", event => {
  const link = (event.target as Element).closest("a"), { ctrlKey, metaKey, shiftKey } = event as MouseEvent;
  if (!link || ctrlKey || metaKey || shiftKey) return; // Those open it somewhere else.
  event.preventDefault();
  const { sample: own } = left.get(link.hash.slice(1)) ?? {}, picked = SAMPLES.find(s => s.name === link.dataset.pick);
  if (picked && picked !== own) left.set(link.hash.slice(1), { sample: picked, views: [...picked.views] }); // The link is about that data.
  if (link.hash !== location.hash) history.pushState(null, "", link.hash);
  void showTab();
  // A link farther down the page goes away with its part, so people start at the top of the new one.
  if (list.id === "which") { const heading = get(shown).querySelector("h2")!; heading.tabIndex = -1; heading.focus({ preventScroll: true }); scrollTo(0, 0); }
});
// Each tab has its own charts, and the address keeps its tab.
document.querySelector(".skip")!.addEventListener("click", event => {
  event.preventDefault();
  const charts = get(first());
  charts.scrollIntoView();
  charts.shadowRoot?.querySelector<HTMLElement>(".board")?.focus({ preventScroll: true });
});

function changeLook(message = "") {
  const { mode, contrast: asked } = look();
  if (mode === "auto") delete document.documentElement.dataset.mode; else document.documentElement.dataset.mode = mode;
  // The charts follow this attribute too.
  if (asked === "high" || contrast.matches) document.documentElement.dataset.contrast = "high"; else delete document.documentElement.dataset.contrast;
  if (!ownAccent) accent.value = PALETTES[palette.value as keyof typeof PALETTES][mode === "dark" || mode === "auto" && dark.matches ? "dark" : "light"][0];
  for (const board of boards.values()) board.look({ accent: undefined, palette: undefined, contrast: "auto", textures: false, motion: "auto", ...look() });
  showCode();
  said.textContent = message;
}
for (const radio of form.querySelectorAll("[name=mode], [name=contrast], [name=textures], [name=still]")) radio.addEventListener("change", () => changeLook());
for (const device of [dark, contrast]) device.addEventListener("change", () => changeLook(said.textContent!));
palette.append(...Object.keys(PALETTES).map(name => make("option", { value: name }, upper(name))));
// Choosing a palette brings its own accent.
palette.addEventListener("change", () => { ownAccent = false; changeLook(); });
accent.addEventListener("input", () => { ownAccent = true; changeLook(); });
get("pale").addEventListener("click", () => {
  accent.value = PALE; ownAccent = true;
  changeLook();
  const fix = boards.get(first())?.check().find(r => r.rule === "Accent color" && r.result === "fixed");
  said.textContent = fix ? `Scrutable fixed it: ${fix.detail}` : `The accent is now ${PALE}, which is easy to see here, so nothing had to change.`;
});

/** Kinds that show whole numbers, so there's nothing to split. */
const WHOLE = ["number", "gauge", "level", "dual", "lines"], TWO = ["density", "curve", "dual", "lines"], PAIRS = ["sankey", "names"], TILED = ["hexagons", "circles", "squares"], GROUNDED = ["trend", "dual", "lines", "change", "multiples", "distribution", "density", "curve"];
function showFields() {
  get("split").hidden = [...WHOLE, "map"].includes(kind.value); get("across").hidden = !TWO.includes(kind.value); get("next").hidden = !PAIRS.includes(kind.value); get("ground").hidden = !GROUNDED.includes(kind.value);
  get("beside").textContent = kind.value === "names" ? "Across" : "Then by";
  get("joined").textContent = kind.value === "density" ? "Against" : kind.value === "curve" ? "Along" : "And";
  // One scale can't hold dollars and people, so only what fits beside the first number can be chosen.
  const { columns, rates = {} } = sample.spec, unit = (name: string) => (("format" in (columns[name] ?? {}) ? (columns[name] as { format: string }) : rates[name])?.format ?? "").replace(/[^$%]/g, "");
  // What overlaps is a column where each row can have several names.
  const groups = (option: HTMLOptionElement) => columns[option.value]?.type === "groups", isOverlap = kind.value === "overlap" && [...by.options].some(groups);
  for (const option of by.options) option.hidden = option.disabled = isOverlap && !groups(option);
  if (by.selectedOptions[0]?.disabled !== false) by.selectedIndex = [...by.options].findIndex(o => !o.disabled);
  for (const option of along.options) option.hidden = option.disabled = option.value === value.value || kind.value === "curve" && Object.hasOwn(rates, option.value) || kind.value === "lines" && unit(option.value) !== unit(value.value);
  if (along.selectedOptions[0]?.disabled !== false) along.selectedIndex = [...along.options].findIndex(o => !o.disabled);
}
kind.addEventListener("change", showFields); value.addEventListener("change", showFields);
adding.addEventListener("submit", event => {
  event.preventDefault();
  if (wanted.filter(v => v.kind !== "title").length >= MOST_CHARTS) { told.textContent = `That's ${MOST_CHARTS} charts, which is plenty for one page. Choose Start over to clear them.`; return; }
  if (kind.value === "lines" && !along.value) { told.textContent = `Nothing else here is in the same unit as ${value.selectedOptions[0]!.text}.`; return; }
  const name = (select: HTMLSelectElement) => select.selectedOptions[0]?.text ?? "", plain = name(value);
  const split = { trend: `${plain} over time by ${name(by).toLowerCase()}`, bars: `${plain} by ${name(by).toLowerCase()}`, upright: `${plain} by ${name(by).toLowerCase()}`, stacked: `Share of ${plain.toLowerCase()} by ${name(by).toLowerCase()}`, standing: `Share of ${plain.toLowerCase()} by ${name(by).toLowerCase()}`, change: `${plain}, before and after`, multiples: `${plain} over time, for each ${name(by).toLowerCase()}`, number: plain, gauge: plain, level: `${plain} against the prior year`, overlap: `How ${name(by).toLowerCase()} overlap, by ${plain.toLowerCase()}`, distribution: `${plain}, spread out by ${name(by).toLowerCase()}`, density: `${plain} against ${name(along).toLowerCase()}`, curve: `${plain} by ${name(along).toLowerCase()}`, dual: `${plain} and ${name(along).toLowerCase()}`, lines: `${plain} and ${name(along).toLowerCase()} on one scale`, sankey: `${plain}, from ${name(by).toLowerCase()} to ${name(then).toLowerCase()}`, heat: `${plain} in each ${name(by).toLowerCase()}`, map: `${plain} on a map`, names: `${plain}, by ${name(by).toLowerCase()} and ${name(then).toLowerCase()}`, tiles: `${plain}, a tile for each ${name(by).toLowerCase()}` };
  const tiles = TILED.includes(kind.value) && kind.value, chosen = (tiles ? "tiles" : kind.value) as keyof typeof split, onMap = chosen === "map" || tiles && by.value === "state", asked = get<HTMLSelectElement>("zero").value, zero = GROUNDED.includes(chosen) && asked ? { zero: asked === "true" } : {};
  const chart = { kind: chosen === "upright" ? "bars" : chosen === "standing" ? "stacked" : chosen === "names" ? "heat" : tiles ? "map" : chosen, title: split[chosen], ...(chosen === "dual" || chosen === "lines" ? { values: [value.value, along.value] } : chosen === "multiples" ? { chart: { kind: "trend", value: value.value, ...zero } } : { value: value.value }), ...(chosen !== "multiples" && zero), ...(chosen === "sankey" ? { stages: [by.value, then.value] } : !WHOLE.includes(chosen) && { by: chosen === "map" ? "state" : by.value }), ...(onMap && { places: usStates }), ...(tiles && { tiles }), ...((chosen === "upright" || chosen === "standing") && { upright: true }), ...(chosen === "names" && { across: then.value }), ...((chosen === "density" || chosen === "curve") && { along: along.value }), ...(chosen === "level" && { earlier: true }), ...size("width", "half"), ...size("height", "medium") } as DashboardSpec["views"][number];
  void draw([...wanted, chart], () => `Added ${split[chosen]}, at the end. The filters are off again.${chosen === "level" ? " If it has nothing to compare with, choose a later From date." : ""}${chosen === "upright" && !get("charts").shadowRoot!.querySelector(".view:last-child .upright") ? " There isn't room here for every name under its own bar, so the bars lie across. Try a wider window, or split by something with fewer or shorter names." : ""}`, told);
});
get("reset").addEventListener("click", () => { void draw([...sample.views], "The sample is back to how it started.", told); });

get("check").addEventListener("click", () => { board?.showCheck(); });

changeLook(); // A browser can bring back old choices after a reload.
await showTab();
