# What changed in each version

A change that breaks code already using Scrutable raises the first number, something new raises the middle one, and a fix raises the last. The dashboard builder is an early beta, so it can change in any version.

## 2.20.0, January 1, 2027

**A guide for AI agents, and a clearer dashboard builder.** The builder is still an early beta.

- **[A guide for AI coding agents](docs/ai-agents.md)** goes from a CSV or JSON file to a checked page: what each column means, which charts to use, and how to check the result. It has complete programs, and each one is tested. It's in the package as `AI_AGENTS.md`.
- **`describeData()` says what's in a CSV or JSON file:** what each column seems to be, how much is missing, and which columns are inside others, such as counties in states. It's in `@awrylabs/scrutable/read`, and works without a browser. [How to use it](docs/your-data.md#see-whats-in-a-file).
- **A table can have several dates.** Charts go over one of them, and the others split and filter like a category, by week, month, quarter or year: `{ type: "date", label: "Closed", each: "quarter" }`. [Several dates](docs/your-data.md#several-dates).
- **The builder has three tabs:** Setup, Build and Preview. Setup lists every date, measure and dimension, with what the builder found in it, and says which columns are inside others.
- **The builder can show a dashboard as other people see it:** in light or dark, high contrast, with patterns, without movement, and as wide as a tablet or a phone.
- **The builder answers changes faster in large files,** because it reads the rows again only when a change needs it. Renaming a column with 100,000 rows takes about a quarter of the time.
- **The builder's Save part lists every name from your data that's in the code,** including the questions in a Survey, and keeps the list right after Undo and Redo.

## 2.19.0, January 1, 2027

**The dashboard builder makes Process Maps and Expanding Cards,** so it now has every kind of chart. It's still an early beta, and now says so. **Percents and averages can change** if your data has blanks.

- **A file with a row for each step that something reached becomes a process.** The builder finds most of them by itself, puts the steps in order, and works out how many are in each one and how long that takes. [What the file needs](docs/builder.md#for-a-process).
- **The charts inside an Expanding Card have settings of their own.** Add them there, or move one in from the dashboard. [How it works](docs/builder.md#for-an-expanding-card).
- **`readRows()` can keep the time of day,** with `{ times: ["arrived"] }`, for `phasesFrom()`.
- **A percent or an average now leaves out a row that's missing one of its two numbers.** Before, the other number still counted, so some percents came out too low or too high. The chart says how many rows are left out, and each column's own total still has every number. [How missing numbers work](docs/your-data.md#large-tables-and-missing-numbers).
- **`readRows()` says so when it gets a web page,** which many servers send in place of a file that isn't there.
- **Hiding small counts no longer counts a row where the number is missing.** Before, a total or an average could show when only one person in a group had a number, as long as the group had enough rows. Some charts will hide more than they did.
- **The box for a percent target says how to type one.**
- **The builder's first title for a Distribution** that adds up each name's rows says so, such as "Days for each permit".

## 2.18.1, January 1, 2027

- **The dashboard builder says who can read your file.** Anyone who can open your page can read all of it, and that's now beside the Copy button and in the code.
- **The code it writes says which version it needs,** 2.18.0 or later.

## 2.18.0, January 1, 2027

**The dashboard builder makes a dashboard from a CSV or JSON file, without writing code.** [Try it](https://scrutable.awrylabs.com/builder/), or [read how it works](docs/builder.md).

- **It starts with the data,** and offers only the charts that the data can show. The rest are in their own list, with what each one needs.
- **Charts can be dragged into place, or added and moved with buttons.** Each has its settings beside it, and the dashboard is a real one the whole time.
- **It gives you the code for all of it.** The data stays in the browser, and its rows aren't in the code or in a saved dashboard.
- **It's an optional import, `@awrylabs/scrutable/builder`,** so an app can have it too. No other import loads it.

**`@awrylabs/scrutable/read` is new too.** `readRows()` reads a CSV or JSON file into rows, with quotes, `$1,234` and dates such as 10/31/2026. `fromSaved()` shows a dashboard from the builder on a page that doesn't have the builder.

## 2.17.0, January 1, 2027

**Bars beside a map go where the map goes.**

- **Choose a state, and its bar is on top with its counties under it.** Choose a county, and it's highlighted among them. This happens by itself when a Map Stack on the dashboard has a layer with the same places, so bars you already have beside one will do it. `follow: false` turns it off, and `follow: true` starts at the map's first layer. [How it works](docs/maps.md#put-bars-beside-it-that-go-where-the-map-goes).
- **Each bar keeps its own place's number.** Before, choosing a county changed what its state's bar said.
- **When a larger place's bar is more than twice as long as the rest, or the dates are playing, it's cut short,** so those can still be compared. A line under the chart says so.
- **`{level}` in a title** is what the card shows now, such as "States" and then "Counties". A title such as "Visits by state" needs it now, if its bars follow a map.

**A Map Stack can end with bars,** such as `{ bars: "city" }`, for places that have names in the data and no shapes. [How to add them](docs/maps.md#end-with-bars-for-places-without-shapes), and [a complete example](examples/map-from-states-to-counties-to-cities.ts).

**A chosen bar stays where it is in the list.** When it's far down, the chart shows the names around it, with a button for more above and another for more below. Before, it moved up among the largest.

## 2.16.0, January 1, 2027

**An Expanding Card can have a row for each name.**

- **Add `by`, such as `by: "department"`,** and every department gets a row with its own small charts and numbers, and a button that opens whole charts about that department. Nobody has to set up each row, and new names in the data get one too. [How to use it](docs/charts.md#a-row-for-each-name).
- **One row is open at a time,** under its row or as a pop-up, and opening it filters nothing else on the page.

**A process that plays shows things moving into and out of each box.**

- **Bubbles leave one box and drop into the next,** while the boxes empty and fill at the same pace. Before, they waited between two boxes until the next date.
- **Every box is the same width and has the same floor,** so only its height changes. The average time, or the number you set with `wide`, is written with the box. A process map that doesn't play still shows it as the width.
- **After Pause, that date's bubbles wait between the boxes,** so people can read them. With less motion, they wait there on every date.
- **On a phone, each phase keeps its height** as the dates play.

**Fixed:** each Escape closes one thing at full size. Two quick ones in a row could close everything that was open.

## 2.15.2, January 1, 2027

- **A process map's boxes stay side by side while it plays.** At some widths, they went into one column on some dates and came back on the next.
- **Zero out of zero says "No data" now,** in every chart, such as the average time when nothing has finished yet. It said "Can't divide by 0", which any other number over zero still says.
- **On the playground, each county's setting is real:** metro or small city, from the Census Bureau, or rural, which is every other county. The internet numbers are still made up.

## 2.15.1, January 1, 2027

**The [docs](docs/charts.md) are a guide now.** One very long page became shorter ones:

- **[Use cases](docs/use-cases.md)** is new: which charts to put together for a survey, a process, a map, a goal, a change, a page that starts short, and a curve.
- **[Charts](docs/charts.md)** starts with the question, and has a part for each type. What people need first comes first, and details are under "Good to know".
- **[Maps](docs/maps.md)** goes from naming your places to maps that open from states to counties to dots.
- **Each subject has its own page,** such as [your data](docs/your-data.md), [filters and dates](docs/filters-and-dates.md), and [what each button does](docs/buttons.md). Links to the old page still work.
- **The README shows what to get right** straight after the first dashboard, and has one table of every chart, when to use it, and what else it's called.
- **A test draws every chart in the docs,** so their code keeps working.

The library is the same as 2.15.0. In the survey example, each team's chart now shows who agrees most, and not only the most common answer.

## 2.15.0, January 1, 2027

**The [playground](https://scrutable.awrylabs.com) is a guide now.**

- **Each part shows one idea,** with a few steps to try: charts that follow each other, maps that open to smaller places, surveys, processes, playing through the dates, nearly every type of chart, and how to add one to a page.
- **Chart types starts with the question,** and says which chart answers it.
- **Maps has the three ways to make one** from your own data, with the code for each.
- **Add it to a page has the code for a first dashboard,** and links to complete examples.
- **Each part has its own address,** such as `#maps`. The old ones still work.

The library is the same as 2.14.0, apart from one fix: Setup code writes letters that no one can see as codes, so each line looks like what it does.

## 2.14.0, January 1, 2027

**A chart can show how it's made.**

- **Setup code is a new choice in every chart's Menu.** It shows that chart's settings, then complete code for a chart like it, with a few made-up rows. It's off unless you add `import "@awrylabs/scrutable/setup"` and `menu: { setup: true }`. It adds 4 KB.
- **It's on in the playground,** so any chart there can be a starting point.
- **The 508 check says what can settle "More than color"** when it isn't known: turning patterns on, for most charts.
- **Fixed:** a Curve with every point off its scale drew broken lines. It's empty now.

## 2.13.0, January 1, 2027

**A row can open to a set of charts.**

- **A new card, Expanding Card,** is a row with words, or small charts and numbers, and a button that opens a set of whole charts: `{ kind: "expand", title: "Visits", columns: [...], views: [...] }`. It opens under the row and pushes the rest down. With `opens: "popup"`, it opens over the page.
- **Its charts follow every filter, open or closed.** They're drawn only when they open.
- **The 508 check says when a card is closed,** because it checks what's showing.
- **It has its own import,** `@awrylabs/scrutable/expand`, which is 9 KB. `expanding-cards.ts` is a new example.
- **The CSV example reads files from a spreadsheet,** with Windows line endings, a hidden mark at the start and an empty line at the end. When a column's name has a hidden character, the error says so.
- **Filtering right after loading works** when small multiples are out of sight. It could say that the charts couldn't be updated.
- **Going back from a small chart in a full-size window** shows the place it was opened from.

## 2.12.0, January 1, 2027

**One bar can show the shares of a total.**

- **A new chart, Stacked Bar,** is one bar split by category, such as 80% full time and 20% part time: `{ kind: "stacked", value: "employees", by: "hours" }`. Every name and its percent are beside the bar, and choosing one filters the other charts. `upright: true` stands it up, and `order` puts the names in an order of their own, such as ages. It adds 3 KB when you use it.
- **One more example,** `stacked-bar-of-shares.ts`.
- **Fixed: a bar chart kept the bars that filters had taken away,** so a page that stayed open for a long time used more and more memory.
- **The npm package lists its own files,** so copies that a synced folder makes stay out of it. Version 2.11.0 on npm has some. They do no harm, but they make it larger.

## 2.11.0, January 1, 2027

**Bars can show every name.**

- **With more than 12 names, bars have a button, "Show more names".** They still start with the 11 largest and "Others". Each press shows 50 more, as in a heat table, until every name has a bar. Nothing has to change in your code.
- **Their table, pictures and files have the same names as the chart.** The table starts with the 11 largest and "Others" too, in place of its first 10 rows.
- **A card beside a long list keeps its own height,** and doesn't stretch to match the list.
- **Pictures of long charts work up to twice the length.** Past that, the menu says to use SVG, where it used to say only that it didn't work.
- **Fixed: with small counts hidden, "Others" could give one away while the play button showed an earlier date,** when a name was chosen and another had no rows by the latest date.
- **Fixed: a double click on "Show more rows" in a heat table could choose the name that moved under the pointer.** Bars have the same fix.
- **Fixed: on a map of tiny places, the border of the one under the pointer covered it.** It's thinner now, like the rest.
- **Fixed: the note with the number for "Others" could be missing until the first filter,** when its bar was left out for being the longest.

## 2.10.1, January 1, 2027

**A map of thousands of small places shows its colors on a phone.**

- **Borders are thinner when places are tiny,** such as every US county on a phone, where they used to cover the shades. They're as wide as before when places are larger, such as the states, or in a closer look.
- **The 508 checker says "Not known" for shape contrast** when borders are under half a pixel wide, because they can look paler than their color.

## 2.10.0, January 1, 2027

**Data doesn't need dates, and lines can go along a number.**

- **A table without a date column works.** Leave out `date` and every `overTime`. Charts then say no dates, and there's no Dates menu and no play button. What goes from date to date is refused, with a reason.
- **A new chart, Curve,** draws lines along a number in place of dates, such as a learning curve or a harvest for each amount of water: `{ kind: "curve", value: "score", along: "share", by: "method" }`. Points are placed by value, on a linear or logarithmic scale. Tooltips, the table and the summary name the place.
- **A curve can show a number that can't be added up,** such as a score, when there's one row for each point.
- **Two more examples,** `chart-without-dates.ts` and `learning-curves.ts`, and seven others no longer need a made-up month.
- **The main import is 106 KB zipped,** up from 105. Curve adds 6 when you use it.

## 2.9.0, December 31, 2026

**Data is easier to send, mistakes are easier to fix, and there are complete examples to copy.**

- **`table()` takes an object for each row,** as an API sends them, or a list for each column as before.
- **A whole dashboard can be JSON.** Its `table` can be `{ source, asOf, date, columns, rates, data }`, without calling `table()`.
- **`across` can be left out.** It's "sum" then, and a percent without it is refused, because percents don't add up.
- **`phasesFrom()` takes a log as rows:** `phasesFrom(rows, { item: "request", phase: "step", time: "at", asOf })`. What it gives back can go straight into a dashboard's `table`.
- **A heat table takes `each: "day"`.**
- **Messages suggest the closest name** when a setting, a column or a kind of chart looks misspelled, and say which chart has the mistake.
- **With numbers below zero, "Others" joins the ones closest to zero,** so the largest rises and falls both show.
- **A flow map's filter says what it keeps,** such as "State, from or to: Texas". Two flow maps of the same states share one filter, even when one of them works the states out from counties.
- **Twenty examples come with the package,** in `examples`. Each is a complete file to copy, and every kind of chart is in one.
- **Editors show what more of the settings mean** as you type.
- **The main import is 105 KB zipped,** up from 103.
- **Bars leave out "Others" when it would be the longest one,** so it doesn't squeeze the rest. A note has its number.
- **A chart compared with a plan says "+10.3",** with a sign. Triangles are only for a change over time.
- **"Prior Year" is now "Prior year".**
- **Scales have no empty decimals,** so "100.0%" is "100%" and "$0.0M" is "$0M".
- **Names and sentences get more room:** in bar charts, in tables and in the Dates menu.
- **Notes stay at the lower left** when a card has a play button, and dates with a part of a year are written in full everywhere.
- **A dashboard with a distribution of each item loads and filters faster with millions of rows,** because that chart no longer keeps the others from adding theirs up.
- **Charts off the screen don't move,** so there's less work for each filter.
- **Fixed:** a place chosen on a flow map looked filtered out.
- **Fixed:** two process maps on one page could have different layouts on a phone.
- **Fixed:** a Before/After chart with nothing to compare had no summary.
- **Fixed:** a large or damaged shapefile, a very long word, or weeks that start in year 0 could freeze the page.

## 2.8.0, December 31, 2026

**A process map that plays adds up each item's visits to a phase again.** In 2.7.0, one that went back to review had two separate times there, which made the average too low.

- **On each date, the average is for the items that left then.** It adds up their visits that ended on that date.
- **Any rate can count something once.** `once: ["item", "phase"]` counts each item once in each phase, however many rows it has. `phasesFrom()` adds it with `dates: "moved"`.
- **The main import is 103 KB zipped,** up from 101.

## 2.7.0, December 31, 2026

**A Process Map can play.** Bubbles go from phase to phase as the dates go by:

```js
const { data, ...spec } = phasesFrom(actions, { asOf: "2026-03-31", dates: "moved", done: ["Issued"] });
```

- **`dates: "moved"` gives a row for each move,** and the map gets a play button.
- **A bubble is a round number of moves,** such as 5, picked so the busiest date fits. It's the same for every phase and every date, and the key says how many.
- **What goes back goes under the boxes.** What skips a phase, or leaves for good before the last one, goes over them.
- **The table says it in words:** how many arrived and left, and where they went.
- **A box can show the most there at once, or whether its phase is filling or emptying.** Use `valueAs` for the height and `wideAs` for the width, with `"most"` or `"change"`.
- **`overTime: "running"` is new for number columns.** It adds up everything until the latest date showing, such as how many are waiting.
- **A number format can start with `+`,** so a change reads "+1,234".
- **`per` can go with `count`.** A name is left out when that column adds up to 0 for it.
- **Fixed:** a note under a table of charts could start a month with a small letter.

## 2.6.0, December 31, 2026

**One setting says what each date is:** a day, a week, a month, a quarter or a year.

```js
dashboard(element, { title, table, each: "quarter", views });
```

- **The Dates filter follows it.** It reads "Q1 2024 to Q4 2026", its slider moves a quarter at a time, and its buttons are in quarters too.
- **So does the play button.** Each step is one quarter, on every chart.
- **Charts over time have one point for each.** Totals add up, and something counted at a moment, such as employees, uses the last date.
- **When the last one isn't over, a chart of totals over time says which dates it has.** It's compared with the same part of the year before.
- **A heat table can have a column for each week,** up to 26, with `each: "week"` of its own.

## 2.5.0, December 31, 2026

**A Flow Map shows what goes from place to place,** such as people moving between states. Give a map a column with where each row ends:

```js
{ kind: "map", title: "Where people moved", value: "people", by: "from", to: "to", places: usStates }
```

- **The 12 largest flows are arrows,** wider for larger numbers. Each place is shaded by its net: what came in, minus what went out.
- **Choosing a place keeps everything that starts or ends there,** in every chart.
- **It can be a map stack.** Choose a state to see the flows between its counties, and a line with what came from outside it and what left.
- **It works with filled places, tiles and dots.** For dots, or to add up locations into areas, `at` has where each row starts, and `toAt` has where it ends.
- **Every flow is in its table,** after one with each place's net.

**Titles can follow the filters.** `{state} population` is "All states population", "Selected states (3) population" or "New Hampshire population":

- **It works in the title of a chart or the dashboard.** The names of buttons, tables and files change with it.
- **A heading can go among the charts,** and follow the filters too: `{ kind: "title", title: "{state} at a glance" }`.
- **`{dates}` is the dates that show.**
- **Braces in a title now always mean this.** One with anything else in braces is refused, and the message lists what works.

Fixed:

- **Names on a map stay readable with patterns and forced colors both on.** Some kept an outline in the color of their place.

## 2.4.0, December 31, 2026

**Every map is made of layers.** A map is one layer: filled places, tiles or dots. A **map stack** is several, with the largest places first, and choosing a place goes in to the next layer:

- **`layers` takes one to five maps,** such as `[{ places: usStates }, { places: usCounties, tiles: "hexagons" }, { dots: true }]`. Each layer has its own `tiles`, `across`, `shade` and `scale`. `levels: [usStates, usCounties]` still works, as a short way to write filled layers with dots after them.
- **A stack doesn't need locations.** When the data has the names of counties, Scrutable works out which state each one is in.
- **A column of states in your data and the states on the map are one filter,** when they say the same thing.
- **A map can have 300 tiles,** up from 200, so every county in Texas fits.

Also new:

- **Every kind of chart has a name of one or two words,** in the guide, the playground and messages, such as Horizontal Bar, Dual Axis and Card. The words in code are the same.
- **On a touch screen, the first tap on the funnel lists the filters,** and the second clears them. A click or a key still clears them at once.

Fixed:

- **A map of many tiles has no gaps inside it,** and stays in one piece more often.
- **A trend with a target stays inside its card** when a filter leaves it nothing to show. Its band could cover the page.
- **Taking away a county also takes away its state,** when nothing else there is chosen.
- **Focus stays on the chart** when a color in a map's key, or the way back up beside its table, moves the map.
- **A tooltip closed with Escape opens again with a tap.**
- **A tile map no longer crashes the page** when one place has 18 or more others around it.
- **A county on a border is always in its own state,** and so is an island that the shape of its state leaves out.

## 2.3.0, December 31, 2026

The filters over the charts do more:

- **Menus take several names.** Check as many as you like. A menu with more than 10 names has its own search.
- **Find a name searches the names in all of your charts at once.** It shows when there are more than 20 of them. `find` turns it on or off.
- **Dates open a box with three ways to choose:** type them, drag a slider with two handles, or press a range such as "Latest 12 months". Typing takes "Mar 2024", "3/2024", "Q1 2024" and "2024". A mistake says what to type.
- **"Add another" opens the same kind of list,** beside a filter that has no menu.

Fixed:

- **Focus stays where you put it.** Moving on right after pressing a button could send focus back to that button.
- **The charts keep up while the dates are dragged,** even with millions of rows.
- **The 508 check measures the borders of text fields,** as it does for buttons.

The main import is 95 KB zipped, up from 90.

## 2.2.0, December 31, 2026

- **Every chart shows when it's filtered.** A funnel joins the buttons at its upper right. Point at it to see the filters, or press it to clear them all.
- **The buttons on each chart are closer together,** so the title has more room.

## 2.1.2, December 31, 2026

**The page tests now run in Firefox and in WebKit, the engine behind Safari.** They found these, and all are fixed:

- **In Safari on a Mac,** menus are as tall as the other controls. They were 22 pixels, under the 24 that WCAG 2.5.8 asks for.
- **In Safari,** a button that's clicked has focus, so Escape closes Info without also closing a full-size chart, and closing Info keeps your place.
- **In Safari,** charts are drawn again when the page's own font arrives late.
- **In Firefox,** the 508 check no longer says that names on a map cover each other, or don't stand out, when they do neither.
- **Pages that log errors** no longer get a "ResizeObserver loop" message when the text size or width changes.

## 2.1.1, December 31, 2026

- **Pages with many charts are faster.** With 100 charts and a million rows, a filter takes about a third less time. The browser now lays the page out a few times for each filter, instead of once or more for each line chart.
- **The 508 check no longer stops with an error** when a shape is still growing from nothing.
- **The playground** offers "Before and after" only when a sample has an earlier year.

## 2.1.0, December 31, 2026

- **The playground has five tabs:** general data, geographies, processes, 508 and technical info. Each kind of data has its own samples, with nearly every kind of chart. Home internet, Help desk and Hiring are new.
- **The technical tab has real measurements** of sizes, filter times and memory, and can time the device it's on.
- **A Sankey chart shortens its numbers** when they don't fit beside the bands, such as on a phone. The table still has them in full.
- **Data with only one date** has no date menus, because there's nothing to choose.
- **A full-size chart closes** when the page hides its dashboard, such as in tabs. Before, the page couldn't be used until someone pressed Escape.

## 2.0.0, December 31, 2026

**An app now loads only the charts it uses.** The main import is 90 KB zipped, down from 217.

To move from version 1:

- **Add a line for each kind of chart you use,** besides `bars`, `trend`, `lines`, `dual`, `number` and `pill`. For a gauge, that's `import "@awrylabs/scrutable/gauge"`. Charts inside a table or small multiples count too. If you forget one, the error gives you the line.
- **Import `placesFrom` and `readShapefile` from `@awrylabs/scrutable/map`,** and `phasesFrom` from `@awrylabs/scrutable/process`.
- **To keep Inter,** add `import "@awrylabs/scrutable/inter"`. Without it, charts use the font of the reader's device, or yours.
- **Or change nothing else** and import from `@awrylabs/scrutable/all`, which has everything.
- **If you copy `scrutable.js` to your site,** your code stays the same. It still has everything.
- **If you copied `scrutable-worker.js`,** copy the new one, as with every version.

Charts look and work the same as before, with one fix: a map that zooms in shows the neighbors in outline again.

## 1.18.0, December 31, 2026

- **A process map** (`process`) has a box for each phase, in order. By default, its height is how many are there now, and its width is the average time. `value` and `wide` choose other numbers.
- **`phasesFrom()`** turns a list of actions, with an item, a phase and a time, into how long each item was in each phase. When an item goes back to a phase, those times are added up.
- **A distribution can count each item once** (`per`). It adds up an item's rows first, so it shows the time for the whole process, or for one phase after a filter.
- **The buttons on a chart** now go table, full size, Info, Menu.
- **In the playground,** Permits is a new sample, made from a list of actions.

## 1.17.0, December 31, 2026

- **Distributions and density fields zoom in to what's left after a filter,** and back out when it's gone. The scale still ends on round numbers, and holds still while dates play. A scale that an app sets with `scale` stays as it is, and `zero: true` keeps zero.
- **Pointing at one of them after a filter leaves nothing** no longer causes an error.

## 1.16.0, December 31, 2026

- **A click on a density field only filters, and pointing always opens the numbers.** Its outline and the line through the middle show when there's one name, such as after a filter. They used to follow the pointer.
- **You can choose** (`outline`, `middle`): `true` always shows it, and `false` never does. High contrast always shows the outline.
- **The key says what they are,** with the share that's really inside the outline.
- **Its tooltip goes to the side away from the shading** when there's room.
- **Checking a dashboard with a map no longer scrolls the page.**
- **In the playground,** charts added while a map's counties load always appear. Sometimes they didn't.
- **A correction to the guide:** distributions and density fields keep the same scale when people filter. It said they fit to what's left.

## 1.15.0, December 31, 2026

- **A map that goes from states to counties to dots** (`levels`). Choose a state to see its counties, and a county to see each location in it. The data only needs latitudes and longitudes, because Scrutable works out the areas from the shapes.
- **US counties, metro areas and congressional districts,** each in a file of its own. The states are now the Census Bureau's 2025 shapes, with more detail.
- **Your own shapefile:** `readShapefile()` reads the zip that most governments publish, for `placesFrom()`.
- **Several places can share one small map** (`groups`), such as all of Alaska's counties.
- **Choosing a place on a map zooms in to it.** Bar charts keep the names that weren't chosen, faded, so there's something to compare with.
- **Patterns on colors puts dots on shaded maps,** closer together for a stronger shade.
- **The 508 check shows a result and a score for each rule,** with a link to the standard. The long explanations are gone.
- **Every tile layout comes from a rule,** including the US states, which used to be laid out by hand.

## 1.14.2, December 31, 2026

- **Shorter notes** under the 508 results, on the playground and in the guides. The charts work as they did.

## 1.14.1, December 30, 2026

- **A tile map of all the US states is laid out by hand.** Virginia is above North Carolina, Tennessee is to its left, and Kansas, Oklahoma and Texas go from north to south. Other places, and a few states on their own, are still laid out from their shapes.
- **The up and down arrow keys go to the next row of hexagons or circles.** They used to skip every other row.

## 1.14.0, December 30, 2026

- **Maps made of tiles** (`tiles`): a hexagon, a circle or a square for each place, all the same size, so a small state is as easy to see as a large one. Each tile is about where its place is, and most neighbors stay side by side. It works for the US states and for your own places.
- **Tiles work without a map too,** for names such as teams. They go in order by name, and `places` can be left out.

## 1.13.0, December 30, 2026

- **The 508 check is a table that shows how close each number is.** Zoom, contrast, control size, keyboard reach and movement each have a bar, with a line at what's needed. Every rule has a pill, such as "Pass" or "Fail". It used to be a list.
- **It says how far the charts zoom,** and not only whether 400% works.
- **A chart's Menu can check every chart,** with zoom. An app can show the same table with `board.showCheck()`.
- **It checks more of the order.** Charts, their parts and their controls have to be read in the order they're shown.
- **No more "For a person to test".** Words such as summaries say "Included", which means they're there, and not that they're good. For an app that reads `board.check()`, `"person"` is gone, and `"included"` and `"unknown"` are new. "Fits a narrow screen" is now "Zoom".
- **Pills for pass or fail, or yes or no** (`pill`), on their own or in a table. They take true, false or not known, and "Not known" never counts as a pass.
- **A new column type for them** (`yesno`). Other charts can show the share that are yes.
- **A table of small charts leaves more room for them.** When a long number would squeeze its chart, each row becomes a short list, as it does on a phone.

## 1.12.0, December 30, 2026

- **Maps can pull their regions apart,** with a small gap between them: `regions: true`. The US comes with the four Census regions, and every region keeps its shape, at one scale. An app can name its own. It works for shaded places, places colored by category, and dots.
- **A screen reader hears each place's region** with its name on those maps. The tooltip and the table say it too, and Info lists the regions.
- **Letters on neighboring states no longer touch** when someone spaces their letters out. One of the two is left off at the few sizes where they would.

## 1.11.0, December 30, 2026

- **Choosing a name leaves only that name, in every chart.** Before, a chart split by department kept the other departments, faded or not, when someone chose one. Now it shows just the chosen one, and so does the chart it was chosen in. In a Sankey chart, that leaves the name and what goes to and from it.
- **"Add another"** is beside each filter, to bring in a second name.
- **Shares in a survey and in a categorical map are still of everything there.** One answer on its own doesn't become 100%.
- **On a density field, pointing shows the outline and the line through the middle, and a click opens the numbers.** Both opened at once before, and the numbers covered the chart.
- **Before and after charts, and surveys with two sides, give names only the room they need.** The rest goes to the chart.
- **Choosing a dot on a map takes the other dots away.** On other maps, the places that aren't chosen are still there, and say "Filtered out".
- **A shaded map or heat table with one number left** shows only that number in its key. Before, it showed a range just around it.
- **A name gets its own color back** after filters come and go. Before, two names could trade colors.

## 1.10.0, December 30, 2026

- **A scale leaves zero out when it would flatten the changes,** and the chart says so. Before, a line from 85% to 93% looked almost flat. This is new for trends, charts of several numbers, charts with two scales and small trends. Zero stays when the changes are easy to see with it.
- **You can choose** (`zero`): `true` always has zero on the scale, and `false` lets the scale go without it. It works on trends, charts of several numbers, charts with two scales, before and after charts, distributions, density fields, and the small ones. Bars and other charts that people read by size always start at zero.
- **Before and after charts keep zero when the changes are easy to see with it.** They never added it before.
- **Tooltips are as wide as their words.** They wrapped short names before, even with room to spare. Now words wrap only when there are a lot of them, or when the chart has no room.
- **Names on a map of dots stay apart** when a reader spaces letters out.
- **The playground opens with maps.** City jobs has all three kinds, linked to its other charts. The long parts, such as "Things to try", start closed, so the charts are closer to the top.

## 1.9.0, December 30, 2026

- **Categorical maps** (`across`): each place has the color and pattern of its largest category, such as the tree planted most there. The tooltip and the table say its share. The colors are the same as in the other charts. Choosing a category in the key filters those charts.
- **A second number on dots** (`shade`): one number sets how large a dot is, and another sets its shade.
- **Choosing a dot's name works like choosing the dot.** It did nothing before.

## 1.8.0, December 30, 2026

- **Dots on a map** (`at`): a dot for each name, where its latitude and longitude say. A number that adds up sets its size, and a rate sets its shade. Names are written beside the dots where they fit.
- **A map shows all of the land when its data covers most of it.** A few states with no data were cut off at the edge before.
- **A click on empty land no longer puts focus on the whole map,** and the same goes for the space around a donut.

## 1.7.0, December 30, 2026

- **Maps** (`map`): places filled with a stronger shade for a larger number, as they look from above a globe. Alaska, Hawaii and the territories have small maps of their own, and a line says they aren't to scale. Choosing a place filters the other charts. Arrow keys go from place to place, and typing the start of a name goes straight to it.
- **The US states come with it,** in `us-states.js`, a file of its own that a page without a map never loads. `placesFrom()` makes places from an app's own GeoJSON.
- **The 508 checker follows the keys inside a map,** and reports a place that they can't reach.
- **A heat table's columns stay side by side when they fit.** It was saving room for a checkmark next to every number, so five columns of pay took two rows in half of a laptop's width.
- **What has focus keeps it when a chart puts its parts in a new order,** and its tooltip stays open.

## 1.6.0, December 30, 2026

- **Heat tables** (`heat`): a real table with a stronger shade for a larger number. Its columns are dates, or the names of a second category with `across`. It joins dates into months, quarters or years when there isn't room for each one.

## 1.5.0, December 30, 2026

- **Before and after** (`change`): a row for each name, with a hollow dot where it was, a solid dot where it is, and a line between them. It compares with the prior year, or with another column or rate, such as a plan.
- **It works as a small chart too,** in a table or once for each name.
- **Your own sentence can name the largest rise and fall** there, with `{name.rise}`, `{change.rise}` and the same for `fall`.
- **A label like "Prior Year" keeps both capitals** in the middle of a sentence or a key. It said "prior Year" before.
- **Downloaded pictures of a survey with two sides are readable again.** They had labels for screen readers printed over the numbers.
- **When a survey has only one date showing, its scale starts over with new filters.** It kept the old one before.
- **Dots at the end of small trends follow a device's forced colors.** They kept their own color before.

## 1.4.0, December 30, 2026

- **Survey answers, two ways:** a small bar for every answer, or bars on both sides of a line, with neutral across the middle. "Not applicable" and "No response" are counted apart, and percents leave them out.
- **Surveys work as small charts too,** in a table or once for each name.
- **The 508 checker counts a bar's border.** A pale bar with a strong border passes, the same way a shape with a strong outline already did.
- **A table of small charts says in the column's heading when each row has its own scale.** It was only in a note at the bottom.
- **The keyboard slider says all that the tooltip does.** It left out the second line, such as the date or the answer, on charts that have one.
- **Downloaded pictures of bars have patterns only when the chart does.** They always had them before.
- **Info names every filter a chart ignores,** when it ignores more than one.

## 1.3.0, December 30, 2026

- **Your own sentences:** `sentence` puts a chart's main points in your words, such as "Riders go from {value.earliest} to {value.latest}." The numbers are filled in from what's showing, so they stay right when people filter. Without it, or when a number can't be said, Scrutable writes its own.
- **"Highest" is right when small counts are hidden.** A hidden bar could be the highest, so a chart that may be missing one says "Highest shown" now.

## 1.2.0, December 30, 2026

- **Tables of small charts:** a row for each name, and a small trend, bar, gauge, level, distribution or plain number in each column.
- **Small multiples:** the same small chart, once for each name.
- **A small chart opens at full size** with a click or Enter, with its scale, key, tooltip, table, Info, Menu and 508 check.
- **Small charts share a scale when all of them can be read on it.** Otherwise each has its own, and a note says so. An app can choose.
- **The 508 checker compares lines within one chart,** so it doesn't mistake a table of small charts for lines that only their color sets apart.
- **Distributions show a bar past an end of the scale only when something is there,** on the low side, the high side or both. It used to stay after a filter emptied it, and say 0.
- **Your own font works better.** A name with a number in it, such as Source Sans 3, is used now, and charts are drawn again if the font arrives late.
- **A copied table's title can't run as a formula** in a spreadsheet.
- **Scrutable has the MIT license.** The built-in Inter font keeps its own.

## 1.1.1, December 30, 2026

- **Pop-ups open right beside what they're about, and never cover it,** on every kind of chart and at full size. They also stay out of the way when someone slides along a trend or down a list of bars.

## 1.1.0, December 30, 2026

- **A play button** at the lower right of every chart over time. A bar goes through the dates on all of them together, and every other chart shows that date's numbers. It can pause on any date.
- **With less movement,** each press goes forward one date, and nothing plays by itself.
- **Names, their order, and the scales of bars, gauges and levels stay the same** from date to date.
- **Distributions stand up from the floor** when they load, and a filter turns each curve into the next. They used to be drawn again from left to right.
- **"None" under an overlap donut is a filter,** for the rows in none of its groups.

## 1.0.0, December 30, 2026

The first numbered version. It was never on npm.

- **Charts:** trends, several numbers on one scale, two scales, bars across or upright, single numbers, gauges, levels, overlap donuts, distributions with box plots, density fields and Sankey charts.
- **Linked filters:** choosing a name in one chart filters the others.
- **Comparisons:** targets, plans, the prior year, and projections with ranges.
- **For every chart:** keyboard use, a table, a summary in words, Info, full size, downloads and a 508 check.
- **For the reader:** light and dark, high contrast, patterns on colors, and less movement.

Tested in Chromium only. Nobody who uses a screen reader every day has tested it yet.
