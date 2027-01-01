# How to write titles, tooltips and sentences that follow the filters

Scrutable writes a summary and a tooltip for every chart from its data, and they change with each filter. So you don't have to write any. When you want your own, there are three places for them.

## Dynamic titles: name what's chosen

A title can follow the filters. A name in braces in a title follows that filter:

```js
{ kind: "number", title: "Population: {state}", value: "people" }
```

| People choose | It reads |
| --- | --- |
| Nothing | Population: All states |
| Three states | Population: Selected states (3) |
| New Hampshire | Population: New Hampshire |

- **It can be any column people can filter by:** one that has a menu, or that a chart is split by. For the places on a flow map, or the ones a map stack works out, use what one of them is called, such as `{state}` or `{county}`.
- **`{level}` is what a Map Stack shows now,** or [bars that go where it goes](maps.md#put-bars-beside-it-that-go-where-the-map-goes): "States", then "Counties". It's only for the titles of a Map Stack or bars, and not for a heading. Bars with nothing to follow use the label of their `by`.
- **`{dates}` is the dates that show,** such as "Jan 2026 to Dec 2026".
- **It works anywhere in the title.** `{state} population` reads "New Hampshire population". In the middle of a sentence, "all" is lowercase: "Population of all states".
- **The word for more than one comes from the column's label.** Write your own after a colon when that's wrong: `{person:people}`.
- **It works in the dashboard's title too,** in the text of an Expanding Card, and in a heading among the charts. The charts after a heading go one heading level below it:

```js
views: [{ kind: "title", title: "{state} at a glance" }, { kind: "number", title: "Population", value: "people" }]
```

- **The names of buttons, tables and downloaded files follow it.** A small chart's title can't, because its card's title can.

## Add tooltips and descriptions

`tooltip` goes on every kind except `number`, `pill`, `gauge`, `level`, `table`, `multiples` and `expand`, and says what opens when someone points at it. Small charts always have the `"one"` kind:

| `tooltip` | What it shows |
| --- | --- |
| `"one"` | One thing: its name, date and number, with its target or difference. On a trend, it's the nearest line. This is what you get without the setting |
| `"all"` | Every line's number on that date, or at that place on a curve, changing together as people slide along. On a distribution or a density chart, it's every name's number for that range. On a Sankey chart, a name lists every band that touches it. On a stacked bar, it's every name's percent. On a survey, it's every answer to that question. On a heat table, it's the whole row. On a flow map, it's a place's 10 largest flows, and not only 3. Bars, `change`, Overlaps, other maps and process maps have nothing more to list at each point, so there it's the same as `"one"`. On a categorical map, both list the 6 largest categories in that place |
| `"none"` | Nothing. A chart with a keyboard slider, such as a trend or a survey, loses that too, so people read its numbers in the table |

What it says about a trend is true of `lines` and `dual` too, but they can't have a `description`.

`description: "note"` adds words from a `text` or `category` column. **They show only when every row behind a mark has the same ones,** because there's no honest way to pick. For bars, `change`, Overlaps and process maps, that means every row with that name. For a trend, it's every row with that name on that date, or in the whole week, month, quarter or year when `each` joins them. Filters don't change it. A hidden number has no description. The table and the CSV have the words too.

- **By keyboard,** Tab to a bar or a name and its tooltip opens. Space or Enter filters by it. Unless the tooltip is `"none"`, a trend with more than one date also has a slider over its lines, which is invisible until it has focus. The arrow keys move it a date at a time, Home and End go to the first and last, and it says every line's number.
- **By touch,** tap or slide sideways. Tapping somewhere else closes it. A tap on a bar or a name filters by it too.
- **It opens right beside what it's about, and never over it.** When someone moves along a trend or up and down a list of bars, it stays out of the way. If there's no room beside something tall on a phone, it only keeps clear of the finger.
- **Escape closes it** without moving the pointer, and the pointer can move onto it.
- It says the same as the table, in the same words. A distribution's middle and percentiles aren't in the table, but Info has them.

## Write your own sentences

Scrutable writes a sentence or two about each chart's main points. Screen readers read them, Info shows them as "In short", and the tables, CSV and SVG have them too. They're made from the numbers on screen, so they stay right when people filter. `sentence` uses your words instead:

```js
{ kind: "trend", title: "Riders each month", value: "riders",
  sentence: "Riders go from {value.earliest} to {value.latest}, with a high of {value.highest} in {date.highest}." }
```

| In braces | On | What it is |
| --- | --- | --- |
| `value.earliest`, `value.latest` | Charts over time | The first and last numbers showing. Projections don't count |
| `value.highest`, `value.lowest` | Charts over time, bars and `change` | The highest and lowest numbers: of all the dates on a line, or of all the bars |
| `date.earliest`, `date.latest`, `date.highest`, `date.lowest` | Charts over time | When each of those was |
| `name.highest`, `name.lowest` | Bars and `change` | Which name is highest or lowest |
| `name.rise`, `change.rise`, `value.rise` | `change` | The name that rose the most, by how much, and its number now. For the largest fall, use `fall`. With `compare`, they're the names farthest above and farthest below it |
| `value` | `number`, `gauge` and `level` | The number |
| `name` | Charts over time, `number`, `gauge` and `level` | The name it's about, or the number's label when there's none |
| `target.min`, `target.max`, `compare`, `earlier` | `trend`, `number`, `gauge` and `level`, when the chart has that setting | The target, what the number is compared with, and the same dates earlier. On a trend, they're for the latest date |
| `dates` | All of them | The dates the numbers are for, as in the line under the title |

- **It works on** `trend`, `lines`, `dual`, `bars`, `change`, `number`, `gauge` and `level`. With several lines, each one gets the sentence, so start it with `{name}`.
- **Yours replaces all of it,** including whether a target is met, how a number compares, and what's projected. Put in what people need.
- **Numbers come with their units in words,** such as "94.2 percent", so don't add % or $.
- **Don't say which way the numbers go.** "Goes from" stays true after any filter, and "rises from" doesn't.
- **When a number in it can't be said, Scrutable's own sentence comes back.** That's when it's missing or hidden, when the highest, the lowest or the largest change may be one that isn't showing, when two names tie, when nothing rose or fell, or when a filter puts a target away. With several lines, one like that brings it back for all of them. The highest and lowest leave out missing numbers, and a warning says some are missing.
- **In a small chart,** it works on `trend`, `number`, `gauge` and `level`. Screen readers get yours, and so does the chart it opens. The Info and files for the whole table keep Scrutable's. So does a small trend while the play button holds an earlier date.
- **Warnings stay,** such as hidden or missing numbers. Your sentence can't take those away.
- **A name that isn't in the table above is refused,** and so is a sentence with nothing in braces, because it would stay the same after a filter.
