# Which charts to put together: surveys, processes, targets and more

One chart answers one question. A good dashboard answers the next one too, so each of these starts with the question and adds the charts people will want right after it. The code here shows what's different about each one: what to import, and the charts. Each has a complete example to copy, with its table. To try charts on your own file first, try [the dashboard builder](builder.md), an early beta.

| You have | Start with |
| --- | --- |
| Answers to a survey | [What people said, and who said it](#a-survey-what-people-said-and-who-said-it) |
| A list of when each item got to each step | [Where a process gets stuck](#a-process-where-it-gets-stuck) |
| Places | [A map people can go into](#places-a-map-people-can-go-into) |
| A goal to reach | [How close you are, and since when](#a-goal-how-close-you-are-and-since-when) |
| Something that changed | [Before and after](#a-change-before-and-after) |
| A lot to show, and busy readers | [A page that starts short](#a-busy-reader-a-page-that-starts-short) |
| Scores as something grows | [A curve](#scores-as-something-grows-a-curve) |

## A survey: what people said, and who said it

An average of 3.4 hides a room that's split in half. A survey chart shows how many agree and how many disagree, so a question people are divided on has a long bar on both sides.

```js
import "@awrylabs/scrutable/survey";
import "@awrylabs/scrutable/multiples";

const scale = { column: "answer", order: ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"], none: ["Not applicable"] };

views: [
  { kind: "survey", title: "What people said", value: "people", by: "question", answers: scale, sides: true, width: "full" },
  { kind: "multiples", title: "Each team", by: "team", chart: { kind: "survey", value: "people", answers: scale, sides: true } },
]
```

- **Send a row for each answer to each question,** with how many people gave it.
- **The next question is who.** Choose a question, and the second chart shows which team agrees with it most.
- **If you asked more than once,** add a date column and a trend of the share who agree, and people can press Play to go from one survey to the next. The share is a rate, from a column with how many agreed and one with how many answered. For someone who didn't answer, send 0 in both:

```js
rates: { agreeing: { label: "Share who agree", format: ".0%", divide: ["agreed", "answered"] } },

{ kind: "trend", title: "Share who agree", value: "agreeing", by: "question" },
```

- **For small teams,** leave those rows out. [Hiding small counts](your-data.md#hide-small-counts) isn't enough, because each team's chart adds up every question, so 2 people with 4 questions count as 8.

[Complete example](../examples/likert-survey-chart.ts). [Every setting](charts.md#survey-a-likert-chart-of-answers). [Try it](https://scrutable.awrylabs.com/#surveys).

## A process: where it gets stuck

Permits, tickets, claims and hiring all work the same way. Things arrive, go through phases, and wait. A process map has a box for each phase. A tall one has a lot waiting in it, and its average time is written with it.

```js
import "@awrylabs/scrutable/distribution";
import { phasesFrom } from "@awrylabs/scrutable/process";

const phases = phasesFrom(log, { item: "request", phase: "step", time: "at", asOf: "2026-11-30", dates: "moved", done: ["Closed"] });

table: { source: "Repair desk", asOf: "2026-11-30", ...phases },
views: [
  { kind: "process", title: "Where requests are", by: "phase", order: ["Reported", "Inspected", "Repaired"], width: "full" },
  { kind: "distribution", title: "Days for each request", value: "time", per: "item", count: "left" },
]
```

- **Send a list of when each item got to each phase.** `phasesFrom()` works out when each one left, and adds up the times it came back.
- **The next question is whether it's always slow.** Choose a phase, and the curve shows how long each item spent there. A long tail is a few stuck items. A wide hump is a slow phase.
- **Press Play** to watch items go from phase to phase. That takes `dates: "moved"`, as above.

[Complete example](../examples/process-bottleneck.ts). [Every setting](charts.md#process-map-how-many-are-in-each-phase-and-how-long-it-takes). [Try it](https://scrutable.awrylabs.com/#processes).

## Places: a map people can go into

People look for their own state first, then their own county. With a latitude and a longitude for each location, one map goes from the country to each dot.

```js
import "@awrylabs/scrutable/map";
import { usCounties } from "@awrylabs/scrutable/us-counties";
import { usStates } from "@awrylabs/scrutable/us-states";

views: [
  { kind: "map", title: "Visits", value: "visits", by: "clinic", at: { latitude: "lat", longitude: "lon" },
    layers: [{ places: usStates }, { places: usCounties }, { dots: true }], width: "full" },
  { kind: "bars", title: "{level} with the most visits", value: "visits", by: "state" },
]
```

- **The map needs only the location.** Give it [a latitude and a longitude](maps.md#locations-a-latitude-and-a-longitude), and Scrutable works out the state and the county.
- **A menu or `board.filter()` by state needs a `state` column too.** When it matches the map in every row, with full names such as "North Carolina", choosing a state in either one moves both.
- **Put a bar chart beside it.** A map shows where, and bars show which is largest. They go from states to counties to clinics when the map does, and `{level}` in the title says which. Without a `state` column, use `by: "clinic", follow: true`. See [bars beside a map](maps.md#put-bars-beside-it-that-go-where-the-map-goes).
- **When the data has the names of places,** and no latitude and longitude, [end the map with bars](maps.md#end-with-bars-for-places-without-shapes) for the smallest ones, such as cities.
- **Small states are hard to see.** Add `tiles: "hexagons"` to a layer to make every place the same size.

Complete examples: [from locations](../examples/choropleth-map.ts), and [from the names of places](../examples/map-from-states-to-counties-to-cities.ts). [Every setting](maps.md). [Try it](https://scrutable.awrylabs.com/#maps).

## A goal: how close you are, and since when

One number can't say whether things are getting better, so show it twice: against its goal, and over time.

```js
import "@awrylabs/scrutable/gauge";

views: [
  { kind: "gauge", title: "Answered within a minute", value: "share", target: { min: 0.9 } },
  { kind: "trend", title: "Day by day", value: "share", target: { min: 0.9 } },
]
```

- **The gauge is for all of the dates showing,** and the line says how each day went. For only the latest day, choose it in Dates or with `board.dates()`.
- **A percent goes in as two totals,** such as calls answered and all calls, so it's still right after a filter.
- **When each name has its own goal,** use bars with a target from a column.

[Complete example](../examples/kpi-against-target.ts), and [one with a target for each region](../examples/sales-by-region-with-targets.ts). [Every setting](targets-and-scales.md).

## A change: before and after

A new system, a new rule or a new year: what changed for each place, and by how much?

```js
import "@awrylabs/scrutable/change";

views: [
  { kind: "change", title: "Minutes waiting", value: "now", compare: "before", by: "counter" },
  { kind: "bars", title: "Visitors", value: "visitors", by: "counter" },
]
```

- **An average goes in as two totals,** here minutes and visitors, in `rates`.
- **Each name has two dots and a line between them,** so it's easy to see who changed the most, and which way.
- **Show how many, too.** A large change at a counter with few visitors may not mean much.
- **For this year against last year,** leave out `compare`. Dates have to be chosen first, such as with `board.dates("2026-01", "2026-12")`.

[Complete example](../examples/before-and-after-dumbbell.ts). [Every setting](charts.md#beforeafter-a-dumbbell-chart).

## A busy reader: a page that starts short

Give each topic one row, with the number that matters and a button for the rest.

```js
import "@awrylabs/scrutable/expand";

views: [
  { kind: "expand", title: "Visits", text: "How many people came in, where and why.",
    columns: [{ kind: "number", value: "visits" }, { kind: "trend", title: "Each month", value: "visits" }],
    views: [
      { kind: "trend", title: "Visits over time", value: "visits", by: "clinic" },
      { kind: "bars", title: "Reasons for visits", value: "visits", by: "reason" },
    ] },
]
```

- **Closed rows still follow the filters,** so a page of them works as a summary for one clinic.
- **Add `by: "clinic"`** to get [a row for each clinic](charts.md#a-row-for-each-name), each with its own charts.
- **`opens: "popup"`** shows the charts over the page, in place of under the row.

[Complete example](../examples/expanding-cards.ts). [Every setting](charts.md#expanding-card-open-a-row-to-a-set-of-charts).

## Scores as something grows: a curve

Not everything happens over dates. A score after each round of training, a harvest at each amount of water, or a price at each size goes along a number.

```js
import "@awrylabs/scrutable/curve";

views: [{ kind: "curve", title: "Score after each round", value: "score", along: "round", by: "model" }]
```

- **Leave the dates out of the table** when the data has none. Nothing on the page then mentions one.
- **For amounts that double or grow tenfold,** the scale can be logarithmic.

[Complete example](../examples/learning-curves.ts). [Every setting](charts.md#curve-lines-along-a-number).
