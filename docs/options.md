# Every setting for a dashboard, every import, and what `dashboard()` gives back

## The dashboard's settings

| Setting | What it is |
| --- | --- |
| `title`, `table`, `views` | Required. `table` is what `table()` made, or the same settings with `data` beside them. A title can follow the filters, and a heading can go among the charts. See [Dynamic titles: name what's chosen](titles-and-words.md#dynamic-titles-name-whats-chosen) |
| `filters` | Category or groups columns, or a [second date](your-data.md#several-dates), that get their own menu. Dates are there whenever the data has more than one |
| `each` | What each date is: `day`, `week`, `month`, `quarter` or `year`. The same as in the table unless you say otherwise. See [Date increment: days, weeks, months, quarters or years](filters-and-dates.md#date-increment-days-weeks-months-quarters-or-years) |
| `find` | A search through every name that charts can be filtered to. It shows when there are more than 20, unless you say `true` or `false` |
| `look` | `palette`, the colors for lines, bars and pieces: see [Colors](looks.md#colors). `colors`, the color for each name. `accent`, one color such as `#185FA5`, in place of the palette's first. `font`, one already on the page. `mode`: `light`, `dark` or `auto`, which follows the system. `auto` unless you say otherwise. `contrast`, `motion` and `textures` are under [Settings for the reader](looks.md#settings-for-the-reader) |
| `worker` | The address of `scrutable-worker.js`, which comes with Scrutable. It has to be on the page's own site. Without it, counting runs in the page, which is fine for small tables |
| `menu` | What every chart's Menu has, such as `{ downloads: false }` or `{ setup: true }`. See [Table, Info and Menu](buttons.md#table-info-and-menu) |
| `level` | The heading level of the title, from 1 to 5. 2 unless you say otherwise. Chart titles are one level below it, or two after a heading among the charts. Charts in an Expanding Card are one more below that, and none go below 6 |

**Where to find the rest:**

| For | See |
| --- | --- |
| The table: columns, rates and missing numbers | [How to get your data ready](your-data.md) |
| Each view: what every kind of chart needs, and its size | [Every chart type](charts.md#every-kind-and-what-it-needs) |
| A map's layers, shapes and arrows | [How to make a map](maps.md) |
| `target`, `compare`, `earlier`, `projection`, `zero` | [Targets and scales](targets-and-scales.md) |
| `tooltip`, `description`, `sentence`, and titles that follow the filters | [Titles and words](titles-and-words.md) |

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
| `@awrylabs/scrutable` | Trend, Multi-Line, Dual Axis, Horizontal Bar, Vertical Bar, Card, Pill, filters, tables, exports and the 508 check | 112 KB |
| `/gauge` | Gauge | 3 KB |
| `/level` | Level | 3 KB |
| `/stacked` | Stacked Bar | 3 KB |
| `/change` | Before/After | 5 KB |
| `/heat` | Heat Table | 5 KB |
| `/process` | Process Map, and `phasesFrom()` | 11 KB |
| `/overlap` | Overlap | 6 KB |
| `/sankey` | Sankey | 6 KB |
| `/table` | Chart Table | 7 KB |
| `/multiples` | Small Multiples | 7 KB |
| `/expand` | Expanding Card | 9 KB |
| `/survey` | Survey | 8 KB |
| `/distribution` | Distribution, with its box plot | 8 KB |
| `/density` | Density | 10 KB |
| `/curve` | Curve | 6 KB |
| `/map` | Every type of map, and map stacks, with `placesFrom()` and `readShapefile()` | 36 KB |
| `/setup` | Setup code in every chart's Menu | 5 KB |
| `/read` | `readRows()` for CSV and JSON files, [`describeData()`](your-data.md#see-whats-in-a-file) to see what's in one, and `fromSaved()` for a dashboard from the builder. See [The dashboard builder](builder.md) | 10 KB |
| `/builder` | [The dashboard builder](builder.md), an early beta | 40 KB |
| `/inter` | The Inter font | 50 KB |
| `/us-states` | The shapes of US states | 20 KB |
| `/us-congress` | Congressional districts | 46 KB |
| `/us-metro-areas` | Metro areas | 75 KB |
| `/us-counties` | Counties | 291 KB |
| `/all` | Every chart, the font and Setup code, without the shapes, `/read` or `/builder` | 272 KB in all |

Two charts can share some code, and an app loads that once, so together they add less than this. The order of the lines makes no difference. A dashboard can use what was loaded before it was made.

**What comes from where:** `dashboard`, `table`, `SpecError` and `PALETTES` are in `@awrylabs/scrutable`, `placesFrom` and `readShapefile` are in `/map`, `phasesFrom` is in `/process`, `readRows`, `describeData` and `fromSaved` are in `/read`, and `builder` is in `/builder`.

**Without a build step,** copy files from the package to your site, and load them from a module script:

- **One file with every chart** is `scrutable.js`. Everything in `/all` comes from `"./scrutable.js"`. The shapes of places have files of their own, such as `"./us-states.js"`, and so does the file reader, `"./read.js"`, which needs the `shared` folder beside it. For the builder, use the pieces, because it can't see the charts in `scrutable.js`.
- **Or only the pieces you use.** With `index.js`, `map.js`, `us-counties.js` and the `shared` folder beside them, a page can draw a county map, and it downloads only what it uses. [county-map-without-a-build-step.html](../examples/county-map-without-a-build-step.html) is a whole page.

## What `dashboard()` gives back

```js
await board.filter("region", ["North"]);
await board.dates("2026-01", "2026-12");
```

| In `board` | What it does |
| --- | --- |
| `filter(column, names)` | Keeps only these names. An empty list turns the filter off. It refuses a column or name that isn't there |
| `dates(from, to)` | Moves each end to the nearest date inside the range you ask for. When `each` joins the dates, one that's partly inside counts. It refuses a range with no data |
| `clear()` | Turns every filter off, and shows all of the dates again if the play button was showing one |
| `look(look)` | Changes only the settings you send, and keeps the filters. Send `accent: undefined` or `palette: undefined` to go back to Scrutable's own colors |
| `check()` | Runs the 508 checker, and returns a list of results. Playing pauses, and a chart at full size goes back to its place first |
| `showCheck()` | Runs it, and shows the results in a table above the charts, until someone closes it, the dates start playing, the filters, dates or look change, or an Expanding Card opens or closes |
| `remove()` | Takes the dashboard away. **Call it before taking the element off the page,** or its worker keeps running |
| `rows` | How many rows were sent, and how many were left after adding up |
| `background` | Whether a worker is counting |

**To reach the charts from a test or a script,** look in the element's `shadowRoot`, such as `element.shadowRoot.querySelectorAll("[data-view]")`. The page's own styles and searches don't go into it.

One dashboard can split and filter by up to 8 columns. Making a second dashboard in the same place replaces the first. If an older call finishes after a newer one, the older one is refused with an `AbortError`.

## Security

- Nothing is collected or sent. The only request is for the worker.
- It runs under a strict content security policy, with no inline code or styles. The worker needs `worker-src 'self'`.
- With Trusted Types, allow the policy `scrutable-worker`. If the worker can't start within 5 seconds, crashes, or comes from a different build than the page, counting moves to the page and `background` is false. A page with two copies of Scrutable can only use the policy once, so the second copy counts in the page.
- **Anyone who opens a page can read every row sent to it.** Filter or add up private data on the server first.
- A dashboard that would need more than 20 million totals is refused, with a message. For each chart, that's its names, times its dates if it's a trend or a heat table of dates, times the columns it adds up. A distribution counts about 480 places for each name, and a density chart about 6,000. A Sankey chart, a survey, a heat table with `across` or a categorical map counts every pair of names that some row has, and two columns next to each other can't have more than 20 million possible pairs. Group columns with thousands of names first. A rate uses two columns, and targets, comparisons and projections from columns count too. A dashboard is also refused with more than 10,000 dates, counting projected ones, or 10,000 names in a menu. `each` lowers the number of dates for that limit. The 20 million counts the table's own dates, so join those before you send them.
