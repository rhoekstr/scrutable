# Examples

Each file is complete, with made-up data. To start from one, copy it, then change the data and what each column means.

## Run one

The `.ts` files import from `@awrylabs/scrutable`, so they need a build tool that finds npm packages, such as Vite. Each one has a `show()` that draws in an element on your page:

```html
<div id="charts"></div>
<script type="module">
  import { show } from "./sales-by-region-with-targets.ts";
  await show(document.getElementById("charts"));
</script>
```

In plain JavaScript, take out the types: what comes after a colon in `element: HTMLElement`, `label: string` or `scores: Record<...>`, then `as const`, and a `!` after a value. The two `.html` files need no build tool. Each one says which files to put beside it.

## Choose one

| To show | Start with | What's in it |
| --- | --- | --- |
| Sales by region, with a target for each | [sales-by-region-with-targets.ts](sales-by-region-with-targets.ts) | A total, a level, upright bars, and lines for sales, the target and costs |
| Orders from an API | [orders-from-an-api.ts](orders-from-an-api.ts) | A total, a line chart, bars, and a yes or no answer |
| A CSV file | [csv-to-dashboard.ts](csv-to-dashboard.ts) | Two numbers on two scales, bars, a heat table, and a table of sparklines |
| One percent and its target | [kpi-against-target.ts](kpi-against-target.ts) | A gauge, and the same percent for each day |
| Data without dates | [chart-without-dates.ts](chart-without-dates.ts) | A total, bars with a target, and each number against its goal |
| A score as something else grows, such as learning curves | [learning-curves.ts](learning-curves.ts) | A line for each method along a number, on a logarithmic scale |
| This year against last year, and a forecast | [year-over-year-and-forecast.ts](year-over-year-and-forecast.ts) | The change from last year, and a forecast with a 95% range |
| Averages before and after a change | [before-and-after-dumbbell.ts](before-and-after-dumbbell.ts) | Where each average was, and where it is |
| A process, and where it gets stuck | [process-bottleneck.ts](process-bottleneck.ts) | A process map that plays, how long each item took, and the average in each step |
| Answers to a survey | [likert-survey-chart.ts](likert-survey-chart.ts) | What people said, and a small chart for each team |
| What share of the total each one is | [stacked-bar-of-shares.ts](stacked-bar-of-shares.ts) | One bar split by category, and one that stands up with its names in order |
| A short page that opens to more charts | [expanding-cards.ts](expanding-cards.ts) | Rows with small charts, numbers or words that open to whole charts, in place or as a pop-up, and a row for each clinic |
| A path through several steps | [sankey-diagram.ts](sankey-diagram.ts) | How many went from each step to the next |
| People in several groups at once | [venn-diagram-of-overlapping-groups.ts](venn-diagram-of-overlapping-groups.ts) | How many are in each group alone, and in each combination |
| How numbers are spread out, and how two go together | [distribution-box-plot-and-density.ts](distribution-box-plot-and-density.ts) | A smooth curve with a box plot, and a shaded field with outliers |
| A map that goes from states to locations | [choropleth-map.ts](choropleth-map.ts) | States that open into a dot for each clinic, and bars that go from states to clinics with it |
| A map that goes from states to counties to cities | [map-from-states-to-counties-to-cities.ts](map-from-states-to-counties-to-cities.ts) | The names of places, with no latitude or longitude. Cities have no shapes, so they're bars. The bars beside the map go where it goes |
| A hex map, and a map colored by category | [hex-map-of-states.ts](hex-map-of-states.ts) | A tile for each state, the category that leads in each, and all the numbers |
| Moves from state to state | [migration-flow-map.ts](migration-flow-map.ts) | Arrows for the largest moves, and who gained and lost |
| A map of your own districts | [custom-map-from-geojson.ts](custom-map-from-geojson.ts) | Your shapes, filled by a number |
| Your colors, your font and your own buttons | [brand-colors-and-own-buttons.ts](brand-colors-and-own-buttons.ts) | A palette, a color for one name, and buttons outside the dashboard |
| A dashboard written as JSON | [dashboard-from-json.ts](dashboard-from-json.ts) with [dashboard.json](dashboard.json) | Charts from settings that a server or an AI model can write |
| React, Vue or Svelte | [dashboard-in-react-vue-or-svelte.ts](dashboard-in-react-vue-or-svelte.ts) | How to add a dashboard to a page, and remove it again |
| A dashboard that people build themselves (early beta) | [dashboard-builder.ts](dashboard-builder.ts) | The builder in your own page, and a page that shows what it saved |
| A page without a build step | [without-a-build-step.html](without-a-build-step.html) | A line chart and bars, from one file with every chart |
| A county map without a build step | [county-map-without-a-build-step.html](county-map-without-a-build-step.html) | A county map, from only the files it uses |

## What goes in every one

1. **The data,** as an object for each row, or a list for each column.
2. **What each column means.** A `date`, a `category` to split and filter by, or a `number` that adds up. A `yesno` column is true or false, and a `groups` column has a list of names in each row.
3. **The charts,** each with a `kind`, a `title`, the `value` to show, and often a category to split it `by`.

Each chart outside the main import has a line of its own, such as `import "@awrylabs/scrutable/heat"`. Without it, the error says which line to add.

## Mistakes that change the numbers

- **Send a percent or an average as two totals.** Put them in `rates`, as `divide: ["answered", "calls"]`. Then it's right for any filter. If a file has only the percent and the whole, multiply them for each row to get the other half.
- **If the data has dates, say how they add up.** `overTime: "sum"` is for things that happen, such as sales. `overTime: "last"` is for things you count at a moment, such as employees. It uses only the latest date showing, so a name with no row on that date isn't there.
- **Send `null` for a number nobody knows.** In JavaScript, `Number("")` is 0, which says something else. A percent or an average leaves out a row that's missing one of its two numbers.
- **For "per 1,000 people", send the people in thousands.** A rate only divides.
- **Take the day from a time with care.** `toISOString()` gives the day in UTC, which can be tomorrow in the evening.
