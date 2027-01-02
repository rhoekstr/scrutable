// Reading a file, and working out what each column is.
import { test } from "node:test";
import assert from "node:assert/strict";
import { table } from "../src/data/table.ts";
import { Answers } from "../src/data/answer.ts";
import { describeData } from "../src/builder/describe.ts";
import { cleaned, guess, labelFor, rawRows, readRows } from "../src/builder/read.ts";

test("cells in quotes can have commas, quotes and new lines, and a file can use tabs or semicolons", () => {
  assert.deepEqual(rawRows('\ufeffname,note\r\n"Parks, East","She said ""yes""\nand left"\r\nWater,\r\n\r\n'), [{ name: "Parks, East", note: 'She said "yes"\nand left' }, { name: "Water", note: "" }]);
  assert.deepEqual(rawRows("name\tvisits\nParks\t1,200"), [{ name: "Parks", visits: "1,200" }]);
  assert.deepEqual(rawRows("name;visits\nParks;1,5"), [{ name: "Parks", visits: "1,5" }]);
  assert.deepEqual(rawRows("a,b,c\n1,2\n1,2,3"), [{ a: "1", b: "2", c: "" }, { a: "1", b: "2", c: "3" }], "a short row is missing its last cells");
  assert.deepEqual(rawRows("Visits by branch,,\n,,\nbranch,visits,cost\nMain,2,3"), [{ branch: "Main", visits: "2", cost: "3" }], "a title over the table is skipped");
  assert.deepEqual(rawRows("only\n1\n2"), [{ only: "1" }, { only: "2" }]);
});
test("names of columns are never empty, twice the same, or one that JavaScript keeps", () => {
  const [row] = rawRows("a,a,,__proto__\n1,2,3,4");
  assert.deepEqual(Object.entries(row!), [["a", "1"], ["a 2", "2"], ["Column 3", "3"], ["Column 4", "4"]]);
  assert.equal(Object.getPrototypeOf(row), Object.prototype);
  assert.deepEqual(Object.keys(rawRows('[{"__proto__": 1, "b": 2}]')[0]!), ["Column 1", "b"]);
});
test("JSON can be a list of rows, or have one inside it", () => {
  assert.deepEqual(rawRows('[{"a":1},{"b":2}]'), [{ a: 1, b: null }, { a: null, b: 2 }]);
  assert.deepEqual(rawRows('{"from":"HR","rows":[{"a":1}]}'), [{ a: 1 }]);
  for (const bad of ["[1,2]", "{}", "[]", "[[1]]"]) assert.throws(() => rawRows(bad), /a list with an object for each row/);
  assert.throws(() => rawRows("[{"), /isn't JSON/); assert.throws(() => rawRows("a,b"), /There are no rows here/); assert.throws(() => rawRows(""), /There are no rows here/);
});

const columnsOf = (text: string) => guess(rawRows(text));
const typeOf = (values: string[], name = "x") => columnsOf(`${name}\tother\n${values.map(v => `${v}\tz`).join("\n")}`).columns[name];
test("it works out what each column is", () => {
  const { columns, date, notes } = columnsOf(`order_date,Department,Pay,Share,Employees,Open now,Skills,FIPS,lat,lon,avgAge
1/31/2026,Parks,"$1,200.50",12.5%,10,yes,Safety; First aid,01001,35.7,-78.6,40
2/28/2026,Water,"($300.00)",7%,12,no,First aid,01003,32.7,-96.8,38
3/31/2026,,$5,n/a,9,,Safety,37183,40,-83,`);
  assert.equal(date, "order_date");
  assert.deepEqual(columns, {
    order_date: { type: "date", label: "Order date" }, Department: { type: "category", label: "Department" },
    Pay: { type: "number", label: "Pay", format: "$,.2f", across: "sum", overTime: "sum" }, Share: { type: "number", label: "Share", format: ".1%", across: "none", overTime: "all" },
    Employees: { type: "number", label: "Employees", format: ",.0f", across: "sum", overTime: "last" }, "Open now": { type: "yesno", label: "Open now" },
    Skills: { type: "groups", label: "Skills" }, FIPS: { type: "category", label: "FIPS" },
    lat: { type: "number", label: "Lat", format: ",.4f", across: "none", overTime: "all" }, lon: { type: "number", label: "Lon", format: ",.4f", across: "none", overTime: "all" },
    avgAge: { type: "number", label: "Avg age", format: ",.0f", across: "none", overTime: "all" },
  });
  assert.deepEqual(notes, { Department: '1 empty cell is "Not given".' });
});
test("codes, years and words stay what they are", () => {
  assert.equal(typeOf(["27601", "28779"], "Zip code")?.type, "category"); assert.equal(typeOf(["2024", "2025"], "Year")?.type, "date"); assert.equal(typeOf(["2024", "2025"], "Visits")?.type, "number");
  assert.deepEqual(typeOf(["Pass", "Fail", "pass"], "Result"), { type: "yesno", label: "Result", yes: "Pass", no: "Fail" });
  assert.equal(typeOf(["0", "1"], "is_late")?.type, "yesno"); assert.equal(typeOf(["0", "1"], "children")?.type, "number");
  assert.equal(typeOf(["x".repeat(90), "y".repeat(80)])?.type, "text"); assert.equal(typeOf(["a; b", "b"])?.type, "category", "two names aren't enough to say it's a list");
  const few = columnsOf(`visits\tb\n${"5\tz\n".repeat(19)}*\tz`); assert.equal(few.columns.visits!.type, "number"); assert.match(few.notes.visits!, /1 cell isn't a number, so it's missing/);
  const two = columnsOf("posted,Month\n2026-01-02,2026-01\n,2026-02"); assert.equal(two.date, "Month"); assert.deepEqual(two.columns.posted, { type: "date", label: "Posted", each: "day" });
  assert.match(columnsOf("a,b\n1,\n2,").notes.b!, /empty/);
});

const dates = (values: string[], dayFirst?: string[]) => cleaned(values.map(d => ({ d })), { d: { type: "date", label: "D" } }, dayFirst && { dayFirst }).map(row => row.d);
test("dates people write become dates a table takes", () => {
  assert.deepEqual(dates(["1/5/2026", "12/31/26", "2026-02-03T10:00:00Z", "2026/4/9", "Jan 7, 2026", "7 January 2026", "Sept 9, 2026", "1/5/2026 8:30"]), ["2026-01-05", "2026-12-31", "2026-02-03", "2026-04-09", "2026-01-07", "2026-01-07", "2026-09-09", "2026-01-05"]);
  assert.deepEqual(dates(["31/1/2026", "5/2/2026"]), ["2026-01-31", "2026-02-05"], "a 31 can't be a month");
  assert.deepEqual(dates(["3/4/2026"], ["d"]), ["2026-04-03"]);
  assert.deepEqual(dates(["Jan 2026", "Feb-26", "3/2026", "2026 Q2", "Q3 2026", "2026"]), ["2026-01", "2026-02", "2026-03", "2026-06", "2026-09", "2026-12"]);
  assert.deepEqual(dates(["2026-01-05", "2026-02"]), ["2026-01", "2026-02"], "one column is all days or all months");
  assert.deepEqual(dates(["2/30/2026", "soon", "", "1/1/2026"]), ["2026-01-01"], "a row without a date is left out");
});
test("the rows go right into table(), with only the columns it describes", () => {
  const text = "month,team,visits,late\nJan 2026,A,\"1,200\",yes\nJan 2026,,-,no\nFeb 2026,B,7,", { columns, date } = columnsOf(text);
  const rows = readRows(text, { month: columns.month!, team: columns.team!, visits: columns.visits!, late: columns.late!, rows: { type: "number", label: "Rows", format: ",.0f", overTime: "sum" } }, { count: "rows" });
  assert.deepEqual(rows, [{ month: "2026-01", team: "A", visits: 1200, late: true, rows: 1 }, { month: "2026-01", team: "Not given", visits: null, late: false, rows: 1 }, { month: "2026-02", team: "B", visits: 7, late: null, rows: 1 }]);
  assert.equal(table({ source: "Test", asOf: "2026-02-28", date, columns }, rows).rows, 3);
  assert.throws(() => readRows(text, { town: { type: "category", label: "Town" } }), /no column called "town". It has: month, team, visits, late/);
});
test("a large file is quick, and a strange one never hangs", () => {
  const line = '2026-01-05,"Parks, East",1200.5\n';
  assert.equal(rawRows(`a,b,c\n${line.repeat(100_000)}`).length, 100_000);
  // Each of these took seconds, and far longer when it was twice as long.
  assert.equal(columnsOf(`a,b\n${"1".repeat(200_000)}x,1`).columns.b!.type, "number"); assert.equal(columnsOf(`a,b\nx${" ".repeat(200_000)}y,1`).columns.b!.type, "number");
  assert.throws(() => rawRows(`${"a,".repeat(4000)}a\n1,2`), /There are 4,001 columns here, and there can be up to 500/);
  assert.equal(rawRows(`a,b\n"${"x".repeat(1_000_000)}`).length, 1); assert.equal(rawRows(`a,b\n${'"'.repeat(200_001)}`).length, 1);
});

const numbers = (...values: unknown[]) => cleaned(values.map(n => ({ n })), { n: { type: "number", label: "N", format: ",.0f", overTime: "sum" } }).map(row => row.n);
test("a comma is only for thousands, so a number is never ten times too large", () => {
  assert.deepEqual(numbers("1,200", "$1,234,567.50", "12,34,567", "(1,200)", "1.5", "1,200%"), [1200, 1234567.5, 1234567, -1200, 1.5, 12]);
  assert.deepEqual(numbers("1,5", "€1,50", "1.234,50", "-1.234.567,8", "12,5%", "1,234", "1.234", "7"), [1.5, 1.5, 1234.5, -1234567.8, 0.125, 1.234, 1234, 7], "a column can have commas for its decimals");
  assert.deepEqual(numbers("1,200", "3,400", "1,20", "1,,200", ",5"), [1200, 3400, null, null, null], "a comma in the wrong place could be either, so it's missing");
  assert.deepEqual(numbers("$-500", "-$30", "- 5", "\u2212$1,200"), [-500, -30, -5, -1200]);
  const price = columnsOf("Region;Price\nEast;12,50\nWest;1.234,56\nNorth;3,5").columns.Price!; assert.equal(price.type === "number" && price.format, ",.2f");
});
test("a mistake in code says what to do, and isn't ignored", () => {
  const text = "day,team\n3/4/2026,A", columns = { day: { type: "date", label: "Day" }, team: { type: "category", label: "Team" } } as const, read = (spec: unknown, from = text) => readRows(from, columns, spec as never);
  assert.equal(read({ dayFirst: ["day"] })[0]!.day, "2026-04-03");
  for (const dayFirst of [["Day"], ["team"], true, "day"]) assert.throws(() => read({ dayFirst }), /dayFirst is a list of date columns, such as \["day"\]. The dates here are: day\./);
  assert.throws(() => read({ dayfirst: ["day"] }), /"dayfirst", which isn't a setting. Did you mean "dayFirst"/);
  assert.throws(() => read({}, "day,team\n,A\nsoon,A"), /No row has a date that can be read in "day"\. It has "soon"\./);
});
test("odd names and cells are still words", () => {
  assert.equal(labelFor("_"), "_"); assert.equal(columnsOf("_,b\nA,1").columns._!.label, "_");
  assert.match(columnsOf('[{"a":{"toString":1},"b":1}]').notes.a!, /lists of its own/);
  assert.equal(cleaned([{ a: { toString: 1 } }], { a: { type: "category", label: "A" } })[0]!.a, '{"toString":1}');
});
test("numbers and names aren't dates, and a count isn't a code", () => {
  assert.equal(typeOf(["1500.5", "1620.3", "1711.8"], "Weight")?.type, "number"); assert.equal(typeOf(["Marker 01", "Marker 02", "Marketing 10"], "Site")?.type, "category");
  assert.deepEqual(dates(["2026.1.31", "Sept 2026", "Marc 2026"]), ["2026-01", "2026-09", "2026-03"]);
  assert.equal(typeOf(["12", "40"], "Number of employees")?.type, "number"); assert.equal(typeOf(["3", "4"], "No shows")?.type, "number"); assert.equal(typeOf(["12", "40"], "Case number")?.type, "category");
});
test("a file with a blank first name keeps its first row", () => {
  assert.deepEqual(rawRows(",Total\nEast,5\nWest,7"), [{ "Column 1": "East", Total: "5" }, { "Column 1": "West", Total: "7" }]);
});
test("a day that comes first is remembered, and a date that most rows don't have isn't the date", () => {
  assert.deepEqual(columnsOf("d,n\n03/04/2026,1\n25/04/2026,2").dayFirst, ["d"]); assert.equal(columnsOf("d,n\n03/04/2026,1").dayFirst, undefined);
  assert.equal(columnsOf("Visit date,Follow-up date,n\n25/12/2026,2027-01-02,1\n26/12/2026,,2\n27/12/2026,2027-01-04,3").date, "Visit date");
  const open = rawRows("Case,Closed\nA,\nB,\nC,\nD,2026-10-01\nE,2026-10-03"), closed = guess(open); assert.equal(closed.date, undefined); assert.equal(cleaned(open, closed.columns).length, 5);
});
test("a date column can keep the time of day, as it's written", () => {
  const columns = { at: { type: "date", label: "At" } } as const, read = (cell: string) => readRows(`at,x\n"${cell}",1`, columns, { times: ["at"] })[0]!.at;
  for (const [cell, made] of [["2026-03-14T09:30", "2026-03-14T09:30"], ["2026-03-14 9:30:05", "2026-03-14T09:30:05"], ["2026-03-31T23:30:00-05:00", "2026-03-31T23:30:00"], ["2026-03-14 09:30:00+00", "2026-03-14T09:30:00"], ["3/14/2026 12:05 AM", "2026-03-14T00:05"], ["3/14/2026, 2:05 p.m.", "2026-03-14T14:05"], ["3/14/2026", "2026-03-14"], ["2026-03-14 25:10", "2026-03-14"], ["2026-03", "2026-03-01"]]) assert.equal(read(cell!), made, cell);
  assert.equal(readRows("at,x\n2026-03-14T09:30,1", columns)[0]!.at, "2026-03-14"); assert.throws(() => readRows("at,x\n2026-03-14,1", columns, { times: ["x"] }), /times is a list of date columns/);
  // One long cell used to take seconds, and more for each space.
  assert.equal(read(`2026-07-01 1:00${" ".repeat(1e6)}x`), "2026-07-01");
});

test("describeData() says what readRows() and table() will make of a file", () => {
  const text = "opened,closed,team,visits,state,code,county\n" + ["25/12/2026,,A,8,Ohio,OH,Athens", "13/11/2026,3/1/2027,N/A,N/A,Ohio,OH,Union", ",9/1/2027,B,-,Utah,UT,Cache", "2/12/2026,30/12/2026,A,9,Utah,UT,Weber"].join("\n"), about = describeData(text), { date, columns, dayFirst, found } = about;
  assert.equal(about.rows, 4); assert.equal(date, "opened"); assert.deepEqual(dayFirst, ["opened", "closed"]); assert.deepEqual(about.levels, [["state", "county"]]); assert.deepEqual(about.same, [["state", "code"]]);
  assert.deepEqual([found.team!.missing, found.team!.different, found.team!.examples, found.visits!.missing], [1, 2, ["A", "B"], 2], "N/A and - are missing too");
  assert.match(found.opened!.note!, /^1 row has no date, so it's left out\.$/); assert.deepEqual([found.closed!.first, found.closed!.last], ["2026-12-30", "2027-01-09"], "the row that's left out counts here");
  const rows = readRows(text, columns, { dayFirst: dayFirst! }); assert.equal(rows.length, 3);
  assert.equal(new Answers(table({ source: "Test", asOf: "2027-01-31", date: date!, columns }, rows), [{ value: "visits" }]).all()[0]!.values[0], 17);
  // A list of objects can go the same way.
  const list = [{ day: "12/25/2026", sales: "1,200" }, { day: "12/26/2026", sales: "n/a" }], listed = describeData(list); assert.equal(listed.found.sales!.missing, 1);
  assert.deepEqual(readRows(list, listed.columns), [{ day: "2026-12-25", sales: 1200 }, { day: "2026-12-26", sales: null }]);
});
test("describeData() can leave out the values, cuts long ones, and takes any name for a column", () => {
  const text = `team,constructor,note\nA,x1,${"Long ".repeat(3000)}\nA,x2,b\nB,x3,c\nB,x4,d`, { found, levels } = describeData(text);
  assert.deepEqual(levels, []); assert.equal(found.note!.examples[0]!.length, 81); assert.deepEqual(Object.values(describeData(text, { examples: 0 }).found).flatMap(({ examples }) => examples), []);
  assert.throws(() => describeData(text, { example: 0 } as object), /isn't a setting/);
  const long = "x".repeat(9000); assert.throws(() => table({ source: "Test", asOf: "2026-12", date: "m", columns: { m: { type: "date", label: "Month" } } }, [{ m: long }]), (error: Error) => error.message.length < 300);
});
test("a small file with many columns is refused before it fills the memory", () => {
  const head = Array.from({ length: 500 }, (_, i) => `c${i}`);
  assert.throws(() => rawRows(`${head}\n${"a\n".repeat(20_000)}`), /500 columns here, and most rows have only a few/); assert.equal(rawRows(`${head}\n${"a\n".repeat(50)}`).length, 50);
});
test("when one date can only have the day first, the others are read the same way, and a note says so", () => {
  const about = describeData("opened,closed,n\n03/04/2026,25/04/2026,1\n05/04/2026,28/04/2026,2"); assert.deepEqual(about.dayFirst, ["opened", "closed"]);
  assert.deepEqual([about.found.opened!.first, about.found.opened!.last], ["2026-04-03", "2026-04-05"]); assert.match(about.found.opened!.note!, /The day is read before the month, as in "Closed"\./);
  assert.deepEqual(describeData("opened,closed\n03/14/2026,25/04/2026").dayFirst, ["closed"], "one that can't be isn't");
});
test("years and quarters stay that long, and too many days start as months", () => {
  const years = describeData("year,built,n\n2024,2026-Q1,1\n2025,2026-Q3,2"); assert.equal(years.date, "year"); assert.equal(years.each, "year"); assert.equal((years.columns.built as { each?: string }).each, "quarter");
  const days = describeData(`day,n\n${Array.from({ length: 70 }, (_, i) => `${new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)},1`).join("\n")}`); assert.equal(days.each, "month"); assert.equal(describeData("day,n\n2026-01-01,1").each, undefined);
});
test("a second date can be blank in every row, but not full of something else", () => {
  const columns = { opened: { type: "date", label: "Opened" }, closed: { type: "date", label: "Closed", each: "month" } } as const;
  assert.equal(readRows("opened,closed\n2026-01-01,", columns).length, 1); assert.throws(() => readRows("opened,closed\n2026-01-01,East", columns), /No row has a date that can be read in "closed"\. It has "East"/);
});
test("columns that are mostly blank, or only go one way, don't say the same thing", () => {
  const few = describeData(`office,waiver\n${Array.from({ length: 40 }, (_, i) => `${i % 2 ? "North" : "South"},${i < 2 ? `W${i % 2}` : ""}`).join("\n")}`); assert.deepEqual([few.same, few.levels], [[], []]);
  assert.deepEqual(describeData("a,b\na1,b1\na1,b1\na2,b1\na2,b1\na3,b2\na3,b2\n,b3\n,b3").same, []);
});
