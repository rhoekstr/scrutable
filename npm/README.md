# Scrutable

Scrutable is a JavaScript library for accessible charts that filter each other. Every chart works from the keyboard and comes with a real data table. An app loads only the charts it uses.

An app hands over one plain table. Scrutable draws the charts and links their filters, which is often called cross-filtering. It also checks itself against part of WCAG 2.2 AA, and fixes what it can, such as a color that would be hard to see. People still have to test a page for Section 508.

![Two linked charts about made-up city jobs: bars for the largest departments, starting with Fire at 25,159 employees, and a line chart of the same departments over time, in the same colors.](https://scrutable.awrylabs.com/share.png)

**[See how it works in the playground](https://scrutable.awrylabs.com)**, a guide with charts to try and made-up data. There's more about [what it does, with pictures](https://awrylabs.com/scrutable.html).

## Install it

```bash
npm install @awrylabs/scrutable
```

It has no dependencies, and its types are included. This needs a build tool that finds npm packages, such as Vite. For a page without one, see "Without a build tool" below.

## Your first dashboard

**Send only data you're willing to show.** Anyone who can open the page can get all of it.

The page needs an empty `<div id="charts"></div>`, and this:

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
| Sales by region, with a target for each | `examples/sales-by-region-with-targets.ts` |
| Orders from an API | `examples/orders-from-an-api.ts` |
| A CSV file | `examples/csv-to-dashboard.ts` |
| One percent and its target | `examples/kpi-against-target.ts` |
| Data without dates | `examples/chart-without-dates.ts` |
| A score as something else grows, such as learning curves | `examples/learning-curves.ts` |
| This year against last year, and a forecast | `examples/year-over-year-and-forecast.ts` |
| Averages before and after a change | `examples/before-and-after-dumbbell.ts` |
| A process, and where it gets stuck | `examples/process-bottleneck.ts` |
| Answers to a survey | `examples/likert-survey-chart.ts` |
| What share of the total each one is | `examples/stacked-bar-of-shares.ts` |
| A short page that opens to more charts | `examples/expanding-cards.ts` |
| A path through several steps | `examples/sankey-diagram.ts` |
| People in several groups at once | `examples/venn-diagram-of-overlapping-groups.ts` |
| How numbers are spread out, and how two go together | `examples/distribution-box-plot-and-density.ts` |
| A map that goes from states to locations | `examples/choropleth-map.ts` |
| A hex map, and a map colored by category | `examples/hex-map-of-states.ts` |
| Moves from state to state | `examples/migration-flow-map.ts` |
| A map of your own districts | `examples/custom-map-from-geojson.ts` |
| Your colors, your font and your own buttons | `examples/brand-colors-and-own-buttons.ts` |
| A dashboard written as JSON | `examples/dashboard-from-json.ts` with `examples/dashboard.json` |
| React, Vue or Svelte | `examples/dashboard-in-react-vue-or-svelte.ts` |
| A page without a build step | `examples/without-a-build-step.html` |
| A county map without a build step | `examples/county-map-without-a-build-step.html` |

They're in `node_modules/@awrylabs/scrutable`, and `GUIDE.md` there has every setting.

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

Two charts can share some code, and an app loads that once, so together they add less than this.

### Setup code

Each chart's Menu can show the code to make one like it. It's off until you turn it on:

```js
import "@awrylabs/scrutable/setup";

await dashboard(place, { title: "Visits", table: visits, views, menu: { setup: true } });
```

### Without a build tool

Copy files from `node_modules/@awrylabs/scrutable` to your site, and load them in a module script:

- **Everything in one file:** `scrutable.js` has every chart and the font. Import from `"./scrutable.js"`. For a map, copy its shapes too, such as `us-states.js`.
- **Only what you use:** copy `index.js`, each chart's file, such as `map.js`, and the whole `shared` folder beside them. Import `dashboard` from `"./index.js"`. `examples/county-map-without-a-build-step.html` does this.

### Large tables

Copy `node_modules/@awrylabs/scrutable/scrutable-worker.js` to your site, and add its address: `worker: "/scrutable-worker.js"`. Counting then runs in the background, so the page doesn't freeze. Copy it again with each new version.

## Accessible charts by default

Give Scrutable a table and say which charts you want. You don't have to decide any of this:

- **Contrast.** Lines, bars and borders reach at least 3 to 1 against the background, and text 4.5 to 1. If you choose a color that's too pale, it's adjusted, and the console says what changed. Shades on maps and heat tables can be paler, so their numbers are written out too.
- **More than color.** Lines have different marks inside as well as different colors, and every number is in words or a table.
- **Keyboard.** Anything people can click also works from the keyboard, and so do the tooltips.
- **A table and a summary.** Both are written from the data, and change with each filter.
- **One way of working.** The same buttons are in the same place on every chart, and a category keeps its color in all of them.
- **Labels that fit.** Long numbers get shorter, dates that don't fit are left out, and the smallest groups become "Others". Bars have a button that shows the rest.
- **Speed.** Based on testing on our own system, with 5 million rows and eight linked charts, 95 of 100 filter changes take about a tenth of a second or less.

**Change one thing, and the rest follows.** Pick a palette, dark mode or your own font, and every chart, table and saved picture uses it, with the contrast worked out again. To change any of these, see `GUIDE.md`, which comes with the package and has every setting.

## What it does

- **Charts:** line charts, dual-axis charts, bars across or upright, single numbers, gauges, levels, and an overlap donut, which works like a Venn diagram with numbers.
- **Shares of a total:** one bar split by category (a 100% stacked bar chart, or part-to-whole chart). It does the job of a pie chart in less room.
- **How a number changes as another one grows:** lines along a number, such as learning curves, on a linear or logarithmic scale.
- **How numbers are spread out:** density plots with box plots over them, and 2D density plots that keep the outliers as dots.
- **How things flow:** Sankey diagrams.
- **A process map:** a box for each phase of a process. Its height is how many are there now, and its width is how long the phase takes on average. `phasesFrom()` works both out from a list of when each item arrived in each phase. It can play, too, with bubbles that go from phase to phase.
- **Likert charts for survey answers:** a small bar for each answer, or bars on both sides of a line (a diverging stacked bar chart). "Not applicable" is counted apart.
- **Before and after:** a dumbbell chart (or connected dot plot), with two dots for each name and a line between them.
- **Heat Table** (a highlight table): a real table with its cells shaded by value, like a heat map that keeps its numbers, for names over time or two categories at once.
- **Filled Map** (a choropleth map) shades each place by its number, or gives it the color of its largest category. US states, counties, metro areas and congressional districts come with it, or bring your own shapes as GeoJSON or a shapefile. Each place has its name and number for a screen reader, and arrow keys go from one to the next.
- **Flow Map:** an origin-destination map, with an arrow for each of the largest flows between places, such as migration between states. Each place is shaded by its net: what came in, minus what went out. In a Map Stack, choosing a state shows the flows between its counties.
- **Map Stack** (a drill-down map, or zoom map) is a map made of layers, such as states, then counties as hexagons, then a point for each location. Choosing a place goes in to the next layer. Your data needs a latitude and longitude for each location, or the names of the places in the last layer.
- **Point Map** (a bubble map) puts a dot at each latitude and longitude, sized by its number, or shaded when it's a rate, such as a percent. A second number can set the shade. Every number is in its table too.
- **Tile Map** (a hex map, or tile grid map) draws every place the same size, so a small state is as easy to see as a large one.
- **A table with sparklines** or other small charts, where every small chart also has its value as text. Clicking one opens all of it.
- **Status badges** (pills) for pass or fail, yes or no, or not known, on their own or in a table.
- **Small multiples** (also called a trellis chart, or faceted or panel charts): the same small chart, once for each name.
- **Expanding cards:** a row with words, or small charts and numbers, and a button that opens a set of whole charts (a drill-down, or an accordion), in place or as a pop-up.
- **Linked filters:** choosing a name in one chart filters every chart to it. People can pick several names from a menu, search the names in every chart, and type, drag or pick a date range.
- **Dynamic titles:** a title can follow the filters. `Population: {state}` reads "Population: All states", then "Population: New Hampshire" once someone chooses it.
- **A play button** on charts over time (an animated line chart), which moves every chart through the dates.
- **Dates by day, week, month, quarter or year.** One setting joins them for the date filter, the play button and charts over time.
- **Comparisons:** targets, plans, year-over-year, and projections with confidence ranges.
- **A zero baseline when it helps:** a line chart's scale starts at zero unless that would flatten the changes. The chart says when zero is left out (a truncated y-axis), and you can choose.
- **For every chart:** a table, a summary in words, tooltips by keyboard, mouse or touch, and exports as PNG, SVG, animated GIF or CSV. If you turn it on, its menu can also show the code to make a chart like it.
- **Your look:** seven color palettes or your own colors, and the device's font, Inter or your own. Load your font on the page, and name it with `look: { font: "Your Font" }`.
- **For the reader:** light and dark, high contrast, patterns on colors, and less movement.

## When not to use it

You need a map with streets, or a scatter plot with every dot.

## Testing

The charts are tested in Chromium (the browser behind Chrome and Edge), Firefox and WebKit (the engine behind Safari), and version 2.1.0 was checked in Safari on a simulated iPhone. Testing with people who use a screen reader every day is still to come.

## License

MIT. The Inter font has its own license, in `inter-license.txt`. The boundaries are from the US Census Bureau. If you import `/inter` or `/all`, or copy `scrutable.js` to your site, put `inter-license.txt` and `LICENSE` on your site too.

Made by [Awry Labs](https://awrylabs.com/scrutable.html).
