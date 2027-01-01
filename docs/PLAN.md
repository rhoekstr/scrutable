# First stages

Updated December 31, 2026, with Robert's answers. [PRD.md](PRD.md) is where the idea started. **Where the two differ, this file wins.**

## Robert's decisions, December 29

- **Speed is a goal, not a strict rule.** If rendering is really at risk, bring him the choices for changing the stack. Indexes and similar ideas are welcome.
- **The test laptop is an estimate:** half the speed of his M4 Mac. So 300 ms there means 150 ms here.
- **Add data up on the way in.** Scrutable looks at the views that are configured, and keeps only what they need, to cut load time.
- **Overlapping categories are broken down by intersection,** such as "Safety and Training together".
- **Keyboard use, not arrow keys.** Everything can be reached and used by keyboard, with ordinary controls.
- **The donut is a design concept.** None of its colors are fixed.
- **A dedicated 508 checker is built in, and it fixes what it can.** When something misses the standard, Scrutable nudges it until it passes, without asking anyone to step in.
- **Every chart has an info button for provenance:** where the numbers come from and how they were made.
- **Every chart has a menu,** with exports and a 508 check that anyone can run on that chart.
- **Testing with a daily screen reader user comes in a later version.** Until then, nothing may claim it was done.
- **Version 1.0.0** is what was online on December 30, and each enhancement after that raises the number. See `CHANGELOG.md`.
- **An npm package,** `@awrylabs/scrutable`. Robert set up the organization on December 30, 2026. It isn't published yet, and he decides when. Publishing makes the built code, the guide and the changelog public, but not the repository.
- **Private for now.** He plans to make it public once there's a solid draft, and he decides when. The history goes with it, so nothing private goes into a commit.

## Still to discuss

**Hidden small counts.** Public data often says "fewer than 5" to protect people. On December 30, Robert decided that choosing what to show is up to whoever provides the data, and asked for a floor that hides any count below a number such as 5. **A floor isn't full protection.** Someone can still compare two sets of filters and subtract, and the numbers are in the page. Data that has to be protected needs that done before it's sent. **It's built.** See "Hide small counts" in [HOW_IT_WORKS.md](HOW_IT_WORKS.md).

**Choices made so far, for Robert to confirm or change:**
- Picking "Safety" means anyone in Safety. People in no other group show as "Safety only".
- Rates are ranked by the rate itself, so a very small group can top the list.
- A rate can mix periods, such as a year of hires divided by employees now. The chart shows the dates for each half.
- The first four charts are the trend, bars, number and overlap donut.
- The license is MIT. Robert chose it on December 30.

## Step 1: Prove it

Can it be fast enough on a slower computer, and can linked charts be clear and usable without a mouse?

### Speed
- **Keep only what the views use.** Drop unused columns, then add up rows that match on everything that's left.
- **Sort by date once.** A date filter then becomes a start and an end, and "the latest month" becomes one short stretch of rows.
- **Mark which filters each row fails.** Changing one filter rewrites only its own mark.
- **Don't count again what can't have changed,** such as a survey when someone chooses one of its answers.
- **Count in a background worker,** or in the page where workers aren't allowed.

### 508 checker
- **One list of colors** feeds both the drawing and the checking, so they can't drift apart.
- **Fix before drawing.** A color that misses its contrast keeps its hue and gets darker or lighter until it passes.
- **Then check the real page:** names, contrast, tables, headings, keyboard reach, focus and target size.
- **Report what it found:** passed, fixed, failed, included, or not known. Where a rule has a number, say how close it came. It never says a page is "508 compliant", because no automatic check can know that.

### Linked charts
- A trend, bars, a number and a date filter, with a real table for each chart.
- Bars and line labels are ordinary buttons. One message says what each filter did.

### It passes when

| Test | Passes if |
| --- | --- |
| **Speed** | On our own system, 95 of 100 filter changes on 5 million rows and 8 views finish within 150 ms. The slowest is reported too |
| **Everyday speed** | The same with 100,000 rows, within 50 ms |
| **Keyboard** | Every task works without a mouse, and focus is always visible |
| **508 checker** | Bad colors are fixed, and planted problems are caught. An outside checker, axe, finds nothing either |
| **Security** | It runs under strict security rules, with nothing blocked |
| **Jupyter** | It works in a notebook. Tested without the worker only |
| **Numbers** | Every total matches DuckDB, including "Others" |

**Speed on December 31, 2026,** based on testing on our own system, an M4 Mac, in Chromium. Times are from the choice to the new charts on screen.

| Rows | 95 of 100 within | Loads in |
| --- | --- | --- |
| 100,000 | 12 ms | Under 0.1 s |
| 1 million | 17 ms | 0.1 s |
| 5 million, much of it adds up | 22 ms | 0.3 s |
| 5 million, nothing adds up | 54 ms | 0.3 s |
| 5 million, nothing adds up, 1 number in 10 missing | 64 ms | 0.4 s |
| 5 million, nothing adds up, 8 bar charts with targets from a column | 51 ms | 0.3 s |
| The same, with small counts hidden | 82 ms | 0.4 s |
| 5 million, nothing adds up, with targets, comparisons, and a projection with 2 ranges | 102 ms | 0.5 s |
| 5 million, nothing adds up, with 4 distributions and 2 density fields | 87 ms | 0.7 s |
| The same with 100,000 | 31 ms | 0.1 s |
| 5 million, nothing adds up, with 4 Sankey charts | 73 ms | 0.4 s |
| The same, with small counts hidden | 91 ms | 0.5 s |
| The same with 100,000 | 37 ms | Under 0.1 s |
| 5 million, nothing adds up, with heat tables | 62 ms | 0.4 s |
| The same with 100,000 | 27 ms | Under 0.1 s |
| 5 million, nothing adds up, with 4 maps of the US states | 44 ms | 0.3 s |
| The same with 100,000 | 24 ms | 0.1 s |
| 5 million, nothing adds up, with 4 maps of 400 dots | 58 ms | 0.4 s |
| The same with 100,000 | 31 ms | 0.1 s |
| 5 million, nothing adds up, with 2 maps that go from states to counties to 400 dots | 54 ms | 0.4 s |
| The same with 100,000 | 11 ms | 0.1 s |
| 5 million, nothing adds up, with 4 categorical maps | 45 ms | 0.3 s |
| The same, with small counts hidden | 58 ms | 0.5 s |
| The same with 100,000, hidden or not | 21 ms | 0.1 s |

Those 8 bar charts split by 5 columns, so some share their totals. With 8 different columns and small counts hidden, it would probably miss 150 ms. So would Sankey charts of columns with hundreds of names: 4 of them, with 4 columns of 250 to 400 names each, took about 305 ms.

**Four maps of 1,000 dots each are close to the goal.** With 100,000 rows, 95 of 100 filter changes took up to 40 ms, and the goal is 50.

**A heat table opened to 400 names is slower than its goal.** With 100,000 rows of data, a filter takes about 45 to 110 ms there, and the goal is 50. It's for someone who pressed "Show more" until the end, and it starts with 10. Skipping rows that aren't on screen (`content-visibility`) would fix the time, but Chromium then leaves most of them out of what screen readers get, so don't.

Not measured: a real laptop, or speed in Safari or Firefox. The page tests run in Firefox and WebKit too, and version 2.1.0 was checked in Safari on a simulated iPhone, where every playground sample drew, filtered and passed the 508 check. If a real laptop misses 300 ms, splitting the dates across several workers cut the counting to about a quarter in a trial, but it adds a lot of code.

## Built: an info button and a menu on every chart

Both are ordinary buttons, reached and closed by keyboard. Focus returns to the button on closing.

**The info button says,** in plain words:
- The source, and the date the data describes.
- What the number is and how it was made, such as "Employees, added up from the rows that match" or "Total pay divided by Employees".
- The dates and filters in use now.
- Whether anything is missing.

**The menu offers:**
- Copy the picture, the table or Markdown, and download a PNG, SVG or CSV. Each one carries the title, dates, source and active filters.
- Check 508. It runs the checker on that chart and shows a table of what passed, what was fixed and what failed, with how close each number came.

**An app or its page can leave out the downloads, the 508 check, or both,** for every chart at once. Robert asked for this on December 30. Copying and the table stay.

## Built: a stronger 508 checker

It keeps a record of every fix, measures again each time, checks what filters add, moves focus to every control that's showing, and fails a chart it can't measure. [HOW_IT_WORKS.md](HOW_IT_WORKS.md) lists what it checks and what it doesn't.

## Built: the overlap donut

The last of the first four charts. It shows how much two or three groups share, and the area of every piece matches its number. One group alone has a color, and the dark middle is in all of them. With three groups, any two together are gray and shorter. Every piece is a button with its number beside it. A key says what the shared pieces are, so nothing depends on color. An app can ask for a list too.

- A group's own piece says "alone" under its name, because its number leaves out everyone who is also in another group.
- It needs a groups column with 2 or 3 groups. More than that, or a rate, is refused with a reason.
- Rows in none of the groups aren't drawn. A line under the donut says what they add up to.
- Numbers below zero can't be drawn as areas, so a line on the chart points to the table.
- Labels never cover each other or run off the picture. One that can't fit is left out, and a number is never cut short. The tooltip, the table and the button's name for screen readers still have it.
- It opens when it loads, and its pieces shift when a filter changes. The original two steps, shrinking on the old scale and then growing back, aren't built.

## Built: the look

Robert asked for Scrutable to look closer to a design he had already drafted. The first version was one white sheet with a box around every control. Now each chart has its own card on a tinted background, with a purple accent, lighter titles, bars on pale tracks with their numbers lined up, quiet icon buttons for Info and Menu, and filters in rounded labels.

**Where it differs from the draft, on purpose:**
- **Stronger borders** on menus and buttons, because the draft's faint ones miss a contrast of 3 to 1.
- **Text stays in sentence case, and nearly all of it is 13 pixels or more.** The draft has small capitals and more small text.

**Added after that, all asked for by Robert:**
- **Inter comes with it,** as an import of its own since version 2.0.0. It adds 66 KB, or 50 KB zipped. It's inside the file, so there's nothing extra to host or allow, and the charts never change font after they're drawn.
- **A switch for the table,** beside Info. It took the place of a "Show as a table" line at the bottom of every chart.
- **"Show more" on long tables.** They start with 10 rows, and a button shows 50 more at a time.
- **Copies and downloads of any chart or its table:** picture, table, Markdown, PNG, SVG and CSV.

## Built: settings for the reader

Robert asked for three: respect a page's own reduced motion attribute, a high contrast setting, and patterns on colors.

- **An app, its page or the reader's device can each turn one on,** and none can turn off what another asked for.
- **High contrast aims for 7 to 1,** the stricter AAA level for text, and uses it for lines and shapes too. The checker still grades against AA.
- **Patterns are off unless asked for.** They're drawn over the color, so the color still passes on its own.
- **Reduced motion turns off every animation,** and leaves moving pictures out of the Menu.

## Built: targets, comparisons and projections

Robert asked for minimum and maximum targets or a range, differences on trend lines, and projections with confidence levels. A chart shows a target or a comparison, and never both. A number, a gauge or a level can have an earlier period along with either one.

- **The limits say which way is better.** A minimum alone means higher, a maximum alone means lower, and both mean in between.
- **Only like with like.** Measuring a percentage against a count, or one month against a whole year, is refused. That's easier to loosen later than to tighten.
- **`compare` is a column's name.** A comparison with an earlier period has its own setting, `earlier`, so the two can't be confused.

## To decide: ranges for several rows together

A projection for one department can show its 95% range. The range for all departments together isn't the sum of theirs, so it's hidden. Three ways forward:
1. **Leave it hidden,** as it is now.
2. **Let the app say that errors are independent.** Scrutable could then combine the ranges properly. If they aren't independent, the result looks surer than it is.
3. **Let the app send ranges for each total it needs.** This is the most accurate, and the most work for the app.

## To decide: lines through incomplete totals

When only some of the numbers behind a point are missing, the line is drawn through what's there, so it can dip. The sentence and the table say that some are missing, but the line looks like a real drop. Breaking the line would be clearer for one large gap, and would shatter a line where a few numbers are always missing. Marking those points is the middle way.

## Online: a playground at scrutable.awrylabs.com

Robert asked for it on December 29, and had it put online the same day. It has 11 made-up samples that anyone can filter, add charts to, recolor and check. It uses the real build, not pictures of it, and follows light and dark mode.

- `.github/workflows/playground.yml` runs every test on each push to `main`, then publishes `dist/playground` to GitHub Pages. If a test fails, the old page stays up.
- Only those built files are public, and the workflow stops if there's any other file. The repository is private.
- GitHub sends no security headers, so the live page has only the rules in its own `<meta>` tag. The tests use stricter ones.
- Still to do, by Robert: verify awrylabs.com in GitHub's Pages settings, so nobody else can claim the address if Pages is ever turned off.
- It has a share picture, an icon and a dated "What's new" list, and links to its page and privacy notes on awrylabs.com. Add to the list when people can see something new.
- Search engines may list it, since December 30, when Robert said yes. The repository stays private.

## Next: more ways to see it

Robert's list from December 30, in the order to build it. Each stage ends with something to try on the playground, and a full review. **Gauges and maps were left out of the first idea, and they're in now. Pie charts stay out,** because they waste space and are hard to read. The overlap donut stays, because it shows what groups share, and not slices of a whole.

### Built: asked for later on December 30
- **Hide small counts.** The table can ask for a floor, such as 5, and every number from fewer than that is hidden.
- **Compare with an earlier period.** A chart can ask for the same dates a year earlier, and shows the change. January to March is compared with January to March, and never with a full year.
- **Motion that can be turned off.** Bars grow to their size, lines run across, and a donut opens. A gauge fills up to its number, and a level's bubble slides. When a filter changes, things shift from where they were.
- **Moving downloads,** as a GIF or an SVG.
- **A zoom test** in the 508 checker and in the browser tests.

### Built: A. Read and compare what's there now
- **One color for each name.** A name has the same color, marks and pattern in every chart that's split by the same column. An app can choose the color. One that's hard to see, or hard to tell from another, is adjusted, and the console says so. If there are more names than colors, a color can be used again with another pattern, but never for two names in one chart, apart from the sixth name in a Sankey column.
- **Patterns always tilt.** Lines straight across or down look odd on a bar.
- **Color palettes.** A few built in, adapted from a set of card themes Robert uses, such as blue-green, landscape, seasons, navy and gray. An app can also send its own. Each color is adjusted until it passes, in light and dark, and lines keep their marks.
- **Lines are solid, with their pattern inside.** Dashes and dots looked like missing data. Now a line breaks only where a number is missing or hidden.
- **Two kinds of tooltip,** and the app picks one:
  - **One thing:** its name, a description from a text column, the number, and its target or difference.
  - **Everything at one point:** slide along the axis, and every line's number changes together.
- **Five lines at most on a trend,** counting "Others". Beyond that, they're too hard to follow.
- **Different numbers on one trend,** which Robert asked for. Up to five in the same unit share a scale (`lines`), and two in different units get one on each side (`dual`). More than five are refused, because different numbers can't be added up as "Others".
- **Every card is laid out the same way.** The title is at the upper left, the buttons at the upper right, and notes at the lower left. The chart fills the middle or is centered in it, with any color key on its right.
- **Borders on filled shapes,** in a stronger shade of the same color, so they stand out from the background and from each other.
- **A size for each view,** as a share of a row and one of three heights, in place of exact pixels. Those wouldn't fit every screen.
- **Full size, for one chart at a time.** It fills the window, not the whole screen, so it works on every device and Escape always puts it back.
- **Dates between the first and last** appear under a trend only when there's room to spare around each one.
- **Bars across or upright.** Upright bars suit short names. They take the whole row when they need it, unless someone set a width, and lie down when there isn't enough room. A bar for each date isn't built, because a trend does that job so far.

### Built: B. One number and its target
- **One list of what each kind of chart can do,** in `src/draw/kinds.ts`. A new kind has to fill it in, and settings it can't show are refused.
- **A gauge,** with its target, a plan, the earlier period, or the earlier period along with either of the others. It moves from the earlier number to the new one.
- **A builder's level,** with a bubble that shows how far a number is from its target, a plan or the earlier period. The target is always in the middle, and the ends say how far away they are.

### Built: C. The shape of the data
- **A distribution:** a real curve of how values spread. It isn't bars with another name.
- **A field:** where two numbers meet, drawn as shaded density for up to three categories. Only outliers are single dots. The goal is the trend and the outliers, and not every dot.
- **A field is only shading and outliers.** Center lines and outlines on top of each other were hard to read, so they show when there's one name. An app can always or never show each. Each name's shading has its pattern, so color isn't the only thing that tells them apart.
- **A field's outline in words and in a table.** It gives the share really inside the outline, how far it goes, a slope, and where most of the outliers are. "Others" has no slope. This is what a screen reader gets in place of the shading.
- **With small counts hidden,** a field draws no dots, and every chart of the same number joins the same small ranges. Otherwise, comparing two charts could give a small count away.
- **Robert's requests along the way:**
  - The donut has no list beside it unless an app asks. Its numbers are always in the same places.
  - Sentences are in Info, and not on the chart. Only a warning stays, such as hidden or missing numbers.
  - Targets and other marks have a key at the bottom left of the card, the same place in every chart. Pointing at a mark says what it is.
  - Numbers too long for a chart are shortened as little as it takes.
  - A distribution stops about 3 standard deviations out, with a little room, so a few extreme numbers don't squeeze the rest. One bar past an end says how many there are and how far they go, on the low side, the high side or both. An end with nothing past it has no bar, and never a 0. A plain 3 deviations gets stretched by the extreme numbers themselves, so the farthest 1% at each end are set aside first.
  - A box plot can go over a distribution, to show percentiles.
  - One number can have a plan and the prior year together. The prior year is a small triangle on a gauge and a level, and a line on bars, where many triangles would crowd it.

### Built: D. Flows
- **A Sankey chart,** from one category to the next, for two to four columns. Each column shows up to 6 names, and the smallest are grouped as "Others". Names in the columns between the first and last are in a box of their color.
- **Choosing a name follows it across.** Only that name is left in its column, with what goes to and from it.
- **Names and numbers are always in the same place,** beside their bars. On a phone, each pair of columns gets its own picture.
- **Not built:** a list of links with a "from" and a "to", which could go in circles or skip a column. The table is one row for each thing, and this chart reads it across.

### Built: a process map
Robert asked for this on December 31, and it's in version 1.18.0:
- **A box for each phase, in order, with arrows between them.** By default, its height is how many are there now, and its width is the average time. An app can choose other numbers.
- **It can start from a list of actions:** an item, a phase and when it arrived. Each phase ends when the next one starts, and the times an item was in the same phase are added up.
- **A distribution beside it counts each item once.** It shows the whole process, or one phase when that's chosen.
- **A filter reaches every chart,** even one that doesn't show that category.
- **Arrows only go forward.** Since version 2.7.0, bubbles show what goes back to an earlier phase while the map plays.
- **The buttons on every card** go table, full size, Info, Menu.

### Built: a filter button on every chart
Robert asked for this on December 31, and it's in version 2.2.0:
- **A funnel shows at the upper right while a filter is on,** before the other buttons. It lists the filters when someone points at it, and clears them all when it's pressed. On a touch screen, the first tap lists them and the second clears them, since version 2.4.0. The chart itself doesn't list them.
- **The buttons sit closer together,** so a title has more room on a small card. Each is 28 pixels wide, over the 24 that WCAG 2.5.8 asks for.

### Built: more ways to filter
Robert asked for these on December 31, and they're in version 2.3.0:
- **A menu takes several names,** with a checkbox for each. The browser's own menus take one name, or need a key held down for more.
- **A search finds names in every chart.** It shows by itself when there are more than 20 names, so nobody has to decide. All of the finding is one function in `src/data/find.ts`, from what someone typed to a list in order. A search that knows what words mean could take its place.
- **Dates have a slider, typing and ready-made ranges,** behind one button that says which dates are showing. Dragging is never the only way, which WCAG 2.5.7 asks for.
- **The same list opens everywhere:** from a menu, from the search and from "Add another".
- **Not built:** a calendar for picking a day.

### Built: load only the charts you need
Robert asked for this on December 31, before the package goes on npm. It's version 2.0.0, because apps have to add a line for each chart they use:
- **The main import has bars, line charts, single numbers and pills,** with filters, tables, exports and the 508 check. It's 103 KB zipped, and everything together is 246 KB.
- **Every other chart is one line, named after its kind,** and so is the Inter font. A missing one stops with a message that has the line to add.
- **One line can still bring in everything,** and one file has it all, for pages without a build step.

### Built: one setting for what each date is
Robert asked for this on December 31, and it's in version 2.6.0:
- **A date can be a day, a week, a month, a quarter or a year.** It decides what the date filter lists and how far each step of Play goes.
- **Weeks start on Monday, and a week is compared with the one 52 weeks earlier,** so both have the same weekdays. Robert hasn't confirmed either one.
- **Not built:** fiscal years.

### Built: a process map that plays
Robert asked for this on December 31, and it's in version 2.7.0:
- **It has a play button, and bubbles show what goes from phase to phase.** As many bubbles as fit, each for the same round number of moves.
- **The average adds up each item's visits to a phase,** as he first asked. Version 2.7.0 counted each visit by itself, and 2.8.0 put that right. While one date shows, it's about the items that left then, with only the visits that ended on that date.
- **A box can also show the most that were there at once,** or whether its phase is filling (larger) or emptying (smaller).

### Built: flow maps, and titles that follow the filters
Robert asked for these on December 31, and they're in version 2.5.0:
- **A map can show what goes from place to place,** with arrows for the largest flows. It's one more type of map, so it can go in a stack.
- **A title can name what's chosen.** His rule for the words: "All states" when nothing is chosen, "Selected states (3)" for several, and the name for one.
- **Left out:** a chart of a backlog, a chart with a normal range, which targets and differences already cover, and a scatter plot, which has too much detail with many dots and too little with few.
- **After this set, no new features for a while.** The work goes into making what's here solid. Drawings come first for a stack of bars, a clearer chart of what changed over time, and one card that holds several views.

### Built: map stacks, and short names
Robert asked for these on December 31, and they're in version 2.4.0:
- **Every map is made of layers.** A map is one layer, and a map stack is several. Filled places, tiles and dots are types of map, and a stack can mix them, such as filled states over counties as hexagons.
- **Each layer has its own settings,** so nothing about a map changes when it goes in a stack.
- **A stack works from names too.** With the names of counties, the states above them are worked out.
- **The Geographies tab opens with a stack,** from states to counties.
- **Every chart has a name of one or two words,** such as Card, Gauge, Level and Horizontal Bar. The words in code didn't change, so nothing breaks.

### Built: a playground with tabs
Robert asked for this on December 31. It's version 2.1.0:
- **A tab for each kind of data:** general data, geographies and processes. A tab says how the data is shaped, and doesn't limit the charts. On Geographies, a map leads, and distributions, bars and the rest follow it.
- **A 508 tab** says what's checked, with the rule, what it needs, and a link to the standard. It has charts to check on the spot.
- **A Technical info tab** has how to install it, what it works with, and its sizes, filter times and memory, drawn with Scrutable from real measurements. Anyone can time their own device.

### Built: a play button
Robert asked for this, and it's in version 1.1.0:
- **An icon at the lower right of charts over time.** A bar slides forward through the dates, and every other view changes to that date's numbers. All charts over time move together. Without one, there's no button.
- **With reduced motion, nothing plays by itself.** Each press goes forward one date, so people can step through the same information.
- **Only that date's rows are counted at each step.** With 5 million rows, a step took about 4 to 6 ms of counting on our own system, and the first one took about 0.13 seconds, because it also finds the scale for every date. A filter while it's paused on a date took about 0.16 seconds, just over the target of 0.15. Without a date held, filters are as quick as before.
- **Names keep their order while it plays.** Bars that trade places are harder to follow than bars that only grow and shrink.

### Built: small charts
Robert picked these on December 30, after seeing drawings of them. They're in version 1.2.0:
- **A small size for charts that still read well small:** trends, bars with a target, distributions, gauges and levels. It leaves out the scale, title, key and buttons. A tooltip and the table have the full numbers. Sankey charts, donuts and density fields are refused, with the reason.
- **A small chart opens at full size.** Clicking it, or pressing Enter on it, shows the whole chart in the full-size window, with its scale, key, Info, table, Menu, downloads and 508 check. People start with a glance, and everything else is one click away.
- **Small multiples:** the same small chart once for each name.
- **A table of charts:** each column names a number or a kind of chart, and each row is a name.
- **One scale or many, picked from the data.** Small charts share a scale when all of them can still be read on it. When they're too far apart, each has its own, and the chart says so. An app can choose either one.
- **What counts as readable is a judgment.** A trend has to use at least a third of the shared scale, and other kinds an eighth. Below that, a line looks flat. Bars with nothing beside them always share, because a bar alone on its own scale is always full.

### Built: sentence patterns
In version 1.3.0:
- **Without one, code writes every sentence** from the numbers on screen, so nobody writes or checks them for each choice of filters.
- **An app can use its own wording.** Robert asked for patterns such as "Trend goes from {value.earliest} to {value.latest}, with a highest value of {value.highest}." The numbers still come from what's on screen. A name that doesn't exist is refused, and so is a sentence with nothing in braces, because it would stay the same after a filter.
- **When one of the numbers can't be said, the built-in sentence comes back.** For example, nobody can say what the lowest number is when some are hidden.

### Built: survey answers
In version 1.4.0, two ways, as Robert picked on December 30:
- **Small bars that all start from the same line,** or **bars on both sides of a middle line.** Neutral goes across the middle.
- **"Not applicable" or "No response" is apart from the rest,** with its own number. Percents are of the people who answered on the scale.
- **Numbers are always in the same columns,** and never inside a bar.
- **An answer the app didn't list is refused,** because leaving it out would change every percent.
- **It has a small size,** for tables and small multiples.

### Built: before and after
In version 1.5.0. Robert picked it from a drawing on December 30:
- **Two dots for each name, with a line between them.** Hollow is before, and solid is now.
- **Both numbers and the change are always in the same columns.** The arrows and the hollow dots say which way it went, so it never depends on color.
- **Its scale doesn't have to start at zero,** because people read where a dot is, and not how long a bar is. The scale is written under it. Since version 1.10.0, zero stays when the changes are easy to see with it.
- **"Others" isn't drawn.** It adds up many names, so it would stretch the scale for the rest. A note has its number.
- **It has a small size,** for tables and small multiples.

### Built: a heat table
In version 1.6.0. Robert picked it on December 30:
- **A real table with shaded cells.** The numbers are always there, so nobody has to compare shades.
- **Columns are dates, or the names of a second category.** Dates are joined into months, quarters or years when there are too many to read.
- **7 shades, and at most 13 columns,** or 26 when an app says how to join the dates. Years are never joined, so there can be more of those. The strongest shade stops where its number would get hard to read.
- **It has no small size.** A table of shades without numbers would depend on color alone.

### Built: whether a scale includes zero
In version 1.10.0. Robert asked for this on December 30, for every chart that can do without zero:
- **An app can choose:** `zero: true` always includes it, and `zero: false` lets the scale float.
- **Without a choice, the data decides.** Zero stays while people can still plainly see the changes. If it would flatten them, the scale floats.

Details chosen while building it:
- **Lines float when they'd use less than a fifth of the height.** The plan was a quarter. Drawn at six sizes, the changes were still easy to see at a fifth, and hard to see at 15%.
- **Before and after charts look at the changes, and not at the spread.** Names can be far apart while each one hardly moves.
- **It decides once, when the chart first has numbers to compare,** so zero doesn't come and go as people filter. The cost: a filter can still leave a flat line.
- **Distributions and density fields follow their data unless an app says otherwise.** People read their shape, and zero would often add only empty space.
- **Bars, donuts, Sankey bands and surveys always start at zero,** because people read their size.
- **Lines and before and after charts say when zero is left out,** and a line isn't shaded underneath then. Distributions and density fields only have their scales written beside them.
- **Two scales, and small charts side by side, decide together.**

### Built: a filter narrows a chart when that helps
Version 1.11.0 left only the chosen name in every chart. On December 31, Robert set a rule for each kind: if a filter takes away distractions and adds context, the chart filters and zooms in.
- **Maps zoom in** to the places chosen, with their neighbors around them. The card stays the same size. Maps of dots zoom to the places the dots are in.
- **Bars don't.** One bar alone says nothing, so the others stay and fade. The phases of a process map do the same.
- **Trends, distributions, density fields, before and after charts, heat tables, Sankey charts, donuts, surveys and tables** leave only the chosen names, and fit their scales to them.
- **A map of tiles on its own stays whole.** A larger tile has nothing more to show. In a map stack, choosing one goes in to the next layer.
- **A flow map with one layer stays whole too,** because the other end of an arrow can be anywhere.
- **"Add another" brings in a second name,** for the charts that don't have the others any more. Since version 2.3.0, a column with a menu uses that instead.
- **A click only filters, and pointing always opens the numbers.** On a density field, the outline and the line through the middle show once there's one name, so they don't depend on pointing. High contrast always shows the outline. This is Robert's rule from December 31, and it replaces a click for the numbers.
- **Shares in a survey and in a categorical map are still of everything there.** Otherwise one answer alone would always be 100%.

### Built: a pass or fail pill, and a 508 check that shows how close it is
In version 1.13.0. Robert asked for both on December 30:
- **A pill for a yes or no answer,** such as pass or fail. It takes true, false or nothing, and a label. It has an icon and a word, so nothing depends on color. "Not known" never counts as a yes.
- **The 508 check as a table of bars with targets,** such as how far it zooms, the lowest contrast and the smallest control. What's needed is in the same place on every bar. Rules without a number get only a pill.
- **No rows for a person to test.** Robert decided this. Reading order is checked. Words such as summaries say "Included", which means they're there, and not that they're good. A note under the table says that passing doesn't prove a page meets Section 508.

### Then: more ways to compare
- **On hold: a waterfall.** Robert finds the usual drawing hard to read, and wants to think about it more.

### E. Maps, the first six parts built
In version 1.7.0:
- **Places filled by a number,** with the heat table's shades.
- **The US states and territories,** from the Census Bureau, in a file of their own. An app can bring its own places as GeoJSON.
- **A view from above a globe,** centered on the places in the data with 10% to spare.
- **Small maps** for places that are far from the rest.

In version 1.8.0:
- **Dots** where the data has a latitude and longitude. A number that adds up sets a dot's size, and a rate sets its shade. That's chosen by the kind of number, so nobody has to.

In version 1.9.0:
- **Color by category:** each place has the color and pattern of its largest category, the same as in the other charts.
- **Two numbers on one dot:** one for its size and another for its shade.

In version 1.12.0:
- **Regions pulled apart,** such as the US in four parts. Each region keeps its shape and slides outward a little to leave a gap, and they all have one scale. An app can name its own regions.

In version 1.14.0:
- **Tiles** in hexagons, circles or squares, all the same size. They start from where places are on the map, or go in order by name when the data isn't about places.

In version 1.15.0:
- **A map that goes in,** from states to counties to a dot for each location. Robert set the rule: the data only gives locations, and the areas come from the shapes. They're worked out when the data loads, for the layers the charts use, and kept.
- **Boundaries in files of their own:** US states, counties, metro areas and congressional districts, all from the Census Bureau, plus a reader for an app's own shapefile.
- **Every tile layout comes from a rule.** None are made by hand.

Next, one version at a time:
- **Tiles sized by a number,** and tiles with regions pulled apart, if Robert wants them.
- **Countries,** from the UN's official borders. Its files can't be used commercially, so they can't go in a package with the MIT license. Robert will choose between asking the UN and using another source.
- **The whole world, unrolled.** It's open in the middle and curves away at the left and right edges, and people can spin it. Spinning works from the keyboard too.

### Rules for all of them
- **Everything a tooltip says can be reached by keyboard and by touch,** and is in the table. A distribution's middle and percentiles are in Info instead. Escape closes it, and the pointer can move onto it. For the sliding kind, an ordinary slider does the same job.
- **A description shows only when every row behind the mark has the same one.** Otherwise there's no honest way to pick.
- **Change in a rate is in points,** not percent. When the earlier number is zero or below, the chart gives the difference and no percent.
- **Linear or logarithmic is picked once for each column,** from all of its data. It doesn't change with a filter, or the same color would mean two things. Two columns can have different scales. Info says when it's logarithmic, and an app can choose. Zero or below rules out logarithmic.
- **A curve never runs past where values can be,** such as below zero for ages.
- **Insets say that their scale is different.**
- **Boundary data is a separate file,** so a page without a map never loads it.

- **What the data shows is the choice of whoever provides it.** An outlier's dot may be a person, and so may a bar with a count of 1. Scrutable draws what it's given, says so in the guide for each kind of chart, and can hide small counts when the table asks it to.

### For Robert to decide, before the stage that needs it
- **E: how to get boundaries for countries.** Robert wants the UN's, and its files can't be used commercially. He can ask the UN, or use another source. Natural Earth is free to use, but any set takes a side on disputed borders.

### The largest unknown, answered
Rows that match are added up, and that's why it's fast. A distribution or a field needs separate values. Robert expected that working things out ahead of time would be enough, and it is, so the stack stays as it is. Each number gets its place on the scale when the data loads, and a filter only counts places. In a trial with 5 million rows on one thread of one fast Mac, that took 126 ms at load. After a filter, 10 curves took 6 ms, and a field with 3 names and its outliers took 11 ms. The finished charts are in the table under "Speed".

## Step 2: The table

Step 1 uses the final shapes of the table, the question and the answer, but fills in only `sum`, `last`, `none`, `all` and rates. Step 2 adds:

- `lowest`, `highest` and `average`, with a rule for every pair of across and over time. Keep the rules in one typed list, so that leaving one out is an error instead of a silent sum.
- Fiscal years. Comparisons with an earlier period moved to stage A, above.
- The rest of the format codes, and an error message for everything the table can't answer.
