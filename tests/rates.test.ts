// A percent or an average leaves out the rows that are missing one of its two numbers.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Answers, STATUS, type Question } from "../src/data/answer.ts";
import { table, type NumberSpec, type TableSpec } from "../src/data/table.ts";

const number = (overTime: "sum" | "last" | "running" = "sum"): NumberSpec => ({ type: "number", label: "N", format: ",.0f", across: "sum", overTime });
const spec = (people = number(), seats = number()): TableSpec => ({ source: "Test", asOf: "2026-10-31", date: "month", columns: { month: { type: "date", label: "Month" }, room: { type: "category", label: "Room" }, people, seats }, rates: { filled: { label: "Seats filled", format: ".1%", divide: ["people", "seats"] } } });
const ask = (made: ReturnType<typeof table>, q: Partial<Question> = {}) => new Answers(made, [{ value: "filled", ...q }]).all()[0]!;
const input = { month: ["2026-09", "2026-10", "2026-10", "2026-10", "2026-10"], room: ["A", "A", "B", "C", "D"], people: [80, 70, null, 30, null], seats: [100, 100, 50, null, null] };

test("a row with one of a rate's numbers isn't in it, and each number's own total has every row", () => {
  const made = table(spec(), input), all = ask(made, { eachDate: true });
  assert.deepEqual([...all.values], [0.8, 0.7]); assert.deepEqual([...all.status], [STATUS.known, STATUS.partial]);
  assert.deepEqual(made.spec.rates!.filled!.leftOut, { rows: 3, of: 5 });
  assert.equal(ask(made, { value: "people" }).values[0], 180); assert.equal(ask(made, { value: "seats" }).values[0], 250);
  const rooms = ask(made, { by: "room", most: 9 }), of = (name: string) => { const at = rooms.items.findIndex(item => "name" in item && item.name === name); return [rooms.values[at], rooms.status[at]]; };
  assert.deepEqual(of("A"), [0.75, STATUS.known]); assert.deepEqual(of("B"), [NaN, STATUS.missing]);
  const sent = { ...input, people: Float32Array.from(input.people, n => n ?? NaN) }; table(spec(), sent); assert.equal(sent.people[3], 30, "what an app sent stays as it was");
});
test("numbers that are in different rows, or use different dates, all count", () => {
  const apart = table(spec(), { month: ["2026-10", "2026-10"], room: ["A", "A"], people: [70, null], seats: [null, 100] }); assert.equal(ask(apart).values[0], 0.7); assert.equal(apart.spec.rates!.filled!.leftOut, undefined);
  // A year's visits for each person who's there at its end, when only December has the people.
  const year = { month: ["2026-08", "2026-09", "2026-10"], room: ["A", "A", "A"], people: [10, 20, 30], seats: [null, null, 120] };
  assert.equal(ask(table(spec(number(), number("last")), year)).values[0], 0.5); assert.equal(ask(table(spec(), year)).values[0], 0.25);
  const { date: _, ...dateless } = spec(number(), number("last")), { month: _m, ...columns } = dateless.columns; assert.equal(ask(table({ ...dateless, columns }, { room: ["A", "B"], people: [1, 5], seats: [4, null] })).values[0], 0.25, "without dates, how dates add up doesn't matter");
});
test("months after the data ends aren't counted as left out", () => {
  const made = table(spec(), { month: ["2026-09", "2026-10", "2026-11", "2026-12"], room: ["A", "A", "A", "A"], people: [1, null, null, null], seats: [2, 2, 2, 2] });
  assert.deepEqual(made.spec.rates!.filled!.leftOut, { rows: 1, of: 2 });
});
test("small counts are of the rows that have the number", () => {
  const people = (label: string): NumberSpec => ({ ...number("last"), label }), made = table({ source: "HR", asOf: "2026-10-31", date: "month", hide: { below: 5, count: "staff" }, columns: { month: { type: "date", label: "Month" }, team: { type: "category", label: "Team" }, pay: people("Pay"), staff: people("Staff") }, rates: { each: { label: "Average pay", format: "$,.0f", divide: ["pay", "staff"] } } },
    [["Legal", null, 19], ["Legal", 181250, 1], ["Water", 900000, 15], ["Parks", 800000, 12]].map(([team, pay, staff]) => ({ month: "2026-10", team, pay, staff })));
  for (const value of ["each", "pay"]) { const { items, values, status } = new Answers(made, [{ value, by: "team" }]).all()[0]!, at = items.findIndex(item => "name" in item && item.name === "Legal"); assert.ok(Number.isNaN(values[at]), value); assert.equal(status[at], STATUS.hidden); }
});
test("no number that shows comes from too few rows, and no total gives a hidden one away", () => {
  let seed = 7, shown = 0, hidden = 0;
  const pick = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
  for (let i = 0; i < 1500; i++) {
    const over = (["sum", "last"] as const)[pick(2)]!, isCounted = pick(2) === 1, below = 3 + pick(4), blank = [2, 20, 70][pick(3)]!, teams = "ABCDEF".slice(0, 2 + pick(5)), some = (n: number) => pick(100) < blank ? null : 1 + pick(n);
    const rows = Array.from({ length: 8 + pick(50) }, () => ({ month: ["2026-08", "2026-09", "2026-10"][pick(3)]!, team: teams[pick(teams.length)]!, kind: "xyz"[pick(3)]!, people: some(900), seats: some(40), staff: 1 + pick(3) }));
    const made = table({ ...spec(number(over), number(over)), hide: { below, ...(isCounted && { count: "staff" }) }, columns: { month: { type: "date", label: "Month" }, team: { type: "category", label: "Team" }, kind: { type: "category", label: "Kind" }, people: number(over), seats: number(over), staff: number(over) } }, rows);
    const value = ["filled", "people", "seats"][pick(3)]!, form = pick(4), q: Question = { value, ...(form > 0 && { by: "team" }), ...(form === 1 && { most: 3 }), ...(form === 2 && { eachDate: true }), ...(form === 3 && { across: "kind", grid: {} }) }, answer = new Answers(made, [q]).all()[0]!;
    const has = (row: typeof rows[number]) => value === "filled" ? row.people !== null && row.seats !== null : row[value as "people"] !== null, behind = (list: typeof rows) => list.filter(has).reduce((sum, row) => sum + (isCounted ? row.staff : 1), 0);
    if (!rows.some(has)) continue;
    const names = answer.items.map(item => "name" in item ? item.name : undefined), isIn = (k: number) => (row: typeof rows[number]) => !form || (names[k] === undefined ? !names.includes(row.team) : names[k] === row.team);
    const check = (n: number, list: typeof rows) => { if (Number.isNaN(n)) { hidden += Number(list.some(has)); return; } shown++; assert.ok(!list.some(has) || behind(list) >= below, `${JSON.stringify(q)} shows a number from ${behind(list)}, and it needs ${below}`); };
    for (const [d, date] of answer.dates.entries()) {
      const then = rows.filter(row => form === 2 ? row.month === date : over === "sum" || row.month === "2026-10"), lists = names.map((_, k) => then.filter(isIn(k))), numbers = names.map((_, k) => answer.values[d * names.length + k]!);
      lists.forEach((list, k) => check(numbers[k]!, list));
      const gone = lists.filter((list, k) => Number.isNaN(numbers[k]) && list.some(has)).flat();
      if (form && gone.length && numbers.some(n => !Number.isNaN(n))) assert.ok(behind(gone) >= below, `${JSON.stringify(q)} has a total that gives away ${behind(gone)}`);
      answer.grid?.columns.forEach((column, a) => lists.forEach((list, k) => check(answer.grid!.values[k * answer.grid!.columns.length + a]!, list.filter(row => "name" in column && row.kind === column.name))));
    }
  }
  assert.ok(shown > 1500 && hidden > 1500, `${shown} and ${hidden}`);
});
