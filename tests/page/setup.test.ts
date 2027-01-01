// Setup code: what the Menu shows, and whether it works when someone pastes it.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "playwright";
import { PARTS, PLACES } from "../../npm/parts.ts";
import { axe, CLIPBOARD, failed, SCREENS, startOnce, TAB, view } from "./open.ts";

const browser = startOnce();
/** What a chart says when its example data has nothing for it to show. */
const EMPTY = /No two are|Nothing went|no prior period|have two numbers|off the scale|no rows|∞|NaN/;
/** Runs some setup code on an empty page, as if its imports had loaded. Returns the names of what it drew, or why it didn't. */
async function run(page: Page, code: string) {
  for (const [line, name, from] of code.matchAll(/^import (?:\{ (\w+) \} from )?"@awrylabs\/scrutable\/(.*)";$/gm)) {
    const known = name ? PLACES.includes(from!) && name === from!.replace(/-./g, two => two[1]!.toUpperCase()) : PARTS.includes(from!);
    if (!known) return `The package has nothing for ${line}`;
  }
  const body = code.replace(/^import .*\n/gm, "").replace("await dashboard(", "await shown(").replace(`document.querySelector("#charts")`, "place");
  const found = await page.evaluate(`(async () => {
    const place = document.createElement("div"), { dashboard, table, usStates } = window.scrutable, { usCounties } = await import("/us-counties.js"), shown = (place, spec) => dashboard(place, { ...spec, look: { motion: "reduced" } });
    document.body.append(place);
    try { await (async () => { ${body}\n })(); return { names: [...place.shadowRoot.querySelectorAll(".view .name")].map(n => n.textContent), text: place.shadowRoot.querySelector(".board").textContent }; } catch (error) { return String(error.message); } finally { place.remove(); }
  })()`) as { names: string[]; text: string } | string;
  return typeof found === "string" ? found : EMPTY.exec(found.text) ? `It says "${found.text.slice(EMPTY.exec(found.text)!.index - 60).slice(0, 160)}"` : found.names;
}

for (const tab of ["start", "maps", "surveys", "processes", "over-time", "chart-types"]) test(`the code for every chart on the ${tab} tab draws that chart`, async () => {
  const [{ page }, { page: empty }] = await Promise.all([browser.open(`/playground/#${tab}`), browser.open("/try")]), wrong: string[] = [];
  const choices = page.locator(`#${tab} .choices input`);
  for (let s = 0; s < await choices.count(); s++) {
    if (s) { const before = await page.evaluateHandle(() => window.board); await choices.nth(s).check(); await page.waitForFunction(old => window.board !== old, before); }
    const codes = await page.locator("#charts").evaluate(async element => {
      const found: [string, string][] = [];
      for (const card of element.shadowRoot!.querySelectorAll(".view")) {
        const choice = [...card.querySelectorAll<HTMLButtonElement>(":scope > .head .menu button")].find(b => b.textContent === "Setup code");
        if (!choice) continue; // A row that opens has no menu. Its charts do.
        choice.click();
        found.push([card.querySelector(".name")!.textContent!, [...card.querySelectorAll(".code")].at(-1)!.textContent!]);
      }
      return found;
    });
    assert.ok(codes.length > 2, String(codes.length));
    for (const [name, code] of codes) {
      const drew = await run(empty, code);
      if (!Array.isArray(drew) || !drew.length) wrong.push(`${name}: ${drew}\n${code}`);
    }
  }
  assert.equal(wrong.join("\n\n"), "");
});

const BARS = { kind: "bars", title: "People", value: "people", by: "team" };
/** A small dashboard. `spec` adds to its settings, and `about` to its table's. */
const show = (page: Page, views: object[] = [BARS], spec: object = { menu: { setup: true } }, about: { isUndated?: boolean } & Record<string, unknown> = {}) => page.evaluate(async ({ views, spec, about: { isUndated, ...about } }) => {
  const { table, dashboard, usStates } = window.scrutable;
  // A table with no dates has no date column, and no way to add up over time.
  const made = (all: any, rows: any[]) => table(isUndated ? { ...all, date: undefined, columns: Object.fromEntries(Object.entries(all.columns).flatMap(([name, { overTime, ...column }]: any) => name === "month" ? [] : [[name, column]])) } : all, isUndated ? rows.slice(0, 3).map(({ month, ...row }) => row) : rows);
  const filled = JSON.parse(JSON.stringify(views), (_, value) => value === "mine" ? { ...usStates, source: "A park map", regions: undefined } : value === "states" ? usStates : value);
  try {
    window.board = await dashboard(document.getElementById("charts")!, { title: "Test", look: { motion: "reduced" }, views: filled, ...spec, table: made({
      source: "Test", asOf: "2026-12-31", date: "month", ...about,
      columns: { month: { type: "date", label: "Month" }, team: { type: "category", label: "Team" }, "home state": { type: "category", label: "State" }, skills: { type: "groups", label: "Skills" }, people: { type: "number", label: "People", format: ",.0f", overTime: "last" }, age: { type: "number", label: "Age", format: ",.0f", across: "none", overTime: "all" }, trained: { type: "yesno", label: "Trained", yes: "Done" }, visits: { type: "number", label: "Visits", format: ",.0f", overTime: "sum" }, to: { type: "category", label: "Went to" }, lat: { type: "number", label: "Latitude", format: ".2f", across: "none", overTime: "all" }, lon: { type: "number", label: "Longitude", format: ".2f", across: "none", overTime: "all" }, part: { type: "number", label: "Part", format: ".0%", across: "none", overTime: "all" }, toLat: { type: "number", label: "Latitude there", format: ".2f", across: "none", overTime: "all" }, toLon: { type: "number", label: "Longitude there", format: ".2f", across: "none", overTime: "all" }, plan: { type: "number", label: "Plan", format: ",.0f", overTime: "last" }, hoped: { type: "number", label: "Hoped for", format: ",.0f", overTime: "last" }, low: { type: "number", label: "Low", format: ",.0f", overTime: "last" }, high: { type: "number", label: "High", format: ",.0f", overTime: "last" }, unused: { type: "category", label: "A private note" } },
      rates: { share: { label: "Visits for each person", format: ".0%", divide: ["visits", "people"] }, each: { label: "People for each team", format: ",.1f", divide: ["visits", "visits"], once: ["team"] } },
    }, ["2025-12", "2026-11", "2026-12", "2027-01"].flatMap(month => ["North", "South", "West"].map((team, i) => ({ month, team, "home state": ["Ohio", "Texas", "Utah"][i], skills: [["A"], ["B"], ["A", "B"]][i], people: month > "2027" ? null : 10 + i, age: 30 + i, visits: 5 + i, trained: i > 0, unused: "Secret", to: ["Texas", "Utah", "Ohio"][i], lat: 38 + i, lon: -100 + i, toLat: 38 + (i + 1) % 3, toLon: -100 + (i + 1) % 3, plan: 12, part: 0.2 * i, hoped: month > "2027" ? 12 : null, low: month > "2027" ? 9 : null, high: month > "2027" ? 15 : null })))) } as never);
    return "";
  } catch (error) { return (error as Error).message; }
}, { views, spec, about });
/** What the card says: the chart's settings, then all of the code. */
async function codes(page: Page, title = "People") {
  await page.getByRole("button", { name: `Menu: ${title}`, exact: true }).click();
  await view(page, title).getByRole("button", { name: "Setup code", exact: true }).click();
  return await view(page, title).locator(".code").allTextContents() as [string, string];
}

test("setup code is off unless the app turns it on, and a page can turn it off", async () => {
  const { page } = await browser.open("/try"), choice = page.locator("#charts .menu button", { hasText: "Setup code" });
  for (const spec of [{}, { menu: {} }, { menu: { setup: false } }]) { assert.equal(await show(page, [BARS], spec), ""); assert.equal(await choice.evaluate(b => b.parentElement!.hidden), true, JSON.stringify(spec)); }
  assert.equal(await show(page), "");
  assert.equal(await choice.evaluate(b => b.parentElement!.hidden), false);
  assert.deepEqual(await page.locator("#charts .menu li").allTextContents().then(all => all.slice(-2)), ["Check 508", "Setup code"]);
  await page.evaluate(() => { document.documentElement.dataset.setup = "off"; });
  await page.waitForFunction(() => [...document.getElementById("charts")!.shadowRoot!.querySelectorAll<HTMLElement>(".menu li")].at(-1)!.hidden);
  assert.match(await show(page, [BARS], { menu: { setup: "yes" } }), /The menu's setup is "yes"\. Use true or false\./);
  await page.close();
});

test("it shows the chart's own settings, and only the columns it uses", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, [{ ...BARS, upright: true, target: { min: 3 } }]), "");
  const [settings, all] = await codes(page);
  assert.equal(settings, `{\n  kind: "bars",\n  title: "People",\n  value: "people",\n  by: "team",\n  upright: true,\n  target: { min: 3 },\n},\n// It doesn't use these settings: compare, earlier,\n// follow, sentence, tooltip, description, width,\n// height. GUIDE.md, in the package, explains each one.`);
  assert.match(all, /team: \{ type: "category", label: "Team" \},/);
  assert.doesNotMatch(all, /private|Secret|unused|skills|trained/);
  assert.match(all, /team: "Team 1"[^]+team: "Team 2"/); assert.doesNotMatch(all, /North|South|West/, "the names are made up");
  assert.ok(all.split("\n").every(line => line.length <= 90), all);
  await page.close();
});

test("the code works for columns and settings that need care", async () => {
  const { page } = await browser.open("/try"), { page: empty } = await browser.open("/try");
  const MAP = { ...BARS, kind: "map", by: "home state", places: "states" }, WHERE = { latitude: "lat", longitude: "lon" }, ON = { menu: { setup: true } }, UNDATED = { isUndated: true };
  // What to draw, and what its code has to say.
  const cases: [string, object, RegExp?, object?, Parameters<typeof show>[3]?][] = [
    ["a title with a new line", { ...BARS, title: "One\nalert(1)\u2028two */ `$`" }], ["a title that ends a script", { ...BARS, title: "</script><!-- a" }, /"\\x3c\/script>\\x3c!-- a"/], ["a column name with a space", { ...BARS, by: "home state" }, /"home state": "State 1"/],
    ["a yes or no column", { ...BARS, value: "trained" }, /yes: "Done"/], ["a rate that counts each item once", { ...BARS, value: "each" }, /once: \["team"\]/], ["a percent", { ...BARS, value: "share" }, /people: 120, visits: 96 \}/],
    ["groups", { ...BARS, kind: "overlap", by: "skills" }, /\["Skills 1", "Skills 2"\]/], ["a number that isn't added up", { ...BARS, kind: "distribution", value: "age", by: undefined }], ["a percent that isn't added up", { ...BARS, kind: "distribution", value: "part", by: undefined }, /part: 0\.\d+/],
    ["an earlier period", { kind: "number", title: "People", value: "people", earlier: true }, /2025-12[^]+await board\.dates\("2026-12", "2026-12"\);$/], ["a tag in the title", { ...BARS, title: "{team} people", by: "home state" }, /each: "quarter"/, { ...ON, filters: ["team"], each: "quarter" }],
    ["states", MAP, /"Alabama"/], ["hidden small numbers", BARS, /show once your data is here/, ON, { hide: { below: 2 } }], ["hidden by a count", BARS, /people: 6\d\d/, ON, { hide: { below: 500, count: "people" } }], ["a list of names", { ...BARS, kind: "stacked", order: ["West", "North", "South"] }],
    ["a list with one name", { ...BARS, kind: "stacked", order: ["West"] }, /team: "West"[^]+team: "Team 2"/], ["before and after", { ...BARS, kind: "change" }, /board\.dates/], ["before and after in a column", { ...BARS, kind: "table", columns: [{ kind: "number", value: "people", earlier: true }, { kind: "change", value: "visits" }] }, /board\.dates/],
    ["a comparison with a column", { ...BARS, kind: "change", compare: "plan" }], ["a flow map", { ...MAP, to: "to" }, /"home state": "Alabama", people: \d+, to: "Arizona"/], ["a flow map from locations", { ...MAP, to: "to", at: WHERE, toAt: { latitude: "toLat", longitude: "toLon" } }, /lat: 41\.88/],
    ["a stack by levels", { ...MAP, by: "team", at: WHERE, places: undefined, levels: ["states"] }, /levels: \[usStates\]/], ["a stack by layers", { ...MAP, by: "team", at: WHERE, places: undefined, layers: [{ places: "states" }, { dots: true }], title: "{state} people" }, /"\{state\} people"/],
    ["a curve with no dates", { ...BARS, kind: "curve", along: "age", value: "part" }, undefined, ON, UNDATED], ["a curve on a scale", { ...BARS, kind: "curve", along: "age", value: "part", alongScale: { from: 0, to: 60 } }, undefined, ON, UNDATED], ["a density on a scale", { ...BARS, kind: "density", along: "age", value: "visits", by: undefined, scale: { from: 0, to: 60 } }],
    ["a projection", { kind: "trend", title: "People", value: "people", projection: { value: "hoped", ranges: [{ level: 80, low: "low", high: "high" }] } }, /month: "2027-01", people: null, hoped: \d+/], ["a trend that isn't split", { kind: "trend", title: "People", value: "people" }, /these settings: by,/],
  ];
  const wrong: string[] = [];
  for (const [name, chart, says, spec, about] of cases) {
    const refused = await show(page, [chart], spec, about);
    if (refused) { wrong.push(`${name} wasn't drawn: ${refused}`); continue; }
    const all = await page.locator("#charts .view").first().evaluate(card => { [...card.querySelectorAll<HTMLButtonElement>(".menu button")].at(-1)!.click(); return [...card.querySelectorAll(".code")].at(-1)!.textContent!; });
    const drew = await run(empty, all);
    if (!Array.isArray(drew) || drew.length !== 1 || says && !says.test(all) || all.length > 5000) wrong.push(`${name}: ${Array.isArray(drew) ? "it says something else" : drew}\n${all.slice(0, 5000)}`);
  }
  assert.equal(wrong.join("\n\n"), "");
  assert.equal(await show(page, [{ ...MAP, places: "mine" }]), "");
  assert.match((await codes(page))[0], /\/\/ myPlaces is this chart's own set of shapes\.[^]+places: myPlaces,/, "its shapes aren't written out");
  // A tag that another chart's map gives can't be followed on its own.
  assert.equal(await show(page, [{ ...MAP, by: "team", at: WHERE, places: undefined, layers: [{ places: "states" }, { dots: true }] }, { ...BARS, title: "{state} visits" }]), "");
  assert.match((await codes(page, "All states visits"))[1], /title: "All states visits"/);
  await page.close(); await empty.close();
});

test("a chart in an Expanding Card comes with its card", async () => {
  const { page } = await browser.open("/try"), { page: empty } = await browser.open("/try");
  assert.equal(await show(page, [{ kind: "expand", title: "More", text: "Open it", views: [BARS, { ...BARS, kind: "stacked", title: "Shares" }] }]), "");
  await page.getByRole("button", { name: "Charts: More", exact: true }).click();
  const [settings, all] = await codes(page, "Shares");
  assert.match(settings, /^import "@awrylabs\/scrutable\/expand";\nimport "@awrylabs\/scrutable\/stacked";\n\n\{\n  kind: "expand",/);
  assert.match(settings, /\/\/ "More" can open to more charts\. This is only the one\n\/\/ you picked\./);
  assert.doesNotMatch(settings, /title: "People"/);
  assert.deepEqual(await run(empty, all), ["More", "Shares"]);
  await page.close(); await empty.close();
});

test("it works by keyboard, copies, and passes the checks", async () => {
  const { page, complaints } = await browser.open("/try", { permissions: CLIPBOARD });
  assert.equal(await show(page), "");
  const focused = () => page.evaluate(() => { const e = document.querySelector("#charts")!.shadowRoot!.activeElement; return e?.getAttribute("aria-label") ?? e?.textContent; });
  const [settings, all] = await codes(page), card = view(page, "People");
  assert.equal(await focused(), "Setup code: People");
  await page.keyboard.press(TAB); assert.equal(await focused(), "This chart's settings, to add to your list of views");
  for (const [name, code] of [["Copy the settings", settings], ["Copy all of the code", all]] as const) {
    await card.getByRole("button", { name }).click();
    await page.waitForFunction(() => document.querySelector("#charts")!.shadowRoot!.querySelector("[role=status]")!.textContent === "People: Code copied.");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), code);
  }
  assert.deepEqual(await failed(page), []); assert.deepEqual(await axe(page), []);
  await card.getByRole("button", { name: "Copy the settings" }).focus(); await page.keyboard.press("Escape");
  assert.equal(await card.locator(".code:visible").count(), 0);
  assert.equal(await focused(), "Menu: People");
  assert.deepEqual(complaints, []);
  await page.close();
});

test("it stays open when the numbers change, and says when it's for more than the small chart someone opened", async () => {
  const { page } = await browser.open("/try");
  assert.equal(await show(page, [BARS, { ...BARS, kind: "table", title: "Teams", columns: [{ kind: "trend", title: "People over time", value: "people" }] }]), "");
  await codes(page); await page.evaluate(() => window.board.filter("team", ["North"]));
  assert.equal(await view(page, "People").locator(".code").first().isVisible(), true);
  await page.evaluate(() => window.board.clear());
  await page.locator("#charts button.cell").first().click();
  const open = page.locator("#charts .view", { has: page.getByRole("button", { name: /^Menu: (North|South|West): / }) }).last();
  await open.getByRole("button", { name: /^Menu/ }).click(); await open.getByRole("button", { name: "Setup code", exact: true }).click();
  assert.match((await open.locator(".code").first().textContent())!, /kind: "table"[^]+\/\/ "People over time" is one of the small charts in it\./);
  await page.close();
});

test("copying says so when the browser has no clipboard", async () => {
  const { page, complaints } = await browser.open("/try");
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  assert.equal(await show(page), ""); await codes(page);
  await view(page, "People").getByRole("button", { name: "Copy the settings" }).click();
  await page.waitForFunction(() => /doesn't allow copying/.test(document.querySelector("#charts")!.shadowRoot!.querySelector("[role=status]")!.textContent!));
  assert.deepEqual(complaints, []);
  await page.close();
});

for (const screen of Object.keys(Object.fromEntries(SCREENS))) test(`the card fits and can be read: ${screen}`, async () => {
  const { page } = await browser.open("/try", Object.fromEntries(SCREENS)[screen as never]);
  assert.equal(await show(page), ""); await codes(page);
  assert.deepEqual(await axe(page), []); assert.deepEqual(await failed(page), []);
  assert.ok(await page.locator("#charts .code").evaluateAll(all => all.every(code => code.scrollWidth <= code.clientWidth)), "no one has to scroll sideways");
  await page.close();
});
