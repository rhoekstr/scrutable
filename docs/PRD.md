# Scrutable plan

**This is the original idea, from December 29, 2026, and parts of it are out of date.** [PLAN.md](PLAN.md) wins where they differ, such as on keyboard use. [HOW_IT_WORKS.md](HOW_IT_WORKS.md) says what works today.

**Accessible charts that work together, and that anyone can read in five seconds.** An app hands over one plain table. Scrutable draws the charts, links their filters, and gives every chart a real table, full keyboard use and words a screen reader can say. Data goes in the same way every time, a predictable box comes out, and only the display changes.

## What Robert decided

- **It's a 508 compliance and standardization tool.** It should fit any system, and it deliberately doesn't try to make everything configurable.
- **Five seconds, not five minutes.** "The entire goal here is that we should have visuals that take 5 seconds to figure out, not 5 minutes." Being accurate doesn't make up for failing that.
- **It's a framework, not one visual.** Charts "need to play together". Clicking a category on one filters the others, and a date filters them all.
- **It's a much smaller box than Tableau.** It takes a plainly organized table, like a dataframe, and applies filters and math to it. It doesn't handle connections, joins, servers or passwords. The headers and formatting are always the same, with a couple of preset styles at most.
- **Change over time is the point,** not the current state. Nearly every table has a date.
- **Data in columns is a requirement.** JavaScript is fine on that condition.
- **The standard is 5 million rows, 8 linked visuals, under 300 ms.** Most uses will be far smaller.
- **Data can arrive already added up,** if it says how. That makes it smaller and limits what can be shown.
- **Data is sent once and kept,** until someone asks for a refresh or a set time runs out.
- **Numbers are formatted by a code,** like a to_string command, that covers digits, scaling and the rest.
- **Filtering is a two-step animation,** and the scale always stays on the view.
- **The overlap donut is the design for two and three overlapping categories.** The working sketch comes with this plan.
- **It's seen mostly in browsers,** and from Python mostly in Jupyter, with everything still interactive.

Everything below is a proposal unless it says otherwise.

## Who it's for

1. **The person reading.** They may use a mouse, a keyboard, a screen reader or a phone. They may never have seen a dashboard. They should be able to tell what a number is, where it came from and what's filtered.
2. **The person building the page.** They know their data, and may know little about accessibility. It should be hard for them to build something bad.
3. **The person who has to approve it.** They need evidence that it's accessible, not a promise.

When these conflict, the reader wins.

## The first version

| Chart | What it answers | Limits that keep it readable |
| --- | --- | --- |
| **Trend** | How has this changed? | A line for each category, up to five, labeled at the end of the line. The rest are grouped as "All others" |
| **Bars** | Which are biggest, and how do they compare? | Sorted, starting at zero, up to twelve. The rest are grouped |
| **Number** | Where are we now, and is that up or down? | One number, its change from an earlier period, and a small trend |
| **Overlap donut** | How much do these two or three categories share? | Two or three categories only. Every piece's area matches its amount |

**A table isn't a fifth chart. Every chart is also a table,** one button away, showing the same numbers with the same filters.

A chart for ranges of a number, such as ages or prices, comes next. Everything else has to be asked for by two different apps, and has to pass the five-second test.

## What an app writes

This was the first sketch, and it doesn't run. The real settings are in [HOW_IT_WORKS.md](HOW_IT_WORKS.md).

```ts
const data = table({
  source: "OPM Federal Workforce Data",
  asOf: "2026-10-31",
  date: "month",
  columns: {
    month:     { type: "date", label: "Month" },
    agency:    { type: "category", label: "Agency" },
    headcount: { type: "number", label: "Employees", format: ",.0f",
                 across: "sum", overTime: "last" },
    hires:     { type: "number", label: "Hires", format: ",.0f",
                 across: "sum", overTime: "sum" },
    payTotal:  { type: "number", label: "Total pay", format: "$,.1f billions",
                 across: "sum", overTime: "last" },
  },
  measures: {
    averagePay: { label: "Average pay", format: "$,.0f",
                  divide: ["payTotal", "headcount"] },
  },
}, columns);

dashboard(element, {
  title: "Who works for the federal government",
  data,
  filters: [dateRange("month"), category("agency")],
  views: [
    trend({ title: "Employees over time", value: "headcount" }),
    bars({ title: "Largest agencies", value: "headcount", by: "agency" }),
    number({ title: "Average pay", value: "averagePay", compare: "a year earlier" }),
  ],
});
```

**What the app doesn't write:** filtering code, colors, axis settings, screen reader text, a table version, or a download button. Those come with it.

**A missing title, unit, source or date is an error,** with a message that says how to fix it. It's never left blank for the reader to wonder about.

## The table

One table, already joined and cleaned. Each column is one of four types: date, category, number or text. Columns arrive as arrays, not as a list of row objects.

### How numbers combine

Each number column says two things: how it combines **across** categories, and how it combines **over time**.

| Setting | Means | Example |
| --- | --- | --- |
| `sum` | Add them up | Hires, in any direction |
| `last` | Take the latest date | Headcount, over time |
| `lowest`, `highest` | Keep the extreme | Temperature |
| `average` | Average the rows. Only for tables with one row for each thing | Response time |
| `none` | Never combine. Show it only as it arrived | A published median |

**A column that doesn't say is `none`.** The wrong guess would be a number that looks right and isn't.

Three rules prevent the most common mistakes:

1. **Combine across categories first, then over time.** To get a year's headcount, add up the agencies for each month, then take the last month. "Last" means the last date in the table for that period, the same for every category. If an agency has no row for that date, it isn't quietly filled in with an older one, and the view says that some are missing.
2. **Rates come from their parts.** An average or percentage is always a total divided by a total, worked out again after each filter. Averaging averages isn't possible, because there's no way to ask for it.
3. **Total rows aren't allowed in the data,** because they'd be counted twice.

### What each kind of data allows

| The table has | It can show | It can't show |
| --- | --- | --- |
| One row for each thing | Counts, different values, sums, averages, medians, lowest, highest, percentages | |
| Sums and counts | Sums, counts, and averages from the two | Medians |
| A total and the part of it | Percentages and rates | Medians |
| Lowest and highest | Lowest and highest | The spread between them |
| A count of different people | That count, exactly as it arrived | The count for any larger group, since one person can be in several |

Overlaps need a row for each combination, such as "Wages and Safety together". Counts for each category alone can't make the donut.

**When the data can't support a view, the view says why, in plain words.** It never shows a guess.

## Format codes

One code says how a number reads everywhere: on the chart, in the table, in sentences and aloud.

The codes are the short style that Python and D3 already use, plus a word for the scale.

| Code | 4,230,000 reads as | Aloud |
| --- | --- | --- |
| `$,.1f millions` | $4.2M | 4.2 million dollars |
| `$,.0f thousands` | $4,230K | 4,230 thousand dollars |
| `,.3r` | 4,230,000 | 4,230,000 |
| `.1%` (for 0.1236) | 12.4% | 12.4 percent |

- **It only changes the display.** Math, sorting and downloads use the full number.
- **One scale for a whole chart,** named in its header. Millions and thousands never mix.
- **Nothing rounds away to nothing.** $30,000 in millions reads "less than $0.1M", not "$0.0M".
- **A change in a percentage is in points.** From 10% to 12% is up 2 points.
- **Missing isn't zero.** A missing number says "No data", and a line breaks there instead of dropping to zero.
- **Dates use codes too,** such as `%b %Y` for "Oct 2026".

**Sentences use the same codes.** An app can write "{headcount} employees, {headcount.change} from a year earlier", and Scrutable fills it in again after every filter. The first version is in US English.

## Time

- **Periods:** day, week, month, quarter and year, with a setting for the month a fiscal year starts. The federal one starts in October.
- **Comparisons:** the period before, the same period a year earlier, or a date the app names.
- **An unfinished period is marked,** and isn't compared with a finished one as if they were equal.
- **A chart of one moment says which one.** The donut and the bars always show the dates they cover.

## Filters

**Four come built in:** date range, category, number range and search.

**An app can make its own.** A custom filter has a name, a control, and a rule built from simple tests on any columns: is one of, is between, contains, and, or, not. Keeping the rule to those tests means Scrutable can say it in words, put it in a web address and run it in the background. If a rule needs more than that, the app adds a column.

How they work together:

1. **Clicking filters the other charts.** The chart that was clicked keeps everything visible and marks what was chosen, so people can change their mind.
2. **Two choices of the same kind widen the result.** Two different kinds narrow it.
3. **Nothing filters out of sight.** One bar names every active filter, with a way to remove each one, or all of them.
4. **The table and the downloads follow the filters,** and a download lists the ones that were on.
5. **Filters are in the web address,** so a view can be shared or bookmarked. An app can turn that off if its categories are sensitive.
6. **No matches says so,** and offers to undo the last filter.
7. **Clicking an overlap in the donut** keeps exactly those items: in Wages and in Safety, and not in Training.

### What it looks like

Robert's design: the scale stays on the view the whole time. **First the numbers shrink to the filtered amounts on the old scale. Then the scale rolls while they grow back to fit the view.** People see how much was left out before the chart rescales.

- Every chart does each step at the same moment, so it reads as one change.
- Removing a filter runs it backward: the scale first, then the numbers.
- Under a second in all. A new click jumps ahead instead of waiting.
- When the scale barely changes, the second step is skipped.
- The donut shrinks to its true new area, then grows back while its total counts down.
- For people who ask for less motion, there's no animation. The new scale appears, and the words say it changed.

## Accessibility

**The target is WCAG 2.2 at level AA.** Section 508 requires WCAG 2.0 AA, so this covers it and goes further.

| Need | What Scrutable does |
| --- | --- |
| **Keyboard** | Each chart is one Tab stop. Arrow keys move through it, Enter filters, Escape clears. Focus is always visible |
| **Screen readers** | A title, a one-sentence summary of what the chart shows, then each point in a sensible order. The table is a real table |
| **Changes** | Each filter is announced once, briefly: "Filtered to Treasury. Three charts updated." |
| **Color** | Nothing depends on color alone. Lines and pieces are labeled directly |
| **Contrast** | Text and shapes meet the standard in light, dark and the system's high contrast mode |
| **Zoom and small screens** | It works at 400% zoom and on a phone, without scrolling sideways |
| **Motion** | It respects the setting for less motion |

**What it can claim:** its own part. An app can still put a good chart on a bad page, so the claim is "Scrutable's charts meet this standard, tested this way", never "your site is 508 compliant".

**How it's proven:** automated checks on every change, then a person testing with NVDA, JAWS and VoiceOver, by keyboard alone, before each release. Each release comes with a filled-in Accessibility Conformance Report, the form agencies ask for. It lists what fails, too.

**The five-second test:** show someone a chart for five seconds, hide it, and ask what it said. A chart that most people can't answer for doesn't ship. Include people who use screen readers, and time the summary instead.

## Speed

**The standard:** 5 million rows, 8 linked visuals, under 300 ms, from the choice to the finished numbers on screen. The animation starts right away, and its length doesn't count.

**Measured on an ordinary office laptop,** not a developer's. An early trial on an M4 Mac took about 98 ms for the counting in the heaviest case, without drawing. A laptop three times slower would use the whole 300 ms on counting alone, so this has to be tested early on a real one.

How to get there:

- **Columns of plain numbers.** Categories are stored as small numbers with a list of names. In early trials this mattered far more than the choice of language.
- **Count in the background,** in a separate worker, so the page never freezes.
- **Remember which filters each row fails.** Changing one filter then touches only that filter, and one pass updates every view.
- **Medians come a moment later,** because they take longer.
- **While someone drags,** update a few times a second and finish when they let go.
- **An automatic speed check** on every change.

If JavaScript misses the standard on the office laptop, the counting part can be rewritten in Rust. It has no page code in it, so nothing else would change.

**Getting the data there is the harder limit.** Five million rows is about 140 MB in memory. The page should receive a compressed column format and load only the columns its views use. An app with that much data should usually send it already added up.

## Keeping the data

- **It's sent once,** then kept until someone refreshes or the app's time limit passes.
- **Every dashboard shows the age of its data,** with a refresh button beside it.
- **A refresh asks first.** It checks whether anything changed, and downloads only if it did.
- **If a refresh fails,** the old data stays, and the page says so.
- **By default nothing stays after the page closes.** An app can choose to keep data on the computer, for public data or a computer that isn't shared.
- **Rows in a page can be read by anyone who opens it.** Private rows should be filtered or added up on the app's own server first. The guide says this on its first page.

## How it's built

TypeScript, in layers that only know about the one below:

| Part | What it does | What it can't touch |
| --- | --- | --- |
| **Data** | The table, filters, math, comparisons and format codes | The page |
| **Layout** | Shapes, scales, labels, reading order, summaries | The page |
| **Drawing** | Real HTML and SVG, keyboard, announcements, animation, downloads | The math |
| **React** | A thin wrapper | Any logic |
| **Python** | Takes a pandas or polars dataframe and shows the same thing in Jupyter, using anywidget | Any logic |

- **No packages from others in the main library.** Reading Parquet files is an add-on. `hyparquet` needs nothing else and has an MIT license, so try it first.
- **It works under strict security rules.** No code built from text, no inline scripts, no WebAssembly required, and no requests except to addresses the app gives it.
- **It's small, and comes in parts.** A page with one chart loads one chart.
- **The math is tested against another tool.** The same tables and filters go through DuckDB, and every number has to match.
- **It doesn't collect anything.**

## How it looks

- **Two styles,** regular and compact, each in light, dark and high contrast.
- **An app can set** its font and one accent color. Scrutable refuses an accent that fails contrast, and says why.
- **Every view has the same header:** title, unit and scale, the dates covered, then the source at the foot. Reading one teaches you to read them all.
- **Downloads carry it all along:** the title, dates, source and active filters are on every picture and in every file. PNG, SVG and CSV, plus copying the table.

## What stays out

- Connecting to databases, joining tables, cleaning data, logins and permissions.
- A drag-and-drop dashboard builder. The app decides the layout.
- Pies, 3D, two different scales on one chart, word clouds. (Gauges were on this list. The plan added them.)
- Settings for every detail. **The answer to a new setting is no, until a second app needs it.**
- Maps, live streaming data, and editing data. Perhaps later.

## Order of work

Each step ends with something Robert can open and try.

| Step | What gets built | It passes when |
| --- | --- | --- |
| **1. Prove it** | One trend, one set of bars and a date filter, by keyboard and screen reader. The counting for 8 views on 5 million rows | It meets 300 ms on an office laptop, works with NVDA and VoiceOver, runs under strict security rules, and opens in Jupyter |
| **2. The table** | Combining rules, math, format codes, time comparisons and error messages | Every number matches DuckDB, and data that can't answer a question is refused in plain words |
| **3. Working together** | All the filters, the filter bar, the two-step animation, web addresses, and the number chart | Eight views stay in step, and someone new can say what's filtered |
| **4. The donut and the rest** | The overlap donut, table view, downloads, keeping data | Every donut piece's area is right, and a download makes sense on its own |
| **5. Python** | The same dashboard from a dataframe in Jupyter | The numbers match the web version exactly |
| **6. First release** | The guide, the accessibility report, five-second tests with people | Every chart passes, and the report is honest about what doesn't |

**Steps 1 to 4 make the "decent" version an app can build on.** Step 1 comes first because it answers the two questions that could change the design: whether JavaScript is fast enough on a slow computer, and whether linked charts can be clear to someone who can't see them.

**Two sets of test data from the start,** so it doesn't fit just one app: OPM's public workforce data, which is monthly back to 2005, and a made-up table with one row for each thing, overlapping categories and missing values.

## What could go wrong

| Risk | What to do |
| --- | --- |
| **The box grows,** one reasonable setting at a time | The two-app rule. Say no in writing, and keep the list |
| **The numbers are right and people still misread them** | The five-second test, with real people, before each chart ships |
| **It passes automated checks and is miserable to use by ear** | Someone who uses a screen reader every day tests step 1, not step 6 |
| **Others already sell accessible charts,** Highcharts among them | This one is free, small and strict about its table, links its charts, and has the donut |
| **It's too slow on old office computers** | Test on one in step 1. Move the counting to Rust if needed |

## Still open, for Robert

Step 1 needs the first two. The rest can wait.

1. **Which computer is the "ordinary office laptop"?** A model, or one he can borrow.
2. **Who uses a screen reader every day** and could try step 1?
3. **Is it public, private, or a public component?** It stays private until he says.
4. **The license,** if it's public.
5. **Are these the right first four charts?**
