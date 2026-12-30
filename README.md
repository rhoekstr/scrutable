# Scrutable

Scrutable is a JavaScript library for accessible charts that filter each other. Every chart works from the keyboard and comes with a real data table.

An app hands over one plain table. Scrutable draws the charts and links their filters, which is often called cross-filtering. It also checks itself against part of WCAG 2.2 AA, and fixes what it can, such as a color that would be hard to see. A few of those checks go further than Section 508, which uses WCAG 2.0 A and AA. No automatic check covers all of Section 508, so people still have to test it.

Every chart can say where its numbers came from, and can be saved as a picture or a spreadsheet file.

**Early.** The code is private for now, and the playground is public. So far there's a trend, bars, a number, an overlap donut, linked filters, targets, comparisons, changes from a year earlier, projections, hidden small counts, charts that move and can be saved moving, tooltips, seven color palettes, a high contrast setting, a table, Info and Menu on every chart, and the 508 checker. [The plan](docs/PLAN.md) says what comes next. The goal is a chart you can read in five seconds, and that hasn't been tested with people. Nobody who uses a screen reader every day has tested it either.

![Four linked charts about made-up city jobs: employees now, average pay now, a line chart of employees over time, and a bar chart of the largest departments.](playground/share.png)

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

Scrutable isn't on npm yet. Run `npm run build`, then copy `dist/scrutable.js`, `dist/scrutable-worker.js` and `dist/inter-license.txt` into your site. The last one is the license for the built-in font. The page needs an empty `<div id="charts"></div>`, and this in a module script:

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

board.check(); // What passed, what was fixed, what failed, and what still needs a person.
```

How it works, and every setting: [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md).
