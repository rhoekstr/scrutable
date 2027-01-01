# How to make charts accessible

You send a table and pick the charts. Each one then comes with:

- **Keyboard use.** Anything people can click also works from the keyboard, and so do the tooltips.
- **A real table and a summary in words,** which change with each filter.
- **Contrast.** Lines, bars and borders reach 3 to 1, and text 4.5 to 1. A color that's too pale is adjusted. Shades on maps and heat tables can be paler, so their numbers are written out too.
- **More than color.** Lines have different marks inside them, and patterns on other shapes are one setting away.
- **Less movement** for readers who ask their device for it.

Scrutable checks its charts against part of WCAG 2.2 AA, including rules that Section 508 requires, and fixes what it can. **People still have to test the page,** because no program can tell whether the words make sense. Testing Scrutable with people who use a screen reader every day is still to come.

**What's left for you:** clear titles and labels, and the rest of your page. To add patterns, high contrast or less movement for everyone, see [Settings for the reader](looks.md#settings-for-the-reader). [Try the checker in the playground](https://scrutable.awrylabs.com/#508).

## The 508 checker

**To see the results,** choose "Check 508" in a chart's Menu. It shows a table with a row for each rule, and what failed comes first. A rule with a number has a bar, and a line halfway along it marks what's needed. For movement, less is better, so a bar that stops before the line passes. "Learn" opens the standard itself. The browser's console says more about anything that failed or isn't known.

The Menu checks one chart, without zoom, wider text and announcements. "Check every chart, and zoom" does all of it. An app can show that table with `board.showCheck()`, or get the results as a list with `board.check()`.

Each entry in the list has a `result`:

| Result | Means |
| --- | --- |
| `passed` | An automatic check found no problem |
| `fixed` | It would have failed. Scrutable changed something, and it passes now. The entry says what changed |
| `failed` | It fails. Scrutable couldn't fix it, or doesn't fix that kind of problem |
| `included` | The words are there, such as a summary and a table for every chart. It doesn't say that they're good |
| `unknown` | It couldn't tell, and `detail` says why |

A rule with a number also has a `measure`:

| Rule | What's measured | What it needs |
| --- | --- | --- |
| Zoom | How far a 1,280-pixel window can zoom before something is cut off. It tries 400%. If that fits, it tries 500%, and if not, 300%, 200% and 150%, until one fits | 400% |
| Text contrast | The text that comes closest to failing | 4.5 to 1, or 3 to 1 for large text |
| Shape contrast | The shape or border that comes closest to failing | 3 to 1 |
| Target size | The shorter side of the smallest control | 24 pixels |
| In words and as a table | Charts with a name, a summary and a table | All of them |
| Control names | Controls with a name | All of them |
| Keyboard reach | Controls that took focus | All of them |
| Nothing keeps moving | The longest movement | 1 second at most |

`measure` has the `value` and the `target` as numbers, and both in words, as `said` and `needs`. `isMost` is true when less is better.

`in508` is true when Section 508 itself requires the rule. The others come from newer versions of WCAG, and are good practice.

**What it fixes:** contrast, and controls that are too small. A color keeps its hue and gets darker or lighter until it passes. On a page that draws the charts smaller, controls grow until they're 24 pixels on the screen. See-through colors aren't fixed, so they're reported as failed. If a filter removes the control that had focus, focus moves to the dashboard, and that counts as a fix too.

This happens when the charts load, after each change to the filters, the width or the look, and each time you run a check. While dates are playing, it waits until they stop. Every fix is kept on record until the dashboard is removed.

**What it checks,** measuring again each time:

| Area | Checks |
| --- | --- |
| **Seeing** | Contrast of text, shapes, and the borders of buttons and menus. Lines and shapes that differ by more than color. Nothing it can't measure, such as an image |
| **Words** | Every chart has a name, a summary, and a table with a caption and headers. It doesn't compare the table with the chart. The language is set |
| **Keyboard** | It moves focus to every control that's showing, and through the places on a map. Each one must take it, and show it clearly. On a map, it looks at the outline of only one place. Focus must move in the order that controls are shown |
| **Controls** | Names, names that match the words shown, and size |
| **Structure** | Heading order, labels, and one place for announcements |
| **Reading order** | Charts, and the parts of each one, are read in the order they're shown: top to bottom, and left to right in a row |
| **Zoom and small screens** | For an instant it draws the dashboard as it would be at 200% zoom, with only the text at twice the size, at 320 pixels wide (400% zoom in a 1,280-pixel window), and with wider letter spacing. Each time, it looks for anything cut off, and for words in a picture that leave their chart or cover each other. It skips the doubled text when the dashboard is narrower than 640 pixels, because the 320-pixel check is already harder |
| **Motion** | Nothing runs for longer than a second. Playing through the dates can, so the check pauses it first |

The checker measures what the browser drew, and not a list of colors.

**What it doesn't check:** real use with a screen reader, whether a summary makes sense, and the page around the charts, including how that page zooms. People still have to test those, so passing doesn't make a page "508 compliant". It also doesn't check:

- Anything that's hidden, such as a closed menu, Info panel or tooltip, or a chart while its table is showing. For a closed table, it checks only the caption and headers. Show it, then run `board.check()`. Charts that are hidden get one entry, which says to show them and check again.
- Whether a control works when you press a key, only that it can take focus.
- Whether filled shapes in different colors have labels to tell them apart. When some of them have no pattern of their own either, the result is `unknown`. `textures: true` gives most charts patterns. Some stay `unknown`, such as Overlaps, Before/After charts, and maps of dots.
- The shades of a heat table or a map against the page. They can't all reach 3 to 1. It does check the number in each cell, and the names or letters on a map.
- Borders under half a pixel wide. On a map of very small places, such as every county in the country, the result for shape contrast is `unknown`.
- The size of places and dots on a map, which can be smaller than 24 by 24 pixels.
- Valid ARIA.

The browser tests run in Chromium, Firefox and WebKit, the engine behind Safari. They cover ARIA with axe, use the charts by keyboard, and open every playground sample at 200% and 400% zoom and with text at twice the size.
