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

Or [see how it works in the playground](https://scrutable.awrylabs.com), a guide with charts to try and made-up data. Or try the dashboard builder, an early beta, to [build a dashboard from your own CSV](https://scrutable.awrylabs.com/builder/) in your browser, and copy its code. There's more [about Scrutable](https://awrylabs.com/scrutable.html) on Awry Labs' site.

## Your first dashboard

**Using an AI coding agent?** Have it read [Make a dashboard with an AI coding agent](https://github.com/rhoekstr/scrutable/blob/main/docs/ai-agents.md), also in the package at `node_modules/@awrylabs/scrutable/AI_AGENTS.md`. It goes from a CSV or JSON file to a checked dashboard, with complete examples.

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

Choose Parks in the bars, and the line chart shows only Parks. Water says "No data" for December, because its number is `null`. [What each column setting means](docs/your-data.md#the-table).

### What to get right

The first four change a number, or leave one out, without an error:

- **A percent or an average goes in as two totals,** in `rates`: `divide: ["answered", "calls"]`. A column of averages would be added up. For a Curve with one row for each point, a score can stay as it is, with `across: "none"`.
- **A missing number is `null`.** In JavaScript, `Number("")` is 0.
- **`overTime: "sum"` is for what happens,** such as sales. **`"last"` is for what you count at a moment,** such as employees. It uses only the latest date, so a name with no row there isn't shown.
- **For "per 1,000 people",** send the people in thousands.
- **A date is text without a time:** `2026-10` or `2026-10-31`. Every row needs one, unless none of the data has dates. Then leave out `date` and `overTime`.
- **An ID or a code is text,** such as `"01001"`.
- **`earlier: true` needs dates.** Every date shows at first, so nothing is earlier. Call `board.dates("2026-01", "2026-12")` after it loads.
- **Each chart outside the main import needs its own line,** such as `import "@awrylabs/scrutable/gauge"`.

**To check the result,** compare a total with your own, and look for `failed` in `board.check()`. A mistake in the settings stops with a `SpecError`, and its message says what to write.

## Chart types and when to use them

| Question | Chart | Also called | `kind` | Import |
| --- | --- | --- | --- | --- |
| How much is it in all? | Card | a KPI card | `number` | Main |
| Did it pass? Yes or no? | Pill | a status badge | `pill` | Main |
| Is it at its target? | Gauge | a KPI gauge | `gauge` | `/gauge` |
| How far over or under is it? | Level | does some of a bullet chart's work | `level` | `/level` |
| Which is largest? | Horizontal Bar, Vertical Bar | a bar chart, a column chart | `bars` | Main |
| What share of the total is each one? | Stacked Bar | a 100% stacked bar, a part-to-whole chart. It does a pie chart's job in less room | `stacked` | `/stacked` |
| How did it change over time? | Trend | a line chart | `trend` | Main |
| How did several numbers change, in the same unit? | Multi-Line | a multi-series line chart | `lines` | Main |
| How did two numbers in different units change? | Dual Axis | a line chart with a second y-axis | `dual` | Main |
| What changed, before and after? | Before/After | a dumbbell chart, a connected dot plot | `change` | `/change` |
| How are the numbers spread out? | Distribution | a density plot, in place of a histogram. A box plot can go over it | `distribution` | `/distribution` |
| How do two numbers go together? | Density | a 2D density plot, for when a scatter plot has too many points | `density` | `/density` |
| How does a number change as another one grows? | Curve: add `along` | an XY line chart, a learning curve | `curve` | `/curve` |
| How does a total split from step to step? | Sankey | a flow diagram, close to an alluvial diagram | `sankey` | `/sankey` |
| Where does a process get stuck? | Process Map | a process flow that shows the bottleneck | `process` | `/process` |
| How much do 2 or 3 groups share? | Overlap | a Venn diagram with numbers | `overlap` | `/overlap` |
| What did people answer, from disagree to agree? | Survey | a Likert chart, a diverging stacked bar chart | `survey` | `/survey` |
| What's the number for each name, by date or by a second category? | Heat Table | a highlight table, a heat map that keeps its numbers | `heat` | `/heat` |
| How is each name doing, on several things? | Chart Table | a table with sparklines | `table` | `/table` |
| How does one chart look for each name? | Small Multiples | a trellis chart, a faceted chart | `multiples` | `/multiples` |
| How can a page start short, with the detail a click away? | Expanding Card | a drill-down, an accordion | `expand` | `/expand` |
| Where is it? | Filled Map: `places` | a choropleth map | `map` | `/map` |
| Where is it, when small places matter too? | Tile Map: add `tiles` | a hex map, a tile grid map | `map` | `/map` |
| Which category leads in each place? | Filled Map: add `across` | a categorical map | `map` | `/map` |
| Where is each location? | Point Map: add `at` | a bubble map | `map` | `/map` |
| What goes from place to place? | Flow Map: add `to` | an origin-destination map | `map` | `/map` |
| What's inside each place? | Map Stack: `layers` | a drill-down map | `map` | `/map` |

"Main" is `@awrylabs/scrutable`, and `/gauge` is `@awrylabs/scrutable/gauge`. A target, a plan or last year can go on many of these: `target`, `compare` or `earlier: true`. [How to make each one](docs/charts.md).

**Almost every chart can also** be a third, half or all of a row wide, open as large as the window, show its table, say where its numbers came from, and be saved as PNG, SVG or CSV. Charts that move when they load can be saved as an animated GIF too. [What each button does](docs/buttons.md). Charts over time have a play button that moves the whole dashboard through the dates.

**Use something else** for a map with streets, or a scatter plot with every dot.

## How to make charts accessible

Give Scrutable a table and say which charts you want. You don't have to decide any of this:

- **Contrast.** Lines, bars and borders reach at least 3 to 1 against the background, and text 4.5 to 1. If you choose a color that's too pale, it's adjusted, and the console says what changed. Shades on maps and heat tables can be paler, and so can the thin borders of places that are only a few pixels wide, so their numbers are written out too.
- **More than color.** Lines have different marks inside as well as different colors, and every number is in words or a table.
- **Keyboard.** Anything people can click also works from the keyboard, and so do the tooltips.
- **A table and a summary.** Both are written from the data, and change with each filter.
- **One way of working.** The same buttons are in the same place on every chart, and a category keeps its color in all of them.
- **Labels that fit.** Long numbers get shorter, dates that don't fit are left out, and the smallest groups become "Others". Bars have a button that shows the rest.
- **Speed.** Based on testing on our own system, with 5 million rows and eight linked charts, 95 of 100 filter changes take about a tenth of a second or less.

**Change one thing, and the rest follows.** Pick a palette, dark mode or your own font, and every chart, table and saved picture uses it, with the contrast worked out again. [How to change them](docs/looks.md).

**A 508 check is built in.** People can run it from each chart's Menu, and `board.check()` gives a test the same results: what passed, what was fixed, what failed, and how close each one came. [What it checks, and what people still have to](docs/accessibility.md).

**Each chart can also show its own code,** so people can learn from one they like. It's off until you [turn it on](docs/buttons.md#let-people-see-how-a-chart-is-made).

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
| A map that goes from states to counties to cities, by name | [map-from-states-to-counties-to-cities.ts](examples/map-from-states-to-counties-to-cities.ts) |
| A hex map, and a map colored by category | [hex-map-of-states.ts](examples/hex-map-of-states.ts) |
| Moves from state to state | [migration-flow-map.ts](examples/migration-flow-map.ts) |
| A map of your own districts | [custom-map-from-geojson.ts](examples/custom-map-from-geojson.ts) |
| Your colors, your font and your own buttons | [brand-colors-and-own-buttons.ts](examples/brand-colors-and-own-buttons.ts) |
| A dashboard written as JSON | [dashboard-from-json.ts](examples/dashboard-from-json.ts) with [dashboard.json](examples/dashboard.json) |
| React, Vue or Svelte | [dashboard-in-react-vue-or-svelte.ts](examples/dashboard-in-react-vue-or-svelte.ts) |
| A dashboard that people build themselves (early beta) | [dashboard-builder.ts](examples/dashboard-builder.ts) |
| A page without a build step | [without-a-build-step.html](examples/without-a-build-step.html) |
| A county map without a build step | [county-map-without-a-build-step.html](examples/county-map-without-a-build-step.html) |

[How to run one](examples/README.md).

## How to make a map

```js
import "@awrylabs/scrutable/map";
import { usStates } from "@awrylabs/scrutable/us-states";

// In your dashboard's views:
{ kind: "map", title: "Visits by state", value: "visits", by: "state", places: usStates }
```

Each row needs the name of a state. With a latitude and a longitude for each row, one map can open from states to counties to dots, and bars beside it go where it goes. With where each thing came from and went, it draws arrows. US states and counties, metro areas and congressional districts come with Scrutable, or bring your own shapes as GeoJSON or a shapefile. [All the ways to make one](docs/maps.md).

## Learn more

| To | Read |
| --- | --- |
| Have an AI coding agent make one | [Make a dashboard with an AI coding agent](docs/ai-agents.md) |
| Get your data ready | [Your data](docs/your-data.md) |
| Put charts together for a survey, a process, a target and more | [Use cases](docs/use-cases.md) |
| Make each type of chart | [Charts](docs/charts.md) |
| Make a map | [Maps](docs/maps.md) |
| See how filters, dates and the play button work | [Filters and dates](docs/filters-and-dates.md) |
| Add a target, a plan or last year | [Targets and scales](docs/targets-and-scales.md) |
| Write titles, tooltips and sentences that follow the filters | [Titles and words](docs/titles-and-words.md) |
| Change the colors, the font or the movement | [Looks](docs/looks.md) |
| Save a chart as a picture or a file, or show its code | [Buttons](docs/buttons.md) |
| Check charts against Section 508 and WCAG | [Accessibility](docs/accessibility.md) |
| Make a dashboard without code, or read a CSV file | [The dashboard builder](docs/builder.md), an early beta |
| Look up a setting | [Every setting](docs/options.md) |

## Load only the charts you use

The npm package comes in pieces. The main import is 112 KB zipped, and has bars, line charts, single numbers, pills, filters, tables, exports and the 508 check. Each other chart is one more line, such as `import "@awrylabs/scrutable/map"`, and most add 3 to 10 KB. Every chart together, with the font, is 270 KB. [Every import and its size](docs/options.md#add-the-charts-you-need).

## Run the sample page and the playground

```bash
npm run proof
```

Then open http://127.0.0.1:8010 for a sample dashboard, http://127.0.0.1:8010/playground/ for the playground, or http://127.0.0.1:8010/playground/builder/ for the builder. To work on Scrutable itself, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Version and testing

**Version 2.20.0.** [What changed in each version](CHANGELOG.md). [Vision and plan](docs/VISION.md). The charts are tested in Chromium (the browser behind Chrome and Edge), Firefox and WebKit (the engine behind Safari), and version 2.1.0 was checked in Safari on a simulated iPhone. Testing with people, including those who use a screen reader every day, is still to come.

## License

[MIT](LICENSE). The Inter font has its own license. The boundaries of US states, counties, metro areas and districts are from the US Census Bureau.
