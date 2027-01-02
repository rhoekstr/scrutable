# Every chart type, and how to make one

Pick the chart by the question people have. Each row links to the details. For maps, see [How to make a map](maps.md). The [last table](#every-kind-and-what-it-needs) has every kind, with what it needs.

| Question | Chart |
| --- | --- |
| How much is it in all? | [Card](#card-one-number) |
| Did it pass? | [Pill](#pill-pass-or-fail-yes-or-no) |
| Is it at its target? | [Gauge, Level](#gauge-and-level-one-number-against-its-target) |
| Which is largest? | [Horizontal Bar, Vertical Bar](#horizontal-bar-and-vertical-bar-compare-names) |
| What share of the total is each one? | [Stacked Bar](#stacked-bar-show-the-parts-of-a-whole) |
| How did it change over time? | [Trend](#trend-change-over-time) |
| How did several numbers change? | [Multi-Line, Dual Axis](#multi-line-and-dual-axis-show-different-numbers-together) |
| What changed, before and after? | [Before/After](#beforeafter-a-dumbbell-chart) |
| How are the numbers spread out, and how do two go together? | [Distribution, Density](#distribution-and-density-how-numbers-are-spread-out) |
| How does a number change as another one grows? | [Curve](#curve-lines-along-a-number) |
| How does a total split from step to step? | [Sankey](#sankey-follow-a-total-from-one-column-to-the-next) |
| How much do 2 or 3 groups share? | [Overlap](#overlap-what-groups-share) |
| What's the number for each pair of names? | [Heat Table, Heat Timeline](#heat-table-a-heat-map-with-its-numbers) |
| What did people answer? | [Survey](#survey-a-likert-chart-of-answers) |
| Where does a process get stuck? | [Process Map](#process-map-how-many-are-in-each-phase-and-how-long-it-takes) |
| How is each name doing, on several things? | [Chart Table, Small Multiples](#chart-table-and-small-multiples-small-charts-side-by-side) |
| How can a page start short? | [Expanding Card](#expanding-card-open-a-row-to-a-set-of-charts) |

**Every chart is an entry in `views`,** with a `kind`, a `title` and what it shows:

```js
views: [
  { kind: "trend", title: "Sales over time", value: "sales", by: "region" },
  { kind: "bars", title: "Largest regions", value: "sales", by: "region" },
]
```

Kinds outside the main import need [a line of their own](options.md#add-the-charts-you-need). On most of them, you can add [a target, a plan or last year](targets-and-scales.md), and [your own words](titles-and-words.md).

## Card: one number

A Card shows one number, large enough to read from across a room:

```js
{ kind: "number", title: "Employees now", value: "employees" }
```

- **Choose it when** one number is the answer.
- **Show where it came from** with `earlier: true`, which adds the change from a year before, or with [a target or a plan](targets-and-scales.md).
- **Put three in a row** with `width: "third"`, or put them in [the row of an Expanding Card](#expanding-card-open-a-row-to-a-set-of-charts).

## Horizontal Bar and Vertical Bar: compare names

Bars show which name is largest, and by how much:

```js
{ kind: "bars", title: "Largest departments", value: "employees", by: "department" },
{ kind: "bars", title: "Employees by area", value: "employees", by: "area", upright: true }
```

- **Choose it when** people need to compare names. It's the easiest chart to read, so it's a good first choice.
- **People can choose a bar** to filter every chart to that name. The other bars stay, and fade. When it's far down a long list, the list shows the names around it.
- **Beside a Map Stack,** bars of the same places go from states to counties when the map does. See [bars beside a map](maps.md#put-bars-beside-it-that-go-where-the-map-goes).
- **Lay them across for long names.** Upright bars suit a few short ones. Without a `width`, they take the whole row when their names need it, and they lie down when there still isn't room.
- **They're in order of size.** With more than 12 names, it starts with the 11 largest and "Others", and a button shows 50 more at a time.
- **Add a target or a plan** with `target` or `compare`, for a line across every bar or a mark on each one. See [Targets and scales](targets-and-scales.md).
- **For bars at each date,** use a Trend, or a [Heat Table](#heat-table-a-heat-map-with-its-numbers) for the numbers.

## Trend: change over time

A Trend is a line across the dates, or a line for each name:

```js
{ kind: "trend", title: "Employees over time", value: "employees", by: "department" }
```

- **Choose it when** people ask whether something is going up or down.
- **It has up to 5 lines,** because more are hard to follow. With more names than that, it shows the 4 largest and "Others".
- **People can slide across it** to read every line at one date, or press Play to move every chart through the dates. See [Play through the dates](filters-and-dates.md#play-through-the-dates).
- **A break in a line means a missing number.** It's never drawn as zero.
- **Add what's expected next** with `projection`, or a goal with `target`. See [Targets and scales](targets-and-scales.md).

## Multi-Line and Dual Axis: show different numbers together

A `trend` splits one number by a category. To see different numbers over the same dates, such as people and money, use one of these:

```js
{ kind: "lines", title: "Jobs funded and filled", values: ["funded", "employees"] },
{ kind: "dual", title: "Employees and pay over time", values: ["employees", "pay"] }
```

- **Choose `lines`** when the numbers are in the same unit, such as all dollars, and about the same size. Scrutable refuses to mix dollars, percents and plain numbers on one scale, but it can't tell people from hours, so check that yourself. A small number beside a very large one looks flat, so give it its own chart.
- **Choose `dual`** for two numbers that need different scales. It's also called a dual-axis chart, or a line chart with two y-axes. Each number's name is on the side its scale is on.
- **More than five numbers are refused,** because people and money can't be added up as "Others".
- **Where the lines of a `dual` chart cross means nothing.** It depends only on the two scales, so compare how each line moves. When both scales have zero, it's at the same height. See [Zero baseline: choose whether a scale starts at zero](targets-and-scales.md#zero-baseline-choose-whether-a-scale-starts-at-zero).
- Each number keeps its color in every `lines` and `dual` chart, unless two lines in one chart would look alike. Filters change these charts like any other, but there are no names in them to choose, so they can't filter the rest. They don't take targets, comparisons or projections.

## Stacked Bar: show the parts of a whole

A stacked bar is one bar for the total, split by category, such as 80% full time and 20% part time. It answers what a pie chart would, in less room, and lengths are easier to compare than angles:

```js
import "@awrylabs/scrutable/stacked";

{ kind: "stacked", title: "Employees by hours", value: "employees", by: "hours" },
{ kind: "stacked", title: "Employees by age", value: "employees", by: "age", upright: true, order: ["Under 30", "30 to 49", "50 and over"] }
```

- **Choose it** for one total. To compare the sizes of many names, use `bars`. For shares over time, use a `trend` of a rate.
- **Every name and its percent are beside the bar,** under one that lies across, and to the right of one that stands up. The tooltip and the table have the number behind each percent too.
- **Without `order`, the largest is first.** List the names when they have an order of their own, such as ages. Any that are left out go last. With `order`, the column can have 6 names at most.

**Good to know**

- **Percents are rounded,** so they may not add up to exactly 100. One that isn't zero never reads "0%".
- **Numbers that are missing or hidden aren't in the percents,** and a note says whose they are. If any number is below zero, there are no shares, and the table has the numbers.
- **Each row has to be in one category.** A groups column is refused, because its groups overlap. Use `overlap` or `bars` for those.

[stacked-bar-of-shares.ts](../examples/stacked-bar-of-shares.ts) is a complete one.

## Gauge and Level: one number against its target

- **Choose a gauge** when the number has a natural top, such as a percent. It's also called a gauge chart or a KPI gauge.
- **Choose a level** when being over or under matters more than the size. It shows how far one number is from its target (the variance from target), like the bubble in a builder's level. It can do some of the work of a bullet chart.

```js
{ kind: "gauge", title: "Buses on time", value: "punctual", target: { min: 0.9 }, earlier: true },
{ kind: "level", title: "Riders, against the plan", value: "riders", compare: "plan" }
```

Both can have a `target` or a `compare` column, an `earlier` period, or one of the first two with an earlier period. A target or a plan is a solid line, and the earlier period is a hollow triangle. With a `target`, the part that meets it is shaded.

- **A gauge** starts at 0 and ends at a round number past everything on it, or at 100% for a percent. With numbers below zero, it starts below zero, and the ring fills from zero. `scale: { from: 0.5 }` changes that, but starting above zero makes small differences look larger.
- **A level** keeps its target in the middle, and says how far off the number is. The whole bubble is inside the lines when the target is met, and touches a line when it isn't, however small the miss. With only a minimum or a maximum, there's one line, and the shaded side is fine. Its ends start at about a tenth of the target, or a quarter of a target range if that's more. `reach` sets that distance in the number's own units, so `reach: 0.05` is 5 points on a percentage.
- **Nothing is cut off.** When a number wouldn't fit, the scale or the reach gets longer.
- **When there's nothing to be level with,** only the number shows, and a line under it says why: a filter puts away a fixed target, the plan has no numbers, or the data has no earlier period. A total with `earlier` starts that way, until someone chooses dates.

## Pill: pass or fail, yes or no

A pill shows an answer that's true or false, such as whether something passed, is open or was approved. It has an icon and a word, so nothing depends on color. It's also called a status badge or a status indicator.

```js
columns: { inspected: { type: "yesno", label: "Yearly inspection", yes: "Pass", no: "Fail" } },

{ kind: "pill", title: "Buses that passed", value: "inspected" },
{ kind: "table", title: "Every route", by: "route", columns: [{ kind: "pill", value: "inspected" }, { kind: "trend", value: "riders" }] }
```

- **Send `true`, `false`, or `null` for not known.** Each row you send is one answer. Only the latest date counts, unless `overTime` is `"sum"`. Without `yes` and `no`, the words are "Yes" and "No".
- **"Pass" on its own means that every answer is a pass.** With several answers, it counts them, such as "Pass: 4 of 6".
- **"Not known" never counts as a pass or a fail.** It has a dashed edge, and the pill says how many there are, such as "Pass: 4 of 6, 2 not known".
- **When there are several answers, its table and CSV have all three counts.**
- **A yesno column is also a rate,** the share that are yes, so it works as the `value` of any chart that takes a rate. Answers that aren't known are left out of the share, and the chart says that some are missing. Nothing can be split or filtered by a yesno column.
- With `hide`, a pill that comes from too few says "Hidden". That goes by how many answers there are, known or not, so it can still show that only 1 failed.

## Before/After: a dumbbell chart

A Before/After chart, or dumbbell chart, shows two values for each name as dots, with a line between them, so the longest lines are the biggest changes. It's also called a dumbbell plot or a connected dot plot. The two values are the prior year and now, or two number columns or two rates, such as a plan and what happened:

```js
{ kind: "change", title: "Jobs filled, before and after", value: "filled", by: "department" }
```

- **Choose it** when what matters is how far each name moved. To compare how large the names are, use `bars`. For what happened in between, use a `trend`.
- **The hollow dot is before, and the solid one is now.** It compares with the same dates a year earlier. `compare` uses another column or rate instead, such as `value: "pay", compare: "budget"`. Then the chart says "Difference", "Above" and "Below", and nothing calls it a change. An amount needs another amount, and a rate needs another rate.
- **For a total that adds up every date, [choose dates first](targets-and-scales.md#compare-with-a-target-a-plan-or-last-year).** Every date is showing at first, so nothing is earlier, and the chart says so.
- **Both numbers always show,** with the difference after them. For an amount over time, it's a percent, or the plain amount when there's no percent to give. For a rate, it's points for a percentage, and the plain amount for anything else, such as $518. For a plan, it's how far off the number is.

**Good to know**

- **The scale doesn't have to start at zero,** because a dot is read by its place and not its length. Zero stays while the changes are easy to see with it, and `zero` can decide instead. See [Zero baseline: choose whether a scale starts at zero](targets-and-scales.md#zero-baseline-choose-whether-a-scale-starts-at-zero).
- **Its summary names the largest rise and the largest fall,** by amount, with every name that ties for one.
- **Names are in order of their numbers now,** and not by how much they changed. With more than 12 names, one that changed a lot can be in "Others".
- **A name needs rows in the dates showing.** One that had them only in the earlier dates isn't there. One with a missing number is, with "No data" and only the dot it has.

## Heat Table: a heat map with its numbers

A Heat Table, or highlight table, is a real table with its cells shaded by value, like a heat map that keeps its numbers. Spreadsheets call the shading a color scale. The shades compare every cell in the table, and not only those in the same row or column:

```js
{ kind: "heat", title: "Employees in each department", value: "employees", by: "department", width: "full" },
{ kind: "heat", title: "Average pay, by department and area", value: "averagePay", by: "department", across: "area" }
```

- **Choose it** to look up numbers and see where the high ones are, over time or for two categories at once. For the shape of a few lines, use a `trend`.
- **Without `across`, each date is a column.** With more than 13 dates, they're joined into months, quarters or years, whichever is the shortest that makes 13 columns or fewer. Weeks show only when you ask for them. `each` chooses one: `"day"`, `"week"`, `"month"`, `"quarter"` or `"year"`.
- **There are 7 shades of one color,** the palette's first or your `accent`. They start near the smallest number, and not at zero, so the palest shade can still be a large number. With numbers on both sides of zero, there are two colors. Each gets stronger away from zero, and zero has no shade.
- **Choosing a name,** at the side or across the top, leaves only its row or column.
- **Give it a whole row when it has more than about 6 columns,** with `width: "full"`. When the columns don't fit, such as on a phone or in half a row, each name has its own block of cells, and each cell says what it is.
- **By keyboard,** Tab goes to each name, across the top and then down the side. A name at the side opens a tooltip with its whole row.

**Good to know**

- **Asking for shorter dates makes up to 26 columns.** With more than that, it uses the next one up. Years are never joined, so 30 years are 30 columns. Filtering to fewer dates can bring the shorter ones back.
- **A joined column adds up its dates,** or uses the last one for something counted at a moment, such as employees. When a month, a quarter or a year starts late or ends early, a line at the bottom says which dates it has. It doesn't notice one missing from the middle.
- **With `across`, names go in order by name.** `order: ["North", "South"]` picks which ones show, and puts them in that order. A line says how many aren't there. More than 13 is refused.
- **Rows are in order of their totals,** largest first. For something counted at a moment, that's the latest number. A name with no rows in the dates and filters showing isn't there. The button shows 50 more at a time.
- **A few numbers far from the rest don't stretch the shades.** They get the last shade, and the key says "or more" or "or less". When the numbers are too far apart for that, the scale is logarithmic. That's chosen once, so a filter never changes it. `scale` sets its ends or `log` yourself, as it does for a distribution.
- It can't be a small chart.

## Survey: a Likert chart of answers

A Survey chart, or Likert chart, shows answers on a scale, such as strongly disagree to strongly agree:

```js
{ kind: "survey", title: "What people said", value: "people", by: "question", sides: true,
  answers: { column: "answer", order: ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"], none: ["Not applicable"] } }
```

- **There are two ways to draw it.** Without `sides`, each answer has a small bar of its own, from the same line, which is best for comparing one answer across questions. With `sides: true`, bars go to both sides of a line (a diverging stacked bar chart), which is best for seeing which way people lean. Neutral goes across the line there, so it can look like half agreement. It always has its own number, and the number for each side leaves it out.
- **The data has a row for each answer to each question.** `by` is the column with the questions, `answers.column` has the answers, and `value` is how many people the row stands for. If your file has a row for each person and a column for each question, first turn it into a row for each person's answer to each question, with a column of 1s for `value`. `by` can be any other category, too, such as the office people work in.

```js
table({
  source: "Staff survey", asOf: "2026-10-31",
  columns: {
    question: { type: "category", label: "Question" },
    answer: { type: "category", label: "Answer" },
    people: { type: "number", label: "People", format: ",.0f" },
  },
}, {
  question: ["I have the tools I need", "I have the tools I need", "I have the tools I need", "My pay is fair", "My pay is fair"],
  answer: ["Disagree", "Agree", "Not applicable", "Strongly disagree", "Agree"],
  people: [12, 40, 3, 25, 28],
})
```

- **When people were asked more than once,** add a date column. With `overTime: "last"`, the chart shows the latest survey. With `"sum"`, it adds up every survey that's showing.
- **`order` lists every answer,** two to seven of them, from one end to the other. With an odd number, the one in the middle is neutral.
- **`none` lists one or two answers that aren't on the scale,** such as "Not applicable" or "No response". They have their own number, which is a count, and percents leave them out. An answer in the data that isn't in `order` or `none` is refused.
- **Questions are in order by name,** with "Q2" before "Q10". To put some first, use `questions: ["...", "..."]`.
- **Choosing a question or an answer leaves only that one here.** An answer's share is still of everyone who answered.
- **By keyboard,** there's also a slider, where the arrow keys move through every answer to every question and say how many people gave it.
- **It works as a small chart,** in a `table` or `multiples`. There, it adds up the answers to every question, so leave out `by` and `questions`. It counts answers, so 14 people and 4 questions are 56. The number beside it is the share on the second side, or for the most common answer. With `sides`, when someone chooses answers, it's the share who gave one of those.

```js
{ kind: "table", title: "Each office", by: "office", columns: [
  { kind: "survey", title: "All questions", value: "people", sides: true, answers: { column: "answer", order: ["Disagree", "Neutral", "Agree"] } },
] }
```

**Good to know**

- **An answer can't be blank.** Send something like "No response", and list it in `none`. An answer that nobody gave can be left out, and it shows as 0%. When small counts are hidden, one that's sent as 0 is hidden, and one that's left out still says 0%.
- **Each side is named for the words its answers share,** such as "Agree". When they share none, it lists them. For other names, use a pair: `sides: ["Unhappy", "Happy"]`. The first is for the first half of `order`.
- **Colors:** with `sides`, each side has its own, paler toward the middle. Without `sides`, the most common answer has the strongest color, and the others are pale gray. If the answers have colors in another chart, or in the look's `colors`, they keep those here, and the rest are gray.
- **With small counts hidden,** a small number of answers is "Hidden", and so are others that would give it away. No answer is called the most common then, because a hidden one could be. A hidden number in `none` hides the question's total too, but a chart of the same total, split by question, still shows it. When one side has a hidden number, that side isn't drawn.
- If any of a question's numbers is below zero, or nobody answered it, it isn't drawn, and a line says so.

## Distribution and Density: how numbers are spread out

A total or an average can hide a lot. These two charts look at each row's own number:

```js
{ kind: "distribution", title: "How long people have worked here", value: "years", count: "employees", boxplot: true },
{ kind: "density", title: "Pay and years worked", value: "averagePay", along: "years", by: "department" }
```

- **Choose a distribution** for one number about each person or thing, and **a density chart** for two numbers about each, when there are too many to draw.
- **A distribution** (a density plot, or KDE, and an alternative to a histogram) shows where most of the numbers are, and the middle one, or median. Every curve holds the same area, so a small group's shape is as easy to see as a large one's. The table has the counts.
- **A density chart** (a 2D density plot or density contour plot, in place of a crowded scatter plot) shows how two numbers go together. The stronger the shade, the more rows are there. The lightest part holds about 97% or more of the rows on the scale. When it shows one name, it also has an outline around about half of the rows, where they're closest together, and a line through the middle of them. With many rows in one place, such as at zero, the outline can hold far more than half, and the key, the table and Info say how many. The rows farthest outside the shading are dots, up to 40 for each name. One dot can stand for several in the same place, and its tooltip says how many. Shading the crowd and keeping the outliers as dots is an idea close to [Splatterplots](https://doi.org/10.1109/TVCG.2013.65), by Adrian Mayorga and Michael Gleicher (2013).

| Setting | What it does |
| --- | --- |
| `count: "employees"` | How many each row stands for. Without it, each row is one |
| `per: "item"` | On a distribution, adds up the rows for each name in a category column first, so each name counts once. With `count`, a name is left out when that column adds up to 0 for it. The `value` can't be a rate. [Process maps](#process-map-how-many-are-in-each-phase-and-how-long-it-takes) use it |
| `scale: { from, to, log }` | Where the scale starts and ends, and `log: true` for a logarithmic one, where each step multiplies. That one can't show zero or below, so those numbers are off the scale |
| `alongScale` | The same, for `along` in a density chart |
| `zero: true` | Always has zero on the scale, or on both scales of a density chart. They're never logarithmic then |
| `boxplot: true` | Adds a box plot over a distribution, one for each curve |
| `outline` | On a density chart, `true` always shows each name's outline, and `false` never does. Without it, the outline shows when there's one name. High contrast always shows it, because shading has no edge |
| `middle` | The same, for the line through the middle. High contrast doesn't change it, and there's no line when small counts are hidden |
| `tooltip: "none"` | Turns off the tooltip and the keyboard slider |

- **Each row you send is one number,** unless you use `count` or `per`, so send people if you want to see people. A row for each team shows teams.
- **A box plot** marks percentiles. The box is the middle half (the 25th to the 75th percentile), the line in it is the middle one, and the whiskers run from the 5th to the 95th, so they hold the middle 90%. Many box plots end their whiskers somewhere else, so the key says what these mean. A whisker without a cap goes past the end of the scale.
- **By keyboard,** the arrow keys move from range to range, bars past the ends included, and then from dot to dot in a density chart. With a box plot, Home reads its numbers. With more than one name, Tab to a name to hear its middle 90%.

**Good to know**

- **A density chart in words:** the first of its two tables has a row for each name, with the share of its rows that are inside the outline, how far the outline goes each way, a slope, and its outliers. The slope is such as "About +$530, fairly closely", for each 1 or each 10 more in years worked, as the heading says. It's the middle one of the slopes between many pairs of points (the Theil-Sen estimator), so a few far ones don't pull it. The words after it come from Kendall's tau, which runs from 0, for no pattern, to 1, when the two numbers always go up together, or one always goes down as the other goes up. It's "closely" from 0.5, "fairly closely" from 0.3, and "loosely" from 0.1.
- **Outliers in words:** how many dots each name has, and where most of them are, such as "10, most with higher years worked". When a name has 40, there may be more, so it says "the 40 farthest".
- **There's no slope** when the left and right halves clearly go different ways, when the pattern is weaker than "loosely", when the rows are in fewer than 10 spots on the chart, or for "Others", which mixes names. On a logarithmic scale, it only says up or down. With small counts hidden, there are no slopes and no counts, the share is rounded to the nearest 10%, and the outline's ends are rounded out to the ends of the ranges.
- **Rows that are averages** can use a rate, such as pay divided by employees. The curve is then of the rows' averages, and not of each person's pay.
- **The scale is picked once,** from all the data. When a fifth of it or more is unused, such as after a filter, the chart zooms in to the part in use. It holds still while dates play. `scale` turns zooming off when it says where to start or end, and `zero: true` keeps zero. With `per`, the scale is made again from the new totals after each filter.
- **It's logarithmic** when the numbers are all above zero and spread out by multiplying, and Info says so. `log: false` or `zero: true` turns that off. A logarithmic scale starts at the smallest number the format can show or higher, so give small numbers enough decimals.
- **A distribution's scale stops before numbers that are far from the rest,** when that saves at least a sixth of the scale. It ends about 3 standard deviations from the average, plus a little room. A standard deviation is a usual distance from the average, and nearly all numbers are within 3 of them. Each row counts once here, whatever `count` says. `scale` sets the ends instead.
- **What's past an end is one bar there,** with how many there are over it and the farthest one under it, such as "12" and "to 510". With more than one name, each has its own bar, and the number over them is for all of them. A bar with a gap near its top is cut short, so the curves keep their height. When there isn't room for the words under a bar, the table still has them.
- **A density chart's scales** leave out at most about the farthest 0.2% at each end, and only when they're far from the rest. The chart says how many. With small counts hidden, its scales stop where a distribution's do, and nothing says how many are left out.
- **The curves are smoothed,** so use the table for exact counts. The middle and the percentiles are exact to about a 500th of the scale.
- **For numbers counted at a moment,** only the latest date is used, as on other charts. With `overTime: "all"`, every date showing counts. But if any column the chart uses is `"last"`, including `count` and `along`, only the latest date does.
- **A dot can be one person,** and so can the number under a bar past an end, which is the farthest one, rounded away from the scale. When the table hides small counts, there are no dots, no bars past the ends and no box plot, and nothing says how many are past the end of the scale. Small ranges are joined to the ones beside them, and the middle is given only as the range it's in. Charts of the same number then need the same `scale`, and `zero: true` in all of them or none, or they're refused.

## Curve: lines along a number

A curve is a line chart whose scale across is a number and not a date, such as a score at each share of the data, a harvest for each amount of water, or wait times as more people call:

```js
{ kind: "curve", title: "Harvest by how much water each bed got", value: "each", along: "water", by: "crop" }
```

- **Points are placed by value,** so 10 and 20 are closer together than 20 and 100. When they're all above zero and grow by multiplying, such as 1, 10 and 100, each step of the scale multiplies too. `alongScale: { log: true }` or `{ log: false }` decides it, and `{ from: 0, to: 50 }` shows a part. A note says how many points are outside.
- **Give the `along` column `across: "none"`,** because it isn't added up. A percent there needs it. Use a format that tells its numbers apart, such as `.1%` for 0.5% and 1%.
- **The chart, the tooltips and the table use the `along` column's own label and format.**
- **By keyboard,** Tab to the chart. The arrow keys move from point to point.

**Good to know**

- **Rows at the same place are added up,** as on any other chart, and a rate divides the totals. With `across: "none"`, such as a score, there can be one row for each point, and two are refused. In a table with dates, `overTime: "last"` allows one for each date, and shows the latest.
- **A line can have fewer points than the others.** It goes straight to its next one. A number sent as `null` breaks it, and so does a hidden one.
- **Hiding small counts doesn't hide where they are.** The scale and the table still have that place, and it says "Hidden". Round the `along` numbers, or leave out any that shouldn't show.
- **There can be 1,000 different numbers in `along`.** For a number about each row, use a density chart.

[learning-curves.ts](../examples/learning-curves.ts) is a complete one.

## Sankey: follow a total from one column to the next

A Sankey chart shows how a total splits up, and how the parts mix again. It's also called a Sankey diagram, and it's close to an alluvial diagram:

```js
{ kind: "sankey", title: "Where people came from, and the hours they work", value: "employees", stages: ["before", "department", "hours"] }
```

- **Choose a Sankey chart** when what matters is how two or more categories go together, such as which departments hire from which places. To compare sizes, bars are easier to read.
- **Every column holds the same total,** split another way. The wider a band, the more goes from one name to the next.
- **It reads each row across,** so every row needs a name in each of those columns. It isn't for a list of links with a "from" and a "to", where a name can come back later. When those are places, use a flow map.
- **By keyboard,** a slider after the names goes through every band.

**Good to know**

- **One column's names have colors,** and the others are gray, so two names never look related because they share a color. It's the column that has colors in another kind of chart, or that the look's `colors` names. Without either, Scrutable picks one.
- **When three or four columns don't fit,** such as on a phone, each pair is drawn on its own, one under the other.
- **With small counts hidden,** a band that comes from too few isn't drawn, and the table says "Hidden". Others are hidden with it when the names' totals would give it away, [with some limits](your-data.md#hide-small-counts).
- If any number is below zero, there are no bands, only the names, the table and a line that says why.

## Overlap: what groups share

An Overlap chart is a ring with a piece for each group alone and each combination, like a Venn diagram with numbers:

```js
// In the table's columns. Each row has a list, such as ["Safety", "Training"].
courses: { type: "groups", label: "Courses" },

// In the views:
{ kind: "overlap", title: "Courses people took", value: "employees", by: "courses" }
```

- **Choose it when** people can be in 2 or 3 groups at once. With more groups, use bars, which have one for each combination.
- **Every number is just outside its piece,** apart from the middle's, which is everyone in all of the groups.
- **People can choose a piece,** such as those in Safety and no other group.
- **`list: true`** adds every combination in words beside it.

**Good to know**

- `value` can't be a rate, because the pieces of a rate don't add up.
- Rows in no group aren't drawn. A line under the ring says how many there are.
- If any number is below zero, there's no ring, only a line that says so and the table.

## Process Map: how many are in each phase, and how long it takes

A process map has a box for each phase, in order, with an arrow from each one to the next. By default, a box is as tall as the number of items there now, and as wide as the average time it takes. With `dates: "moved"`, it can [play](#watch-a-process-move). Then every box is one width, and fills and empties as things move through.

It can start from a plain list of actions, one for each time an item arrived in a phase:

```js
import "@awrylabs/scrutable/distribution";
import { phasesFrom } from "@awrylabs/scrutable/process";
import { dashboard } from "@awrylabs/scrutable";

const actions = {
  item: ["P-1001", "P-1001", "P-1001", "P-1002"],
  phase: ["Intake", "Review", "Issued", "Intake"],
  time: ["2026-03-02", "2026-03-04", "2026-03-20", "2026-03-18T09:30"],
};
const phases = phasesFrom(actions, { asOf: "2026-03-31", done: ["Issued"], labels: { item: "Application" } });

await dashboard(document.querySelector("#charts"), {
  title: "Permits", filters: ["phase"],
  table: { source: "Permit office", asOf: "2026-03-31", ...phases },
  views: [
    { kind: "process", title: "Where applications are", by: "phase", order: ["Intake", "Review"], width: "full" },
    { kind: "distribution", title: "Days for each application", value: "time", per: "item" },
  ],
});
```

**The actions can be rows too.** Then say which name in each row has the item, the phase and the time:

```js
const log = [{ request: "R-201", step: "Reported", at: "2026-11-02" }, { request: "R-201", step: "Repaired", at: "2026-11-10" }];
const phases = phasesFrom(log, { item: "request", phase: "step", time: "at", asOf: "2026-11-30", done: ["Repaired"] });
```

From a CSV file, [`readRows()`](builder.md#read-a-csv-file-in-code) gives rows like these. `times` keeps the time of day:

```js
import { readRows } from "@awrylabs/scrutable/read";

const log = readRows(text, {
  request: { type: "category", label: "Request" },
  step: { type: "category", label: "Step" },
  at: { type: "date", label: "Arrived" },
}, { times: ["at"] });
```

If your data has a row for each item and a column for each step's date, turn it into a log first. [process-bottleneck.ts](../examples/process-bottleneck.ts) has the line that does it.

- **`phasesFrom()` gives back `date`, `columns`, `rates` and `data`,** for a dashboard's `table`.
- **An item is text,** so send `"1001"` and not `1001`.
- **An item leaves a phase when it arrives in the next one.** When it goes back to a phase, those times are added up. While it's still in a phase, its time there isn't known, so the averages leave it out.
- **`labels`** are the words people read for the item and the phase, such as `{ item: "Application", phase: "Step" }`. Without them, they're "Item" and "Phase".
- **`done` lists the phases that end the process,** such as "Issued". They have no box.
- **`asOf`** is the last day the actions cover. **`unit`** is `"days"`, or `"hours"`. A time without a zone is read as UTC.
- **`also`** adds more to filter by, such as `{ office: { label: "Office", names: [...] } }`, with one name for each action. With rows, leave out `names`, and it's what each row has under `office`. An item's first action decides.
- **`dates: "moved"`** gives a row for each move, so the map can play. See [Watch a process move](#watch-a-process-move).
- **Other numbers can set the size.** `value` is the height, and `wide` is the width. In a map that plays, `wide` is only written. Each is a number column that adds up, or a rate. With both, any table works, and not only one from `phasesFrom()`. A missing or hidden number gets a dashed outline.
- **`order`** lists the phases from first to last. Any that it leaves out come after those, in order by name.
- **Choosing a phase** filters the other charts, and every box stays here.

### Watch a process move

Add `dates: "moved"`, and the map gets a play button:

```js
const phases = phasesFrom(actions, { asOf: "2026-03-31", dates: "moved", done: ["Issued"] });

await dashboard(document.querySelector("#charts"), {
  title: "Permits", filters: ["phase"], each: "week",
  table: { source: "Permit office", asOf: "2026-03-31", ...phases },
  views: [
    { kind: "process", title: "Where applications are", by: "phase", order: ["Intake", "Review"], width: "full" },
    { kind: "distribution", title: "Days for each application", value: "time", per: "item", count: "left" },
  ],
});
```

- **While it plays, bubbles leave one box and drop into the next,** and the boxes empty and fill at the same pace. What skips a phase, or leaves for good before the last one, goes over the boxes, and what goes back goes under them. When the boxes are in one column, such as on a phone, over is on the left and under is on the right.
- **Every box is the same width and has the same floor,** so only its height changes. The average time is written under it, or beside it when the boxes are in one column.
- **After Pause, that date's bubbles wait between the boxes,** so people can see what moved and where. With less motion, they wait there on every date.
- **A bubble is a round number of moves,** such as 1, 5 or 20, and the key says which. It stays the same for every phase and every date, until a filter changes. The last bubble in a group is smaller when it stands for less.
- **While one date shows, a box** is as tall as the number of items there at the end of that date, and the average time is for those that left during it.
- **The table has the same numbers in words:** how many arrived, how many left, and where they went.
- **An average adds up each item's visits to a phase.** One that was in review for 10 days and came back for 5 counts as 15 days. Only visits that ended on the dates showing are in it. `left` counts each visit, and so do the bubbles. Arriving in the phase it's in already isn't a move.
- **For a distribution of times, add `count: "left"`.** Then only finished visits count. With `per`, an item that finished nothing on the dates showing is left out. One that's still in a phase has no total yet.

### Show how a number changed

A box can show how a running number went up or down. `valueAs` is for the height. `wideAs` is for `wide`, and needs a running number there, such as `wide: "here", wideAs: "most"`. Both take the same two words:

| Setting | What it shows |
| --- | --- |
| `"most"` | The most that were there at once, on any date showing. While dates play, it's the most so far |
| `"change"` | How much it went up or down over the dates showing. Half of the full height is no change, a taller box is filling, and a shorter one is emptying. The words beside it say "+12 filling" or "−5 emptying", or only "+12" or "−5" when that fits more boxes side by side |

**Count each item once with `per`.** On a distribution, `per: "item"` adds up each item's rows first. The curve then shows the time for the whole process, and choosing a phase shows the time for that phase. An item with a missing number has no total yet, and a line under the chart says how many there are.

**To count items,** such as permits by type, add a column with 1 on each item's first row. `arrived` and `left` count visits, so an item is in them once for each phase, and again when it comes back. `finished` is the days in visits that ended.

```js
const seen = new Set();
phases.data.permits = phases.data.item.map(item => seen.has(item) ? 0 : (seen.add(item), 1));
phases.columns.permits = { type: "number", label: "Permits", format: ",.0f", overTime: "sum" };
```

**Good to know**

- **Without `dates: "moved"`, `phasesFrom()` gives back** a row for each item and phase. Its columns are `started`, `item`, `phase`, `time`, `here`, `finished` and `left`, and its rate is `average`. `started` is the item's first day, so date filters choose items by when they started.
- **With `hide: { below: 5 }`,** a box's numbers are hidden when fewer than 5 items have been in the phase, however many are there now or have left it. With `count: "here"`, that's fewer than 5 there now, but then no chart can use `per`. With `dates: "moved"`, a finished visit counts as two, because it has two rows, so use `below: 10` there to hide phases with fewer than 5 visits.
- **With `dates: "moved"`, it gives back** a row for each arrival and one for each time something left. Its columns are `day`, `item`, `phase`, `next`, `time`, `here`, `arrived`, `finished` and `left`, and its rate is `average`. A date filter then keeps what happened on those dates. `here` still counts everyone there at the end of them. A filter on `next` keeps only what went there, so `here` means nothing with one.
- **Any table with a row for each move works.** `to` is a category column with the phase each row went to next, and `moves` is a number column that says how many left. `arrivals` is a number column too, for bubbles from outside. The next phase can have at most 50 names. A row that stays in its phase needs 0 for `moves`.
- **When there's no room for them,** as with very large text on a phone, there are no bubbles. With small counts hidden, a small number of moves has no bubbles, and the table hides how many arrived and left when either is small. A map with more than 8 phases then doesn't play, counting the ones in `done`.
- It can't be a small chart.

## Chart Table and Small Multiples: small charts side by side

**Chart Table.** A Chart Table, or table with sparklines, has a row for each name and a small chart in each column. **Choose it** to see several things about each name.

**Small multiples.** Small multiples draw the same small chart once for each name. They're also called trellis or faceted charts. **Choose them** to compare the shape of one chart across names.

**In both, a small chart opens at full size** with a click or Enter, with its scale, key, tooltip, table, Info, Menu and 508 check. Small, it has only its marks and one number as text: the latest for a trend, the middle for a distribution, the number now for `change`, the distance to the target for a level, and one share for a survey. A `number` or `pill` column is only words, so it doesn't open.

```js
{ kind: "table", title: "Every department at a glance", by: "department", columns: [
  { kind: "trend", value: "employees" },
  { kind: "bars", title: "Pay and budget", value: "pay", compare: "budget" },
  { kind: "gauge", value: "filled", target: { min: 0.9 } },
] },
{ kind: "multiples", title: "Jobs filled, in each area", by: "area", chart: { kind: "trend", value: "filled" } }
```

- **Kinds that work small:** `trend`, `bars`, `change`, `gauge`, `level`, `distribution` and `survey`, and `number` and `pill` in a table or an Expanding Card. Each one takes its usual settings, such as `target`, `compare`, `zero` or `answers`, but not `by`, a size, `upright`, `follow`, `questions`, a tooltip or a description. A `sentence` works on all but bars, `change`, distributions, surveys and pills.
- **The charts in a column share a scale when all of them can be read on it.** Otherwise each has its own, and the column's heading or a note says so. Bars with no target or comparison always share, because a bar alone on its own scale is always full. Surveys share too, unless you ask for separate scales. `scales: "shared"` or `scales: "separate"` on the view decides for every column, apart from distributions, which always share.
- **Every name gets a row,** and none are added up as "Others". The first 10 show, and a button shows 50 more at a time. The first column puts them in order.
- **Choosing a name filters every chart,** and this one too. Bars, `change` and surveys open with all of the names on this page of the table, so they can be compared. Every other kind opens with the one name.

**Good to know**

- **A column's `title`** is its number's label unless you give it another. Two columns can't have the same title.
- **On a phone** or in a narrow card, each row becomes a short list with the name of each column beside its chart.
- **The table view and the CSV** have every column's numbers. A trend has its first and last. The whole chart's own table has all of its dates.

## Expanding Card: open a row to a set of charts

An Expanding Card keeps a page short. It's a row with a title and words, or with small charts and numbers, and a button at its right that opens a set of whole charts:

```js
import "@awrylabs/scrutable/expand";

{ kind: "expand", title: "Visits", text: "How many people came in, where and why.",
  columns: [{ kind: "number", value: "visits" }, { kind: "trend", title: "Each month", value: "visits" }],
  views: [
    { kind: "trend", title: "Visits over time", value: "visits", by: "clinic" },
    { kind: "bars", title: "Reasons for visits", value: "visits", by: "reason" },
  ] }
```

- **`views` are the charts it opens to,** with the same settings as anywhere else. One takes the whole width, and several go side by side.
- **`opens: "down"` is the usual way.** The charts open under the row and push the rest of the page down. **`opens: "popup"`** opens them over the page, and Close or Escape goes back.
- **`columns` are small charts in the row,** six at most: `trend`, `distribution`, `number`, `pill`, `gauge` and `level`. They take the same settings as in a Chart Table, and two that show the same number each need a `title`. Each is about everything the filters keep, and opens as a whole chart when someone clicks it, apart from a `number` or a `pill`. The other small charts compare several names, so they go in `views`. Without `columns`, the row has only words.
- **`text` and the title can follow the filters,** such as `"Visits to {clinic:clinics}"`.
- **Its charts follow every filter, open or closed,** and choosing a name in one filters the rest of the page. They're drawn only when the card opens.
- **Each card opens on its own,** so people can have several open at once. In a card with `by`, one row is open at a time.
- **By keyboard,** a screen reader is told whether the card is open. A pop-up moves focus to Close, and back to the button afterward.

### A row for each name

Add `by`, and there's a row for each name in that column, such as every clinic. New names in the data get a row too:

```js
{ kind: "expand", title: "Each clinic", by: "clinic",
  columns: [{ kind: "trend", value: "visits" }, { kind: "number", value: "punctual" }],
  views: [
    { kind: "trend", title: "Visits to {clinic}", value: "visits" },
    { kind: "bars", title: "Why people came", value: "visits", by: "reason" },
  ] }
```

- **The charts it opens are only about that row's name.** They follow the other filters too. Opening a row filters nothing else on the page.
- **`columns` is needed here,** with one to six small charts. They're the same kinds as in a [Chart Table](#chart-table-and-small-multiples-small-charts-side-by-side), and `scales` works the same way.
- **`{clinic}` in a title becomes the name of the open row.** A pop-up has that name in its title anyway.
- **The button at the end of a row opens its charts.** Choosing the name filters the page, as in any chart. If a filter takes the open row away, it closes.
- **It has Table, Full size, Info and Menu,** as a Chart Table does. Its pictures and files have the rows, and not the charts that are open. The first 10 names show, and a button adds more.
- **Split its charts by something else.** A chart in `views` with the same `by` as the card is refused, because each row is about one name.

**Good to know**

- **The 508 check covers what's showing,** and says when a card or its rows are closed. Open the ones that open under their row before you run it. It closes a pop-up first, so check a pop-up's charts with Check 508 in each one's menu.
- **With `hide`, a row's number can be hidden only because of another name's,** and the charts it opens may show it, as a filter on that name would.
- **Without `by`, the row has no Table, Info or Menu.** Each chart it opens has its own.
- **It prints as it looks,** so open a card under its row first to print its charts.
- **It's always as wide as the dashboard,** so it has no `width` or `height`. It can't hold another Expanding Card or a heading.

[expanding-cards.ts](../examples/expanding-cards.ts) is a complete one.

## Size and layout

**Every view can also have a size,** apart from an Expanding Card:

| Setting | Choices |
| --- | --- |
| `width` | `"third"`, `"half"` or `"full"`, for how much of a row it takes. It's half without this, though upright bars can take the whole row. A dashboard with one view gives it the whole row. In a narrow space, thirds go two to a row and everything else gets a row of its own. On a phone, every chart does |
| `height` | `"short"`, `"medium"` or `"tall"`, about 0.7, 1 and 1.5 times the usual height. A chart still takes the room its names and the reader's text size need, so `"short"` changes little on a Sankey chart or on bars that lie across |

```js
{ kind: "trend", title: "Employees over time", value: "employees", width: "full", height: "tall" }
```

**Every card is laid out the same way.** The title is at the upper left, the buttons are at the upper right, and notes are at the lower left. Any list of colors is on the right, or under the chart on a phone.

**A heading can go among the charts,** and so can [a title that follows the filters](titles-and-words.md#dynamic-titles-name-whats-chosen):

```js
{ kind: "title", title: "This year" }
```

## Every kind, and what it needs

Each kind has a short name, for people, and a word in code, for `kind`:

| Chart | `kind` | Needs | Shows |
| --- | --- | --- | --- |
| **[Trend](#trend-change-over-time)** | `trend` | `title`, `value`, and `by` for a line for each name | Up to 5 lines. With more names than that, the 4 largest and "Others" |
| **[Multi-Line](#multi-line-and-dual-axis-show-different-numbers-together)** | `lines` | `title`, and `values`, two to five numbers in the same unit | A line for each number, on one scale |
| **[Dual Axis](#multi-line-and-dual-axis-show-different-numbers-together)** | `dual` | `title`, and `values`, two numbers | Two lines. The first has its scale on the left, and the second on the right |
| **[Horizontal Bar, Vertical Bar](#horizontal-bar-and-vertical-bar-compare-names)** | `bars` | `title`, `value`, `by`. `upright: true` stands them up. `follow` says whether they go [where a Map Stack goes](maps.md#put-bars-beside-it-that-go-where-the-map-goes) | A bar for each name. With more than 12 names, it starts with the 11 largest and "Others", and a button shows 50 more at a time. When "Others" would be the longest bar, a note has its number instead |
| **[Stacked Bar](#stacked-bar-show-the-parts-of-a-whole)** | `stacked` | `title`, `value`, and `by`, a category column. `upright: true` stands it up, and `order` lists the names. `value` can't be a rate | One bar for the total, with a piece for each name and its percent. Up to 6 names. With more than that, the 5 largest and "Others" |
| **[Before/After](#beforeafter-a-dumbbell-chart)** | `change` | `title`, `value`, `by`, and `compare` to use another column or rate instead of the prior year | Two dots for each name, with a line between them. Up to 12 names. With more than that, the 11 largest, and a note with the number for all of the others together |
| **[Overlap](#overlap-what-groups-share)** | `overlap` | `title`, `value`, and `by`, a groups column with 2 or 3 groups. `value` can't be a rate. `list: true` adds a list beside it, with every combination in words | A ring with a piece for each group alone and each combination |
| **[Distribution](#distribution-and-density-how-numbers-are-spread-out)** | `distribution` | `title`, `value`, and `by` for a curve for each name | A smooth curve, highest where most of the numbers are, with a line at the middle. Up to 5 curves. With more names than that, the 4 largest and "Others" |
| **[Process Map](#process-map-how-many-are-in-each-phase-and-how-long-it-takes)** | `process` | `title` and `by`, the phases. `order` lists them. `value` sets the height of each box, and `wide` the width, or only a number with it in a map that plays, and `valueAs` and `wideAs` show how a running number changed. `to`, `moves` and `arrivals` say what moved, for a table that isn't from `phasesFrom()` | A box for each phase, in order, with arrows between them. Up to 12 phases |
| **[Curve](#curve-lines-along-a-number)** | `curve` | `title`, `value`, `along`, a number column to go across, and `by` for a line for each name | Lines along a number in place of dates. Up to 5 lines. More are refused, and there's no "Others" |
| **[Density](#distribution-and-density-how-numbers-are-spread-out)** | `density` | `title`, `value`, `along`, a number to go across, and `by` for a color for each name | Shading that gets stronger where there are more rows, and dots for the ones farthest away. Up to 3 colors. With more names than that, the 2 largest and "Others" |
| **[Sankey](#sankey-follow-a-total-from-one-column-to-the-next)** | `sankey` | `title`, `value`, and `stages`, two to four category or groups columns in order. `value` can't be a rate | A column of names for each stage, with bands between them. Up to 6 names in each. With more names than that, the 5 largest and "Others" |
| **[Survey](#survey-a-likert-chart-of-answers)** | `survey` | `title`, `value`, `by`, the column with the questions, and `answers`. `sides` puts the bars on both sides of a line, and `questions` says which come first. `value` can't be a rate | A row for each question, with the share of people who gave each answer. The first 10 questions, and a button for more |
| **[Heat Table](#heat-table-a-heat-map-with-its-numbers),** or **Heat Timeline** with dates | `heat` | `title`, `value`, `by`, and `across` for a column for each name in a second category. Without `across`, there's a column for each date | A real table with shaded cells. The first 10 names, and a button for more. Up to 13 columns, or more dates if you ask for them |
| **[Map, Map Stack, Flow Map](maps.md#maps-one-layer-or-a-stack-of-them)** | `map` | `title`, `value`, `by`, a category column with places, and `places`, their shapes. `tiles`, `across`, `at`, `layers` and `to` make the other types | Places as they look from above a globe, filled, as tiles, or with dots. In a stack, choosing a place goes in to smaller ones, and the last layer can be bars |
| **[Card](#card-one-number)** | `number` | `title`, `value` | One number |
| **[Gauge](#gauge-and-level-one-number-against-its-target)** | `gauge` | `title`, `value`. `scale: { from, to }` sets its ends | One number, as half a ring that fills up to it |
| **[Level](#gauge-and-level-one-number-against-its-target)** | `level` | `title`, `value`, and `target`, `compare` or `earlier`. `reach` sets how far past the target its ends are | A builder's level. Its bubble shows how far one number is from where it should be |
| **[Pill](#pill-pass-or-fail-yes-or-no)** | `pill` | `title`, and `value`, a yesno column | An icon and a word, such as "Pass", and how many when there are several answers |
| **[Chart Table](#chart-table-and-small-multiples-small-charts-side-by-side)** | `table` | `title`, `by`, and `columns`, one to six small charts | A row for each name, with a small chart in each column |
| **[Small Multiples](#chart-table-and-small-multiples-small-charts-side-by-side)** | `multiples` | `title`, `by`, and `chart`, the small chart to repeat | The same small chart once for each name |
| **[Expanding Card](#expanding-card-open-a-row-to-a-set-of-charts)** | `expand` | `title`, and `views`, the charts it opens to. `text`, `columns` for small charts in the row, and `opens`. `by` gives a row for each name, and then `scales` works too | A row as wide as the dashboard, or one for each name, with a button that opens its charts |

**Some settings work only on some kinds.** The others refuse them, and say which kinds can have them:

| Setting | Kinds |
| --- | --- |
| [`target`](targets-and-scales.md#compare-with-a-target-a-plan-or-last-year) | `trend`, `bars`, `number`, `gauge`, `level` |
| [`compare`, `earlier`](targets-and-scales.md#compare-with-a-target-a-plan-or-last-year) | Those, and `change` |
| [`projection`](targets-and-scales.md#compare-with-a-target-a-plan-or-last-year) | `trend` |
| [`zero`](targets-and-scales.md#zero-baseline-choose-whether-a-scale-starts-at-zero) | `trend`, `lines`, `dual`, `curve`, `change`, `distribution`, `density` |
| [`description`](titles-and-words.md#add-tooltips-and-descriptions) | `trend`, `bars`, `change`, `overlap`, `process` |
| [`sentence`](titles-and-words.md#write-your-own-sentences) | `trend`, `lines`, `dual`, `bars`, `change`, `number`, `gauge`, `level` |
| [`tooltip`](titles-and-words.md#add-tooltips-and-descriptions) | All but `number`, `pill`, `gauge`, `level`, `table`, `multiples` and `expand` |
