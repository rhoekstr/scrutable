# How to get your data ready for charts

Every chart on a dashboard comes from one table, so they can filter each other and always agree.

**Four things change a number, or leave one out, without an error,** so check these first:

1. **A percent or an average goes in as two totals,** in `rates`. A column of averages would be added up.
2. **A missing number is `null`.** In JavaScript, `Number("")` is 0.
3. **`overTime` says what several dates come to:** `"sum"` for what happens, such as sales, and `"last"` for what you count at a moment, such as employees.
4. **For "per 1,000 people",** send the people in thousands.

## The table

**Send only data you're willing to show.** Anyone who can open the page can get all of it.

```js
const calls = table({
  source: "Call center", asOf: "2026-12-31", date: "month",
  columns: {
    month: { type: "date", label: "Month" },
    region: { type: "category", label: "Region" },
    calls: { type: "number", label: "Calls", format: ",.0f", overTime: "sum" },
    answered: { type: "number", label: "Calls answered", format: ",.0f", overTime: "sum" },
  },
  rates: { share: { label: "Share answered", format: ".1%", divide: ["answered", "calls"] } },
}, [
  { month: "2026-12", region: "North", calls: 4120, answered: 3790 },
  { month: "2026-12", region: "South", calls: 3650, answered: 3010 },
]);
```

A chart can then show `calls`, `answered` or `share`, split by `region`.

| Setting | What it is |
| --- | --- |
| `source` | Where the data comes from. Shown under the charts |
| `asOf` | The date the data describes, such as `2026-10-31`. Shown under the charts |
| `date` | The name of the date that charts go over. [Others](#several-dates) work like categories. [Leave it out](#data-without-dates) when the data has no dates |
| `columns` | What each column is, with a `label` people will read |
| `rates` | One total divided by another: `{ averagePay: { label: "Average pay", format: "$,.0f", divide: ["pay", "employees"] } }`. Use the name as a view's `value`. With `once: ["item", "phase"]`, the bottom number counts each item once in each phase, however many rows it has |
| `hide` | [Hides numbers that come from too few](#hide-small-counts): `{ below: 5, count: "employees" }` |

**The data is an object for each row, or a list for each column.** Rows can have more in them than the columns you describe. Here, `spec` is the first part, with the columns:

```js
table(spec, [{ month: "2026-12", region: "North", sales: 47900 }, { month: "2026-12", region: "South", sales: null }])
table(spec, { month: ["2026-12", "2026-12"], region: ["North", "South"], sales: [47900, null] })
```

With lists, every column needs the same number of rows.

**From a CSV file,** [`readRows()`](builder.md#read-a-csv-file-in-code) makes the rows from the same `columns`, and [`describeData()`](#see-whats-in-a-file) works out what the columns are. To do it without code, try [the dashboard builder](builder.md), an early beta.

**A whole dashboard can be JSON.** In place of what `table()` makes, a dashboard's `table` can have the same settings with `data` beside them: `{ source, asOf, date, columns, rates, data }`. `table()` saves work when two dashboards share one table. JSON can't hold the shapes of a map, so add `places` in code.

| Column type | Values |
| --- | --- |
| `date` | Text without a time: `2026-10` or `2026-10-31`, the same kind throughout. Every row needs the table's `date`, and [another date](#several-dates) can be blank. For years, send `2026-12`, with `each: "year"` on the dashboard |
| `category` | Text, one for each row. It can't be empty, so send something like "Not stated". Send an ID as text too, such as `"01001"` |
| `groups` | A list of names for each row, such as `["Safety", "Training"]`. This is how overlapping categories work: each row is one intersection. Bars have one for each combination, such as "Safety only" and "Safety + Training", and not one for each group |
| `yesno` | `true`, `false`, or `null` for not known, such as whether an inspection passed. `yes` and `no` are the words for them, such as "Pass" and "Fail". `overTime` is `"last"` unless you say `"sum"`. [Pills](charts.md#pill-pass-or-fail-yes-or-no) show them |
| `text` | Words to show with a number, such as why a month looks odd. `null` or empty text means there are none. Nothing can be split or filtered by it. [Descriptions](titles-and-words.md#add-tooltips-and-descriptions) use it |
| `number` | Numbers, with `null` for missing. Needs `format`, and `overTime` when the table has dates |

**`overTime`** says what several dates come to. `"sum"` adds them all up, such as hires. `"last"` uses the latest date, such as employees, so a name with no row on that date isn't in bars. `"running"` adds up everything until the latest date showing, whatever the first one is. It's for a table of changes, with 1 for each thing that arrived and -1 for each that left, so it says how many are there.

**`across`** says how the rows on one date combine. It's `"sum"` when it's left out, which adds them up. A percent without it is refused, because percents don't add up, but **an average that isn't a percent can't be caught.** Send either one as two totals, in `rates`. **`across: "none"`** is for numbers that mean nothing added up, such as ages. Their `overTime` is `"last"`, or `"all"` to count every row. Only a distribution or a density chart can show them, or a curve with one row for each point. A map can also use two of them, a latitude and a longitude, to say where its dots go.

## Several dates

A case can have a day it opened and a day it closed. Charts go over one of them, which is the table's `date`. Any other date column says how long each name is, in `each`, and then it works like a category:

```js
table({
  source: "Case system", asOf: "2026-12-31", date: "opened",
  columns: {
    opened: { type: "date", label: "Opened" },
    closed: { type: "date", label: "Closed", each: "quarter" },
    cases: { type: "number", label: "Cases", format: ",.0f", overTime: "sum" },
  },
}, [{ opened: "2026-08-03", closed: "2026-10-12", cases: 1 }, { opened: "2026-12-01", closed: null, cases: 1 }])
```

- **`by: "closed"` gives a bar for each quarter,** in order of time, such as "Q4 2026". A heat table can go `across` it, and `filters: ["closed"]` gives it a menu.
- **`each` is `"day"`, `"week"`, `"month"`, `"quarter"` or `"year"`.** Each date column can have its own.
- **A blank is fine here.** It's "No date", which comes last. Only the table's `date` needs one in every row.

## Data without dates

When nothing in the data is a date, leave out `date`, the date column and every `overTime`:

```js
table({
  source: "Program records", asOf: "2026-12-31",
  columns: {
    program: { type: "category", label: "Program" },
    people: { type: "number", label: "People now working", format: ",.0f" },
  },
}, [{ program: "Coaching", people: 523 }, { program: "Work trials", people: 277 }])
```

- **Charts then say no dates.** `asOf` is still needed, and only the source line has it.
- **There's no Dates menu and no play button.**
- **What goes from date to date is refused, with a reason:** `trend`, `lines`, `dual`, `earlier`, `projection`, `each`, and a heat table without `across`. So are `{dates}` in a title or a sentence, and `board.dates()`. A Before/After chart needs `compare`.

[chart-without-dates.ts](../examples/chart-without-dates.ts) is a complete one.

## Large tables and missing numbers

**For a large table,** send a column as `{ codes, names }`, where each code points into the list of names, and send numbers as a `Float64Array`. In a `Float64Array`, write a missing number as `NaN`. JavaScript turns `null` into 0 there, and Scrutable can't tell that it was missing.

**For a number such as "per 1,000 people",** send the people in thousands, because a rate only divides.

**Missing is never zero.** It shows as "No data", and a line breaks there. Send a missing number as `null`, and don't leave its row out, because a total can't tell that a row was left out. In JavaScript, `Number("")` is 0, so look for empty cells first when you read a file. [`readRows()`](builder.md#read-a-csv-file-in-code) does that for a CSV or JSON file.

**When only some of the numbers behind a value are missing,** the chart and the table say so. A line goes through what the others add up to, and the table marks that date "(some missing)". 

**A percent or an average leaves out a row when either of its two numbers is missing.** Otherwise, a room's seats would count against nobody. Under the chart, it says how many rows that is in all of the data, such as "This leaves out 7 of the 600 rows in the data, because a number is missing." Each column's own total still has every number. There are two exceptions, where every number counts: when no row has both, and when the two have a different `overTime`, such as a year's visits and the people at its end.

**A chart with nothing to show says why:** the filters match nothing, the numbers are missing or hidden, everything counts as zero, or it would divide by zero. A rate of zero out of zero says "No data", such as an average time when nothing has finished yet.

## See what's in a file

`describeData()` reads a CSV or JSON file and says what each column seems to be, so you don't have to write `columns` from nothing. It works without a browser too:

```js
import { table } from "@awrylabs/scrutable";
import { describeData, readRows } from "@awrylabs/scrutable/read";

const text = await (await fetch("cases.csv")).text(), { date, each, columns, dayFirst, found, levels } = describeData(text);
console.log(found, levels); // This has real values in it. Leave them out with { examples: 0 }.

const cases = table({ source: "Case system", asOf: "2026-12-31", date, columns }, readRows(text, columns, { dayFirst }));
```

- **`found`** has how many different values each column has, how many cells are missing or can't be read, a few examples, the first and last date, and a note about anything odd.
- **`each`** goes in the dashboard, beside its `title`. It's there when the file has years or quarters, or too many days to compare.
- **`levels`** has columns inside others, such as `["region", "state", "county"]`, when each name in one is always with the same name in the one before. Use them for a [Map Stack](maps.md#maps-one-layer-or-a-stack-of-them) or an [Expanding Card](charts.md#a-row-for-each-name).
- **`same`** has pairs that always go together, such as a state and its code. Charts need only one.

**Check `overTime` and `across` yourself.** It guesses them from the column's name, and a wrong one changes the numbers without an error.

## Hide small counts

This is often called small-number suppression. **It's for presentation, and it doesn't protect the data.** The numbers are still in the page, and comparing charts, a state's bar with its counties, the layers of a map, an average with the totals it's made of, dates or filters can show what some of them are. If the data has to be protected, do that before you send it.

**What a chart shows is the choice of whoever provides the data.** A bar with a count of 1 may be a person, and Scrutable can't know that. So the table asks:

- `hide: { below: 5, count: "employees" }` hides every number that comes from fewer than 5 employees, including 0. Rows where the number is missing don't count. That covers averages, targets and plans too, and it follows the filters. `below` is 2 or more. `count` is a number column. Without it, each row you send counts as one, so set it if your rows are already totals.
- **Counts add up over dates too.** On a number that adds up every date, one person with a row for each month counts as 12 in a year. To count people, use a column with `overTime: "last"`.
- **The hidden numbers on a date have to reach the floor together.** If they don't, the next smallest is hidden too, and so on. Otherwise, anyone could subtract the others from the total. The names someone has chosen are treated the same way. A survey, a Sankey chart, a heat table with `across` and a categorical map don't do that for every pair of names.
- Charts split by the same column hide the same names on the same date, except while the play button shows one date. A heat table, a categorical map or a pill can hide more than the others do. When another view adds up the dates a trend shows, even as a target or a comparison, a name with a hidden date usually has a second one hidden. "Others" is hidden when it would give away the names in it.
- A projection is hidden when the latest real number is.
- Hidden names come after the rest, in alphabetical order, so their order doesn't say which is larger. "Others" is still last.
- A name with no rows says "No data", because nothing was counted.
- Hidden numbers read "Hidden" in the chart, the table and the files. A line on the chart and Info say what the rule is.

## Formats

| Code | Reads as |
| --- | --- |
| `,.0f` | 1,234 |
| `$,.1f millions` | $4.2M, or "4.2 million dollars" in sentences. Also `thousands` and `billions` |
| `+,.0f` | +1,234, for a number that says how much something changed. A `+` can go before any of these |
| `.1%` | 12.4%, from 0.124 |

Something too small to show reads "less than $0.1M", not "$0.0M".
