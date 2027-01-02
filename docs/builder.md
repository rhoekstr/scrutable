# The dashboard builder: make a dashboard without writing code

The builder turns a CSV or JSON file into a dashboard. People choose a file, add the charts it can show, and copy the code. [Try it](https://scrutable.awrylabs.com/builder/). The data stays in the browser, and nothing is sent anywhere.

**The builder is an early beta.** The charts it makes are the same ones you'd write in code, and those are ready to use. The builder's own screens, settings and saved files can change in any version, so check the numbers and the code before you publish them, and keep a copy of the code. To write a dashboard yourself, start with [your data](your-data.md).

## Make a dashboard

The builder has three tabs: **Setup** for the data and the whole dashboard, **Build** for the charts and filters, and **Preview** for the page as people will see it, with its code.

1. **Choose a file, or paste rows from a spreadsheet.** The first line needs the names of the columns. Save an Excel sheet as CSV first. The builder works out which columns are dates, numbers, categories, and yes or no answers.
2. **Check what each column is,** under Setup. It lists your dates, measures and dimensions, with what the builder found in each one, and you can change any of it. The one to look at most is "How it adds up". Visits add up over the months, employees don't, and ages never do. For a percent or an average, choose two columns under "Percents and averages", so it's right for every filter. A column of percents can't be added up, so only a few charts can use it, such as a Distribution.
3. **Add charts,** under Build. "Start with a few charts" picks up to four. Or press one in the list, or drag it to its place. Charts that need something the data doesn't have, such as a date, are in their own list, with what's missing.
4. **Change them.** Each chart has an Edit button for its title, columns, target and size. Drag a chart by its dots to move it, or use Earlier and Later. Undo takes back any change, even using other data.
5. **Choose the filters** people get above the charts, under "Filters" at the top of Build.
6. **Open Preview** to use the dashboard as other people will. Copy the code for a website there, or download the dashboard to open it here again.

Everything works from the keyboard, and the dashboard in the builder is a real one, so its filters, tables and 508 check work too.

**To see it the way someone else does,** use the switches under the tabs: light or dark, high contrast, patterns and no movement, and in Preview, the width of a tablet or a phone. They're only for you, and aren't saved. To set light, dark or patterns for everyone, use "The whole dashboard" in Setup.

**Some things are only in code,** such as projections, running totals, your own font, and a color for each name. [Every setting](options.md) has the rest.

### Dates and levels

- **Each date has its own length,** such as weeks for one and quarters for another, under "Show it by". With several dates, "Charts go over time by" says which one is the timeline. The others split and filter charts, like a category.
- **Levels are columns inside others.** When each county is always in the same state, Setup says "State › County". A Map Stack can go from one to the next, and an Expanding Card can open one to show the other. Two columns that always go together, such as a state and its code, are listed too, because charts need only one.

### For a map

The data needs one of these:

- **The names of places.** The builder on our site has US states and counties. A county needs its state in the same cell, such as "Wake County, North Carolina" or "Wake County, NC". [Maps](maps.md) has every way to write a place.
- **A latitude and a longitude,** each in its own column, with a name for each place.

### For a process

A Process Map needs to know when each thing got to each step. Use a file with a row for each time something arrived in one:

| permit | step | date |
| --- | --- | --- |
| P-1001 | Intake | 2026-07-01 |
| P-1001 | Plan review | 2026-07-03 |
| P-1001 | Issued | 2026-07-20 |

- **The builder finds a file like this by itself** when the column is called something like step, stage or status, and the file has no numbers of its own. If it doesn't, turn on "Each row is something arriving in a step" under Setup, and choose the two columns. IDs such as 1001 can be read as numbers, so change "It's a" to Category for those first.
- **Look at "Steps that end it",** such as Issued. Nothing waits in those, so they have no box.
- **A Process Map has up to 12 boxes.** They go in the order that things usually reach them. To change it, use "Steps in order" in the chart's settings.
- **The charts then get new numbers:** how many are in each step now, how many arrived and left, and how long each step took. The file's other categories can still split and filter them, using what each thing's first row says. The file's own numbers aren't used.
- **A date can have a time,** such as `2026-07-01 14:30`. It's read as it's written, without its time zone. For steps that take less than a day, choose Hours for "Time is in".
- **A row that doesn't say what arrived is left out,** and the builder says how many there are.

A Process Map made this way has a play button. A file that already has a row for each step, with two numbers such as how many are waiting and the days they took, can have a Process Map too, without one.

### For an Expanding Card

Add the card, and its settings list the charts it opens. Each one there has its own settings, and "Add a chart to it" adds another. To move a chart that's already on the dashboard into the card, open its settings and use "Where it is". The same setting moves it back out. Earlier and Later change the order inside the card, and a card always keeps at least one chart.

While you edit, the card opens under its row. "Over the page" shows in Preview.

With "A row for each", every chart in the card is about one name, so none of them can be split by that column too. The builder splits those by another column. When there isn't one, it takes them out and says so.

### Put the code on your site

The code needs a build tool, such as Vite, and version 2.18.0 or later of the package, 2.19.0 for a process, or 2.20.0 when a second date is used. It reads your file each time someone opens the page:

- **Put the file where the page can get it.** In a Vite app, that's the `public` folder. Keep its name, or change it in `fetch("visits.csv")`. If you pasted your rows, save them as `data.csv`.
- **Anyone who can open the page can read the whole file,** so leave out what they shouldn't see.
- **Your rows aren't in the code or in the saved dashboard.** The names of the columns are, and so are any names that go in order, such as the answers to a survey or the steps in a process. Preview lists those names.

### When the data changes

- **A file with the same columns keeps the charts.** Choose "Use other data" under Setup. On your site, put the new file in place of the old one, and change `asOf` to the date it describes.
- **When a column has a new name or is gone,** the builder starts a new dashboard. Undo brings back the old one, with its data.
- **A saved dashboard opens with the latest date in its data,** or its own date when that's later. You can change "The date it describes" under Setup.

## Put the builder in your own app

```js
import "@awrylabs/scrutable/gauge";
import "@awrylabs/scrutable/map";
import { builder } from "@awrylabs/scrutable/builder";
import { usStates } from "@awrylabs/scrutable/us-states";

const made = await builder(document.getElementById("builder"), {
  data: await (await fetch("visits.csv")).text(),
  file: "visits.csv",
  places: { usStates },
  setup: JSON.parse(localStorage.getItem("dashboard")),
  onChange: saved => localStorage.setItem("dashboard", JSON.stringify(saved)),
});
```

The page needs an empty `<div id="builder"></div>`. `onChange` also runs when the data comes in, so send back what you saved as `setup`, or a new dashboard takes its place.

**It offers the charts that the page has imported.** Here, those are the ones in the main import, gauges and maps. `import "@awrylabs/scrutable/all"` brings every one.

| Setting | What it is |
| --- | --- |
| `data` | The text of a CSV or JSON file, or a list with an object for each row. Without it, people choose a file |
| `file` | What the data is called, such as `"visits.csv"`. The code people copy reads a file with this name. `"data.csv"` unless you say otherwise |
| `setup` | A saved dashboard to start with, as an object. If `data` doesn't have its columns, the builder says which are missing and asks for a file |
| `places` | The shapes for maps, by name, from the largest places to the smallest: `{ usStates, usCounties }`. Use these names for the ones that come with Scrutable, because the code people copy imports them by name. [Your own shapes](maps.md#your-own-places-geojson-or-a-shapefile) work too |
| `samples` | Example files people can start with: `{ "visits.csv": "month,visits\n2026-11,120" }` |
| `worker` | The address of `scrutable-worker.js`, as for [`dashboard()`](options.md) |
| `onChange` | Gets the dashboard when the data comes in and after each change, as an object that can be saved as JSON. The rows aren't in it, but names that go in order are, such as the answers to a survey or the steps in a process |

| In what it gives back | What it does |
| --- | --- |
| `setup` | The dashboard now, the same as `onChange` gets. `undefined` until there's data |
| `dashboard` | The one that's showing, to filter or check from code. Each change makes a new one. `undefined` until there's a chart |
| `code()` | The code for all of it. It needs data first |
| `open(setup)` | Shows a saved dashboard. If its columns aren't in the data, it asks for a file that has them, and gives back `false` |
| `remove()` | Takes the builder off the page |

**Without a build step,** copy `index.js`, `builder.js`, the charts you want, such as `gauge.js`, the shapes you want, such as `us-states.js`, and the whole `shared` folder. Then import from `"./builder.js"` and the others. Don't use `scrutable.js` here, because the builder can't see its charts. The code that people copy still needs a build tool.

## Show a saved dashboard

A page that only shows one doesn't need the builder. `fromSaved()` puts a saved dashboard and its data together:

```js
import { dashboard } from "@awrylabs/scrutable";
import "@awrylabs/scrutable/gauge";
import "@awrylabs/scrutable/map";
import { fromSaved } from "@awrylabs/scrutable/read";
import { usStates } from "@awrylabs/scrutable/us-states";

const place = document.getElementById("charts");
const saved = JSON.parse(localStorage.getItem("dashboard")); // What onChange got.
const file = await (await fetch("visits.csv")).text();

await dashboard(place, fromSaved(saved, file, { usStates }));
```

`saved` can also be the JSON itself. `file` is the text of a file, or a list with an object for each row. The shapes need the same names here as in the builder. For newer data, send its date too: `fromSaved({ ...saved, asOf: "2027-01-31" }, file, { usStates })`. A process needs version 2.19.0 or later. The page imports each chart that the dashboard has. If one is missing, the error gives you the line to add. [dashboard-builder.ts](../examples/dashboard-builder.ts) is a complete example, with both pages.

## Read a CSV file in code

`readRows()` reads the text of a CSV or JSON file with the same `columns` that `table()` takes:

```js
import { dashboard, table } from "@awrylabs/scrutable";
import { readRows } from "@awrylabs/scrutable/read";

const columns = {
  month: { type: "date", label: "Month" },
  state: { type: "category", label: "State" },
  visits: { type: "number", label: "Visits", format: ",.0f", overTime: "sum" },
};
const text = await (await fetch("visits.csv")).text();

await dashboard(document.getElementById("charts"), {
  title: "Visits",
  table: table({ source: "Door counters", asOf: "2026-12-31", date: "month", columns }, readRows(text, columns)),
  views: [{ kind: "bars", title: "Visits by state", value: "visits", by: "state" }],
});
```

- **Each name in `columns` is the name in the file,** with the same capitals. A name that isn't in the file stops with an error, and a column you don't describe is left out.
- **JSON** is a list with an object for each row, or an object with that list in it. A file can have up to 500 columns.
- **Cells can be separated** by commas, tabs, semicolons or `|`, and can be in quotes.
- **Numbers** can be written like `$1,234.50`, `(120)` for a negative, or `12%`, which is 0.12. A comma separates thousands, unless most commas in the column can only be decimals, as in `1.234,50`. A cell that isn't a number, such as `1.5M`, is missing.
- **Dates** can be written like `2026-10-31`, `10/31/2026`, `Oct 2026`, `Q3 2026` or `2026`. A quarter or a year becomes its last month, so `Q3 2026` is `2026-09`. If any date in a column is only a month, they all become months. In `10/31/2026`, the month comes first, unless a date in the column can only be read the other way. `readRows(text, columns, { dayFirst: ["month"] })` says that the day does.
- **Yes or no** can also be true or false, pass or fail, 1 or 0, a few more pairs, or the column's own `yes` and `no` words.
- **Several names in one cell,** for a `groups` column, are separated by `;` or `|`, and not by commas.
- **A row is left out when the table's date is missing or can't be read,** such as a "Total" row at the end, and an empty category is "Not given".
- **`{ count: "rows" }`** adds a number with a 1 in each row, so rows can be counted. Describe it in `columns` too, as a number called `rows`.
- **`{ times: ["arrived"] }`** keeps the time of day in a date column, for [`phasesFrom()`](charts.md#process-map-how-many-are-in-each-phase-and-how-long-it-takes). It's the time as it's written, without its zone, and a month becomes its first day. `table()` takes only dates, so use this only for `phasesFrom()`.

[csv-to-dashboard.ts](../examples/csv-to-dashboard.ts) is a complete example.
