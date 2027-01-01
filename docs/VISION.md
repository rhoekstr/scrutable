# Vision and plan

Updated January 1, 2027.

## The goal

**Charts that work together, and that anyone can read in five seconds.** You hand over one plain table. Scrutable draws the charts, links their filters, and gives each one a real table, full keyboard use and words that a screen reader can say.

Being accurate doesn't make up for a chart that takes five minutes to work out. Neither does being flexible.

## Who it's for

1. **The person reading.** They may use a mouse, a keyboard, a screen reader or a phone, and may never have seen a dashboard. They should be able to tell what a number is, where it came from and what's filtered.
2. **The person building the page.** They know their data, and may know little about accessibility. It should be hard for them to build something bad.
3. **The person who has to approve it.** They need evidence that it's accessible, and not a promise.

## How it decides

- **Good defaults come before settings.** When the library can work out the right scale, size, order or color from the data, nobody has to choose. A setting is for when people really differ.
- **It fixes what it can.** A color without enough contrast is adjusted before it's drawn, and a message says so.
- **Color is never the only difference.** Names, patterns, marks and words say the same thing.
- **A filter reaches every chart.** A chart zooms when that takes away distractions and adds detail, so a map does and bars don't.
- **The same thing is always in the same place:** title, buttons, numbers and notes.
- **Code writes every sentence** from the numbers on screen.
- **Data stays where it is.** Nothing is sent anywhere or loaded from another site. What's in the data is up to whoever provides it.
- **You load only the charts you use.**
- **Speed is a goal.** 95 of 100 filter changes should finish within 50 ms with 100,000 rows, and within 150 ms with 5 million, based on testing on our own system.

## What it won't be

- A tool for connecting to databases, joining tables or managing who can see what. Do that first, and send the result.
- A way to draw any chart in any style.
- A source of pie charts, which take a lot of room and are hard to read, or of scatter plots. A density chart shows where most of the points are, and which ones are far away.
- A maker of forecasts. It draws projections that come with the data.
- A promise that a page is "508 compliant". No automatic check can know that.

## What's here now

Bars, a stacked bar for shares, lines over time or along a number, single numbers, gauges, distributions, density, overlaps, surveys, heat tables, flows, maps, process maps and cards that open to more charts, with linked filters, exports, a play button and a built-in 508 check. [How it works](HOW_IT_WORKS.md) has all of them, and [the changelog](../CHANGELOG.md) says when each one came.

## What's next

1. **Setup code for each chart:** a choice in its menu that shows how it was set up. It's off unless the app turns it on.
2. **A real guide:** how exploring data works, how to set up maps, which chart to use and when, and good uses for each.
3. **A pause on new charts,** to make what's here solid.

## Being considered

- More country borders for maps, from a source whose license allows it.
- A stack of bars that opens from one level to the next, like a map stack.
- A clearer chart of what changed over time.
- One card that holds several views.
- Fiscal years.

## Not tested yet

- With someone who uses a screen reader every day.
- In Safari on a real Mac or phone. The tests use WebKit, which Safari is built on.

If you can help with either one, please [open an issue](https://github.com/rhoekstr/scrutable/issues).
