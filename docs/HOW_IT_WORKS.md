# How it works

## The path from table to charts

1. **`table(spec, columns)`** checks the table and turns names into numbers. A problem stops it with a message that says how to fix it.
2. **Scrutable reads the views** and keeps only the columns they use. It sorts the rows by date and adds up the ones that match on everything that's left.
3. **Each view asks a question,** such as "employees, by department, for each date". A worker answers it, or the page does if there's no worker.
4. **The charts are drawn** as real HTML and SVG.
5. **The 508 checker** measures the finished page, and fixes contrast and small controls.

A filter goes back to step 3. A mistake in the settings stops with a `SpecError` that says how to fix it, and leaves the page as it was.

## The table

| Setting | What it is |
| --- | --- |
| `source` | Where the data comes from. Shown under the charts |
| `asOf` | The date the data describes, such as `2026-10-31`. Shown under the charts |
| `date` | The name of the date column. There is one |
| `columns` | What each column is, with a `label` people will read |
| `rates` | One total divided by another: `{ averagePay: { label: "Average pay", format: "$,.0f", divide: ["pay", "employees"] } }`. Use the name as a view's `value` |

Every column needs the same number of rows.

| Column type | Values |
| --- | --- |
| `date` | `2026-10` or `2026-10-31`, the same kind throughout |
| `category` | Text, one for each row. It can't be empty, so send something like "Not stated" |
| `groups` | A list of names for each row, such as `["Safety", "Training"]`. This is how overlapping categories work: each row is one intersection |
| `number` | Numbers, with `null` for missing. Needs `format`, `across` and `overTime` |

**`across: "sum"`** adds rows up. It's the only choice so far. **`overTime`** is `"sum"` for things that happen, such as hires, or `"last"` for things you count at a moment, such as employees.

**For a large table,** send a column as `{ codes, names }`, where each code points into the list of names, and send numbers as a `Float64Array`.

**Missing is never zero.** It shows as "No data", and a line breaks there. When some of the numbers behind a value are missing, the chart and the table say so. A rate with missing parts is only approximate, because its two halves may be missing different rows.

**A chart with nothing to show says why:** the filters match nothing, the numbers are missing, or it would divide by zero.

## Formats

| Code | Reads as |
| --- | --- |
| `,.0f` | 1,234 |
| `$,.1f millions` | $4.2M, or "4.2 million dollars" in sentences. Also `thousands` and `billions` |
| `.1%` | 12.4%, from 0.124 |

Something too small to show reads "less than $0.1M", not "$0.0M".

## The dashboard

| Setting | What it is |
| --- | --- |
| `title`, `table`, `views` | Required |
| `filters` | Category or groups columns that get their own menu |
| `look` | `accent`, a color such as `#185FA5`. `font`, one already on the page. `mode`: `light`, `dark` or `auto` |
| `worker` | The address of `scrutable-worker.js`, which `npm run build` puts in `dist`. It has to be on the page's own site. Without it, counting runs in the page, which is fine for small tables |
| `level` | The heading level of the title. 2 unless you say otherwise |

| View | Needs | Shows |
| --- | --- | --- |
| `trend` | `title`, `value`, and `by` for a line for each name | Up to 5 lines, plus "All others" |
| `bars` | `title`, `value`, `by` | Up to 12 bars, plus "All others" |
| `number` | `title`, `value` | One number |

**Dates:** bars and numbers use the latest date for `"last"` columns, and add up every date showing for `"sum"` columns. A rate can have one of each. The line under the title says which dates.

**Order:** largest first, by the latest number. Rates are ordered by the rate itself, so a very small group can come first.

`dashboard()` gives back `filter(column, names)`, `dates(from, to)`, `clear()`, `check()` and `remove()`. `rows` says how many rows were sent and kept. `background` says whether a worker is counting. `filter` refuses a column or name that isn't there, and `dates` moves to the nearest dates in the table. An empty list of names turns a filter off.

One dashboard can split and filter by up to 8 columns. Making a second dashboard in the same place replaces the first.

## Info and Menu

Every chart has both. They're ordinary buttons, and Escape closes what they open.

**Info** says where the numbers come from, how they were made, which dates and filters are in use, and whether anything is missing.

| Menu choice | What you get |
| --- | --- |
| Download picture (PNG or SVG) | The chart as it looks now, light or dark |
| Download numbers (CSV) | Full numbers, not shortened ones. A missing number is empty |
| Copy table | A real table for documents and email |
| Check 508 | The checker's results for that chart |

Each file and copy carries the title, dates, filters, summary and source. In a CSV they come after the table, so the first row is always the column names. Text that a spreadsheet would run as a formula gets a quote mark in front.

**A PNG can't hold alt text.** When you put one in a document, use the chart's summary as a start.

## Filters

- Two choices of the same kind widen the result. Two different kinds narrow it.
- A chart ignores filters on what it's split by, and marks what was chosen. So two charts split by department both keep showing every department, and the other charts change.
- For groups, choosing "Safety" keeps everyone in Safety. "Safety only" is people in no other group, and "Safety + Training" is people in exactly those two.
- Every active filter is listed, with a button that removes it.

## The 508 checker

`board.check()` returns a list for the whole dashboard. The menu's "Check 508" does the same for one chart. Each entry has a `result`:

| Result | Means |
| --- | --- |
| `passed` | An automatic check found no problem |
| `fixed` | It would have failed. Scrutable changed something, and it passes now. The entry says what changed |
| `failed` | It fails, and Scrutable couldn't fix it |
| `person` | No automatic check can tell. Someone has to try it |

`in508` is true when Section 508 itself requires the rule. The others come from newer versions of WCAG, and are good practice.

**What it fixes:** contrast, and controls that are too small. A color keeps its hue and gets darker or lighter until it passes. This happens when the charts load, a moment after each filter, and when the system switches between light and dark. Every fix is kept on record.

**What it checks,** measuring again each time:

| Area | Checks |
| --- | --- |
| **Seeing** | Text and shape contrast. Lines that differ by more than color. Nothing it can't measure, such as an image |
| **Words** | Every chart has a name, a summary and a full table. The language is set |
| **Keyboard** | It moves focus to every control. Each one must take it, and show it clearly. The order must follow the page |
| **Controls** | Names, names that match the words shown, and size |
| **Structure** | Heading order, labels, reading order, and one place for announcements |
| **Small screens** | For an instant it makes the dashboard 320 pixels wide, then widens the text spacing, and looks for anything cut off |
| **Motion** | Nothing moves on its own |

There is one list of colors, in `src/look/theme.ts`. The checker measures what the browser drew, so the two can't drift apart.

**What it doesn't check:** real use with a screen reader, whether a summary makes sense, text at twice the size, and the page around the charts. It lists these for a person to test. It also doesn't check for valid ARIA. The browser tests cover that with axe, along with text at twice the size.

**Don't call a page "508 compliant" because this passes.** It can't replace a person.

## Security

- Nothing is collected or sent. The only request is for the worker.
- It runs under a strict content security policy, with no inline code or styles. The worker needs `worker-src 'self'`.
- With Trusted Types, allow the policy `scrutable-worker`. If the worker can't start, or crashes, counting moves to the page and `background` is false. A page with two copies of Scrutable can only use the policy once, so the second copy counts in the page.
- **Anyone who opens a page can read every row sent to it.** Filter or add up private data on the server first.

- A table that would need too much memory to chart is refused, with a message.

## The code

| Folder | Job | Never touches |
| --- | --- | --- |
| `src/data` | The table, filters, math and formats | The page |
| `src/look` | Colors, contrast and styles | The data |
| `src/check` | The 508 checker | The data |
| `src/draw` | Charts, controls and announcements | The math |
| `proof` | Pages that show it working | |

The page, speed and notebook commands need a browser. Get it once with `npx playwright install chromium`.

| Command | What it does |
| --- | --- |
| `npm run build` | Makes the files in `dist` |
| `npm run proof` | Opens the example at http://127.0.0.1:8010, and the speed page at `/speed` |
| `npm test` | Tests the data and colors, and compares 12 questions with DuckDB after each of 100 random filters |
| `npm run test:page` | Tests real pages in a browser, by keyboard and with axe |
| `npm run speed` | Times filters on up to 5 million rows |
| `npm run notebook` | Runs it in JupyterLab. Needs `jupyterlab`, `anywidget` and `pandas`. Set `JUPYTER` if the `jupyter` command is somewhere else |
| `npm run types` | Checks types |
