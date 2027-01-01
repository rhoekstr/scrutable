# Scrutable

Scrutable is a JavaScript library for accessible charts that filter each other. Every chart works from the keyboard and comes with a real data table. An app loads only the charts it uses.

An app hands over one plain table. Scrutable draws the charts and links their filters, which is often called cross-filtering. It also checks itself against part of WCAG 2.2 AA, including rules that Section 508 requires, and fixes what it can, such as a color that would be hard to see. People still have to test a page for Section 508.

Every chart can say where its numbers came from, and can be saved as a picture or a spreadsheet file.

**Version 2.7.0.** [What changed in each version](CHANGELOG.md). The code is private for now, and the playground is public. The goal is a chart you can read in five seconds. The charts are tested in Chromium (the browser behind Chrome and Edge), Firefox and WebKit (the engine behind Safari), and version 2.1.0 was checked in Safari on a simulated iPhone. Testing with people, including those who use a screen reader every day, is still to come. [The plan](docs/PLAN.md) says what comes next.

![Two linked charts about made-up city jobs: a gauge that shows 94.2% of jobs filled, past a target of 90%, and a line chart of employees over time by department.](playground/share.png)

## Accessible charts by default

Give Scrutable a table and say which charts you want. You don't have to decide any of this:

- **Contrast.** Lines, bars and borders reach at least 3 to 1 against the background, and text 4.5 to 1. If you choose a color that's too pale, it's adjusted, and the console says what changed. Shades on maps and heat tables can be paler, so their numbers are written out too.
- **More than color.** Lines have different marks inside as well as different colors, and every number is in words or a table.
- **Keyboard.** Anything people can click also works from the keyboard, and so do the tooltips.
- **A table and a summary.** Both are written from the data, and change with each filter.
- **One way of working.** The same buttons are in the same place on every chart, and a category keeps its color in all of them.
- **Labels that fit.** Long numbers get shorter, dates that don't fit are left out, and the smallest groups become "Others".
- **Speed.** Based on testing on our own system, with 5 million rows and eight linked charts, 95 of 100 filter changes take about a tenth of a second or less.

**Change one thing, and the rest follows.** Pick a palette, dark mode or your own font, and every chart, table and saved picture uses it, with the contrast worked out again. To change any of these, see [every setting](docs/HOW_IT_WORKS.md).

## What it does

**The charts,** each with the short name that Scrutable uses for it:

- **Trend:** a line chart, with a line for each name. **Multi-Line** has several numbers on one scale, and **Dual Axis** is a line chart with a second y-axis.
- **Horizontal Bar** and **Vertical Bar:** a bar chart, and a column chart.
- **Card:** a single number, also called a KPI card. **Pill** is a status badge, for pass or fail, yes or no, or not known.
- **Gauge:** a gauge chart, or KPI gauge. **Level** shows how far one number is from its target, like the bubble in a builder's level. It can do some of the work of a bullet chart.
- **Before/After:** a dumbbell chart (also called a dumbbell plot or a connected dot plot), with two dots for each name, a line between them and every number beside it.
- **Overlap:** an overlap donut, which works like a Venn diagram with numbers.
- **Distribution:** how numbers are spread out (a density plot), instead of a histogram, with a box plot (box-and-whisker plot) over it if you like.
- **Density:** a density field, which is a 2D density plot that keeps the outliers as dots. It's for when a scatter plot would have too many points to read (overplotting). It also describes its shape in words and in a table.
- **Sankey:** a Sankey diagram (also called a flow diagram, and close to an alluvial diagram). It follows a total from the names in one column to the names in the next. Choosing a name leaves only what goes to and from it, all the way across.
- **Process Map:** a process flow with a box for each phase, in order. Its height is how many are there now, and its width is how long the phase takes on average, so a bottleneck is easy to see. Scrutable can work both out from a list of when each item arrived in each phase. It can play, too, with bubbles that go from phase to phase.
- **Survey:** a Likert chart for survey answers, with a small bar for each answer, or bars on both sides of a line (a diverging stacked bar chart), with neutral across the middle and "Not applicable" counted apart.
- **Heat Table:** a highlight table, which is a real table with its cells shaded by value, like a heat map that keeps its numbers. It's for names over time or two categories at once, and nothing depends on telling shades apart.
- **Chart Table:** a table with sparklines, or with small bars, gauges, levels, distributions and more, where every small chart also has its value as text. Clicking one opens all of it, as large as the window.
- **Small Multiples:** the same small chart, once for each name (also called a trellis chart, or faceted or panel charts).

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
- **The reader's own settings:** light and dark, high contrast, patterns on colors, forced colors, and less movement (`prefers-reduced-motion`).
- **Seven color palettes,** or your own colors, adjusted to a contrast of at least 3 to 1. A category has the same color in every chart, and you can choose it.
- **Your own font,** or Inter, which comes with it, or the one the reader's device uses. Load yours on your page, and name it with `look: { font: "Your Font" }`.
- **Hidden small counts,** when the data asks for it. This is for presentation, and it [doesn't protect the data](docs/HOW_IT_WORKS.md#hide-small-counts).

**When to use it:** you have one table, and people need to explore it by keyboard, mouse or touch, with a table and a summary for screen readers.

**When not to:** you need a map with streets, or a scatter plot with every dot.

## Try it

Try it online at https://scrutable.awrylabs.com, with made-up data. There's more [about Scrutable](https://awrylabs.com/scrutable.html) on Awry Labs' site. To run it yourself, you need Node 22.18 or later.

```bash
npm install
```

```bash
npm run proof
```

Then open http://127.0.0.1:8010 for an example, or http://127.0.0.1:8010/playground/ for the playground.

## Use it

**Send only data you're willing to show.** Anyone who can open the page can get all of it.

Scrutable isn't on npm yet. Run `npm run build`, then copy `dist/scrutable.js`, which has every chart, `dist/scrutable-worker.js`, `dist/inter-license.txt` and `LICENSE` into your site. The last two are the licenses for the font and for Scrutable. For a map, copy the shapes it uses too, such as `dist/us-states.js`. The page needs an empty `<div id="charts"></div>`, and this in a module script:

```js
import { dashboard, table } from "./scrutable.js";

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
  worker: "scrutable-worker.js", // Counts in the background. The address is relative to the page.
  views: [
    { kind: "trend", title: "Employees over time", value: "employees", by: "department" },
    { kind: "bars", title: "Largest departments", value: "employees", by: "department" },
  ],
});

const results = board.check(); // What passed, what was fixed, what failed, and how close each one came.
board.showCheck(); // The same results, as a table on the page.
```

`check()` gives back a list with one entry for each rule, such as:

```js
[
  { result: "passed", rule: "Text contrast", standard: "1.4.3 Contrast (minimum)", in508: true, detail: "29 pieces of text pass.",
    measure: { value: 5.39, target: 4.5, said: "5.38 to 1", needs: "needs 4.5" } }, // Its value has more decimals than this.
  { result: "passed", rule: "Keyboard reach", standard: "2.1.1 Keyboard", in508: true, detail: "16 controls took focus.",
    measure: { value: 16, target: 16, said: "16 of 16", needs: "needs all" } },
  { result: "passed", rule: "Heading order", standard: "1.3.1 Info and relationships", in508: true, detail: "3 headings, with no level skipped." },
  // and 18 more
]
```

How it works, and every setting: [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md).

### Load only the charts you need

The npm package comes in pieces. The main import is 101 KB zipped, and has bars, line charts, single numbers, pills, filters, tables, exports and the 508 check. Each other chart is one more line, such as `import "@awrylabs/scrutable/map"`, and most add 3 to 10 KB. Everything together is 245 KB. [Every import and its size](docs/HOW_IT_WORKS.md#add-the-charts-you-need).

## License

[MIT](LICENSE). The Inter font has its own license. The boundaries of US states, counties, metro areas and districts are from the US Census Bureau.
