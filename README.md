# Scrutable

Accessible charts that work together, and that anyone can read in five seconds.

An app hands over one plain table. Scrutable draws the charts, links their filters, gives each one a real table, and checks itself against WCAG 2.2 AA. When a color would be hard to see, it fixes it.

**Early and private.** Step 1 of [the plan](docs/PLAN.md) works: a trend, bars, a number, linked filters and the 508 checker. Nobody who uses a screen reader every day has tested it yet.

## Try it

You need Node 22.18 or later.

```bash
npm install
```

```bash
npm run proof
```

Then open http://127.0.0.1:8010.

## Use it

```ts
import { dashboard, table } from "scrutable";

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

board.check(); // What passed, what was fixed, and what still needs a person.
```

How it works, and every setting: [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md).
