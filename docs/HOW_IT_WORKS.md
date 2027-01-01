# How it works

## Start here

This is a whole dashboard, in an app that uses npm:

```js
import { dashboard } from "@awrylabs/scrutable";

const board = await dashboard(document.querySelector("#charts"), {
  title: "Sales",
  filters: ["region"],
  table: {
    source: "Order system", asOf: "2026-12-31", date: "month",
    columns: {
      month: { type: "date", label: "Month" },
      region: { type: "category", label: "Region" },
      sales: { type: "number", label: "Sales", format: "$,.0f", overTime: "sum" },
      orders: { type: "number", label: "Orders", format: ",.0f", overTime: "sum" },
    },
    rates: { average: { label: "Average order", format: "$,.2f", divide: ["sales", "orders"] } },
    data: [
      { month: "2026-11", region: "North", sales: 41200, orders: 610 },
      { month: "2026-11", region: "South", sales: 28750, orders: 395 },
      { month: "2026-12", region: "North", sales: 47900, orders: 688 },
      { month: "2026-12", region: "South", sales: null, orders: null },
    ],
  },
  views: [
    { kind: "trend", title: "Sales over time", value: "sales", by: "region" },
    { kind: "bars", title: "Average order", value: "average", by: "region" },
  ],
});
```

- **The `examples` folder has a complete file for each common need,** and every kind of chart is in one. It comes with the package.
- **Most mistakes stop with a message that says what to write.** A few only change a number, and those are about percents, dates and missing numbers. See "The table".
- **To check the result,** compare a total with your own, and run `board.check()`.

## The path from table to charts

1. **`table(spec, data)`** checks the table and turns names into numbers. A problem stops it with a message that says how to fix it.
2. **Scrutable reads the views** and keeps only the columns they use. It sorts the rows by date and adds up the ones that match on everything that's left.
3. **Each view asks a question,** such as "employees, by department, for each date". A worker, which is a script that runs in the background, does the counting so the page doesn't freeze. Without one, the page counts.
4. **The charts are drawn** as real HTML and SVG.
5. **The 508 checker** measures the finished page, and fixes contrast and small controls.

A filter goes back to step 3. A mistake in the settings stops with a `SpecError`, and leaves the page as it was. Its message says what to write, with the closest name when one looks misspelled, such as `Did you mean "region"?`. So an app can send the message back to whoever wrote the settings, a person or an AI model.

## Add the charts you need

The main import has the charts most pages use. Each other kind is one more line, named after its `kind`:

```js
import { dashboard, table } from "@awrylabs/scrutable";
import "@awrylabs/scrutable/gauge";
import "@awrylabs/scrutable/map";
import { usStates } from "@awrylabs/scrutable/us-states";
```

If one is missing, the error gives you the line to add. A gauge inside a table of charts or an Expanding Card needs its own line too.

| Import | Adds | Zipped |
| --- | --- | --- |
| `@awrylabs/scrutable` | Trend, Multi-Line, Dual Axis, Horizontal Bar, Vertical Bar, Card, Pill, filters, tables, exports and the 508 check | 108 KB |
| `/gauge` | Gauge | 3 KB |
| `/level` | Level | 3 KB |
| `/stacked` | Stacked Bar | 3 KB |
| `/change` | Before/After | 5 KB |
| `/heat` | Heat Table | 5 KB |
| `/process` | Process Map, and `phasesFrom()` | 10 KB |
| `/overlap` | Overlap | 6 KB |
| `/sankey` | Sankey | 6 KB |
| `/table` | Chart Table | 7 KB |
| `/multiples` | Small Multiples | 7 KB |
| `/expand` | Expanding Card | 9 KB |
| `/survey` | Survey | 8 KB |
| `/distribution` | Distribution, with its box plot | 8 KB |
| `/density` | Density | 10 KB |
| `/curve` | Curve | 6 KB |
| `/map` | Every type of map, and map stacks, with `placesFrom()` and `readShapefile()` | 35 KB |
| `/setup` | Setup code in every chart's Menu | 4 KB |
| `/inter` | The Inter font | 51 KB |
| `/us-states` | The shapes of US states | 20 KB |
| `/us-congress` | Congressional districts | 46 KB |
| `/us-metro-areas` | Metro areas | 75 KB |
| `/us-counties` | Counties | 291 KB |
| `/all` | Every chart, the font and Setup code, without the shapes | 265 KB in all |

**What comes from where:** `dashboard`, `table`, `SpecError` and `PALETTES` are in `@awrylabs/scrutable`, `placesFrom` and `readShapefile` are in `/map`, and `phasesFrom` is in `/process`.

**Without a build step,** copy files from the package to your site, and load them from a module script:

- **One file with everything** is `scrutable.js`. Everything above comes from `"./scrutable.js"`, apart from the shapes of places, such as `"./us-states.js"`.
- **Or only the pieces you use.** With `index.js`, `map.js`, `us-counties.js` and the `shared` folder beside them, a page can draw a county map, and it downloads only what it uses. `examples/county-map-without-a-build-step.html` is a whole page.

Two charts can share some code, and an app loads that once, so together they add less than this. The order of the lines makes no difference. A dashboard can use what was loaded before it was made.

## The table

**Send only data you're willing to show.** Anyone who can open the page can get all of it.

| Setting | What it is |
| --- | --- |
| `source` | Where the data comes from. Shown under the charts |
| `asOf` | The date the data describes, such as `2026-10-31`. Shown under the charts |
| `date` | The name of the date column. There can be one. Leave it out when the data has no dates. See "Data without dates" |
| `columns` | What each column is, with a `label` people will read |
| `rates` | One total divided by another: `{ averagePay: { label: "Average pay", format: "$,.0f", divide: ["pay", "employees"] } }`. Use the name as a view's `value`. With `once: ["item", "phase"]`, the bottom number counts each item once in each phase, however many rows it has |
| `hide` | Hides numbers that come from too few: `{ below: 5, count: "employees" }`. See "Hide small counts" |

**The data is an object for each row, or a list for each column.** Rows can have more in them than the columns you describe:

```js
table(spec, [{ month: "2026-12", region: "North", sales: 47900 }, { month: "2026-12", region: "South", sales: null }])
table(spec, { month: ["2026-12", "2026-12"], region: ["North", "South"], sales: [47900, null] })
```

With lists, every column needs the same number of rows.

**A whole dashboard can be JSON.** In place of what `table()` makes, a dashboard's `table` can have the same settings with `data` beside them: `{ source, asOf, date, columns, rates, data }`. `table()` saves work when two dashboards share one table. JSON can't hold the shapes of a map, so add `places` in code.

| Column type | Values |
| --- | --- |
| `date` | Text without a time: `2026-10` or `2026-10-31`, the same kind throughout. If there's a date column, every row needs a date. For years, send `2026-12`, with `each: "year"` on the dashboard |
| `category` | Text, one for each row. It can't be empty, so send something like "Not stated". Send an ID as text too, such as `"01001"` |
| `groups` | A list of names for each row, such as `["Safety", "Training"]`. This is how overlapping categories work: each row is one intersection. Bars have one for each combination, such as "Safety only" and "Safety + Training", and not one for each group |
| `yesno` | `true`, `false`, or `null` for not known, such as whether an inspection passed. `yes` and `no` are the words for them, such as "Pass" and "Fail". `overTime` is `"last"` unless you say `"sum"`. See "Pills: pass or fail, yes or no" |
| `text` | Words to show with a number, such as why a month looks odd. `null` or empty text means there are none. Nothing can be split or filtered by it. See "Add tooltips and descriptions" |
| `number` | Numbers, with `null` for missing. Needs `format`, and `overTime` when the table has dates |

**`overTime`** says what several dates come to. `"sum"` adds them all up, such as hires. `"last"` uses the latest date, such as employees, so a name with no row on that date isn't in bars. `"running"` adds up everything until the latest date showing, whatever the first one is. It's for a table of changes, with 1 for each thing that arrived and -1 for each that left, so it says how many are there.

**`across`** says how the rows on one date combine. It's `"sum"` when it's left out, which adds them up. A percent without it is refused, because percents don't add up. Send its two halves, and divide them in `rates`. **An average that isn't a percent can't be caught,** so send those as two totals too. **`across: "none"`** is for numbers that mean nothing added up, such as ages. Their `overTime` is `"last"`, or `"all"` to count every row. Only a distribution or a density field can show them, or a curve with one row for each point. A map can also use two of them, a latitude and a longitude, to say where its dots go.

### Data without dates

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

`examples/chart-without-dates.ts` is a complete one.

### Large tables and missing numbers

**For a large table,** send a column as `{ codes, names }`, where each code points into the list of names, and send numbers as a `Float64Array`. In a `Float64Array`, write a missing number as `NaN`. JavaScript turns `null` into 0 there, and Scrutable can't tell that it was missing.

**For a number such as "per 1,000 people",** send the people in thousands, because a rate only divides.

**Missing is never zero.** It shows as "No data", and a line breaks there. When only some of the rows behind a point are missing, the line goes through what the others add up to, and the table marks that date "(some missing)". Send a missing number as `null`, and don't leave its row out. In JavaScript, `Number("")` is 0, so look for empty cells first when you read a CSV. `examples/csv-to-dashboard.ts` does that, and takes out the hidden characters that spreadsheets add. Scrutable can say that a line has no rows for a date, but a total can't tell that a row was left out. When some of the numbers behind a value are missing, the chart and the table say so. A rate with missing parts is only approximate, because its two halves may be missing different rows. **When you know only one half of a rate for a row, send `null` for both.** Otherwise the other half still counts, and the rate is wrong.

**A chart with nothing to show says why:** the filters match nothing, the numbers are missing or hidden, everything counts as zero, or it would divide by zero.

### Hide small counts

This is often called small-number suppression, and it has limits, which are below.

**What a chart shows is the choice of whoever provides the data.** A bar with a count of 1 may be a person, and Scrutable can't know that. It can hide small counts when the table asks:

- `hide: { below: 5, count: "employees" }` hides every number that comes from fewer than 5 employees, including 0. That covers averages, targets and plans too, and it follows the filters. `below` is 2 or more. `count` is a number column. Without it, each row you send counts as one, so set it if your rows are already totals.
- **Counts add up over dates too.** On a number that adds up every date, one person with a row for each month counts as 12 in a year. To count people, use a column with `overTime: "last"`.
- **The hidden numbers on a date have to reach the floor together.** If they don't, the next smallest is hidden too, and so on. Otherwise, anyone could subtract the others from the total and see them at a glance. The names someone has chosen are treated the same way, because the charts add up only those. A survey, a Sankey chart, a heat table with `across` and a categorical map don't do that for every pair of names.
- Charts split by the same column hide the same names on the same date, except while the play button shows one date. A heat table, a categorical map or a pill can hide more than the others do. When another view adds up the dates a trend shows, even as a target or a comparison, a name with a hidden date usually has a second one hidden. "Others" is hidden when it would give away the names in it.
- A projection is hidden when the latest real number is.
- Hidden names come after the rest, in alphabetical order, so their order doesn't say which is larger. "Others" is still last. While the play button shows one date, names keep the order they had for all of the dates.
- A name with no rows says "No data", because nothing was counted.
- Hidden numbers read "Hidden" in the chart, the table and the files. A line on the chart and Info say what the rule is.

**Hiding is for presentation, and it doesn't protect the data.** The numbers are still in the page, and comparing charts, the layers of a map, dates or filters can show what some of them are. If the data has to be protected, do that before you send it.

## Formats

| Code | Reads as |
| --- | --- |
| `,.0f` | 1,234 |
| `$,.1f millions` | $4.2M, or "4.2 million dollars" in sentences. Also `thousands` and `billions` |
| `+,.0f` | +1,234, for a number that says how much something changed. A `+` can go before any of these |
| `.1%` | 12.4%, from 0.124 |

Something too small to show reads "less than $0.1M", not "$0.0M".

## The dashboard

| Setting | What it is |
| --- | --- |
| `title`, `table`, `views` | Required. `table` is what `table()` made, or the same settings with `data` beside them. A title can follow the filters, and a heading can go among the charts. See "Dynamic titles: name what's chosen" |
| `filters` | Category or groups columns that get their own menu. Dates are there whenever the data has more than one |
| `each` | What each date is: `day`, `week`, `month`, `quarter` or `year`. The same as in the table unless you say otherwise. See "Date increment: days, weeks, months, quarters or years" |
| `find` | A search through every name that charts can be filtered to. It shows when there are more than 20, unless you say `true` or `false` |
| `look` | `palette`, the colors for lines, bars and pieces: see "Colors". `colors`, the color for each name. `accent`, one color such as `#185FA5`, in place of the palette's first. `font`, one already on the page. `mode`: `light`, `dark` or `auto`, which follows the system. `auto` unless you say otherwise. `contrast`, `motion` and `textures` are under "Settings for the reader" |
| `worker` | The address of `scrutable-worker.js`, which comes with Scrutable. It has to be on the page's own site. Without it, counting runs in the page, which is fine for small tables |
| `menu` | What every chart's Menu has, such as `{ downloads: false }` or `{ setup: true }`. See "Table, Info and Menu" |
| `level` | The heading level of the title, from 1 to 5. 2 unless you say otherwise. Chart titles are one level below it, or two after a heading among the charts. Charts in an Expanding Card are one more below that, and none go below 6 |

Each kind of chart has a short name, for people, and a word in code, for `kind`:

| Chart | `kind` | Needs | Shows |
| --- | --- | --- | --- |
| **Trend** | `trend` | `title`, `value`, and `by` for a line for each name | Up to 5 lines. With more names than that, the 4 largest and "Others" |
| **Multi-Line** | `lines` | `title`, and `values`, two to five numbers in the same unit. See "Show different numbers together" | A line for each number, on one scale |
| **Dual Axis** | `dual` | `title`, and `values`, two numbers | Two lines. The first has its scale on the left, and the second on the right |
| **Horizontal Bar, Vertical Bar** | `bars` | `title`, `value`, `by`. `upright: true` stands them up. Without a `width`, they take the whole row when their names need it. With one, they stay that wide. They lie down when there isn't enough room | A bar for each name. With more than 12 names, it starts with the 11 largest and "Others", and a button shows 50 more at a time. When "Others" would be the longest bar, a note has its number instead |
| **Stacked Bar** | `stacked` | `title`, `value`, and `by`, a category column. `upright: true` stands it up, and `order` lists the names. `value` can't be a rate. See "Stacked bars: show the parts of a whole" | One bar for the total, with a piece for each name and its percent. Up to 6 names. With more than that, the 5 largest and "Others" |
| **Before/After** | `change` | `title`, `value`, `by`, and `compare` to use another column or rate instead of the prior year. See "Dumbbell charts: show before and after" | Two dots for each name, with a line between them. Up to 12 names. With more than that, the 11 largest, and a note with the number for all of the others together |
| **Overlap** | `overlap` | `title`, `value`, and `by`, a groups column with 2 or 3 groups. `value` can't be a rate, because the pieces of a rate don't add up. `list: true` adds a list beside it, with every combination in words | A donut with a piece for each group alone and each overlap. Every number is just outside its piece, apart from the middle's. The pieces are buttons. Rows in no group aren't drawn, and a line under the donut says how many there are. If any number is below zero, there's no donut, only a line that says so, the table, and the list if you asked for one |
| **Distribution** | `distribution` | `title`, `value`, and `by` for a curve for each name. See "Show how numbers are spread out" | A smooth curve, highest where most of the numbers are, with a line at the middle. Up to 5 curves. With more names than that, the 4 largest and "Others" |
| **Process Map** | `process` | `title` and `by`, the phases. `value` sets the height of each box, and `wide` the width. Without them, it uses the columns from `phasesFrom()`. `order` lists the phases. `valueAs` and `wideAs` show how a running number changed. `to`, `moves` and `arrivals` say what moved, for a table that isn't from `phasesFrom()`. See "Process maps: how many are in each phase, and how long it takes" | A box for each phase, in order, with arrows between them. Up to 12 phases |
| **Curve** | `curve` | `title`, `value`, `along`, a number column to go across, and `by` for a line for each name | Lines along a number in place of dates. Up to 5 lines. More are refused |
| **Density** | `density` | `title`, `value`, `along`, a number to go across, and `by` for a color for each name | Shading that gets stronger where there are more rows, and dots for the ones farthest away. Up to 3 colors. With more names than that, the 2 largest and "Others" |
| **Sankey** | `sankey` | `title`, `value`, and `stages`, two to four category or groups columns in order. `value` can't be a rate. See "Follow a total from one column to the next" | A column of names for each stage, with bands between them. Up to 6 names in each. With more names than that, the 5 largest and "Others" |
| **Survey** | `survey` | `title`, `value`, `by`, the column with the questions, and `answers`. `sides` puts the bars on both sides of a line, and `questions` says which come first. `value` can't be a rate. See "Likert charts for survey answers" | A row for each question, with the share of people who gave each answer. The first 10 questions, and a button for more |
| **Heat Table,** or **Heat Timeline** with dates | `heat` | `title`, `value`, `by`, and `across` for a column for each name in a second category. Without `across`, there's a column for each date. See "Highlight tables: a heat map with its numbers" | A real table with shaded cells. The first 10 names, and a button for more. Up to 13 columns, or more dates if you ask for them |
| **Map, Map Stack, Flow Map** | `map` | `title`, `value`, `by`, a category column with places, and `places`, their shapes. `tiles` makes every place the same size, and also works without `places`, for names that aren't on a map. `across` colors each place by its largest category. `at` puts a dot at each location. `layers` makes a stack. `to` adds arrows, for what goes from place to place. See "Maps: one layer, or a stack of them" | Places as they look from above a globe, filled, as tiles, or with dots. In a stack, choosing a place goes in to smaller ones |
| **Card** | `number` | `title`, `value` | One number |
| **Gauge** | `gauge` | `title`, `value`. `scale: { from, to }` sets its ends | One number, as half a ring that fills up to it |
| **Level** | `level` | `title`, `value`, and `target`, `compare` or `earlier`. `reach` sets how far past the target its ends are | A builder's level. Its bubble shows how far one number is from where it should be |
| **Pill** | `pill` | `title`, and `value`, a yesno column. See "Pills: pass or fail, yes or no" | An icon and a word, such as "Pass", and how many when there are several answers |
| **Chart Table** | `table` | `title`, `by`, and `columns`, one to six small charts. See "Put small charts side by side" | A row for each name, with a small chart in each column |
| **Small Multiples** | `multiples` | `title`, `by`, and `chart`, the small chart to repeat | The same small chart once for each name |
| **Expanding Card** | `expand` | `title`, and `views`, the charts it opens to. `text`, `columns` for small charts in the row, and `opens`. See "Expanding cards: open a row to a set of charts" | A row as wide as the dashboard, with a button that opens its charts |

A chart refuses settings it can't show, and says which kinds can.

**Every view can also have a size,** apart from an Expanding Card:

| Setting | Choices |
| --- | --- |
| `width` | `"third"`, `"half"` or `"full"`, for how much of a row it takes. It's half without this, though upright bars can take the whole row. A dashboard with one view gives it the whole row. In a narrow space, thirds go two to a row and everything else gets a row of its own. On a phone, every chart does |
| `height` | `"short"`, `"medium"` or `"tall"`, about 0.7, 1 and 1.5 times the usual height. A chart still takes the room its names and the reader's text size need, so `"short"` changes little on a Sankey chart or on bars that lie across |

```js
{ kind: "trend", title: "Employees over time", value: "employees", width: "full", height: "tall" }
```

**Every card is laid out the same way.** The title is at the upper left, and the buttons are at the upper right. The chart fills the middle, or is centered in it, with any list of its colors on its right, or under it on a phone. A stacked bar that lies across has its list under it. Notes are at the lower left. In a `dual` chart, the two names go over their own scales instead.

**Upright bars** suit a few short names. When a number wouldn't fit over its bar, it's shortened. If that isn't enough, or a name doesn't fit, the bars lie down, and they stand up again when there's room. They're in order of size either way, except while the play button shows one date. There are no bars for each date yet, so use a `trend`, or a `heat` table for the numbers.

### Show different numbers together

A `trend` splits one number by a category. To see different numbers over the same dates, such as people and money, use one of these:

```js
{ kind: "lines", title: "Jobs funded and filled", values: ["funded", "employees"] }
{ kind: "dual", title: "Employees and pay over time", values: ["employees", "pay"] }
```

- **Choose `lines`** when the numbers are in the same unit, such as all dollars, and about the same size. Scrutable refuses to mix dollars, percents and plain numbers on one scale, but it can't tell people from hours, so check that yourself. A small number beside a very large one looks flat, so give it its own chart.
- **Choose `dual`** for two numbers that need different scales. It's also called a dual-axis chart, or a line chart with two y-axes. The first number's name is at the left and the second's is at the right, on the side its scale is on. A long name gets a line of its own. Each scale has an edge drawn like its line.
- **More than five numbers are refused.** The smallest names in a `trend` can be added up as "Others", because they're parts of one number. People and money can't be.
- **Where the lines of a `dual` chart cross means nothing.** It depends only on the two scales, so compare how each line moves. When both scales have zero, it's at the same height, so neither line looks steeper because its scale starts higher. When zero would flatten either line, neither scale has to have it. See "Zero baseline: choose whether a scale starts at zero".
- Each number has the same color in every `lines` and `dual` chart on the dashboard, unless that would make two lines in one chart look alike. Two numbers with the same label get the same color. Filters change these charts like any other, but there are no names in them to choose, so they can't filter the rest. They don't take targets, comparisons or projections.

### Pills: pass or fail, yes or no

A pill shows an answer that's true or false, such as whether something passed, is open or was approved. It has an icon and a word, so nothing depends on color. Other tools call it a status badge or a status indicator.

```js
columns: { inspected: { type: "yesno", label: "Yearly inspection", yes: "Pass", no: "Fail" } }

{ kind: "pill", title: "Buses that passed", value: "inspected" }
{ kind: "table", title: "Every route", by: "route", columns: [{ kind: "pill", value: "inspected" }, { kind: "trend", value: "riders" }] }
```

- **Send `true`, `false`, or `null` for not known.** Each row you send is one answer. Only the latest date counts, unless `overTime` is `"sum"`. Without `yes` and `no`, the words are "Yes" and "No".
- **"Pass" on its own means that every answer is a pass.** With several answers, it counts them, such as "Pass: 4 of 6".
- **"Not known" never counts as a pass or a fail.** It has a dashed edge, and the pill says how many there are, such as "Pass: 4 of 6, 2 not known".
- **When there are several answers, its table and CSV have all three counts.** Filters change them like any other number.
- **A yesno column is also a rate,** the share that are yes. So it works as the `value` of any chart that takes a rate, such as bars or a trend. Answers that aren't known are left out of the share, and the chart says that some are missing. Nothing can be split or filtered by a yesno column.
- With `hide`, a pill that comes from too few says "Hidden". That goes by how many answers there are, known or not, so it can still show that only 1 failed.

### Put small charts side by side

**Chart Table.** A Chart Table, or table with sparklines, has a row for each name and a small chart in each column, with its value beside it as text.

**Small multiples.** Small multiples draw the same small chart once for each name, so you can compare them side by side. They're also called trellis or faceted charts.

**In both, a small chart opens at full size** with a click or Enter.

A small chart has only its marks and one number: the latest for a trend, the middle for a distribution, the number now for `change`, the distance to the target for a level, and one share for a survey. Clicking it, or pressing Enter on it, opens the whole chart as large as the window, with its scale, key, tooltip, table, Info, Menu and 508 check. Closing that goes back to the small chart. A `number` or `pill` column is only words, so it doesn't open.

```js
{ kind: "table", title: "Every department at a glance", by: "department", columns: [
  { kind: "trend", value: "employees" },
  { kind: "bars", title: "Pay and budget", value: "pay", compare: "budget" },
  { kind: "gauge", value: "filled", target: { min: 0.9 } },
] }
{ kind: "multiples", title: "Jobs filled, in each area", by: "area", chart: { kind: "trend", value: "filled" } }
```

- **Choose `table`** to see several things about each name. **Choose `multiples`** to compare the shape of one chart across names. In both, every small chart also has its value as text.
- **Kinds that work small:** `trend`, `bars`, `change`, `gauge`, `level`, `distribution` and `survey`, and `number` and `pill` in a table or an Expanding Card. Each one takes its usual settings, such as `target`, `compare`, `zero` or `answers`, but not `by`, a size, `upright`, `questions`, a tooltip or a description. A `sentence` works on all but bars, `change`, distributions, surveys and pills. The others can't be read at that size, so they're refused.
- **A column's `title`** is its number's label unless you give it another. Two columns can't have the same title.
- **The charts in a column share a scale when all of them can be read on it.** Otherwise each has its own, and the column's heading says so. Without headings, such as on a phone, a note at the lower left does. Names that aren't showing yet count too. Bars with no target or comparison always share, because a bar alone on its own scale is always full. Surveys share too, unless you ask for separate scales. `scales: "shared"` or `scales: "separate"` on the view decides for every column, apart from distributions, which always share.
- **Every name gets a row,** and none are added up as "Others". The first 10 show, and a button shows 50 more at a time. The first column puts them in order.
- **A name is a button that filters every chart,** and this one too. A small chart is a button that opens it, apart from a `number` or a `pill`. Bars, `change` and surveys open with all of the names on this page of the table, so they can be compared. Every other kind opens with the one name.
- **On a phone,** in a narrow card, or when a long number would leave its chart too little room, each row becomes a short list with the name of each column beside its chart.
- **The table view and the CSV** have every column's numbers. A trend has its first and last. The whole chart's own table has all of its dates.

### Expanding cards: open a row to a set of charts

An Expanding Card keeps a page short. It's a row with a title and words, or with small charts and numbers, and a button at its right that opens a set of whole charts:

```js
import "@awrylabs/scrutable/expand";

{ kind: "expand", title: "Visits", text: "How many people came in, where and why.",
  columns: [{ kind: "number", value: "visits" }, { kind: "trend", title: "Each month", value: "visits" }],
  views: [
    { kind: "trend", title: "Visits over time", value: "visits", by: "clinic" },
    { kind: "bars", title: "Reasons for visits", value: "visits", by: "reason" },
  ] }
```

- **`views` are the charts it opens to,** with the same settings as anywhere else. One takes the whole width, and several go side by side.
- **`opens: "down"` is the usual way.** The charts open under the row and push the rest of the page down, and the arrow turns over. **`opens: "popup"`** opens them over the page, with the same two arrows as Full size. Close or Escape goes back.
- **`columns` are small charts in the row,** six at most: `trend`, `distribution`, `number`, `pill`, `gauge` and `level`. They take the same settings as in a Chart Table, such as `target`, and two that show the same number each need a `title`. Each is about everything the filters keep, and clicking one opens it as a whole chart, apart from a `number` or a `pill`. The other small charts compare several names, so they go in `views`. Without `columns`, the row has only words.
- **`text` and the title can follow the filters,** such as `"Visits to {clinic:clinics}"`.
- **Its charts follow every filter, open or closed,** and choosing a name in one filters the rest of the page. Their numbers are always up to date, and they're drawn only when the card opens.
- **Each card opens on its own,** so people can have several open at once.
- **The 508 check covers what's showing,** and says when a card is closed. Open the cards that open under their row before you run it. It closes a pop-up first, so check a pop-up's charts with Check 508 in each one's menu.
- **By keyboard,** the button works like any other, and a screen reader is told whether the card is open. A pop-up moves focus to Close, and back to the button afterward.
- **On a phone,** the small charts go under the words, and each chart it opens gets a row of its own.
- **The row has no Table, Info or Menu.** Each chart it opens has its own, and so does a small chart once it's clicked.
- **It prints as it looks,** so open a card under its row first to print its charts.
- **It's always as wide as the dashboard,** so it has no `width` or `height`. It can't hold another Expanding Card or a heading.

`examples/expanding-cards.ts` is a complete one.

### Stacked bars: show the parts of a whole

A stacked bar is one bar for the total, split by category, such as 80% full time and 20% part time. It answers what a pie chart would, in less room, and lengths are easier to compare than angles:

```js
import "@awrylabs/scrutable/stacked";

{ kind: "stacked", title: "Employees by hours", value: "employees", by: "hours" }
{ kind: "stacked", title: "Employees by age", value: "employees", by: "age", upright: true, order: ["Under 30", "30 to 49", "50 and over"] }
```

- **Every name and its percent are beside the bar,** always in the same place and never inside a piece: under a bar that lies across, and to the right of one that stands up. The tooltip and the table have the number behind each percent too.
- **Without `order`, the largest is first.** List the names when they have an order of their own, such as ages. Any that are left out go last. With `order`, the column can have 6 names at most.
- **Choosing a name or its piece filters the other charts.** This one keeps every piece and fades the others, so the percents are still of everything.
- **Percents are rounded,** so they may not add up to exactly 100. One that isn't zero never reads "0%".
- **Numbers that are missing or hidden aren't in the percents,** and a note says whose they are. If any number is below zero, there are no shares, and the table has the numbers.
- **Each row has to be in one category.** A groups column is refused, because its groups overlap. Use `overlap` or `bars` for those.
- **It can't have a target, a comparison, a description or a sentence of its own.**
- **Choose it** for one total. To compare the sizes of many names, use `bars`. For shares over time, use a `trend` of a rate.

`examples/stacked-bar-of-shares.ts` is a complete one.

### Dumbbell charts: show before and after

A Before/After chart, or dumbbell chart, shows two values for each name as dots, with a line between them, so the longest lines are the biggest changes. It's also called a dumbbell plot or a connected dot plot. The two values are the prior year and now, or two number columns or two rates, such as a plan and what happened:

```js
{ kind: "change", title: "Jobs filled, before and after", value: "filled", by: "department" }
```

- **Choose it** when what matters is how far each name moved. To compare how large the names are, use `bars`. For what happened in between, use a `trend`.
- **The hollow dot is before, and the solid one is now.** It compares with the same dates a year earlier. `compare` uses another column or rate instead, such as `value: "pay", compare: "budget"`. Then the chart says "Difference", "Above" and "Below", and nothing calls it a change. An amount needs another amount, and a rate needs another rate.
- **For a total that adds up every date, choose dates first.** Every date is showing when a dashboard loads, so there's nothing earlier, and the chart says so. See "Compare with a target, a plan or last year".
- **Both numbers always show,** beside the dots, or under them on a phone. The difference comes after them. For an amount over time, it's a percent, or the plain amount when there's no percent to give. For a rate, it's points for a percentage, and the plain amount for anything else, such as $518. For a plan, it's how far off the number is.
- **The scale is written under the dots, and it doesn't have to start at zero.** A bar has to start at zero, because people read its length. A dot is read by its place. So zero stays only while the changes are easy to see with it, and `zero` can decide instead. See "Zero baseline: choose whether a scale starts at zero".
- **Without colors of their own in another chart,** names that went up have one color, names that went down have another, and the rest are gray. The key says which. The dots and the arrows say it too.
- **Its summary names the largest rise and the largest fall,** by amount, with every name that ties for one. "Shown" is added when one that's hidden, missing or in "Others" could be larger. With `compare`, it names the ones farthest above and below.
- **Names are in order of their numbers now,** largest first, and not by how much they changed. With more than 12 names, one that changed a lot can be in "Others".
- **A name needs rows in the dates showing.** One that had them only in the earlier dates isn't there, the same as in bars. One with a missing number is there, with "No data" and only the dot it has.
- **By keyboard,** Tab goes from name to name. Each one's tooltip has every number, and Space or Enter filters by it.
- It can't have a target.

### Highlight tables: a heat map with its numbers

A Heat Table, or highlight table, is a real table with its cells shaded by value, like a heat map that keeps its numbers. Spreadsheets call the shading a color scale. The shades compare every cell in the table, and not only those in the same row or column:

```js
{ kind: "heat", title: "Employees in each department", value: "employees", by: "department", width: "full" },
{ kind: "heat", title: "Average pay, by department and area", value: "averagePay", by: "department", across: "area" }
```

- **Choose it** to look up numbers and see where the high ones are, over time or for two categories at once. For the shape of a few lines, use a `trend`.
- **Without `across`, each date is a column.** With more than 13 dates, they're joined into months, quarters or years, whichever is the shortest that makes 13 columns or fewer. Weeks show only when you ask for them. `each` chooses one: `"day"`, `"week"`, `"month"`, `"quarter"` or `"year"`. It can make up to 26 columns. With more than that, it uses the next one up. Years are never joined, so 30 years are 30 columns. Filtering to fewer dates can bring the shorter ones back.
- **A joined column adds up its dates,** or uses the last one for something counted at a moment, such as employees. When a month, a quarter or a year starts late or ends early, a line at the bottom says which dates it has. It doesn't notice one missing from the middle.
- **With `across`, names go in order by name.** `order: ["North", "South"]` picks which ones show, and puts them in that order. A line says how many aren't there. More than 13 is refused, because nobody could read them.
- **Rows are in order of their totals,** largest first. For something counted at a moment, that's the latest number. A name with no rows in the dates and filters showing isn't there. The first 10 show, and a button shows 50 more at a time.
- **There are 7 shades of one color,** the palette's first or your `accent`. They start near the smallest number, and not at zero, so the palest shade can still be a large number. The key has both ends.
- **With numbers on both sides of zero, there are two colors.** Each gets stronger away from zero, and zero has no shade.
- **A few numbers far from the rest don't stretch the shades.** The scale stops before them, they get the last shade, and the key says "or more" or "or less". When the numbers are too far apart for that, the scale is logarithmic. That's chosen once, from the first numbers it shows, so a filter never changes it. `scale` sets its ends or `log` yourself, as it does for a distribution.
- **The strongest shade stops where its number would get hard to read,** at a contrast of 4.5 to 1, or 7 to 1 in high contrast. The shades themselves can't all reach 3 to 1 against the page, which is why the numbers are never left out.
- **Names filter every chart, and this one too,** in the rows and across the top. Only the chosen rows or columns are left.
- **Give it a whole row when it has more than about 6 columns,** with `width: "full"`. When the columns don't fit, such as on a phone or in half a row, each name has its own block of cells, and each cell says what it is. The names that go across are then buttons under the blocks.
- **By keyboard,** Tab goes to each name, across the top and then down the side, and Space or Enter filters by it. A name at the side opens a tooltip with its whole row. There's no slider, because every number is already in the table.
- It can't have a target, a comparison, a projection, a description or a sentence of its own, and it can't be a small chart.

### Maps: one layer, or a stack of them

Every map is made of layers, and each layer is one of these types:

| Map type | A layer has | Shows |
| --- | --- | --- |
| **Filled Map** | `places` | Each place in its own shape, with a shade for its number, or with `across`, the color of its largest category |
| **Tile Map:** a Hex Map, a Circle Map or a Square Map | `places` and `tiles` | Each place as a hexagon, a circle or a square of the same size |
| **Point Map** | `dots: true` | A dot at each location, sized or shaded by its number |

Any of them can also be a **Flow Map**, with arrows for what goes from place to place.

**A map with one layer needs no list.** Its settings go right on the view, as in the examples under each type below. For a Point Map, that's `at` and `places`, and not `dots: true`. The one exception is a map that adds up locations without showing them: write `layers: [{ places: usStates }]` with `at`. **A map with more is a map stack.**

### Map stacks: go from states to counties to dots

A map stack starts with its first layer. Choose a state there, and it goes in and shows that state's counties. Choose a county, and there's a dot for each location in it. It's also called a drill-down map or a zoom map.

```js
import { usCounties } from "@awrylabs/scrutable/us-counties";
import { usStates } from "@awrylabs/scrutable/us-states";

{ kind: "map", title: "Volunteer hours", value: "hours", by: "garden", at: { latitude: "lat", longitude: "lon" },
  layers: [{ places: usStates }, { places: usCounties, tiles: "hexagons" }, { dots: true }] }
```

- **`layers` has one to five maps, the largest places first.** Any of them can be filled or tiles, and your own shapes work too. Dots go last, because there's nothing to go into after those.
- **Each layer has its own settings:** `places`, `tiles`, `across` and `scale`, or `shade` and `scale` for dots. `apart` and `regions` are for the first layer, which is the only one that shows every place at once.
- **The data can start from locations, or from the names of places:**
  - **With locations,** `by` has the name of each one, and `at` has the columns with its latitude and longitude. Scrutable works out which state and county each one is in from the shapes, and adds them up. Without a layer of dots, the map stops at the areas.
  - **With names,** `by` has the places of the last layer, such as counties, and there's no `at` and no dots. The state in a county's name says where it belongs, and with other places, it's whichever larger one most of the shape is in.
- **Choosing an area filters every chart,** the same as choosing a name anywhere else. So does going back up.
- **A column that says the same thing is the same filter.** If your data has a column of states, and it matches the map in every row, then its menu, its bars and the map all move together.
- **The names over the map are the way back,** such as "All states › Texas › Travis County". Choose one before the last to go back to it. It's only text when another filter is what leads past it.
- **Other filters move it too,** apart from dates. When one leaves locations in only one state, the map goes in to that state, and comes back out when the filter is gone.
- **A location outside every shape is still counted,** and a line under the map lists it, such as "Not in any state: Paris".
- **Areas are worked out once,** when the data loads. That takes less than a second for 20,000 locations, based on testing on our own system, and 20,000 is the most there can be. New data is worked out again, and another map with the same layers isn't.
- **An area with too much in it doesn't open:** more than 1,000 locations for dots, or 300 places for tiles. Choosing it still filters every chart.
- Each layer counts toward the 8 columns that a dashboard can split and filter by. One that matches a column in your data shares that column.
- **`levels: [usStates, usCounties]` is a short way to write** filled layers with dots after them.

### Filled maps: shade each place by its number

A filled map, or choropleth map, shades each place by its number, and a larger number gets a stronger shade. A map of the US by state comes with Scrutable, and your own shapes can come from GeoJSON. The shapes are in files of their own, so a page loads only the ones it uses:

```js
import { usStates } from "@awrylabs/scrutable/us-states";

{ kind: "map", title: "Trees planted in each state", value: "planted", by: "state", places: usStates, width: "full" }
```

| Import | Shapes | A name can be | Zipped |
| --- | --- | --- | --- |
| `/us-states` | `usStates`: 50 states, the District of Columbia and 5 territories | "North Carolina", "NC" or "37" | 20 KB |
| `/us-counties` | `usCounties`: 3,235 counties, and what each state has in their place | "Wake County, North Carolina", "Wake County, NC" or "37183" | 291 KB |
| `/us-metro-areas` | `usMetroAreas`: 935 metro and micro areas | "Asheville, NC" or "11700" | 75 KB |
| `/us-congress` | `usCongress`: 441 districts of the 119th Congress | "North Carolina, district 11", "NC-11" or "3711" | 46 KB |

All four are from the US Census Bureau, 2025, with simpler outlines. The numbers are the Census Bureau's own. All the counties at once load in under half a second, based on testing on our own system. **Older county codes need shapes from the same years.** Connecticut had 8 counties until 2022, and has 9 planning regions here. Codes such as 02261, 02270, 46113 and 51515 aren't here either. For those, use the Census Bureau's file for your data's year with `placesFrom()`, as under "Your own places". A district below 10 has two digits in its code, such as "NC-01", and a state with one district has "AK-AL".

- **Choose it** when where things are matters. To compare numbers, bars are easier to read, because a large place looks like more even when its number is small. A tile map gives every place the same size.
- **`by` is a category column with places.** The table above has the ways to write one. Capitals don't matter, and a Census number needs all of its digits, such as "01" for Alabama. Two ways to write the same place in one column are refused, because one place can't have two numbers. The table, the tooltip and the summary have the one you send, so "Wake County, NC" reads better than "37183".
- **A name that isn't on the map is never lost.** A line at the bottom has up to three of them with their numbers, and says how many more there are. All of them are in the table.
- **It's what you'd see from above a globe,** and not a flat map. The view is centered on the places in the data, with 10% to spare around them. So a map of three states shows those three, with their neighbors in outline. When the data covers most of the land, all of it shows.
- **Far places get a small map of their own:** Alaska, Hawaii and the territories. A line says they aren't to scale. `apart: ["Alaska"]` chooses which ones. With counties, metro areas or districts, that's everything in Alaska. And `apart: []` puts them all on one map. A map refuses places that are farther apart than one side of the globe.
- **`regions: true` pulls regions a little apart,** with a gap between them. The US comes with the four Census regions: Northeast, Midwest, South and West. Every region keeps its shape and stays on the same side of the others. They all have one scale, so sizes can still be compared, and the whole map gets a little smaller to make room. It works on maps with `across` and on maps of dots too. A screen reader hears each place's region with its name. The tooltip, the table and the CSV say it too, and Info lists the regions. The names of the regions aren't written on the map.
  - Name your own with the places in each: `regions: { Pacific: ["CA", "OR", "WA"], "New England": ["CT", "ME", "MA", "NH", "RI", "VT"] }`. Places in none of them stay together, as a part of their own. A place can be in only one.
  - Choose regions at the edges of the map, or ones side by side that fill it, as the Census regions do. Each region slides away from the middle of the map, so one with others all around it can cover part of a neighbor. Colorado and Utah on their own would cover part of Nevada.
- **A place with no number is empty,** and the key says "No data". A hidden one is gray, and the key says "Hidden".
- **Choosing a place zooms in to it,** with its neighbors around it. They're empty, and the key says "Filtered out". Choose one to add it, or choose the first again to go back. A tile map on its own stays whole, because a tile is as easy to read at any size.
- **Shades work as they do in a heat table:** 7 of them, with a second color below zero, and a key with both ends.
- **With patterns on, each shade has dots,** closer together for a stronger one. Below zero, they're rings. The key has them too.
- **Each place has its letters where they fit,** such as NC. A place without a code has its name, as your data writes it.
- **By keyboard,** the map is one stop for Tab. The arrow keys go to the place beside this one, Page Up and Page Down go through every name in order, and Home and End go to the first and the last. Typing the start of a name goes straight to it. Space or Enter filters by it, and its tooltip says its number.
- **A small place can be hard to press,** and Rhode Island can be a few pixels wide. It's easier with the arrow keys, at full size, as a tile, or from a menu, so add `by` to the dashboard's `filters`.
- It can't have a target, a comparison, a projection, a description or a sentence of its own, and it can't be a small chart.

**Your own places,** such as districts, come from GeoJSON:

```js
import { placesFrom } from "@awrylabs/scrutable/map";

const districts = placesFrom({ data: await (await fetch("districts.json")).json(), name: "DISTRICT", code: "CODE", source: "City of Example, 2026", what: "district" });
```

Then use `places: districts` in the view.

- `name` is the property with each one's name. `code` is one with a short code, such as "D1", for the label on the map. `also: ["..."]` lists any others that your data might use in place of the name.
- **A name wins over another place's code.** A code that two places share finds neither of them, and it's listed at the bottom as not on the map.
- `source` says who made the shapes, for Info, and `what` is what one of them is called.
- `apart` lists the ones that get small maps, or tiles at the lower left, unless a view says otherwise.
- `regions` has the names in each region, such as `regions: { North: ["1", "2"], South: ["3"] }`. A view with `regions: true` then pulls them apart.
- **Up to about 500 places and 100,000 points in all works well.** Filters stay fast with more, but loading, resizing, full size and the 508 checker slow down. More than a million points is refused, because it would freeze the page.
- **Each place needs one entry,** in a list of shapes (a FeatureCollection). Two entries with the same name are refused, so put a place with several parts in one entry, as a MultiPolygon.
- `groups` has the names of places that share one small map, such as `groups: { Islands: ["8", "9"] }` with `apart: ["Islands"]`.
- **It fills areas only,** so points and lines are skipped. It needs longitudes and latitudes, as GeoJSON always has. Simplify very detailed shapes first, because every point is drawn.
- Info always names the source of the shapes.

**A shapefile works too.** Most governments publish boundaries as one, in a zip. `readShapefile()` turns it into GeoJSON:

```js
import { placesFrom, readShapefile } from "@awrylabs/scrutable/map";

const zip = await (await fetch("wards.zip")).arrayBuffer();
const wards = placesFrom({ data: await readShapefile(zip), name: "WARD", source: "City of Example, 2026", what: "ward" });
```

The zip needs one shapefile, with its .shp and .dbf files, and its shapes have to be polygons in degrees (WGS 84 or NAD 83).

### Tile maps: give every place the same size

On an ordinary map, Texas is easy to see and Rhode Island isn't. A tile map draws every place as a hexagon, a circle or a square of the same size, about where the place is. It's also called a hex map, a hexbin map of states, or a tile grid map.

```js
import { usStates } from "@awrylabs/scrutable/us-states";

// Places on a map. Each tile is about where its place is.
{ kind: "map", title: "Share still alive", value: "share", by: "state", places: usStates, tiles: "hexagons" }

// Names that aren't on a map. Leave out places, and the tiles go in order by name.
{ kind: "map", title: "Visits to each branch", value: "visits", by: "branch", tiles: "circles" }
```

- **Choose it** when small places matter as much as large ones. The size of a tile says nothing about the size of its place, so when real borders or distances matter, leave out `tiles`.
- **`tiles` is `"hexagons"`, `"circles"` or `"squares"`.** A hexagon or a circle can have six others beside it, and a square has four. So more neighbors stay together with hexagons and circles.
- **`by` is a category column.** With `places`, its names are written as they are for any other map.
- **With `places`, each tile is about where its place is.** Scrutable works out where the tiles go from the shapes, so it works for your own places too. A rule does it, and no layout is made by hand. It makes every place the same size, lets them push each other aside, and then lines them up with neighbors together and in the right direction. A tile map shows about where places are, and not their borders. The same places always get the same tiles, whatever the numbers are.
- **When the data covers most of the map,** a place with no data gets an empty tile, apart from the far ones. Otherwise, only the places in the data have tiles.
- **Far places,** such as Alaska and Hawaii, go together at the lower left. `apart` chooses which ones, the same as on a map of shapes.
- **A tile has its place's code,** such as NC. A place without a code has its name, which wraps and is cut short with "…" when it still doesn't fit. So give your own places a `code`.
- **Without `places`, the names go in order,** for things that aren't on a map, such as teams. Long names wrap onto up to three lines, and are cut short when that isn't enough. Bars are better for comparing numbers, so use this for a quick look at many names.
- **The whole name is never lost.** It's in the tooltip and the table, and a screen reader hears it.
- **Everything else is the same as on a map of shapes:** the shades, `scale`, `across` for color by category, choosing a place, the keyboard, the tooltip and the table.
- **It can't have** `regions`, or dots in the same layer. In a map stack, dots can be the layer after it. Without `places`, it can't have `apart` either.
- **Up to 300 tiles,** and that counts the empty ones. Every county in one state fits, and the whole country's don't, so put them under the states in a map stack.

### Categorical maps: color each place by its largest category

A categorical map can color each state by the tree planted most there. Each place gets the color and pattern of the category with the largest number, and Esri calls this a predominance map. It's a filled map with `across`, a category column:

```js
{ kind: "map", title: "Tree planted most in each state", value: "planted", by: "state", across: "tree", places: usStates }
```

- **Choose it** to see where each category leads. **It hides by how much:** a category can lead with 30% or with 90%, and the map looks the same. So the tooltip and the table have its share, and the numbers for the others. The tooltip stops at the 6 largest, and the table has them all. To compare the numbers themselves, use a heat table with the same `across`.
- **A category has the same color here as in every other chart,** and the look's `colors` can choose it. Each one has a pattern too, so nothing depends on color. The patterns are quiet, and `textures: true` or high contrast makes them stronger.
- **Up to 5 categories get a color of their own,** the ones that lead in the most places. The rest share the look of "Others", because there are only 5 patterns to tell them apart by. It takes up to 13 categories, so join the smallest ones in the data if there are more.
- **The key filters.** Choose a category there, and the map shows only the places where it's the largest. The others say "Filtered out". Its share is still of everything in that place, so it doesn't become 100%. With the keyboard, Tab goes from the map to each category in the key.
- **Two that are exactly even are "Tied",** in dark gray. A hidden place is pale gray. A place with no numbers at all says "No data".
- **When small counts are hidden,** a place says "Hidden" if a hidden category could be the largest. If the numbers that do show already rule that out, it has its color as usual. Nothing can rule it out with a rate, or when any number in that column is below zero, on any date and whatever the filters.
- **With a rate, the largest is the highest rate,** and not the most people or things. So a category with very few of them can lead. A rate has no share to show.
- It can't have dots in the same layer, though a map stack can have them after it. It can't have a `scale` either, because its colors aren't shades. Everything else works as it does on other maps.

### Point maps: put a dot at each place, sized by its number

A point map, or bubble map, puts a dot at each latitude and longitude, and a larger number covers more area. With a rate, such as a percent, the dots are one size, and their shade shows the number. Mapmakers call the first kind a proportional symbol map. It needs two more number columns, with the latitude and the longitude of each row in degrees:

```js
const visits = table({
  // ...
  columns: {
    city: { type: "category", label: "City" },
    lat: { type: "number", label: "Latitude", format: ".2f", across: "none", overTime: "all" },
    lon: { type: "number", label: "Longitude", format: ".2f", across: "none", overTime: "all" },
    // ...
  },
}, data);

{ kind: "map", title: "Visits in each city", value: "visits", by: "city", at: { latitude: "lat", longitude: "lon" }, places: usStates }
```

- **Choose it** when the data is about points, such as cities, clinics or stations. For whole states or districts, shade them instead.
- **A number that adds up sets the size.** Four times the number is four times the area, so the dot is twice as wide. The key shows two sizes. No dot is less than 6 pixels wide, so very small numbers and zero can still be seen, and they all look the same size. Below zero, dots are hollow.
- **The largest number showing has the largest dot,** except while the play button goes from date to date. So after a filter, the same size can stand for a different number, and the key says which. That's why sizes can't have a `scale`.
- **People aren't good at judging the size of circles.** So every number is also in words, in the tooltip, in the table and for a screen reader. To compare numbers closely, put bars beside the map.
- **A rate sets the shade,** and those dots are all one size, because a rate isn't an amount. Shades work as they do on other maps, and `scale` can set them.
- **`shade` adds a second number.** `value` still sets the size, and `shade: "share"` sets the shade, such as visits by size and the share of people who came back by shade. `value` has to add up, and `shade` can be an amount or a rate. `scale` then sets where the shades start and end. The key, the tooltip, the table and the summary have both numbers. A dot with no number for its shade is the color of the card, which is white in light mode. A dashed edge means the first number is below zero.
- **`places` are the shapes behind the dots.** Each dot belongs to the place it's in, so a dot in Alaska goes on Alaska's small map. Shapes are simpler than real coasts, so a dot a little outside one still counts: up to about 110 kilometers from Alaska, and less from a smaller state. That can include a city just over a border. It's still drawn where it really is. Some small islands aren't in the shapes of the states, such as Nantucket and Vieques, so dots there aren't on that map.
- **A dot outside every place is never lost,** and neither is a name with no location, or one on the far side of the globe from the rest of its map. A line at the bottom has up to three of them with their numbers, and says how many more there are. All of them are in the table.
- **One name is one dot.** Two locations more than about a kilometer apart are refused, such as two cities called Springfield. Write "Springfield, IL" and "Springfield, MO" instead.
- **Names are written beside the dots where they fit,** up to 40 of them. The largest numbers go first, as they were when the map loaded, so a filter doesn't change which names come first. The others are in the tooltip, the table and what a screen reader hears.
- **Choosing a dot leaves only that one, and zooms in to the place it's in,** such as its state.
- **Dots can overlap.** Small ones go on top, and people can see through the ones with no shade. Shaded dots are solid, so one can cover part or all of another. The keyboard and the table still reach every dot.
- **A tap or a click on a dot's name counts,** and so does one just outside a dot, up to about 12 pixels from its edge. The keys are the same as on other maps, and so is what it can't have, such as a target.
- **Up to 1,000 dots.** With more names, use a larger area, such as cities in place of addresses.
- **A dot can be one person.** A map of homes can say who someone is, even with no name on it. Whoever provides the data decides whether that's all right.
- **Hiding small counts doesn't hide where they are.** A hidden number still has a small gray dot at its exact place, with its name. Leave out any place that shouldn't show.

### Flow maps: show what goes from place to place

A flow map has an arrow for each of the largest flows, such as people moving, goods shipped or trips. It's also called an origin-destination map. Use one when the places matter, and a Sankey when the steps do. Give a map a second column of places, `to`, with where each row ends:

```js
{ kind: "map", title: "Where people moved", value: "people", by: "from", to: "to", places: usStates }
```

- **The 12 largest flows are arrows,** wider for larger numbers. The key says how many there are in all, and the table has every one.
- **Each place is shaded by its net:** what came in, minus what went out. For people moving, that's net migration. Places that gained have one color, and places that lost have the other. What stayed in a place isn't in its net.
- **Point at a place** for its net, what came in, what went out, what stayed, and its three largest flows. A keyboard gets the same. Point at an arrow for its own number.
- **Choosing a place keeps everything that starts or ends there,** in every chart. The filter then reads "State, from or to: Texas". The arrows are then its own largest flows, and the other places are shaded by what they gained from it or lost to it. A flow map with one layer stays whole, because the other end of an arrow can be anywhere.
- **It can be a map stack:** `layers: [{ places: usStates }, { places: usCounties }]`, with counties in `by` and `to`. Choose a state to see the flows between its counties. A line under the map has what came from outside the state, and what left.
- **With locations instead of names,** `at` has the latitude and longitude where each row starts, and `toAt` where it ends. Then a layer can be dots, sized by everything that came in or went out.

```js
{ kind: "map", title: "Bus trips", value: "trips", by: "stop", to: "lastStop", at: { latitude: "lat", longitude: "lon" },
  toAt: { latitude: "lastLat", longitude: "lastLon" }, layers: [{ places: usStates }, { dots: true }] }
```

- **`value` has to add up,** so it can't be a rate. A flow map can't have `across` or `shade`, because the net is its shade.
- **Two flow maps with the same `by`, `to` and places are one filter.** Up to 50,000 different pairs of places fit on one layer.
- **It has two tables.** The first has each place's net, with what came in, went out and stayed. With more than 50 places, it shows the 25 highest and the 25 lowest, and the CSV has them all. The second has every flow, largest first.
- **Numbers below zero aren't drawn,** and a line says how many there are.

### Show one number against its target

- **Choose a gauge** when the number has a natural top, such as a percent. It's also called a gauge chart or a KPI gauge.
- **Choose a level** when being over or under matters more than the size. It shows how far one number is from its target (the variance from target), like the bubble in a builder's level. It can do some of the work of a bullet chart.

```js
{ kind: "gauge", title: "Buses on time now", value: "punctual", target: { min: 0.9 }, earlier: true }
{ kind: "level", title: "Riders, against the plan", value: "riders", compare: "plan" }
```

Both can have a `target` or a `compare` column, an `earlier` period, or one of the first two with an earlier period. A target or a plan is a solid line, and the earlier period is a hollow triangle. A key under the chart names each one with its number. With a `target`, the part that meets it is shaded.

- **A gauge** starts at 0 and ends at a round number past everything on it, or at 100% for a percent. With numbers below zero, it starts below zero, and the ring fills from zero. `scale: { from: 0.5 }` changes that, but starting above zero makes small differences look larger. Its two ends are always written under it.
- **A level** keeps its target in the middle, and says how far off the number is. The whole bubble is inside the lines when the target is met, and touches a line when it isn't, however small the miss. With only a minimum or a maximum, there's one line, and the shaded side is fine. Its two ends say how far past the target they are. They start at about a tenth of the target, or a quarter of a target range if that's more, so a small miss looks small. `reach` sets that distance in the number's own units, so `reach: 0.05` is 5 points on a percentage.
- **Nothing is cut off.** When a number wouldn't fit, the scale or the reach gets longer.
- **They move when they load.** With an earlier period, the ring and the bubble start at the earlier number and go to the new one. Without one, the ring fills from zero, and the bubble starts on target.
- **When there's nothing to be level with,** only the number shows, and a line under it says why. This happens when a filter puts away a fixed target, the plan has no numbers, or the data has no earlier period. A total with `earlier` starts that way, until someone chooses dates.

### Curves: lines along a number

A curve is a line chart whose scale across is a number and not a date, such as a score at each share of the data, a harvest for each amount of water, or wait times as more people call:

```js
{ kind: "curve", title: "Harvest by how much water each bed got", value: "each", along: "water", by: "crop" }
```

- **Points are placed by value,** so 10 and 20 are closer together than 20 and 100. When they're all above zero and grow by multiplying, such as 1, 10 and 100, each step of the scale multiplies too. `alongScale: { log: true }` or `{ log: false }` decides it, and `{ from: 0, to: 50 }` shows a part. Points outside aren't drawn, and a note says how many.
- **Give the `along` column `across: "none"`,** because it isn't added up. A percent there needs it. Use a format that tells its numbers apart, such as `.1%` for 0.5% and 1%.
- **The label and the format under the chart are the `along` column's own.** Tooltips, the table and the summary use them too, such as "then Peppers from 30 to 40".
- **`by` has a line for each name, five at most.** With more, it's refused. There's no line for "Others".
- **Rows at the same place are added up,** as on any other chart, and a rate divides the totals. With `across: "none"`, such as a score, there can be one row for each point, and two are refused. In a table with dates, `overTime: "last"` allows one for each date, and shows the latest.
- **A line can have fewer points than the others.** It goes straight to its next one. A number sent as `null` breaks it, and so does a hidden one.
- **Hiding small counts doesn't hide where they are.** The scale and the table still have that place, and it says "Hidden". Round the `along` numbers, or leave out any that shouldn't show.
- **The numbers beside the names are from the right end of the scale,** and the words over them say where that is.
- **Scales fit what's left after a filter,** and keep zero unless the changes would look flat. `zero: true` or `zero: false` decides it.
- **By keyboard,** Tab to the chart. The arrow keys move from point to point.
- **There can be 1,000 different numbers in `along`.** For a number about each row, use a density field.

`examples/learning-curves.ts` is a complete one.

### Show how numbers are spread out

A total or an average can hide a lot. These two charts look at each row's own number:

```js
{ kind: "distribution", title: "How long people have worked here", value: "years", count: "employees", boxplot: true }
{ kind: "density", title: "Pay and years worked", value: "averagePay", along: "years", by: "department" }
```

- **Choose a distribution** for one number about each person or thing, and **a density field** for two numbers about each, when there are too many to draw.
- **A distribution** (a density plot, or KDE, and an alternative to a histogram) shows where most of the numbers are, and the middle one, or median. Every curve holds the same area, so a small group's shape is as easy to see as a large one's. The table has the counts.
- **A density field** (a 2D density plot or density contour plot, in place of a crowded scatter plot) shows how two numbers go together. The stronger the shade, the more rows are there. The lightest part holds about 97% or more of the rows on the scale. When it shows one name, it also has an outline around about half of the rows, where they're closest together, and a line through the middle of them. When many rows are in one place, such as at zero, the outline goes around all of it, so it can hold far more than half. The key, the table and Info say how many really are inside, and so does the tooltip on a name. The rows farthest outside the shading are dots, up to 40 for each name. When two of them are in the same place, one dot stands for both, and its tooltip says how many there are. Shading the crowd and keeping the outliers as dots is an idea close to [Splatterplots](https://doi.org/10.1109/TVCG.2013.65), by Adrian Mayorga and Michael Gleicher (2013).

| Setting | What it does |
| --- | --- |
| `count: "employees"` | How many each row stands for. Without it, each row is one |
| `per: "item"` | On a distribution, adds up the rows for each name in a category column first, so each name counts once. With `count`, a name is left out when that column adds up to 0 for it. The `value` can't be a rate. See "Process maps: how many are in each phase, and how long it takes" |
| `scale: { from, to, log }` | Where the scale starts and ends, and `log: true` for a logarithmic one, where each step multiplies. That one can't show zero or below, so those numbers are off the scale |
| `alongScale` | The same, for `along` in a density field |
| `zero: true` | Always has zero on the scale, or on both scales of a density field. They're never logarithmic then |
| `boxplot: true` | Adds a box plot over a distribution, one for each curve |
| `outline` | On a density field, `true` always shows each name's outline, and `false` never does. Without it, the outline shows when there's one name. High contrast always shows it, because shading has no edge |
| `middle` | The same, for the line through the middle. High contrast doesn't change it, and there's no line when small counts are hidden |
| `tooltip: "none"` | Turns off the tooltip and the keyboard slider |

- **A density field in words:** the first of its two tables has a row for each name, with the share of its rows that are inside the outline, how far the outline goes each way, a slope, and its outliers. The slope is such as "About +$530, fairly closely", and the heading says what it's for, such as each 1 or each 10 more in years worked. It's the middle one of the slopes between many pairs of points (the Theil-Sen estimator), so a few far ones don't pull it. The words after it come from Kendall's tau, which runs from 0, for no pattern, to 1, when the two numbers always go up together, or one always goes down as the other goes up. It's "closely" from 0.5, "fairly closely" from 0.3, and "loosely" from 0.1.
- **Outliers in words:** how many dots each name has, and where most of them are, such as "10, most with higher years worked". It names a side when more than two thirds are past the outline's end there. When a name has 40, there may be more, so it says "the 40 farthest".
- **There's no slope** when the left and right halves clearly go different ways, when the pattern is weaker than that, when the rows are in fewer than 10 spots on the chart, or for "Others", which mixes names that may each go their own way. On a logarithmic scale, it only says up or down. With small counts hidden, there are no slopes and no counts, the share is rounded to the nearest 10%, and the outline's ends are rounded out to the ends of the ranges.
- **Each row you send is one number,** unless you use `count` or `per`, so send people if you want to see people. A row for each team shows teams.
- **Rows that are averages** can use a rate, such as pay divided by employees. The curve is then of the rows' averages, and not of each person's pay.
- **The scale is picked once,** from all the data. When a fifth of it or more is unused, such as after a filter, the chart zooms in to the part in use, and its ends are still round numbers. It holds still while dates play. `scale` turns zooming off when it says where to start or end, and `zero: true` keeps zero. With `per`, the scale is made again from the new totals after each filter. It's logarithmic when the numbers are all above zero and spread out by multiplying, and Info says so. `log: false` or `zero: true` turns that off. A logarithmic scale starts at the smallest number the format can show or higher, so give small numbers enough decimals.
- **A distribution's scale stops before numbers that are far from the rest.** It ends about 3 standard deviations from the average, plus a little room. A standard deviation is a usual distance from the average, and nearly all numbers are within 3 of them. An end is cut only when that saves at least a sixth of the scale. The farthest 1% at each end are set aside while working that out, because a few huge numbers would stretch it. Each row counts once here, whatever `count` says. On a logarithmic scale, the distances are in how many times larger or smaller a number is.
- **What's past an end is one bar there,** with how many there are over it and the farthest one under it, such as "12" and "to 510". With more than one name, each has its own bar, and the number over them is for all of them. A bar is drawn to the same scale as the curve, so 5% of a name's numbers fill the same space in either one. A bar that would be taller than the curves is cut short, with a gap near its top, so the curves keep their height. When there isn't room, the words under a bar are left out, and the table still has them. An end with nothing past it has no bar, so the bars come and go as people filter. `scale` sets the ends instead.
- **A box plot** marks percentiles. The box is the middle half (the 25th to the 75th percentile), the line in it is the middle one, and the whiskers run from the 5th to the 95th, so they hold the middle 90%. Many box plots end their whiskers somewhere else, so the key says what these mean. A whisker without a cap goes past the end of the scale.
- **A density field's scales** leave out at most about the farthest 0.2% at each end, and only when they're far from the rest. The chart says how many. With small counts hidden, its scales stop where a distribution's do, and nothing says how many are left out.
- **The curves are smoothed,** so use the table for exact counts. The middle and the percentiles are exact to about a 500th of the scale. A curve stops at the smallest and largest numbers, unless they're so close together that there'd be nothing to see.
- **For numbers counted at a moment,** only the latest date is used, as on other charts. With `overTime: "all"`, every date showing counts. But if any column the chart uses is `"last"`, including `count` and `along`, only the latest date does.
- **By keyboard,** Tab to the chart. The arrow keys move from range to range, bars past the ends included, and then from dot to dot in a density field. With a box plot, Home reads its numbers. The table lists the same ranges and dots. With more than one name, Tab to a name to hear its middle 90%.
- **A dot can be one person,** and so can the number under a bar past an end, which is the farthest one, rounded away from the scale. When the table hides small counts, no dots or bars past the ends are drawn, small ranges are joined to the ones beside them, there's no box plot, and nothing says how many are past the end of the scale. The middle is given only as the range it's in. Charts of the same number then need the same `scale`, and `zero: true` in all of them or none, or they're refused.
- They can't have a target, a comparison or a description.

### Process maps: how many are in each phase, and how long it takes

A process map has a box for each phase, in order, with an arrow from each one to the next. By default, a box is as tall as the number of items there now, and as wide as the average time it takes.

It can start from a plain list of actions, one for each time an item arrived in a phase:

```js
import "@awrylabs/scrutable/distribution";
import { phasesFrom } from "@awrylabs/scrutable/process";
import { dashboard } from "@awrylabs/scrutable";

const actions = {
  item: ["P-1001", "P-1001", "P-1001", "P-1002"],
  phase: ["Intake", "Review", "Issued", "Intake"],
  time: ["2026-03-02", "2026-03-04", "2026-03-20", "2026-03-18T09:30"],
};
const phases = phasesFrom(actions, { asOf: "2026-03-31", done: ["Issued"], labels: { item: "Application" } });

await dashboard(document.querySelector("#charts"), {
  title: "Permits", filters: ["phase"],
  table: { source: "Permit office", asOf: "2026-03-31", ...phases },
  views: [
    { kind: "process", title: "Where applications are", by: "phase", order: ["Intake", "Review"], width: "full" },
    { kind: "distribution", title: "Days for each application", value: "time", per: "item" },
  ],
});
```

**The actions can be rows too.** Then say which name in each row has the item, the phase and the time:

```js
const log = [{ request: "R-201", step: "Reported", at: "2026-11-02" }, { request: "R-201", step: "Repaired", at: "2026-11-10" }];
const phases = phasesFrom(log, { item: "request", phase: "step", time: "at", asOf: "2026-11-30" });
```

If your data has a row for each item and a column for each step's date, turn it into a log first. `examples/process-bottleneck.ts` has the line that does it.

- **`phasesFrom()` gives back `date`, `columns`, `rates` and `data`,** for a dashboard's `table`.
- **An item is text,** so send `"1001"` and not `1001`.
- **An item leaves a phase when it arrives in the next one.** When it goes back to a phase, those times are added up. While it's still in a phase, its time there isn't known, so the averages leave it out.
- **`done` lists the phases that end the process,** such as "Issued". They have no box, because nothing waits in them.
- **`asOf`** is the last day the actions cover. **`unit`** is `"days"`, or `"hours"`. A time without a zone is read as UTC.
- **`also`** adds more to filter by, such as `{ office: { label: "Office", names: [...] } }`, with one name for each action. With rows, leave out `names`, and it's what each row has under `office`. An item's first action decides.
- **`dates: "moved"`** gives a row for each move, so the map can play. See "Watch a process move", next.
- **Without it, what comes back** has a row for each item and phase. Its columns are `started`, `item`, `phase`, `time`, `here`, `finished` and `left`, and its rate is `average`. `started` is the item's first day, so date filters choose items by when they started.
- **Other numbers can set the size.** `value` is the height, and `wide` is the width. Each is a number column that adds up, or a rate. With both, any table works, and not only one from `phasesFrom()`. A very small number still gets a thin box, and a missing or hidden one gets a dashed outline.
- **`order`** lists the phases from first to last. Any that it leaves out come after those, in order by name. A map has 12 phases at most.
- **Choosing a phase** filters the other charts, and every box stays here. Boxes go in one column when there isn't room side by side.
- **With `hide: { below: 5 }`,** a box's numbers are hidden when fewer than 5 items have been in the phase, however many are there now or have left it. With `count: "here"`, that's fewer than 5 there now, but then no chart can use `per`. With `dates: "moved"`, a finished visit counts as two, because it has two rows, so use `below: 10` there to hide phases with fewer than 5 visits.
- It can't have a target, a comparison or a sentence of its own, and it can't be a small chart.

**Watch a process move.** Add `dates: "moved"`, and the map gets a play button:

```js
const phases = phasesFrom(actions, { asOf: "2026-03-31", dates: "moved", done: ["Issued"] });

await dashboard(document.querySelector("#charts"), {
  title: "Permits", filters: ["phase"], each: "week",
  table: { source: "Permit office", asOf: "2026-03-31", ...phases },
  views: [
    { kind: "process", title: "Where applications are", by: "phase", order: ["Intake", "Review"], width: "full" },
    { kind: "distribution", title: "Days for each application", value: "time", per: "item", count: "left" },
  ],
});
```

- **While one date shows, bubbles stand for what moved then.** They wait between two phases, and on the next date they go into the second one. What skips a phase, or leaves for good before the last one, goes over the boxes, and what goes back goes under them. In one column, over is on the left and under is on the right.
- **A bubble is a round number of moves,** such as 1, 5 or 20, and the key says which. Scrutable picks it so the busiest date fits. It stays the same for every phase and every date, until a filter changes. The last bubble in a group is smaller when it stands for less.
- **The boxes keep one scale too.** A box is as tall as the number of items there at the end of that date, and as wide as the average time of those that left during it.
- **The table has the same numbers in words:** how many arrived, how many left, and where they went.
- **With less movement,** each press shows the next date with its bubbles in place.
- **What comes back** has a row for each arrival and one for each time something left. Its columns are `day`, `item`, `phase`, `next`, `time`, `here`, `arrived`, `finished` and `left`, and its rate is `average`. A date filter then keeps what happened on those dates. `here` still counts everyone there at the end of them. A filter on `next` keeps only what went there, so `here` means nothing with one.
- **An average adds up each item's visits to a phase.** One that was in review for 10 days and came back for 5 counts as 15 days. Only visits that ended on the dates showing are in it, so while one date shows, it's about the items that left then. `left` counts each visit, and so do the bubbles. Arriving in the phase it's in already isn't a move.
- **For a distribution of times, add `count: "left"`.** Then only finished visits count. With `per`, an item that finished nothing on the dates showing is left out. One that's still in a phase has no total yet.
- **Any table with a row for each move works.** `to` is a category column with the phase each row went to next, and `moves` is a number column that says how many left. `arrivals` is a number column too, for bubbles from outside. The next phase can have at most 50 names. A row that stays in its phase needs 0 for `moves`.
- **When there's no room for them,** as with very large text on a phone, there are no bubbles. With small counts hidden, a small number of moves has no bubbles, and the table hides how many arrived and left when either is small. A map with more than 8 phases then doesn't play, counting the ones in `done`.

**A box can show how a running number changed.** `valueAs` is for the height. `wideAs` is for the width, and needs a running number there, such as `wide: "here", wideAs: "most"`. Both take the same two words:

| Setting | What it shows |
| --- | --- |
| `"most"` | The most that were there at once, on any date showing. While dates play, it's the most so far |
| `"change"` | How much it went up or down over the dates showing. Half of the full height is no change, a taller box is filling, and a shorter one is emptying. The words beside it say "+12 filling" or "−5 emptying", or only "+12" or "−5" when that fits more boxes side by side |

**Count each item once with `per`.** On a distribution, `per: "item"` adds up each item's rows first. The curve then shows the time for the whole process, and choosing a phase shows the time for that phase. An item with a missing number has no total yet, and a line under the chart says how many there are.

### Follow a total from one column to the next

A Sankey chart shows how a total splits up, and how the parts mix again. It's also called a Sankey diagram, and it's close to an alluvial diagram:

```js
{ kind: "sankey", title: "Where people came from, and the hours they work", value: "employees", stages: ["before", "department", "hours"] }
```

- **Choose a Sankey chart** when what matters is how two or more categories go together, such as which departments hire from which places. To compare sizes, bars are easier to read.
- **Every column holds the same total,** split another way. The wider a band, the more goes from one name to the next. `stages` says which columns, and in what order.
- **It reads each row across,** so every row needs a name in each of those columns. It isn't for a list of links with a "from" and a "to", where a name can come back later. When those are places, use a flow map.
- **Choose a name to follow it.** Only that name is left in its column, with what goes to and from it, from the first column to the last.
- **A name between two columns is in a box of its color,** with a bar on each side, so it reads as the label of that step. On a narrow screen each pair of columns is on its own, and there's nothing in between.
- **One column's names have colors,** and the others are gray, so two names never look related because they share a color. It's the column that has colors in another kind of chart, or that the look's `colors` names. Without either, it's one that as many of the Sankey charts as possible share, or else the first. If two of the columns have colors for those reasons, both keep them.
- **The numbers are always under the names,** and a name takes more lines when it's long. When three or four columns don't fit, such as on a phone, each pair is drawn on its own, one under the other.
- **By keyboard,** Tab goes to each name, and Space or Enter chooses it. After the names comes a slider that goes through every band. `tooltip: "all"` lists all of a name's bands when people point at it, and `"none"` turns off the tooltip and the slider.
- **With small counts hidden,** a band that comes from too few isn't drawn, and the table says "Hidden". Others are hidden with it when the names' totals would give it away, except in the cases listed under "Hide small counts".
- If any number is below zero, there are no bands, only the names, the table and a line that says why.
- It can't have a target, a comparison or a description.

### Likert charts for survey answers

A Survey chart, or Likert chart, shows answers on a scale, such as strongly disagree to strongly agree:

```js
{ kind: "survey", title: "What people said", value: "people", by: "question", sides: true,
  answers: { column: "answer", order: ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"], none: ["Not applicable"] } }
```

- **There are two ways to draw it.** Without `sides`, each answer has a small bar of its own, and they all start from the same line. That's best for comparing one answer across questions, or for seeing the most common one. With `sides: true`, bars go to both sides of a line (a diverging stacked bar chart), which is best for seeing which way people lean. Neutral goes across the line there, so it can look like half agreement. It always has its own number, and the number for each side leaves it out.
- **The data has a row for each answer to each question.** `by` is the column with the questions, `answers.column` has the answers, and `value` is how many people the row stands for. If your file has a row for each person and a column for each question, first turn it into a row for each person's answer to each question, with a column of 1s for `value`. `by` can be any other category, too, such as the office people work in.

```js
table({
  source: "Staff survey", asOf: "2026-10-31",
  columns: {
    question: { type: "category", label: "Question" },
    answer: { type: "category", label: "Answer" },
    people: { type: "number", label: "People", format: ",.0f" },
  },
}, {
  question: ["I have the tools I need", "I have the tools I need", "I have the tools I need", "My pay is fair", "My pay is fair"],
  answer: ["Disagree", "Agree", "Not applicable", "Strongly disagree", "Agree"],
  people: [12, 40, 3, 25, 28],
})
```

- **When people were asked more than once,** add a date column. With `overTime: "last"`, the chart shows the latest survey. With `"sum"`, it adds up every survey that's showing.
- **An answer can't be blank.** Send something like "No response", and list it in `none`. An answer that nobody gave can be left out, and it shows as 0%. When small counts are hidden, one that's sent as 0 is hidden, and one that's left out still says 0%.
- **`order` lists every answer,** two to seven of them, from one end to the other. With an odd number, the one in the middle is neutral, and it goes across the line, half on each side.
- **`none` lists one or two answers that aren't on the scale,** such as "Not applicable" or "No response". They have their own number, which is a count, and percents leave them out. An answer in the data that isn't in `order` or `none` is refused, so nothing is left out without anyone knowing.
- **Each side is named for the words its answers share,** such as "Agree". When they share none, it lists them. For other names, use a pair: `sides: ["Unhappy", "Happy"]`. The first is for the first half of `order`.
- **Questions are in order by name,** with "Q2" before "Q10". To put some first, use `questions: ["...", "..."]`.
- **Choosing a question or an answer filters every chart, and this one too.** Only the chosen answers are drawn. Their shares are still of everyone who answered, so one answer doesn't become 100%.
- **With `sides`, each side has its own color,** and it gets paler toward the middle. Without `sides`, the most common answer has the strongest color, and the others are pale gray. If the answers have colors in another chart, or in the look's `colors`, they keep those here. When only some do, the rest are gray, as they are there.
- **By keyboard,** Tab goes to each question and each answer, and Space or Enter chooses it. Tab also goes to a slider, where the arrow keys move through every answer to every question and say how many people gave it. `tooltip: "none"` turns off the tooltip and the slider.
- **It works as a small chart,** in a `table` or `multiples`. There, it adds up the answers to every question, so leave out `by` and `questions`. The number beside it is the share on the second side, or for the most common answer. With `sides`, when someone chooses answers, it's the share who gave one of those.

```js
{ kind: "table", title: "Each office", by: "office", columns: [
  { kind: "survey", title: "All questions", value: "people", sides: true, answers: { column: "answer", order: ["Disagree", "Neutral", "Agree"] } },
] }
```

- **With small counts hidden,** a small number of answers is "Hidden", and so are others that would give it away. No answer is called the most common then, because a hidden one could be. A hidden number in `none` hides the question's total too, because the total minus everyone in the percents would be that number. A chart of the same total, split by question, still shows it. When one side has a hidden number, that side isn't drawn, because the rest of it would be in the wrong place.
- If any of a question's numbers is below zero, or nobody answered it, it isn't drawn, and a line says so.
- It can't have a target, a comparison, a description or a sentence of its own.

### Add tooltips and descriptions

`tooltip` goes on every kind except `number`, `pill`, `gauge`, `level`, `table`, `multiples` and `expand`, and says what opens when someone points at it. Small charts always have the `"one"` kind:

| `tooltip` | What it shows |
| --- | --- |
| `"one"` | One thing: its name, date and number, with its target or difference. On a trend, it's the nearest line. This is what you get without the setting |
| `"all"` | Every line's number on that date, or at that place on a curve, changing together as people slide along. On a distribution or a density field, it's every name's number for that range. On a Sankey chart, a name lists every band that touches it. On a stacked bar, it's every name's percent. On a survey, it's every answer to that question. On a heat table, it's the whole row. On a flow map, it's a place's 10 largest flows, and not only 3. Bars, `change`, donuts, other maps and process maps have nothing more to list at each point, so there it's the same as `"one"`. On a categorical map, both list the 6 largest categories in that place |
| `"none"` | Nothing. A chart with a keyboard slider, such as a trend or a survey, loses that too, so people read its numbers in the table |

What it says about a trend is true of `lines` and `dual` too, but they can't have a `description`.

`description: "note"` adds words from a `text` or `category` column. **They show only when every row behind a mark has the same ones,** because there's no honest way to pick. For bars, `change`, donuts and process maps, that means every row with that name. For a trend, it's every row with that name on that date, or in the whole week, month, quarter or year when `each` joins them. Filters don't change it. A hidden number has no description. The table and the CSV have the words too.

- **By keyboard,** Tab to a bar or a name and its tooltip opens. Unless the tooltip is `"none"`, a trend with more than one date also has a slider over its lines, which is invisible until it has focus. The arrow keys move it a date at a time, Home and End go to the first and last, and it says every line's number.
- **By touch,** tap or slide sideways. Tapping somewhere else closes it. A tap on a bar or a name filters by it too.
- **It opens right beside what it's about, and never over it.** When someone moves along a trend or up and down a list of bars, it stays out of the way. If there's no room beside something tall on a phone, it only keeps clear of the finger.
- **Escape closes it** without moving the pointer, and the pointer can move onto it.
- It says the same as the table, in the same words. A distribution's middle and percentiles aren't in the table, but Info has them.

### Dynamic titles: name what's chosen

A title can follow the filters. A name in braces in a title follows that filter:

```js
{ kind: "number", title: "Population: {state}", value: "people" }
```

| People choose | It reads |
| --- | --- |
| Nothing | Population: All states |
| Three states | Population: Selected states (3) |
| New Hampshire | Population: New Hampshire |

- **It can be any column people can filter by:** one that has a menu, or that a chart is split by. For the places on a flow map, or the ones a map stack works out, use what one of them is called, such as `{state}` or `{county}`.
- **`{dates}` is the dates that show,** such as "Jan 2026 to Dec 2026".
- **It works anywhere in the title.** `{state} population` reads "New Hampshire population". In the middle of a sentence, "all" is lowercase: "Population of all states".
- **The word for more than one comes from the column's label.** Write your own after a colon when that's wrong: `{person:people}`.
- **It works in the dashboard's title too,** in the text of an Expanding Card, and in a heading among the charts. The charts after a heading go one heading level below it:

```js
views: [{ kind: "title", title: "{state} at a glance" }, { kind: "number", title: "Population", value: "people" }]
```

- **The names of buttons, tables and downloaded files follow it.** A small chart's title can't, because its card's title can.

### Write your own sentences
Scrutable writes a sentence or two about each chart's main points. Screen readers read them, Info shows them as "In short", and the tables, CSV and SVG have them too. They're made from the numbers on screen, so they stay right when people filter. `sentence` uses your words instead:

```js
{ kind: "trend", title: "Riders each month", value: "riders",
  sentence: "Riders go from {value.earliest} to {value.latest}, with a high of {value.highest} in {date.highest}." }
```

| In braces | On | What it is |
| --- | --- | --- |
| `value.earliest`, `value.latest` | Charts over time | The first and last numbers showing. Projections don't count |
| `value.highest`, `value.lowest` | Charts over time, bars and `change` | The highest and lowest numbers: of all the dates on a line, or of all the bars |
| `date.earliest`, `date.latest`, `date.highest`, `date.lowest` | Charts over time | When each of those was |
| `name.highest`, `name.lowest` | Bars and `change` | Which name is highest or lowest |
| `name.rise`, `change.rise`, `value.rise` | `change` | The name that rose the most, by how much, and its number now. For the largest fall, use `fall`. With `compare`, they're the names farthest above and farthest below it |
| `value` | `number`, `gauge` and `level` | The number |
| `name` | Charts over time, `number`, `gauge` and `level` | The name it's about, or the number's label when there's none |
| `target.min`, `target.max`, `compare`, `earlier` | `trend`, `number`, `gauge` and `level`, when the chart has that setting | The target, what the number is compared with, and the same dates earlier. On a trend, they're for the latest date |
| `dates` | All of them | The dates the numbers are for, as in the line under the title |

- **It works on** `trend`, `lines`, `dual`, `bars`, `change`, `number`, `gauge` and `level`. With several lines, each one gets the sentence, so start it with `{name}`.
- **Yours replaces all of it,** including whether a target is met, how a number compares, and what's projected. Put in what people need.
- **Numbers come with their units in words,** such as "94.2 percent", so don't add % or $.
- **Don't say which way the numbers go.** "Goes from" stays true after any filter, and "rises from" doesn't.
- **When a number in it can't be said, Scrutable's own sentence comes back.** That's when it's missing or hidden, when the highest, the lowest or the largest change may be one that isn't showing, when two names tie, when nothing rose or fell, or when a filter puts a target away. With several lines, one like that brings it back for all of them. The highest and lowest leave out missing numbers, and a warning says some are missing.
- **In a small chart,** it works on `trend`, `number`, `gauge` and `level`. Screen readers get yours, and so does the chart it opens. The Info and files for the whole table keep Scrutable's. So does a small trend while the play button holds an earlier date.
- **Warnings stay,** such as hidden or missing numbers. Your sentence can't take those away.
- **A name that isn't in the table above is refused,** and so is a sentence with nothing in braces, because it would stay the same after a filter.

### Date increment: days, weeks, months, quarters or years

`each` joins the dates in the table into longer ones, for the whole dashboard:

```js
const board = await dashboard(element, { title: "Permits", table: permits, each: "quarter", views });
```

- **Filters use it.** The Dates menu reads "Q1 2024 to Q4 2026", its slider moves a quarter at a time, and its buttons are "Latest 4 quarters" and "Latest 8 quarters". A typed date moves to the quarter it's in.
- **So does the play button.** Each step is one quarter, on every chart.
- **Charts over time have one point for each quarter.** A number that adds up over dates, such as hires, is the total for the quarter. Something counted at a moment, such as employees, is the last date in it.
- **Dates can be joined and not split.** A table of months can't show weeks, and says so.
- **When the first or last one is missing dates at its outer end,** a chart of totals over time says which it has, such as "Q4 2026 has only Oct 2026 to Nov 2026." On every chart, it's compared with the same days or months a year earlier, not with a whole quarter. A week is compared with the one 52 weeks earlier, so the weekdays are the same.
- **A fixed target is for each joined date.** On a total, a target of 100 a month is 300 a quarter, so change it too, or use a column, which adds up by itself.
- **Weeks start on Monday,** and are named by that day, such as "Week of Dec 28, 2026".
- **Projections start with the next whole one.** If the data ends in May, the first projected quarter is Q3, and June's projection isn't shown. When every projected date is in the last real one, such as the rest of this year, no projection shows. Confidence ranges can't be added up, so a projection made of several dates shows its line without them.
- **A heat table still joins dates further** when there are more than 13 columns, or 26 with an `each` of its own. That can be longer than the dashboard's, and not shorter.
- **In code,** `dates()` takes days, months, quarters and years: `board.dates("2026-Q1", "2026-Q2")`. A week is `2026-12-28w`, with its Monday.

### Play through the dates

Charts over time (`trend`, `lines` and `dual`, a `heat` table of dates, a `process` map with a row for each move, and small charts with a `trend` in them) have a play button at the lower right when there's more than one date showing. There's nothing to set up. Without one of these charts, there's no button. The row of an Expanding Card has none, but the charts it opens do.

- **A bar goes through the dates** on every chart over time together, with a dot on each line. In a heat table of dates, the column with that date is marked instead. If its dates are joined, it still has the numbers for all of them. The numbers beside the lines are for that date.
- **Every other chart shows that date alone,** and says so under its title. Something counted at a moment, such as employees, is as of that date. Something added up over time, such as hires, is for that date only, and not a running total.
- **Names, their order, and the scales of bars, `change`, gauges, levels and process maps stay the same** from date to date, so a longer bar always means a larger number. With more than 12 names, the scale of a `change` chart can get longer as it plays, but never shorter. In a heat table with `across`, the scale of the shades works the same way with any number of names, so a number can get paler as it plays, but never stronger. Both scales of a curve can get longer too, and never shorter. A map's shades do the same, and so do the sizes of its dots, which can get smaller for the same number but never larger. A stacked bar, a distribution, a density field, a donut and a Sankey chart always fill their space, so read the numbers to compare their totals. With more than 2 million dates times names, such as 3,650 days of 600 names, finding one scale would take too long, so each date gets its own.
- **On a process map, bubbles show what moved** on that date.
- **Pause holds a date,** and filters still work there. The date is beside the play button, and not in the list of filters. The ✕ shows all of the dates again, and so does reaching the end or choosing dates that leave that one out.
- **An earlier period is that one date a year before.** Dates in the first year of the data have nothing to compare with, and the charts say so.
- **A target for the whole range is hidden** while one date shows, just as it is with a filter on dates.
- **The pace** depends on how many dates there are, from a third of a second to almost a second for each.
- **With less movement,** nothing plays by itself. Each press goes forward one date, and after the last one, the next press shows all of the dates again. The status line says the date, and up to two numbers from any `number`, `pill`, `gauge` or `level` charts.
- **By keyboard,** Tab to the button, then Space or Enter. While it plays, the status line says only that it started, to keep a screen reader from being interrupted at every date. It says the date when it's paused.

### Zero baseline: choose whether a scale starts at zero

**When the scale of a line chart or a before and after chart leaves zero out, the chart says so:** "The scale doesn't start at zero." Bars, stacked bars, donuts, Sankey charts and surveys always start at zero. So do the boxes of a process map, except with `"change"`, where half of the full height or width is no change. Only charts that people read by position can leave it out: lines, before and after charts, distributions and density fields.

A scale that starts at zero shows how large a change is next to the whole number. But when every number is far from zero, such as 85% to 93%, it also flattens the line until nobody can see the change. So Scrutable keeps zero while people can still see the changes, and leaves it out when they can't. Leaving it out is often called a truncated y-axis.

```js
{ kind: "trend", title: "Buses on time", value: "punctual" }              // The data decides.
{ kind: "trend", title: "Buses on time", value: "punctual", zero: true }  // Zero is always there.
{ kind: "trend", title: "Buses on time", value: "punctual", zero: false } // The scale can go without it.
```

| Kind | Without `zero`, the scale has zero when |
| --- | --- |
| `trend`, `lines`, `curve` | The numbers use at least a fifth of the height with it, or never change. All of the lines count together, and so do a trend's targets, comparisons and projections |
| `dual` | Each number uses at least a fifth of the height on its own scale. If either would be flat, neither scale has to have zero, unless one of the numbers reaches zero |
| `change` | The usual change (the middle one, or median) is at least a twentieth of the width with it, or the numbers use at least three quarters of the width |
| `distribution`, `density` | The data reaches it, or nearly does. `zero: false` does the same. `zero: true` always adds it, both ways in a density field |

- **It decides once,** from the data that's showing when the dashboard loads. A `change` chart with nothing earlier to compare with decides when it first has something. After that, zero doesn't come and go as people filter, so a filter can still leave a flat line.
- **A line or a `change` chart says so when zero is left out:** "The scale doesn't start at zero." With several scales, it says whether that's all of them, some or one, and a chart with two scales says which. Info adds that changes look larger than they would with it. A line has no shading under it then, because people read shading as an amount. Distributions and density fields don't say it. People read their shape, and not how far a mark is from zero, and their scales are always written beside them.
- **`zero: false` doesn't cut anything off.** When the numbers are near zero or on both sides of it, the scale can still have it.
- **`zero: true` can't go with a `scale` that leaves zero out,** or with a logarithmic one, which can't show zero. They're refused together.
- **Small charts decide together.** They leave zero out when more than half of them would be flat, so that they can be compared. The whole chart that opens from one does the same as the small one. Put `zero` in the column, or in the `chart` of small multiples.
- **Bars, stacked bars, donuts, Sankey charts and surveys always start at zero,** because people read them by size. On a scale from 50 to 52, the bar for 52 would be twice as long as the one for 51. They refuse `zero`, and the message says why. A gauge has `scale: { from, to }` instead, and a level has `reach`.
- **Heat tables and shaded maps have no axis,** so they refuse `zero` too. `scale: { from: 0 }` starts their shades at zero.

### Compare with a target, a plan or last year

These go on a view. A view can have one of `target`, `compare` or `earlier`. The exceptions show one number: `number`, `gauge` and `level` can have `earlier` along with either of the others. `earlier` can't go with a `projection`. None of these go on a stacked bar, a donut or a curve.

| Setting | On | What it shows |
| --- | --- | --- |
| `target: { min, max }` | `trend`, `bars`, `number`, `gauge`, `level` | `min` alone means at least that much, `max` alone means at most, and both mean staying between them. A number right on the edge meets it |
| `compare: "plan"` | `trend` without `by`, `bars`, `change`, `number`, `gauge`, `level` | The difference from another column or rate. On a trend, the space between the two lines is solid where the value is higher, and striped where it's lower |
| `earlier: true` | `trend` without `by`, `bars`, `number`, `gauge`, `level` | The change from the same dates a year earlier, often called a year-over-year comparison. `change` does this without being asked |
| `projection: { value, ranges }` | `trend` | What's expected after the last real date. `ranges` is optional. It has one or two, such as `{ level: 95, low: "low95", high: "high95" }`, and needs a trend without `by` |

- **A target can be a number or a column.** A column adds up with the filters, so it's always the right size. One fixed number isn't, unless the value is a rate. So on a total, the whole target is hidden when a filter changes what the total covers, and the chart says so. That means a filter on another column. For anything but a trend, if it adds up every date, it also means a date filter. On a trend with a line for each name, the target has to be one number.
- **Columns can put a minimum above its maximum.** Then nothing can meet the target, so nothing is judged or shaded there, and the chart says why. Fixed numbers like that are refused.
- **Compare like with like.** A rate can't be measured against an amount. On everything but a trend, both need the same `overTime`, or one would be a single month and the other a whole year.
- **An earlier period is the same part of the year.** January to March 2026 is compared with January to March 2025. If the dates showing cover more than a year, it goes back as many years as it takes not to overlap, and says so. If the data doesn't go back that far, everything but a trend has no comparison, and the chart says why. A trend compares the dates it can, and the table says "No data" for the rest. For daily data, a day that isn't there uses the last one in the week before it.
- **Choose dates first for a trend or a total.** Every date is showing when a dashboard loads, so there's nothing earlier to compare with. Call `board.dates("2026-01", "2026-12")` after it loads, or let people choose. Everything else that uses only the latest date compares right away.
- **Amounts change by percent. Rates change by the difference:** points for a percentage, such as 2.1 points, and the plain amount for anything else, such as $518. There's no percent when the earlier number is zero, or when either one is below zero.
- **In a table of months, one that isn't over** is compared with a full month. Scrutable says so when `asOf` is before the month's end. A table of days compares the same days.
- **Projections come from your data.** Scrutable doesn't work them out. Give the later dates their own rows, with `null` in the real columns. Those dates show only in views with a `projection`, and can't be chosen in Dates. So another chart of a plan that runs into the future stops at the last real date too. That's `asOf`, or later if the projection's own `value` has real numbers after it.
- **A projection shows only while To is the latest date.**
- **`low` and `high` are number columns,** and not rates.
- **Ranges can't be added up.** The 95% range for two departments isn't the sum of their ranges. Where several rows are combined, the range is hidden and the chart says why.
- **Missing numbers behind a target or a plan** are left out, like any others. The chart and the table say when that happens, because the comparison is only approximate.
- **Being above a plan or the prior year isn't called good or bad,** because that depends on what's counted.
- **The key gives the prior year's dates in full,** as in "Prior year (Jan 2025 – Dec 2025)". A `"last"` column uses only the final date, so there it says "as of Dec 2025", because a range would look like a total for the year. Going back several years, it says "2 Years Prior".

The table and the CSV have all the numbers, and the summary has the main ones in words. The summary is in Info, and screen readers find it on the chart too. A chart shows a sentence only when something would mislead without it, such as hidden or missing numbers. Unless you write your own, the summary gives the wider one. On a trend with a line for each name, the table has the target, and the summary says how many lines meet it.

### Which dates, names and digits a chart shows

**Dates:** `trend`, `lines` and `dual` show every date. So does a `heat` table without `across`, though it may join them. Everything else uses the latest date for `"last"` columns, and adds up every date showing for `"sum"` columns. A rate can have one of each. The line under the title says which dates.

**Long numbers are shortened to fit.** When one would be longer than 10 characters, the chart leaves out decimals first. Upright bars go down to 6 characters, but only when they would have to lie down otherwise. A Sankey chart goes as low as 4 when its numbers don't fit beside the bands. If that isn't enough, it uses thousands, millions, billions or trillions, with up to 2 decimals. Every number in a chart uses the same unit, and the line under the title names it. In a `dual` chart, each number has its own. The table and the tooltip have the numbers in the format you chose, and the CSV has them in full. A picture of the chart has the short ones. Percents are never shortened, and neither is a chart's only number when a far larger target would leave little of it. On a distribution or a density field, only the scales and the middles are shortened, and only when that loses nothing.

**Marks say what they are.** What a chart's marks mean is always in the same place, at the bottom left of its card. A target, a plan or an earlier period is named there, or beside a trend. So is how many are in none of a donut's groups, as "None: 12,538". They have no piece, so choosing those words filters to them. On bars, `change`, a gauge or a level, pointing at a mark gives its name and number, and the dates of an earlier period. On `change`, the mark is the hollow dot.

**"Others":** when there are more names than a chart can show, the smallest are added up. With more than 12 names, bars have a button, "Show more names", that adds 50 at a time until every name has a bar. Their table, pictures and files then have the same names as the chart. For a picture of many hundreds of bars, use SVG. With numbers below zero, "Others" has the ones closest to zero, so the largest rises and falls both show.

**Order:** largest first, by the latest number. The names across a heat table and the phases of a process map are in order by name, unless you list them. A stacked bar can have a list too. While the play button shows one date, names keep the order they had for all of the dates. The numbers in `lines` and `dual` stay in the order you list them. Rates are ordered by the rate itself, so a very small group can come first.

### What `dashboard()` gives back

```js
await board.filter("region", ["North"]);
await board.dates("2026-01", "2026-12");
```

| In `board` | What it does |
| --- | --- |
| `filter(column, names)` | Keeps only these names. An empty list turns the filter off. It refuses a column or name that isn't there |
| `dates(from, to)` | Moves each end to the nearest date inside the range you ask for. When `each` joins the dates, one that's partly inside counts. It refuses a range with no data |
| `clear()` | Turns every filter off, and shows all of the dates again if the play button was showing one |
| `look(look)` | Changes only the settings you send, and keeps the filters. Send `accent: undefined` or `palette: undefined` to go back to Scrutable's own colors |
| `check()` | Runs the 508 checker, and returns a list of results. Playing pauses, and a chart at full size goes back to its place first |
| `showCheck()` | Runs it, and shows the results in a table above the charts, until someone closes it, the dates start playing, the filters, dates or look change, or an Expanding Card opens or closes |
| `remove()` | Takes the dashboard away. **Call it before taking the element off the page,** or its worker keeps running |
| `rows` | How many rows were sent, and how many were left after adding up |
| `background` | Whether a worker is counting |

**To reach the charts from a test or a script,** look in the element's `shadowRoot`, such as `element.shadowRoot.querySelectorAll("[data-view]")`. The page's own styles and searches don't go into it.

One dashboard can split and filter by up to 8 columns. Making a second dashboard in the same place replaces the first. If an older call finishes after a newer one, the older one is refused with an `AbortError`.

## How it looks

**The font is the one the reader's device uses,** unless you add Inter with `import "@awrylabs/scrutable/inter"`. It's inside the file, so nothing is fetched and it works offline. It covers Latin letters. Other alphabets use the reader's own font, and so does everything if Inter can't load. It adds 66 KB, or 50 KB zipped. `scrutable.js` has it already. Inter's license lets anyone include it, as long as the license goes along, so publish `inter-license.txt` and Scrutable's own `LICENSE` beside your files.

**To use your own font,** load it on the page, such as with `@font-face`, and name it: `look: { font: "Your Font" }`. Scrutable never fetches it. Letters it doesn't have come from the reader's own font.

Each chart is a rounded card on a tinted background, two across where there's room. The dashboard paints that background itself, so it looks the same on any page. A line on its own is shaded down to zero, unless it has a target, a comparison or a projection, or its scale leaves zero out. It has a dot at each date when there are 12 or fewer, and otherwise only at the latest. Every color has to have enough contrast with everything it can appear on: the background, a card, the track behind a bar, and the tint behind anything chosen. The shades of a heat table and a map are the exception. A heat table has the number in every cell. On a map, every place has an outline, and its number is in its tooltip and the table.

**A chart with lines always has its last date under it, and the first unless the screen is very narrow or the text is very large.** Dates between them, such as every year, appear only when all of them fit with space around each, so a small chart may have none. One too close to the last date is left out.

**Bars, stacked bars, gauges, levels, donuts, Sankey charts, surveys and process maps have a border** in a stronger shade of their color: darker in light mode, and lighter in dark mode.

**Lines are always solid, so a break means a missing or hidden number.** What tells them apart, besides color, is marks along the inside: dashes, dots, or a hollow line. A projection of one line is hollow too.

### Colors

| `palette` | Its colors |
| --- | --- |
| `violet` | Purple, gold, blue, green and red. This is what you get without the setting |
| `blue-green` | Blues, greens and teal |
| `landscape` | Forest, sky, sand, sage and clay |
| `seasons` | Slate, green, gold, rust and blue |
| `navy` | Navy and lighter blues |
| `gray` | Grays |
| `americana` | Blue, red, gray, sky and maroon |

- **Or send up to 5 of your own,** such as `palette: ["#0F6E56", "#286EA9"]`. Scrutable's own colors fill in the rest.
- `PALETTES` gives you every palette's colors before they're adjusted, for a menu of choices. Import it from the same place as `dashboard`.
- The first color is the accent, unless `accent` says otherwise.
- **Each color gets darker or lighter until it can be seen,** in light, dark and high contrast. For your own colors, the browser's console and `board.check()` say what changed.
- In `navy` and `gray`, some colors look much alike, and in high contrast some are the same. Each line still has its own marks inside, and its name beside it.
- **With more names than colors,** two names can share a color. The second one always shows a pattern, even with patterns off. Inside one chart, this happens only in a Sankey chart or a stacked bar, which can have 6 names.
- **A name looks the same in every chart.** When a trend, a curve, a stacked bar, a donut, a distribution, a density field, a Sankey chart or a categorical map colors its names, bars and process maps split by the same column use those colors and patterns too. A name that's only part of "Others" there is gray. When no chart needs colors to tell names apart, every bar is the accent color. `change` uses those colors too, but its dots have no patterns. Without them, it has one color for up and another for down.

To choose the color for a name, add `colors` to the look, by column:

```js
look: { colors: { department: { Fire: "#b3261e", Parks: "#2e7d32" } } }
```

- For overlapping groups, use the group's name, such as `courses: { Safety: "#0f6e56" }`.
- **A color that's hard to see gets darker or lighter,** and so does one that's hard to tell from another you chose. The browser's console and `board.check()` both say what changed and why. Give two names exactly the same color to keep them alike.
- Names without a color of their own get one from the palette, or gray.

## Settings for the reader

| Setting | In `look` | As an attribute on the page's `<html>` | On the device |
| --- | --- | --- | --- |
| **High contrast:** black or white backgrounds, thicker lines, and at least 7 to 1 for text, chart lines and shapes, apart from the shades of heat tables and maps | `contrast: "high"` | `data-contrast="high"` | "Increase contrast" or similar |
| **Less movement** | `motion: "reduced"` | `data-motion="reduced"` | "Reduce motion" |
| **Patterns:** tilted lines on each fill color, and dots on shaded maps, closer together for a stronger shade. The dots of `change`, the dots of a map and the shades of heat tables have none. Lines always have their own marks inside, and a categorical map always has its patterns, stronger with this | `textures: true` | `data-textures="on"` | No device has this |

Any one of the three is enough, and none can turn off what another asked for. The charts change as soon as an attribute or the device does, and keep their filters.

**Charts move when they load and when their numbers change.** At first, bars and the pieces of a stacked bar grow, the boxes of a process map get taller, before and after goes from the old number to the new one, distributions stand up from the floor, lines and density fields run across from left to right, a donut opens, a gauge fills, and a level's bubble slides into place. After that, each part shifts from where it was to where it's going. A curve and a density field fade to their new shapes instead, heat tables and maps fade to their new shades (a categorical map changes at once), and dots on a map grow or shrink. A map also slides and grows to the place someone chooses, unless more than 300 places are in view. A trend with more than 5,000 points changes at once, because moving that many would stutter. So does a map with more than 120 places or dots. Nothing repeats, and it all stops in under a second. Only the play button goes on for longer, and people start and pause it themselves. With less movement, the finished chart is simply there, and pictures that move are left out of the Menu.

The page has the finished numbers, words and table from the start, so motion never delays a screen reader, a copy or the 508 checker. Nothing moves in a `number` or `pill` view, and heat tables and maps don't move when they load.

Patterns are in downloaded pictures too. The middle of a donut stays solid, and so do the small donuts in the key or the list.

A device's forced colors, such as Windows contrast themes, replace all of these colors with the reader's own. Bars, gauges and levels are solid then. In `change`, the solid dots stay solid and the hollow ones stay hollow. In a survey, the pale bars are only outlines. A stacked bar has a pattern for each piece, and the same one beside its name. A heat table has no shades then, only its numbers. A map keeps its shades, because without them it would show only where places are. Dots on a map keep their colors too. A categorical map has only its patterns.

## Table, Info and Menu

Every chart has four buttons at its upper right: a grid for the table, two arrows for full size, an i for Info, and three dots for Menu. The row of an Expanding Card has only the button that opens it. They're ordinary buttons. Escape closes Info and Menu.

**While a filter is on, every chart also has a funnel,** so it's clear that a chart far down the page is filtered. Pointing at it, or moving to it with the keyboard, lists the filters, and the date that Play is on. Pressing it clears them all, for every chart. On a touch screen, the first tap lists them and the second clears them.

An app can leave choices out of every chart's Menu:

| Left out | In `dashboard()` | As an attribute on the page's `<html>` |
| --- | --- | --- |
| Downloads: PNG, SVG, GIF and CSV | `menu: { downloads: false }` | `data-downloads="off"` |
| Check 508 | `menu: { check: false }` | `data-check="off"` |

**Setup code is the other way around.** It's off unless the app adds it, as below, and `data-setup="off"` takes it out of one page.

Either one is enough, and the Menus change as soon as an attribute does. Copying stays, and so does the table. The numbers are still in the page. The app can still run `board.check()`, and Scrutable still fixes what it can.

### Let people see how a chart is made

Setup code is one more choice in every chart's Menu. It shows the code for a chart like that one, so people can learn from a chart they already understand. It's off until you turn it on:

```js
import "@awrylabs/scrutable/setup";

await dashboard(place, { title: "Visits", table: visits, views, menu: { setup: true } });
```

- **The chart's own settings come first,** with a list of the settings it doesn't use. Then there's all of the code, with a few made-up rows. It works once the package is installed and the page has an empty `<div id="charts"></div>`.
- **It's made from the chart's settings,** and never from your app's code. Each part has a button that copies it.
- **The names and numbers in its rows are made up,** such as "Department 1". What you wrote in the settings shows as it is: column names, labels, your source, targets, and any names in a list such as `order`. It uses your latest dates, and only the columns that chart needs.
- **It's for one chart,** so your colors, your font and the filters over the charts aren't in it.
- **One page can turn it off** with `data-setup="off"` on `<html>`.
- **Your own map shapes aren't written out.** The code calls them `myPlaces`, and it needs yours before it works. For a map, the rows have the names of two places on it.

### What each button does

**Table** puts the chart's numbers in its place, and the same button brings the chart back. Filters keep working either way. A long table starts with 10 rows, and a button under it shows 50 more at a time. The table for bars has the same names as the chart, and the same button.

**Full size** makes one chart as large as the window, and draws it again to fit. Filtering by its names, its tooltip, table, Info and Menu all still work. The same button or Escape puts it back, and focus stays on the button. If Info, the Menu or the 508 results are open, the first Escape closes those. When a chart has more than fits, such as a long table, a long list of bars or large text, the window scrolls.

**Info** starts with the summary. It also says how to read a stacked bar, a curve, a distribution and its box plot, a density field, a Sankey chart, a process map, a survey, a heat table, a map or a scale without zero, where the numbers come from, who made the shapes on a map and which regions it's pulled into, how the numbers were made, whether the chart shortened them, which dates and filters are in use, and whether anything is missing.

| Menu choice | What you get |
| --- | --- |
| Copy picture | A PNG of the chart, or of the table if that's what's showing |
| Copy table | A real table for documents and email |
| Copy as Markdown | The same table as text |
| Download picture (PNG or SVG) | The chart or table as it looks now, light or dark. A long table has only the rows that are showing, and says so |
| Download moving picture (GIF or SVG) | The chart as it grows, once, then the finished chart. Not for a `number` or `pill` view, a heat table or a map, while the table is showing, or with less movement |
| Download numbers (CSV) | Full numbers, not shortened ones, and every row of the chart's table. For bars, press "Show more names" first to get the names in "Others". A missing number is empty. The short table of a density field or a flow map comes after its long one, the other way around from the page |
| Check 508 | The checker's results for that chart, in a table. A button there checks every chart, with zoom |

Each file and copy carries the title, dates, filters and source, and the date the play button is holding. The tables and the CSV have the summary too, and an SVG has it in its description. A PNG or a GIF has only the warnings, such as hidden numbers. In a CSV, all of these come after the table, so the first row is always the column names. Text that a spreadsheet would run as a formula gets a quote mark in front. In Markdown, names can't turn into links or pictures.

**Which moving picture to use:** an SVG is sharp and small, and it holds still for anyone whose device asks for less movement. A GIF works in more places, such as slides and email, but it plays for everyone. Some mail programs show only a GIF's first frame, before anything has grown, so send a PNG there.

**Pictures need alt text where you use them.** A PNG from Scrutable has none. An SVG has a title and description inside, but they aren't read when it's added as an image. Use the chart's summary, in Info, as a start.

## Filters

- **A filter reaches every chart,** even one that doesn't show what was chosen.
- Two choices of the same kind widen the result. Two different kinds narrow it.
- **A chart narrows and zooms in when that helps people see more.** A map goes to the places chosen. A trend, a curve, a distribution and a density field fit their scales to what's left. A Sankey chart keeps what goes to and from the name.
- **Bars, stacked bars and process maps keep every name,** because one bar, one piece or one phase alone says little. The chosen one keeps its color, and the others fade.
- **A menu takes several names.** Check as many as you like, and "Show all" lets them go. With more than 10 names, it has its own search. It shows 100 at once, with the chosen ones first when there are more.
- **Find a name searches every column that charts are split by, or that has a menu.** The areas that a map stack works out are in it too. Names whose numbers are hidden are. Capitals, accents and punctuation don't matter, and the words can come in any order. Names are listed by column, and in each one, those that start with what you typed come first. Enter chooses the first one.
- **Dates can be typed, dragged or picked.** Type "Mar 2024", "3/2024", "2024-03" or "Q1 2024". A year alone is January in From and December in To. When `each` joins the dates, a typed one moves to the week, month, quarter or year it's in. When the data has days, "Mar 5, 2024" and "3/5/2024" work too, with the month first. A typed date moves to the nearest one in the data. If From would be after To, both become the date you typed. The slider has a handle for each end, and one stops at the other. The ranges, such as "Latest 12 months", end with the newest date in the data.
- **By keyboard,** the down arrow opens a menu and goes through its names, and Tab does too. Space chooses one. Escape closes what's open.
- **To add a second name,** check it in the menu or in Find a name, or choose it in a bar chart, a stacked bar or a process map. For a column without a menu, "Add another" beside the filter opens a list. A chosen name keeps its color. Choose it again to let it go.
- **The shares in a stacked bar, a survey and a categorical map are still of everything there,** so one name, answer or category doesn't become 100%.
- For groups, choosing "Safety" keeps everyone in Safety. "Safety only" is people in no other group, and "Safety + Training" is people in exactly those two. On the donut, the piece for "Safety only" reads "Safety", with "alone" after its number. Choosing a name that's already kept takes it out. So if Safety is on, choosing "Safety only" leaves the people who are in Safety and another group.
- Every active filter is listed, with a button that removes it.

## The 508 checker

**To see the results,** choose "Check 508" in a chart's Menu. It shows a table with a row for each rule. A rule with a number has a bar, and a line halfway along it marks what's needed, in the same place in every row. For movement, less is better, so a bar that stops before the line passes. Every rule has a pill, such as "Pass". What failed comes first. "Learn" opens the standard itself. The browser's console says more about anything that failed or isn't known.

The Menu checks one chart. That leaves out zoom, wider text and announcements, which only make sense for the whole dashboard. "Check every chart, and zoom" does all of it. An app can show that table with `board.showCheck()`, or get the results as a list with `board.check()`.

Each entry in the list has a `result`:

| Result | Means |
| --- | --- |
| `passed` | An automatic check found no problem |
| `fixed` | It would have failed. Scrutable changed something, and it passes now. The entry says what changed |
| `failed` | It fails. Scrutable couldn't fix it, or doesn't fix that kind of problem |
| `included` | The words are there, such as a summary and a table for every chart. It doesn't say that they're good |
| `unknown` | It couldn't tell, and `detail` says why |

A rule with a number also has a `measure`:

| Rule | What's measured | What it needs |
| --- | --- | --- |
| Zoom | How far a 1,280-pixel window can zoom before something is cut off. It tries 400%. If that fits, it tries 500%, and if not, 300%, 200% and 150%, until one fits | 400% |
| Text contrast | The text that comes closest to failing | 4.5 to 1, or 3 to 1 for large text |
| Shape contrast | The shape or border that comes closest to failing | 3 to 1 |
| Target size | The shorter side of the smallest control | 24 pixels |
| In words and as a table | Charts with a name, a summary and a table | All of them |
| Control names | Controls with a name | All of them |
| Keyboard reach | Controls that took focus | All of them |
| Nothing keeps moving | The longest movement | 1 second at most |

`measure` has the `value` and the `target` as numbers, and both in words, as `said` and `needs`. `isMost` is true when less is better.

`in508` is true when Section 508 itself requires the rule. The others come from newer versions of WCAG, and are good practice.

**What it fixes:** contrast, and controls that are too small. A color keeps its hue and gets darker or lighter until it passes. On a page that draws the charts smaller, controls grow until they're 24 pixels on the screen. See-through colors aren't fixed, so they're reported as failed. This happens when the charts load, a moment after each filter or change in width, when the look, the page's attributes or the device's settings change, when a chart switches to its table or back, and each time you run a check. While dates are playing, it waits until they stop. If a filter removes the control that had focus, focus moves to the dashboard, and that counts as a fix too. Every fix is kept on record until the dashboard is removed.

**What it checks,** measuring again each time:

| Area | Checks |
| --- | --- |
| **Seeing** | Contrast of text, shapes, and the borders of buttons and menus. Lines and shapes that differ by more than color. Nothing it can't measure, such as an image |
| **Words** | Every chart has a name, a summary, and a table with a caption and headers. It doesn't compare the table with the chart. The language is set |
| **Keyboard** | It moves focus to every control that's showing, and presses Page Down to go through the places on a map. Each one must take it, and show it clearly. On a map, it looks at the outline of only one place. Focus must move in the order that controls are shown |
| **Controls** | Names, names that match the words shown, and size |
| **Structure** | Heading order, labels, and one place for announcements |
| **Reading order** | Charts, and the parts of each one, are read in the order they're shown: top to bottom, and left to right in a row |
| **Zoom and small screens** | For an instant it draws the dashboard as it would be at 200% zoom, with only the text at twice the size, at 320 pixels wide (400% zoom in a 1,280-pixel window), and with wider letter spacing. Each time, it looks for anything cut off, and for words in a picture that leave their chart or cover each other. It skips the doubled text when the dashboard is narrower than 640 pixels at the usual text size, because the 320-pixel check is already harder |
| **Motion** | Nothing runs for longer than a second. Charts stop within that after they load or change. Playing through the dates can go on for longer, so the check pauses it first |

The checker measures what the browser drew, and not a list of colors, so the two can't drift apart.

**What it doesn't check:** real use with a screen reader, whether a summary makes sense, and the page around the charts, including how that page zooms. People still have to test those, so passing doesn't make a page "508 compliant". It also doesn't check:

- Anything that's hidden, such as a closed menu, Info panel or tooltip, or a chart while its table is showing. For a closed table, it checks only the caption and headers. Show it, then run `board.check()`. "Check 508" closes the menu and Info first.
- Whether a control works when you press a key. It only checks that the control can take focus.
- Whether filled shapes in different colors have labels to tell them apart. When some of them have no pattern of their own either, the result is `unknown`. `textures: true` gives most charts patterns. Some stay `unknown`, such as donuts, before and after charts, and maps of dots.
- The shades of a heat table or a map against the page. They can't all reach 3 to 1. It does check the number in each cell, and the names or letters on a map.
- Borders under half a pixel wide. On a map of very small places, such as every county in the country, the result for shape contrast is `unknown`.
- The size of places and dots on a map, which can be smaller than 24 by 24 pixels.
- Valid ARIA.

The browser tests run in Chromium, Firefox and WebKit, the engine behind Safari. They cover ARIA with axe, use the charts by keyboard, and open every playground sample at 200% and 400% zoom and with text at twice the size. Charts that are hidden get one entry, which says to show them and check again.

## Security

- Nothing is collected or sent. The only request is for the worker.
- It runs under a strict content security policy, with no inline code or styles. The worker needs `worker-src 'self'`.
- With Trusted Types, allow the policy `scrutable-worker`. If the worker can't start within 5 seconds, crashes, or comes from a different build than the page, counting moves to the page and `background` is false. A page with two copies of Scrutable can only use the policy once, so the second copy counts in the page.
- **Anyone who opens a page can read every row sent to it.** Filter or add up private data on the server first.
- A dashboard that would need more than 20 million totals is refused, with a message. For each chart, that's its names, times its dates if it's a trend or a heat table of dates, times the columns it adds up. A distribution counts about 480 places for each name, and a density field about 6,000. A Sankey chart, a survey, a heat table with `across` or a categorical map counts every pair of names that some row has, and two columns next to each other can't have more than 20 million possible pairs. Group columns with thousands of names first. A rate uses two columns, and targets, comparisons and projections from columns count too. A dashboard is also refused with more than 10,000 dates, counting projected ones, or 10,000 names in a menu. `each` lowers the number of dates for that limit. The 20 million counts the table's own dates, so join those before you send them.

## The code

| Folder | Job | Never touches |
| --- | --- | --- |
| `src/data` | The table, filters, math and formats | The page |
| `src/look` | Colors, contrast and styles. The colors are in `theme.ts` and `palettes.ts` | The data |
| `src/check` | The 508 checker | The data |
| `src/parts` | What each import adds: a chart, its styles and the checks only it needs. A chart that isn't here is always loaded | The other charts |
| `src/places` | The shapes of US states, counties, metro areas and congressional districts, each for a file of its own. `proof/make-places.mjs` makes them from the Census Bureau's files | The page |
| `src/draw` | Charts, controls, Info and Menu, exports and announcements | The math |
| `proof` | Pages that show it working | |
| `examples` | Complete dashboards to copy, which go in the npm package. A test draws each one | |
| `npm` | What goes in the npm package, and its README | |
| `playground` | A page for the public to try it on, with made-up data. Each part shows one idea, with a few steps to try, and its data is in `playground/samples`. `npm run build` puts it in `dist/playground`. Each push to `main` runs the tests, then publishes that folder at https://scrutable.awrylabs.com | The inside of Scrutable, apart from shapes, `phasesFrom()` and one helper that finds where a place is. It uses the built file |

To add a kind of chart:

1. Give it a type in `ViewSpec` in `src/draw/view.ts`, and say what it can do in `KINDS` in `src/draw/kinds.ts`.
2. Draw it in a file of its own in `src/draw`. Ask how wide it is with `widthOf()`, so the page is laid out once for all the charts. When a list beside the picture changes how wide it is, write the list in `names()`.
3. Add it in `src/parts/<kind>.ts` with `addPart()`, along with its styles, its checks and its small version. `Part` in `src/draw/parts.ts` says what each piece is for.
4. List it in `src/parts/all.ts` and `npm/parts.ts`, in the table of imports here and in `npm/README.md`, and with an example in `tests/page/parts.test.ts`. Put it in a file in `examples` too, and in the tables of charts in both READMEs. The tests say if one is missing from the imports, the sizes or the examples.

The page, speed and notebook commands need a browser. Get it once with `npx playwright install chromium`. To test in the others too, add `firefox webkit`.

| Command | What it does |
| --- | --- |
| `npm run build` | Makes the files in `dist` |
| `npm run package` | Makes the npm package in `dist/npm`. `npm/package.mjs` says what goes in, and stops if there's anything else |
| `npm run proof` | Builds, then serves a sample dashboard at http://127.0.0.1:8010, the playground at `/playground/`, and the speed page at `/speed`. Open the address yourself |
| `npm test` | Tests the data and colors, and compares 12 questions with DuckDB after each of 100 random filters |
| `npm run test:page` | Tests real pages in Chromium, by keyboard and with axe. `BROWSER=firefox npm run test:page` or `BROWSER=webkit` runs them there. GitHub runs them in Chromium only |
| `npm run share-picture` | Makes `playground/share.png` again, for links to the playground. Run it when the look changes |
| `npm run speed` | Times filters on up to 5 million rows |
| `npm run measure` | Measures the sizes, times and memory on the playground's "Add it to a page" part, and puts them in `playground/measured.json`. The tests say when the sizes are out of date |
| `npm run notebook` | Runs it in JupyterLab. Needs `jupyterlab`, `anywidget` and `pandas`. Set `JUPYTER` if the `jupyter` command is somewhere else |
| `npm run types` | Checks types |
