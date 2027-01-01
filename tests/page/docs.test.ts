// Every chart written in the docs is drawn here, with a made-up table that has all of their columns.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import { startOnce } from "./open.ts";

const browser = startOnce();
/** What a chart says when there's nothing for it to show. */
const EMPTY = /No two are|Nothing went|no prior period|have two numbers|off the scale|no rows|No data|∞|NaN/;

/** Each `{ kind: … }` in the code of a page, whole, with the line it's on. One inside another comes with the outer one. */
function chartsIn(text: string): { line: number; code: string }[] {
  const found = [];
  for (const block of text.matchAll(/^```js\n([^]*?)^```$/gm)) {
    const code = block[1]!;
    for (let at = code.indexOf("{ kind:"); at >= 0; at = code.indexOf("{ kind:", at + 1)) {
      let end = at, depth = 0, quoted = false;
      do { const c = code[end++]; if (c === '"') quoted = !quoted; else if (!quoted) depth += Number(c === "{") - Number(c === "}"); } while (depth && end < code.length);
      found.push({ line: text.slice(0, block.index + 6 + at).split("\n").length, code: code.slice(at, end) });
      at = end;
    }
  }
  return found;
}

/** A script that draws a chart, and gives back what's wrong with it. */
const draws = (code: string) => `(async () => {
  const { dashboard, usStates, phasesFrom } = window.scrutable, { usCounties } = await import("/us-counties.js");
  const view = (scale => (${code}))({ column: "answer", order: ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"], none: ["Not applicable"] });
  const written = JSON.stringify({ ...view, places: 0, layers: 0 }), from = (names, i) => names[i % names.length];
  const category = label => ({ type: "category", label }), number = (label, overTime = "sum", format = ",.0f") => ({ type: "number", label, format, overTime }), alone = label => ({ type: "number", label, format: ",.2f", across: "none", overTime: "last" }), place = label => ({ ...alone(label), overTime: "all" });
  const states = ["Ohio", "Texas", "Utah", "Iowa"], spots = [[40, -83], [31, -99], [39.3, -111.7], [42, -93.5]], answers = written.match(/"order":(\\[[^\\]]*agree[^\\]]*\\])/i);
  const names = { region: ["North", "South"], department: ["Parks", "Water", "Fire"], hours: ["Full time", "Part time"], age: ["Under 30", "30 to 49", "50 and over"], area: ["East", "West"], before: ["School", "Army"], team: ["A", "B"], question: ["Q1", "Q2"], answer: answers ? JSON.parse(answers[1]) : ["Agree"], office: ["A", "B"], clinic: states, branch: states, garden: states, city: states, county: ["Holmes County, Ohio", "Harris County, Texas", "Utah County, Utah", "Polk County, Iowa"], stop: states, lastStop: [...states.slice(1), states[0]], state: states, tree: ["Oak", "Elm"], reason: ["Flu", "Checkup"], from: states, to: [...states.slice(1), states[0]], route: ["R1", "R2"], crop: ["Beans", "Corn"], model: ["A", "B"], counter: ["A", "B"] };
  const amounts = ["sales", "funded", "budget", "people", "plan", "visits", "planted", "trips", "employees", "pay", "riders", "visitors", "hoursGiven", "then", "offline", "homes"], columns = { month: { type: "date", label: "Month" }, courses: { type: "groups", label: "Courses" }, inspected: { type: "yesno", label: "Inspection" }, years: alone("Years"), water: alone("Water"), round: alone("Round"), score: alone("Score"), lat: place("Lat"), lon: place("Lon"), lastLat: place("Lat there"), lastLon: place("Lon there") };
  for (const name in names) columns[name] = category(name);
  for (const name of amounts) columns[name] = number(name, ["employees", "pay", "budget", "funded", "people"].includes(name) ? "last" : "sum", name === "pay" || name === "budget" ? "$,.0f" : ",.0f");
  if (/"value":"hours"/.test(written)) columns.hours = number("Hours");
  const rate = (label, top, bottom, format = ".1%") => ({ label, format, divide: [top, bottom] });
  const rates = { averagePay: rate("Average pay", "pay", "employees", "$,.0f"), punctual: rate("Punctual", "then", "riders"), share: rate("Share", "then", "planted"), filled: rate("Filled", "employees", "funded"), agreeing: rate("Agree", "then", "people"), each: rate("Each", "sales", "plan", ",.1f") };
  if (/"compare":"before"/.test(written)) Object.assign(columns, { before: number("Before"), now: number("Now") });
  const rows = []; // A curve takes one row for each point, so those get only one month and a row for each pair.
  for (const month of view.kind === "curve" ? ["2026-12"] : ["2025-11", "2025-12", "2026-11", "2026-12"]) for (let i = 0; i < (view.kind === "curve" ? 6 : 48); i++) {
    const at = spots[i % 4], to = spots[(i + 1) % 4], row = { month, courses: from([["Safety"], ["Training"], ["Safety", "Training"]], i), inspected: i % 3 > 0, years: i % 30, water: 10 * (1 + (i >> 1)), round: 1 + (i >> 1), score: 50 + i, lat: at[0], lon: at[1], lastLat: to[0], lastLon: to[1] };
    for (const name in names) row[name] = from(names[name], name === "answer" || name === "before" || name === "tree" || name === "area" ? i >> 1 : i);
    amounts.forEach((name, n) => { row[name] = 20 + (i * 7 + n) % 9 + (name === "pay" ? 5e4 : 0); });
    if (columns.hours.type === "number") row.hours = 5 + i % 7;
    if (columns.before.type === "number") { row.before = 9 + i % 5; row.now = 8 + i % 7; }
    rows.push(row);
  }
  let made = { source: "Made up", asOf: "2026-12-31", date: "month", columns, rates, data: rows };
  const phases = [...view.order ?? ["Intake", "Review"], "Issued"]; // One item goes through them all, and another is still in the first.
  if (/"(phase|per)"/.test(written)) made = { source: "Made up", asOf: "2026-03-31", ...phasesFrom([...phases.map((phase, i) => ({ item: "P-1", phase, time: "2026-03-0" + (i + 2) })), { item: "P-2", phase: phases[0], time: "2026-03-18" }], { item: "item", phase: "phase", time: "time", asOf: "2026-03-31", dates: "moved", done: ["Issued"] }) };
  const at = document.body.appendChild(document.createElement("div"));
  try {
    const board = await dashboard(at, { title: "Docs", table: made, views: view.kind === "title" ? [view, { kind: "number", title: "Visits", value: "visits" }] : [view], filters: made.data === rows ? ["state"] : [] });
    if (made.data === rows && view.kind !== "curve") await board.dates("2026-11", "2026-12"); // Something has to be earlier for a chart that compares with last year.
    const empty = view.kind === "map" ? null : [...at.shadowRoot.querySelectorAll(".view")].map(v => v.innerText).join(" ").match(${EMPTY}); // A map's key says "No data" for the other places.
    return [...empty ? [empty[0]] : [], ...board.check().filter(r => r.result === "failed").map(r => r.rule + ": " + r.detail)];
  } catch (error) { return [String(error)]; } finally { at.remove(); }
})()`;

test("every chart in the docs can be drawn, and passes the 508 checks", async () => {
  const { page, complaints } = await browser.open("/try"), wrong: string[] = [];
  let drawn = 0;
  for (const file of ["README.md", "npm/README.md", ...(await readdir("docs")).filter(f => f.endsWith(".md") && !/^(PLAN|PRD)/.test(f)).map(f => `docs/${f}`)]) for (const { line, code } of chartsIn(await readFile(file, "utf8"))) {
    drawn++;
    for (const problem of await page.evaluate(draws(code)) as string[]) wrong.push(`${file}:${line}: ${problem}`);
  }
  assert.ok(drawn > 50, `it found only ${drawn} charts`);
  assert.deepEqual([...wrong, ...complaints], []);
});
