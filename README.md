# Scrutable

Scrutable is a JavaScript library for accessible charts that filter each other. Every chart works from the keyboard and comes with a real data table. An app loads only the charts it uses.

An app hands over one plain table. Scrutable draws the charts and links their filters, which is often called cross-filtering. It also checks itself against part of WCAG 2.2 AA, including rules that Section 508 requires, and fixes what it can, such as a color that would be hard to see. People still have to test a page for Section 508.

Every chart can say where its numbers came from, and can be saved as a picture or a spreadsheet file.

![Two linked charts about made-up city jobs: bars for the largest departments, starting with Fire at 25,159 employees, and a line chart of the same departments over time, in the same colors.](playground/share.png)

## Get it

```bash
npm install @awrylabs/scrutable
```

It has no dependencies, and its types are included.

- **For an app with a build tool,** such as Vite, that's all. Import from `@awrylabs/scrutable`, as the examples do.
- **For a page without one,** copy `scrutable.js`, which has every chart and the Inter font, from `node_modules/@awrylabs/scrutable` into your site, with `inter-license.txt` and `LICENSE`. Import from `"./scrutable.js"`. For a map, copy the shapes it uses too, such as `us-states.js`. [Other ways to do this](npm/README.md#without-a-build-tool).
- **To build it from this repository,** you need Node 22.18 or later. Run `npm install`, then `npm run package`. The package is then in `dist/npm`, and `npm install path/to/scrutable/dist/npm` adds it to an app.

Or [see how it works in the playground](https://scrutable.awrylabs.com), a guide with charts to try and made-up data. There's more [about Scrutable](https://awrylabs.com/scrutable.html) on Awry Labs' site.

## Your first dashboard

**Send only data you're willing to show.** Anyone who can open the page can get all of it.

The page needs an empty `<div id="charts"></div>`, and this in a module script:

```js
import { dashboard, table } from "@awrylabs/scrutable";

const board = await dashboard(document.getElementById("charts"), {
  title: "Who works for the city",
  table: table({
    source: "City payroll",
    asOf: "2026-12-31",
    date: "month",
    columns: {
      month: { type: "date", label: "Month" },
      department: { type: "category", label: "Department" },
      employees: { type: "number", label: "Employees", format: ",.0f", across: "sum", overTime: "last" },
    },
  }, {
    month: ["2026-11", "2026-11", "2026-12", "2026-12"],
    department: ["Parks", "Water", "Parks", "Water"],
    employees: [40, 25, 42, null],
  }),
  views: [
    { kind: "trend", title: "Employees over time", value: "employees", by: "department" },
    { kind: "bars", title: "Largest departments", value: "employees", by: "department" },
  ],
});

const results = board.check(); // What passed, what was fixed, what failed, and how close each one came.
board.showCheck(); // The same results, as a table on the page.
```

The data can also be an object for each row, such as `[{ month: "2026-11", department: "Parks", employees: 40 }]`. Most of the examples send it that way.

**What to get right.** The first four change a number, or leave one out, without an error:

- **A percent or an average goes in `rates`,** as two totals to divide: `divide: ["answered", "calls"]`. A column of averages would be added up. For a Curve with one row for each point, a score can stay as it is, with `across: "none"`.
- **`overTime: "sum"` is for what happens,** such as sales. **`"last"` is for what you count at a moment,** such as employees. It uses only the latest date, so a name with no row there isn't shown.
- **A missing number is `null`.** In JavaScript, `Number("")` is 0. When one half of a rate is missing, send `null` for both.
- **For "per 1,000 people",** send the people in thousands.
- **A date is text without a time:** `2026-10` or `2026-10-31`. Every row needs one, unless none of the data has dates. Then leave out `date` and `overTime`.
- **An ID or a code is text,** such as `"01001"`.
- **`earlier: true` needs dates.** Every date shows at first, so nothing is earlier. Call `board.dates("2026-01", "2026-12")` after it loads.
- **Each chart outside the main import needs its own line,** such as `import "@awrylabs/scrutable/gauge"`.

**To check the result,** compare a total with your own, and look for `failed` in `board.check()`. A mistake in the settings stops with a `SpecError`, and its message says what to write.

## Examples

Each one is complete and uses made-up data. Copy the closest one, and change the data and the columns. They're tested with each version.

| To show | Start with |
| --- | --- |
| Sales by region, with a target for each | [sales-by-region-with-targets.ts](examples/sales-by-region-with-targets.ts) |
| Orders from an API | [orders-from-an-api.ts](examples/orders-from-an-api.ts) |
| A CSV file | [csv-to-dashboard.ts](examples/csv-to-dashboard.ts) |
| One percent and its target | [kpi-against-target.ts](examples/kpi-against-target.ts) |
| Data without dates | [chart-without-dates.ts](examples/chart-without-dates.ts) |
| A score as something else grows, such as learning curves | [learning-curves.ts](examples/learning-curves.ts) |
| This year against last year, and a forecast | [year-over-year-and-forecast.ts](examples/year-over-year-and-forecast.ts) |
| Averages before and after a change | [before-and-after-dumbbell.ts](examples/before-and-after-dumbbell.ts) |
| A process, and where it gets stuck | [process-bottleneck.ts](examples/process-bottleneck.ts) |
| Answers to a survey | [likert-survey-chart.ts](examples/likert-survey-chart.ts) |
| What share of the total each one is | [stacked-bar-of-shares.ts](examples/stacked-bar-of-shares.ts) |
| A short page that opens to more charts | [expanding-cards.ts](examples/expanding-cards.ts) |
| A path through several steps | [sankey-diagram.ts](examples/sankey-diagram.ts) |
| People in several groups at once | [venn-diagram-of-overlapping-groups.ts](examples/venn-diagram-of-overlapping-groups.ts) |
| How numbers are spread out, and how two go together | [distribution-box-plot-and-density.ts](examples/distribution-box-plot-and-density.ts) |
| A map that goes from states to locations | [choropleth-map.ts](examples/choropleth-map.ts) |
| A hex map, and a map colored by category | [hex-map-of-states.ts](examples/hex-map-of-states.ts) |
| Moves from state to state | [migration-flow-map.ts](examples/migration-flow-map.ts) |
| A map of your own districts | [custom-map-from-geojson.ts](examples/custom-map-from-geojson.ts) |
| Your colors, your font and your own buttons | [brand-colors-and-own-buttons.ts](examples/brand-colors-and-own-buttons.ts) |
| A dashboard written as JSON | [dashboard-from-json.ts](examples/dashboard-from-json.ts) with [dashboard.json](examples/dashboard.json) |
| React, Vue or Svelte | [dashboard-in-react-vue-or-svelte.ts](examples/dashboard-in-react-vue-or-svelte.ts) |
| A page without a build step | [without-a-build-step.html](examples/without-a-build-step.html) |
| A county map without a build step | [county-map-without-a-build-step.html](examples/county-map-without-a-build-step.html) |

[How to run one](examples/README.md).

## Which chart answers which question

| Question | Chart | `kind` | Import |
| --- | --- | --- | --- |
| How much is it in all? | Card | `number` | Main |
| Did it pass? Yes or no? | Pill | `pill` | Main |
| Which is largest? | Horizontal Bar, Vertical Bar | `bars` | Main |
| How did it change over time? | Trend | `trend` | Main |
| How did several numbers change, in the same unit? | Multi-Line | `lines` | Main |
| How did two numbers in different units change? | Dual Axis | `dual` | Main |
| Is a percent at its target? | Gauge | `gauge` | `/gauge` |
| How far over or under is it? | Level | `level` | `/level` |
| What share of the total is each one? | Stacked Bar | `stacked` | `/stacked` |
| What changed, before and after? | Before/After | `change` | `/change` |
| How are the numbers spread out? | Distribution | `distribution` | `/distribution` |
| How do two numbers go together? | Density | `density` | `/density` |
| How does a number change as another one grows? | Curve: add `along` | `curve` | `/curve` |
| How does a total split from step to step? | Sankey | `sankey` | `/sankey` |
| Where does a process get stuck? | Process Map | `process` | `/process` |
| How much do 2 or 3 groups share? | Overlap | `overlap` | `/overlap` |
| What did people answer, from disagree to agree? | Survey | `survey` | `/survey` |
| What's the number for each name, by date or by a second category? | Heat Table | `heat` | `/heat` |
| How is each name doing, on several things? | Chart Table | `table` | `/table` |
| How does one chart look for each name? | Small Multiples | `multiples` | `/multiples` |
| How can a page start short, with the detail a click away? | Expanding Card | `expand` | `/expand` |
| Where is it? | Filled Map: `places` | `map` | `/map` |
| Where is it, when small places matter too? | Tile Map: add `tiles` | `map` | `/map` |
| Which category leads in each place? | Filled Map: add `across` | `map` | `/map` |
| Where is each location? | Point Map: add `at` | `map` | `/map` |
| What goes from place to place? | Flow Map: add `to` | `map` | `/map` |
| What's inside each place? | Map Stack: `layers` | `map` | `/map` |

"Main" is `@awrylabs/scrutable`, and `/gauge` is `@awrylabs/scrutable/gauge`. A map also needs its shapes, such as `import { usStates } from "@awrylabs/scrutable/us-states"`. A target, a plan or last year can go on many of these: `target`, `compare` or `earlier: true`.

How it works, and every setting: [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md).

## Accessible charts by default

Give Scrutable a table and say which charts you want. You don't have to decide any of this:

- **Contrast.** Lines, bars and borders reach at least 3 to 1 against the background, and text 4.5 to 1. If you choose a color that's too pale, it's adjusted, and the console says what changed. Shades on maps and heat tables can be paler, and so can the thin borders of places that are only a few pixels wide, so their numbers are written out too.
- **More than color.** Lines have different marks inside as well as different colors, and every number is in words or a table.
- **Keyboard.** Anything people can click also works from the keyboard, and so do the tooltips.
- **A table and a summary.** Both are written from the data, and change with each filter.
- **One way of working.** The same buttons are in the same place on every chart, and a category keeps its color in all of them.
- **Labels that fit.** Long numbers get shorter, dates that don't fit are left out, and the smallest groups become "Others". Bars have a button that shows the rest.
- **Speed.** Based on testing on our own system, with 5 million rows and eight linked charts, 95 of 100 filter changes take about a tenth of a second or less.

**Change one thing, and the rest follows.** Pick a palette, dark mode or your own font, and every chart, table and saved picture uses it, with the contrast worked out again. To change any of these, see [every setting](docs/HOW_IT_WORKS.md).

## What it does

**The charts,** each with the short name that Scrutable uses for it:

- **Trend:** a line chart, with a line for each name. **Multi-Line** has several numbers on one scale, and **Dual Axis** is a line chart with a second y-axis.
- **Horizontal Bar** and **Vertical Bar:** a bar chart, and a column chart.
- **Stacked Bar:** one bar split by category, such as 80% full time and 20% part time (a 100% stacked bar chart, or part-to-whole chart). It lies across or stands up, and does the job of a pie chart in less room.
- **Card:** a single number, also called a KPI card. **Pill** is a status badge, for pass or fail, yes or no, or not known.
- **Gauge:** a gauge chart, or KPI gauge. **Level** shows how far one number is from its target, like the bubble in a builder's level. It can do some of the work of a bullet chart.
- **Before/After:** a dumbbell chart (also called a dumbbell plot or a connected dot plot), with two dots for each name, a line between them and every number beside it.
- **Overlap:** an overlap donut, which works like a Venn diagram with numbers.
- **Distribution:** how numbers are spread out (a density plot), instead of a histogram, with a box plot (box-and-whisker plot) over it if you like.
- **Curve:** lines along a number in place of dates (an XY line chart), such as a learning curve, a dose and its response, or a score at each setting. Points are placed by value, on a linear or logarithmic scale.
- **Density:** a density field, which is a 2D density plot that keeps the outliers as dots. It's for when a scatter plot would have too many points to read (overplotting). It also describes its shape in words and in a table.
- **Sankey:** a Sankey diagram (also called a flow diagram, and close to an alluvial diagram). It follows a total from the names in one column to the names in the next. Choosing a name leaves only what goes to and from it, all the way across.
- **Process Map:** a process flow with a box for each phase, in order. Its height is how many are there now, and its width is how long the phase takes on average, so a bottleneck is easy to see. Scrutable can work both out from a list of when each item arrived in each phase. It can play, too, with bubbles that go from phase to phase.
- **Survey:** a Likert chart for survey answers, with a small bar for each answer, or bars on both sides of a line (a diverging stacked bar chart), with neutral across the middle and "Not applicable" counted apart.
- **Heat Table:** a highlight table, which is a real table with its cells shaded by value, like a heat map that keeps its numbers. It's for names over time or two categories at once, and nothing depends on telling shades apart.
- **Chart Table:** a table with sparklines, or with small bars, gauges, levels, distributions and more, where every small chart also has its value as text. Clicking one opens all of it, as large as the window.
- **Small Multiples:** the same small chart, once for each name (also called a trellis chart, or faceted or panel charts).
- **Expanding Card:** a row with words, or small charts and numbers, and a button that opens a set of whole charts (a drill-down, or an accordion). It opens in place, or as a pop-up.

**The maps,** alone or in layers:

- **Filled Map:** a choropleth map, which shades each place by its number, or gives it the color of its largest category (a categorical map).
- **Tile Map:** every place the same size, as hexagons (a hexagon map, or hex map), circles or squares (a tile grid map), so a small state is as easy to see as a large one.
- **Point Map:** a bubble map, with a dot at each latitude and longitude, sized by its number, or shaded when it's a rate, such as a percent.
- **Flow Map:** an origin-destination map, with an arrow for each of the largest flows between places, such as migration between states. Each place is shaded by its net: what came in, minus what went out. In a Map Stack, choosing a state shows the flows between its counties.
- **Map Stack:** a drill-down map made of layers, such as states, then counties as hexagons, then a point for each location. Choosing a place goes in to the next layer. Your data only needs a latitude and longitude for each location, or the names of the places in the last layer, such as counties.
- **Their shapes:** US states and counties, metro areas and congressional districts come with Scrutable, or bring your own as GeoJSON or a shapefile. Every place has its name and number for a screen reader, and arrow keys go from one to the next.

**In every chart:**

- **Your layout:** each chart can be a third, half or all of a row wide, and short, medium or tall. People can make any chart as large as the window.
- **Linked filters:** choosing a name in one chart filters every chart to it. People can pick several names from a menu, search the names in every chart, and type, drag or pick a date range.
- **Dynamic titles:** a title can follow the filters. `Population: {state}` reads "Population: All states", then "Population: New Hampshire" once someone chooses it.
- **A play button** on charts over time, such as line charts (an animated line chart). A bar moves through the dates, and every other chart shows that date's numbers.
- **Dates by day, week, month, quarter or year.** One setting joins them for the date filter, the play button and charts over time.
- **Comparisons:** targets, plans, the same dates a year earlier (year-over-year), and projections with confidence ranges.
- **A zero baseline when it helps:** a line chart's scale starts at zero unless that would flatten the changes. The chart says when zero is left out (a truncated y-axis), and you can choose.
- **Tooltips** that work with a mouse, touch or the keyboard.
- **A table for every chart,** and a summary in words, in Info and for screen readers.
- **A 508 checker** for each chart, and for the whole dashboard, where it also checks zoom. Its table shows how close each number is to what's needed, such as contrast and control size.
- **Exports** as PNG, SVG, animated GIF or CSV, with the filters and source in the file.
- **Setup code,** if you turn it on: each chart's menu can show [the code to make one like it](docs/HOW_IT_WORKS.md#let-people-see-how-a-chart-is-made).
- **The reader's own settings:** light and dark, high contrast, patterns on colors, forced colors, and less movement (`prefers-reduced-motion`).
- **Seven color palettes,** or your own colors, adjusted to a contrast of at least 3 to 1. A category has the same color in every chart, and you can choose it.
- **Your own font,** or Inter, which comes with it, or the one the reader's device uses. Load yours on your page, and name it with `look: { font: "Your Font" }`.
- **Hidden small counts,** when the data asks for it. This is for presentation, and it [doesn't protect the data](docs/HOW_IT_WORKS.md#hide-small-counts).

**When to use it:** you have one table, and people need to explore it by keyboard, mouse or touch, with a table and a summary for screen readers.

**When not to:** you need a map with streets, or a scatter plot with every dot.

## What the 508 check gives back

`check()` gives back a list with one entry for each rule, such as:

```js
[
  { result: "passed", rule: "Text contrast", standard: "1.4.3 Contrast (minimum)", in508: true, detail: "29 pieces of text pass.",
    measure: { value: 5.39, target: 4.5, said: "5.38 to 1", needs: "needs 4.5" } }, // Its value has more decimals than this.
  { result: "passed", rule: "Keyboard reach", standard: "2.1.1 Keyboard", in508: true, detail: "15 controls took focus.",
    measure: { value: 15, target: 15, said: "15 of 15", needs: "needs all" } },
  { result: "passed", rule: "Heading order", standard: "1.3.1 Info and relationships", in508: true, detail: "3 headings, with no level skipped." },
  // and 18 more
]
```

## Load only the charts you use

The npm package comes in pieces. The main import is 108 KB zipped, and has bars, line charts, single numbers, pills, filters, tables, exports and the 508 check. Each other chart is one more line, such as `import "@awrylabs/scrutable/map"`, and most add 3 to 10 KB. Everything together is 265 KB. [Every import and its size](docs/HOW_IT_WORKS.md#add-the-charts-you-need).

## Run the sample page and the playground

```bash
npm run proof
```

Then open http://127.0.0.1:8010 for a sample dashboard, or http://127.0.0.1:8010/playground/ for the playground. To work on Scrutable itself, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Version and testing

**Version 2.15.0.** [What changed in each version](CHANGELOG.md). [Vision and plan](docs/VISION.md). The goal is a chart you can read in five seconds. The charts are tested in Chromium (the browser behind Chrome and Edge), Firefox and WebKit (the engine behind Safari), and version 2.1.0 was checked in Safari on a simulated iPhone. Testing with people, including those who use a screen reader every day, is still to come.

## License

[MIT](LICENSE). The Inter font has its own license. The boundaries of US states, counties, metro areas and districts are from the US Census Bureau.
