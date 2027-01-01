# How to add a target, a plan or last year to a chart

A number means more beside another one. Most charts can have a target, a plan, the same dates a year earlier, or what's expected next.

## Compare with a target, a plan or last year

These go on a view. A view can have one of `target`, `compare` or `earlier`. The exceptions show one number: `number`, `gauge` and `level` can have `earlier` along with either of the others. `earlier` can't go with a `projection`. Charts that aren't under "On" can't have them.

| Setting | On | What it shows |
| --- | --- | --- |
| `target: { min, max }` | `trend`, `bars`, `number`, `gauge`, `level` | Whether the number meets it. `min` alone, such as `{ min: 0.9 }`, means at least that much, `max` alone means at most, and both mean staying between them. A number right on the edge meets it |
| `compare: "plan"` | `trend` without `by`, `bars`, `change`, `number`, `gauge`, `level` | The difference from another column or rate. On a trend, the space between the two lines is solid where the value is higher, and striped where it's lower |
| `earlier: true` | `trend` without `by`, `bars`, `number`, `gauge`, `level` | The change from the same dates a year earlier, often called a year-over-year comparison. `change` does this without being asked |
| `projection: { value, ranges }` | `trend` | What's expected after the last real date. `ranges` is optional. It has one or two, such as `{ level: 95, low: "low95", high: "high95" }`, and needs a trend without `by` |

- **A target can be a number or a column.** A column adds up with the filters, so it's always the right size. One fixed number isn't, unless the value is a rate. So on a total, a fixed target is hidden when a filter on another column changes what the total covers, and the chart says so. For anything but a trend, if it adds up every date, a date filter hides it too. On a trend with a line for each name, the target has to be one number.
- **Columns can put a minimum above its maximum.** Then nothing is judged or shaded there, and the chart says why. Fixed numbers like that are refused.
- **Compare like with like.** A rate can't be measured against an amount. On everything but a trend, both need the same `overTime`, or one would be a single month and the other a whole year.
- **An earlier period is the same part of the year.** January to March 2026 is compared with January to March 2025. If the dates showing cover more than a year, it goes back as many years as it takes not to overlap, and says so. If the data doesn't go back that far, everything but a trend has no comparison, and the chart says why. A trend compares the dates it can, and the table says "No data" for the rest. For daily data, a day that isn't there uses the last one in the week before it.
- **Choose dates first for a trend or a total.** Every date is showing when a dashboard loads, so there's nothing earlier to compare with. Call `board.dates("2026-01", "2026-12")` after it loads, or let people choose. Everything else that uses only the latest date compares right away.
- **Amounts change by percent. Rates change by the difference:** points for a percentage, such as 2.1 points, and the plain amount for anything else, such as $518. There's no percent when the earlier number is zero, or when either one is below zero.
- **In a table of months, one that isn't over** is compared with a full month. Scrutable says so when `asOf` is before the month's end. A table of days compares the same days.
- **Projections come from your data.** Scrutable doesn't work them out. Give the later dates their own rows, with `null` in the real columns. Those dates show only in views with a `projection`, and can't be chosen in Dates. So another chart of a plan that runs into the future stops at the last real date too. That's `asOf`, or later if the projection's own `value` has real numbers after it.
- **A projection shows only while To is the latest date.**
- **`low` and `high` are number columns,** and not rates.
- **Ranges can't be added up.** The 95% range for two departments isn't the sum of their ranges. Where several rows are combined, the range is hidden and the chart says why.
- **Missing numbers behind a target or a plan** are left out, like any others. The chart and the table say when that happens, because the comparison is only approximate.
- **Being above a plan or the prior year isn't called good or bad.**
- **The key gives the prior year's dates in full,** as in "Prior year (Jan 2025 – Dec 2025)". A `"last"` column uses only the final date, so there it says "as of Dec 2025".

The table and the CSV have all the numbers, and the summary has the main ones in words. On a trend with a line for each name, the table has the target, and the summary says how many lines meet it. A chart shows a sentence only when something would mislead without it, such as hidden or missing numbers.

## Zero baseline: choose whether a scale starts at zero

A scale that starts at zero shows how large a change is next to the whole number. But when every number is far from zero, such as 85% to 93%, it also flattens the line until nobody can see the change. So Scrutable keeps zero while people can still see the changes, and leaves it out when they can't. Leaving it out is often called a truncated y-axis.

Only charts that people read by position can leave it out: lines, Before/After charts, distributions and density charts.

```js
{ kind: "trend", title: "Buses on time", value: "punctual" },              // The data decides.
{ kind: "trend", title: "Buses on time", value: "punctual", zero: true },  // Zero is always there.
{ kind: "trend", title: "Buses on time", value: "punctual", zero: false } // The scale can go without it.
```

| Kind | Without `zero`, the scale has zero when |
| --- | --- |
| `trend`, `lines`, `curve` | The numbers use at least a fifth of the height with it, or never change. All of the lines count together, and so do a trend's targets, comparisons and projections |
| `dual` | Each number uses at least a fifth of the height on its own scale. If either would be flat, neither scale has to have zero, unless one of the numbers reaches zero |
| `change` | The usual change (the middle one, or median) is at least a twentieth of the width with it, or the numbers use at least three quarters of the width |
| `distribution`, `density` | The data reaches it, or nearly does. `zero: false` does the same. `zero: true` always adds it, both ways in a density chart |

- **It decides once,** from the data that's showing when the dashboard loads. A `change` chart with nothing earlier to compare with decides when it first has something. After that, zero doesn't come and go as people filter, so a filter can still leave a flat line.
- **A line or a `change` chart says so when zero is left out:** "The scale doesn't start at zero." With several scales, it says which or how many, and Info adds that changes look larger than they would with it. A line has no shading under it then. Distributions and density charts don't say it, because people read their shape, and not how far a mark is from zero.
- **`zero: false` doesn't cut anything off.** When the numbers are near zero or on both sides of it, the scale can still have it.
- **`zero: true` can't go with a `scale` that leaves zero out,** or with a logarithmic one, which can't show zero.
- **Small charts decide together.** They leave zero out when more than half of them would be flat. The whole chart that opens from one does the same. Put `zero` in the column, or in the `chart` of small multiples.
- **Bars, stacked bars, Overlaps, Sankey charts and surveys always start at zero,** because people read them by size. On a scale from 50 to 52, the bar for 52 would be twice as long as the one for 51. They refuse `zero`. The boxes of a process map start at zero too, except with `"change"`, where half of the full height or width is no change. A gauge has `scale: { from, to }` instead, and a level has `reach`.
- **Heat tables and shaded maps have no axis,** so they refuse `zero` too. `scale: { from: 0 }` starts their shades at zero.

## Which dates, names and digits a chart shows

**Dates:** `trend`, `lines` and `dual` show every date. So does a `heat` table without `across`, though it may join them. Everything else uses the latest date for `"last"` columns, and adds up every date showing for `"sum"` columns. A rate can have one of each. The line under the title says which dates.

**Long numbers are shortened to fit.** When one would be longer than 10 characters, or fewer where there's little room, the chart leaves out decimals first. If that isn't enough, it uses thousands, millions, billions or trillions, with up to 2 decimals. Every number in a chart uses the same unit, and the line under the title names it. In a `dual` chart, each number has its own. The table and the tooltip have the numbers in the format you chose, and the CSV has them in full. A picture of the chart has the short ones. Percents are never shortened.

**Marks say what they are,** at the bottom left of the card, or beside a trend. That's also where an Overlap says how many are in none of its groups, as "None: 12,538", and choosing those words filters to them. On bars, `change`, a gauge or a level, pointing at a mark gives its name and number.

**"Others":** when there are more names than a chart can show, the smallest are added up. On bars, "Show more names" adds 50 at a time until every name has a bar, and their table, pictures and files then have the same names. When the list shows the names around a chosen one, "Others" has the ones above and below, and each has its own button. For a picture of many hundreds of bars, use SVG. With numbers below zero, "Others" has the ones closest to zero, so the largest rises and falls both show.

**Order:** largest first, by the latest number. The names across a heat table and the phases of a process map are in order by name, unless you list them. A stacked bar can have a list too. The numbers in `lines` and `dual` stay in the order you list them. Rates are ordered by the rate itself, so a very small group can come first.
