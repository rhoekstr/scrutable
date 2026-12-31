# Scrutable

Scrutable is a JavaScript library for accessible charts that filter each other. Every chart works from the keyboard and comes with a real data table.

An app hands over one plain table. Scrutable draws the charts and links their filters, which is often called cross-filtering. It also checks itself against part of WCAG 2.2 AA, and fixes what it can, such as a color that would be hard to see. People still have to test a page for Section 508.

![Two linked charts about made-up city jobs: a gauge that shows 94.2% of jobs filled, past a target of 90%, and a line chart of employees over time by department.](https://scrutable.awrylabs.com/share.png)

**[Try it in the playground](https://scrutable.awrylabs.com)**, with made-up data. There's more about [what it does, with pictures](https://awrylabs.com/scrutable.html).

## Install it

```bash
npm install @awrylabs/scrutable
```

It has no dependencies, and its types are included.

## Use it

**Send only data you're willing to show.** Anyone who can open the page can get all of it.

This needs a build tool that finds npm packages, such as Vite. Without one, copy `scrutable.js` from `node_modules/@awrylabs/scrutable` to your site, and import from `"./scrutable.js"` in a module script.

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

**For large tables,** copy `node_modules/@awrylabs/scrutable/scrutable-worker.js` to your site, and add its address: `worker: "/scrutable-worker.js"`. Counting then runs in the background, so the page doesn't freeze. Copy it again with each new version.

**For a map,** each set of shapes is in a file of its own: `import { usStates } from "@awrylabs/scrutable/us-states"`. There are also `us-counties`, `us-metro-areas` and `us-congress`. Without a build tool, copy the file to your site too, and import from `"./us-states.js"`.

**Every setting** is in `GUIDE.md`, which comes with the package.

## What it does

- **Charts:** line charts, dual-axis charts, bars across or upright, single numbers, gauges, levels, and an overlap donut, which works like a Venn diagram with numbers.
- **How numbers are spread out:** density plots with box plots over them, and 2D density plots that keep the outliers as dots.
- **How things flow:** Sankey diagrams.
- **A process map:** a box for each phase of a process. Its height is how many are there now, and its width is how long the phase takes on average. `phasesFrom()` works both out from a list of when each item arrived in each phase.
- **Likert charts for survey answers:** a small bar for each answer, or bars on both sides of a line (a diverging stacked bar chart). "Not applicable" is counted apart.
- **Before and after:** a dumbbell chart (or connected dot plot), with two dots for each name and a line between them.
- **A highlight table** (or heat table): a real table with its cells shaded by value, like a heat map that keeps its numbers, for names over time or two categories at once.
- **A choropleth map** shades each place by its number, or gives it the color of its largest category. US states, counties, metro areas and congressional districts come with it, or bring your own shapes as GeoJSON or a shapefile. Each place has its name and number for a screen reader, and arrow keys go from one to the next.
- **A drill-down map** (or zoom map) goes from states to counties to a dot for each location. Your data only needs a latitude and longitude for each one.
- **A bubble map** puts a dot at each latitude and longitude, sized by its number, or shaded when it's a rate, such as a percent. A second number can set the shade. Every number is in its table too.
- **Tile maps** (hex maps, or tile grid maps) draw every place the same size, so a small state is as easy to see as a large one.
- **A table with sparklines** or other small charts, where every small chart also has its value as text. Clicking one opens all of it.
- **Status badges** (pills) for pass or fail, yes or no, or not known, on their own or in a table.
- **Small multiples** (also called a trellis chart, or faceted or panel charts): the same small chart, once for each name.
- **Linked filters:** choosing a name in one chart filters every chart to it. Add another name to compare them.
- **A play button** on charts over time (an animated line chart), which moves every chart through the dates.
- **Comparisons:** targets, plans, year-over-year, and projections with confidence ranges.
- **A zero baseline when it helps:** a line chart's scale starts at zero unless that would flatten the changes. The chart says when zero is left out (a truncated y-axis), and you can choose.
- **For every chart:** a table, a summary in words, tooltips by keyboard, mouse or touch, and exports as PNG, SVG, animated GIF or CSV.
- **Your look:** seven color palettes or your own colors, and your own font. Load the font on your page, and name it with `look: { font: "Your Font" }`.
- **For the reader:** light and dark, high contrast, patterns on colors, and less movement.

## When not to use it

You need a map with streets, or a scatter plot with every dot.

## Testing

The charts are tested in Chromium, the browser behind Chrome and Edge. Testing with people who use a screen reader every day is still to come.

## License

MIT. The built-in Inter font has its own license, in `inter-license.txt`. The boundaries are from the US Census Bureau. If you copy `scrutable.js` to your site by hand, copy `inter-license.txt` and `LICENSE` too.

Made by [Awry Labs](https://awrylabs.com/scrutable.html).
