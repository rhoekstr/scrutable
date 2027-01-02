# What people can do with each chart: tables, pictures, files and code

People can read any chart as a table, make it as large as the window, ask where its numbers came from, and take it with them. There's nothing to set up.

## Table, Info and Menu

Every chart has four buttons at its upper right: a grid for the table, two arrows for full size, an i for Info, and three dots for Menu. An Expanding Card has only the button that opens it. With a row for each name, it has all four, and a button at the end of each row. Escape closes Info and Menu.

**While a filter is on, every chart also has a funnel.** Pointing at it, or moving to it with the keyboard, lists the filters, and the date that Play is on. Pressing it clears them all, for every chart. On a touch screen, the first tap lists them and the second clears them.

## What each button does

**Table** puts the chart's numbers in its place, and the same button brings the chart back. Filters keep working either way. A long table starts with 10 rows, and a button under it shows 50 more at a time. The table for bars has the same names as the chart.

**Full size** makes one chart as large as the window. Filters, its tooltip, table, Info and Menu all still work. The same button or Escape puts it back. If Info, the Menu or the 508 results are open, the first Escape closes those.

**Info** starts with the summary. It also says how to read the less common charts, where the numbers come from, how they were made, whether the chart shortened them, which dates and filters are in use, and whether anything is missing. For a map, it says who made the shapes and which regions it's pulled into.

| Menu choice | What you get |
| --- | --- |
| Copy picture | A PNG of the chart, or of the table if that's what's showing |
| Copy table | A real table for documents and email |
| Copy as Markdown | The same table as text |
| Download picture (PNG or SVG) | The chart or table as it looks now, light or dark. A long table has only the rows that are showing, and says so |
| Download moving picture (GIF or SVG) | The chart as it grows, once, then the finished chart. Not for a `number` or `pill` view, a heat table or a map, while the table is showing, or with less movement |
| Download numbers (CSV) | Full numbers, not shortened ones, and every row of the chart's table. For bars, press "Show more names" first to get the names in "Others", above and below if there are both. For bars beside a Map Stack, the larger places come first. A missing number is empty. The short table of a density chart or a flow map comes after its long one |
| Check 508 | The checker's results for that chart, in a table. A button there checks every chart, with zoom |

Each file and copy carries the title, dates, filters and source, and the date the play button is holding. The tables and the CSV have the summary too, and an SVG has it in its description. A PNG or a GIF has only the warnings, such as hidden numbers. In a CSV, all of these come after the table, so the first row is always the column names. Text that a spreadsheet would run as a formula gets a quote mark in front. In Markdown, names can't turn into links or pictures.

**Which moving picture to use:** an SVG is sharp and small, and it holds still for anyone whose device asks for less movement. A GIF works in more places, such as slides and email, but it plays for everyone. Some mail programs show only a GIF's first frame, before anything has grown, so send a PNG there.

**Pictures need alt text where you use them.** A PNG from Scrutable has none. An SVG has a title and description inside, but they aren't read when it's added as an image. Use the chart's summary, in Info, as a start.

## Leave choices out of the Menu

An app can leave choices out of every chart's Menu:

| Left out | In `dashboard()` | As an attribute on the page's `<html>` |
| --- | --- | --- |
| Downloads: PNG, SVG, GIF and CSV | `menu: { downloads: false }` | `data-downloads="off"` |
| Check 508 | `menu: { check: false }` | `data-check="off"` |

Either one is enough. Copying stays, and so does the table, and the numbers are still in the page. The app can still run `board.check()`, and Scrutable still fixes what it can.

**Setup code is the other way around.** It's [off unless the app adds it](#let-people-see-how-a-chart-is-made), and `data-setup="off"` takes it out of one page.

## Let people see how a chart is made

Setup code is one more choice in every chart's Menu. It shows the code for a chart like that one, so people can learn from a chart they already understand. It's off until you turn it on:

```js
import "@awrylabs/scrutable/setup";

await dashboard(place, { title: "Visits", table: visits, views, menu: { setup: true } });
```

- **The chart's own settings come first,** with a list of the settings it doesn't use. Then there's all of the code, with a few made-up rows. It works once the package is installed and the page has an empty `<div id="charts"></div>`. Each part has a button that copies it.
- **It's made from the chart's settings,** and never from your app's code.
- **The names and numbers in its rows are made up,** such as "Department 1". What you wrote in the settings shows as it is: column names, labels, your source, targets, and any names in a list such as `order`. It uses your latest dates, and only the columns that chart needs.
- **It's for one chart,** so your colors, your font and the filters over the charts aren't in it. [The dashboard builder](builder.md), an early beta, writes the code for a whole dashboard.
- **Your own map shapes aren't written out.** The code calls them `myPlaces`, and it needs yours before it works. For a map, the rows have the names of two places on it.
