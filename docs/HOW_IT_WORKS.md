# How it works

## The path from table to charts

1. **`table(spec, columns)`** checks the table and turns names into numbers. A problem stops it with a message that says how to fix it.
2. **Scrutable reads the views** and keeps only the columns they use. It sorts the rows by date and adds up the ones that match on everything that's left.
3. **Each view asks a question,** such as "employees, by department, for each date". A worker answers it, or the page does if there's no worker.
4. **The charts are drawn** as real HTML and SVG.
5. **The 508 checker** looks at the finished page, fixes contrast and small targets, and reports the rest.

A filter goes back to step 3.

## The table

| Setting | What it is |
| --- | --- |
| `source` | Where the data comes from. Shown under the charts |
| `asOf` | The date the data describes, such as `2026-10-31`. Shown under the charts |
| `date` | The name of the date column. There is one |
| `columns` | What each column is, with a `label` people will read |
| `rates` | One total divided by another, such as pay by employees |

Every column needs the same number of rows.

| Column type | Values |
| --- | --- |
| `date` | `2026-10` or `2026-10-31`, the same kind throughout |
| `category` | Text. One for each row |
| `groups` | A list of names for each row, such as `["Safety", "Training"]`. This is how overlapping categories work: each row is one intersection |
| `number` | Numbers, with `null` for missing. Needs `format`, `across` and `overTime` |

**`across: "sum"`** adds rows up. It's the only choice so far. **`overTime`** is `"sum"` for things that happen, such as hires, or `"last"` for things you count at a moment, such as employees.

**For a large table,** send a column as `{ codes, names }`, where each code points into the list of names, and send numbers as a `Float64Array`.

**Missing is never zero.** It shows as "No data", and a line breaks there. When some of the numbers behind a value are missing, the chart and the table say so. A rate with missing parts is only approximate, because its two halves may be missing different rows.

## Formats

| Code | Reads as |
| --- | --- |
| `,.0f` | 1,234 |
| `$,.1f millions` | $4.2M, or "4.2 million dollars" in sentences. Also `thousands` and `billions` |
| `.1%` | 12.4% |

Something too small to show reads "less than $0.1M", not "$0.0M".

## The dashboard

| Setting | What it is |
| --- | --- |
| `title`, `table`, `views` | Required |
| `filters` | Category or groups columns that get their own menu |
| `look` | `accent`, a color such as `#185FA5`. `font`, one already on the page. `mode`: `light`, `dark` or `auto` |
| `worker` | The address of `scrutable-worker.js`. Without it, counting runs in the page, which is fine for small tables |
| `level` | The heading level of the title. 2 unless you say otherwise |

| View | Needs | Shows |
| --- | --- | --- |
| `trend` | `title`, `value`, and `by` if you want lines | Up to 5 lines. The rest are "All others" |
| `bars` | `title`, `value`, `by` | Up to 12 bars, largest first. The rest are "All others" |
| `number` | `title`, `value` | One number, for the latest date |

`dashboard()` gives back `filter(column, names)`, `dates(from, to)`, `clear()`, `check()` and `remove()`. `rows` says how many rows were sent and kept. `background` says whether a worker is counting.

One dashboard can split and filter by up to 8 columns.

## Filters

- Two choices of the same kind widen the result. Two different kinds narrow it.
- A chart keeps showing everything it's split by, and marks what was chosen. The other charts change.
- Choosing one group keeps every row that includes it.
- Every active filter is listed, with a button that removes it.

## The 508 checker

`board.check()` returns a list. Each entry has a `result`:

| Result | Means |
| --- | --- |
| `passed` | An automatic check found no problem |
| `fixed` | It would have failed, and Scrutable changed it. The entry says what changed |
| `failed` | It fails, and Scrutable couldn't fix it |
| `person` | No automatic check can tell. Someone has to try it |

**What it fixes:** the contrast of text and shapes, and controls that are too small. A color keeps its hue and gets darker or lighter until it passes.

**What it checks:** contrast, names, target size, keyboard reach and order, headings, that every chart has a summary and a table, labels, announcements, and sideways scrolling.

There is one list of colors, in `src/look/theme.ts`. The checker measures what the browser drew, so the two can't drift apart.

**Don't call a page "508 compliant" because this passes.** It covers one dashboard, not the page around it, and it can't replace a person.

## Security

- Nothing is collected or sent. The only request is for the worker.
- It runs under a strict content security policy, with no inline code or styles. The worker needs `worker-src 'self'`.
- With Trusted Types, allow the policy `scrutable-worker`. If the worker can't start, counting moves to the page and `background` is false.
- **Anyone who opens a page can read every row sent to it.** Filter or add up private data on the server first.

## The code

| Folder | Job | Never touches |
| --- | --- | --- |
| `src/data` | The table, filters, math and formats | The page |
| `src/look` | Colors, contrast and styles | The data |
| `src/check` | The 508 checker | The data |
| `src/draw` | Charts, controls and announcements | The math |
| `proof` | Pages that show it working | |

| Command | What it does |
| --- | --- |
| `npm test` | Tests the data and colors, and compares every number with DuckDB |
| `npm run test:page` | Tests real pages in a browser, by keyboard and with axe |
| `npm run speed` | Times filters on up to 5 million rows |
| `npm run notebook` | Runs it in JupyterLab. Needs `jupyter`, `anywidget` and `pandas` |
| `npm run types` | Checks types |
