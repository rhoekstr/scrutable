# How exploring works: filters, dates and the play button

People look at one chart, see something odd, and want to know more about it. So every name in a chart is a button. Choose "West" in a bar chart, and the map, the lines and the numbers are all about the West. Choose "Part time" in another chart, and now it's part-time people in the West.

You don't connect anything. Charts on the same dashboard share one table, so they filter each other from the start. You only decide which columns also get a menu, and how long each date is:

```js
const board = await dashboard(element, {
  title: "Who works for the city", table: jobs, views,
  filters: ["region", "hours"], // These also get a menu over the charts.
  each: "quarter",              // Months are joined into quarters.
});
```

**What people see after each choice:**

- A line over the charts says what's chosen, with a button to take each one out.
- Every chart gets a funnel. Pressing it clears everything.
- A screen reader hears what changed.

[Try it in the playground](https://scrutable.awrylabs.com/), or [watch every chart move through the dates](https://scrutable.awrylabs.com/#over-time).

## Filters

- **A filter reaches every chart,** even one that doesn't show what was chosen.
- Two choices of the same kind widen the result. Two different kinds narrow it.
- **A chart narrows and zooms in when that helps people see more.** A map goes to the places chosen. A trend, a curve, a distribution and a density chart fit their scales to what's left. A Sankey chart keeps what goes to and from the name.
- **Bars, stacked bars and process maps keep every name,** because one bar, one piece or one phase alone says little. The chosen one keeps its color, and the others fade. When a chosen bar is far down a long list, the list shows the ones around it, with a button for more above and another for more below.
- **Bars beside a Map Stack go where it goes,** from every state to one state with its counties under it. See [bars beside a map](maps.md#put-bars-beside-it-that-go-where-the-map-goes).
- **A menu takes several names.** Check as many as you like, and "Show all" lets them go. With more than 10 names, it has its own search. It shows 100 at once, with the chosen ones first when there are more.
- **Find a name searches every column that charts are split by, or that has a menu.** The areas that a map stack works out are in it too, and so are names whose numbers are hidden. Capitals, accents and punctuation don't matter, and the words can come in any order. Names are listed by column, and in each one, those that start with what you typed come first. Enter chooses the first one.
- **Dates can be typed, dragged or picked.** Type "Mar 2024", "3/2024", "2024-03" or "Q1 2024". A year alone is January in From and December in To. When `each` joins the dates, a typed one moves to the week, month, quarter or year it's in. When the data has days, "Mar 5, 2024" and "3/5/2024" work too, with the month first. A typed date moves to the nearest one in the data. If From would be after To, both become the date you typed. The slider has a handle for each end, and one stops at the other. The ranges, such as "Latest 12 months", end with the newest date in the data.
- **To add a second name,** check it in the menu or in Find a name, or choose it in a bar chart, a stacked bar or a process map. For a column without a menu, "Add another" beside the filter opens a list. A chosen name keeps its color. Choose it again to let it go.
- Every active filter is listed, with a button that removes it.

**Good to know**

- **By keyboard,** the down arrow opens a menu and goes through its names, and Tab does too. Space chooses one. Escape closes what's open.
- **The shares in a stacked bar, a survey and a categorical map are still of everything there,** so one name, answer or category doesn't become 100%.
- For groups, choosing "Safety" keeps everyone in Safety. "Safety only" is people in no other group, and "Safety + Training" is people in exactly those two. On an Overlap, the piece for "Safety only" reads "Safety", with "alone" after its number. Choosing a name that's already kept takes it out. So if Safety is on, choosing "Safety only" leaves the people who are in Safety and another group.

## Date increment: days, weeks, months, quarters or years

`each` joins the dates in the table into longer ones, for the whole dashboard:

```js
const board = await dashboard(element, { title: "Permits", table: permits, each: "quarter", views });
```

- **Filters use it.** The Dates menu reads "Q1 2024 to Q4 2026", its slider moves a quarter at a time, and its buttons are "Latest 4 quarters" and "Latest 8 quarters". A typed date moves to the quarter it's in.
- **So does the play button.** Each step is one quarter, on every chart.
- **Charts over time have one point for each quarter.** A number that adds up over dates, such as hires, is the total for the quarter. Something counted at a moment, such as employees, is the last date in it.
- **Dates can be joined and not split.** A table of months can't show weeks, and says so.
- **When the first or last one is missing dates at its outer end,** a chart of totals over time says which it has, such as "Q4 2026 has only Oct 2026 to Nov 2026." On every chart, it's compared with the same days or months a year earlier, not with a whole quarter. A week is compared with the one 52 weeks earlier, so the weekdays are the same.
- **A fixed target is for each joined date.** On a total, a target of 100 a month is 300 a quarter, so change it too, or use a column, which adds up by itself.
- **Weeks start on Monday,** and are named by that day, such as "Week of Dec 28, 2026".
- **Projections start with the next whole one.** If the data ends in May, the first projected quarter is Q3, and June's projection isn't shown. When every projected date is in the last real one, such as the rest of this year, no projection shows. Confidence ranges can't be added up, so a projection made of several dates shows its line without them.
- **A heat table still joins dates further** when there are more than 13 columns, or 26 with an `each` of its own. That can be longer than the dashboard's, and not shorter.
- **In code,** `dates()` takes days, months, quarters and years: `board.dates("2026-Q1", "2026-Q2")`. A week is `2026-12-28w`, with its Monday.

## Play through the dates

Charts over time (`trend`, `lines` and `dual`, a `heat` table of dates, a `process` map with a row for each move, and small charts with a `trend` in them) have a play button at the lower right when there's more than one date showing. There's nothing to set up. Without one of these charts, there's no button. An Expanding Card has one only when it has a row for each name and a `trend` in its `columns`. The charts over time that it opens have their own.

- **A bar goes through the dates** on every chart over time together, with a dot on each line. In a heat table of dates, the column with that date is marked instead. If its dates are joined, it still has the numbers for all of them. The numbers beside the lines are for that date.
- **Every other chart shows that date alone,** and says so under its title. Something counted at a moment, such as employees, is as of that date. Something added up over time, such as hires, is for that date only, and not a running total.
- **Scales hold still as it plays,** so a longer bar always means a larger number. A stacked bar, a distribution, a density chart, an Overlap and a Sankey always fill their space, so read their numbers to compare totals.
- **On a process map, bubbles go from box to box** as the boxes fill and empty.
- **Pause holds a date,** and filters still work there. The date is beside the play button, and not in the list of filters. The ✕ shows all of the dates again, and so does reaching the end or choosing dates that leave that one out.
- **With less movement,** nothing plays by itself. Each press goes forward one date, and after the last one, the next press shows all of the dates again. The status line says the date, and up to two numbers from any `number`, `pill`, `gauge` or `level` charts.
- **By keyboard,** Tab to the button, then Space or Enter. While it plays, the status line says only that it started, to keep a screen reader from being interrupted at every date. It says the date when it's paused.

**Good to know**

- **Some scales can still grow:** with more than 12 names, the scale of a `change` chart can get longer as it plays, but never shorter. In a heat table with `across`, the scale of the shades works the same way with any number of names, so a number can get paler as it plays, but never stronger. Both scales of a curve can get longer too, and never shorter. A map's shades do the same, and so do the sizes of its dots, which can get smaller for the same number but never larger. With more than 2 million dates times names, such as 3,650 days of 600 names, finding one scale would take too long, so each date gets its own.
- **An earlier period is that one date a year before.** Dates in the first year of the data have nothing to compare with, and the charts say so.
- **A target for the whole range is hidden** while one date shows, just as it is with a filter on dates.
- **The pace** depends on how many dates there are, from a third of a second to almost a second for each.
