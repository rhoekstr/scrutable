# How to change the colors, the font and the movement

Scrutable looks finished without any settings. Change one thing, and every chart, table and saved picture follows, with the contrast worked out again:

```js
look: { palette: "landscape", mode: "dark", font: "Your Font" }
```

## Colors

| `palette` | Its colors |
| --- | --- |
| `violet` | Purple, gold, blue, green and red. This is what you get without the setting |
| `blue-green` | Blues, greens and teal |
| `landscape` | Forest, sky, sand, sage and clay |
| `seasons` | Slate, green, gold, rust and blue |
| `navy` | Navy and lighter blues |
| `gray` | Grays |
| `americana` | Blue, red, gray, sky and maroon |

- **Or send up to 5 of your own,** such as `palette: ["#0F6E56", "#286EA9"]`. Scrutable's own colors fill in the rest.
- `PALETTES` gives you every palette's colors before they're adjusted, for a menu of choices. Import it from the same place as `dashboard`.
- The first color is the accent, unless `accent` says otherwise.
- **Each color gets darker or lighter until it can be seen,** in light, dark and high contrast. For your own colors, the browser's console and `board.check()` say what changed.
- In `navy` and `gray`, some colors look much alike, and in high contrast some are the same. Each line still has its own marks inside, and its name beside it.
- **With more names than colors,** two names can share a color. The second one always shows a pattern, even with patterns off. Inside one chart, this happens only in a Sankey chart or a stacked bar, which can have 6 names.
- **A name looks the same in every chart.** When a trend, a curve, a stacked bar, an Overlap, a distribution, a density chart, a Sankey chart or a categorical map colors its names, bars and process maps split by the same column use those colors and patterns too. A name that's only part of "Others" there is gray. When no chart needs colors to tell names apart, every bar is the accent color. `change` uses those colors too, but its dots have no patterns. Without them, it has one color for up and another for down.

To choose the color for a name, add `colors` to the look, by column:

```js
look: { colors: { department: { Fire: "#b3261e", Parks: "#2e7d32" } } }
```

- For overlapping groups, use the group's name, such as `courses: { Safety: "#0f6e56" }`.
- **A color that's hard to see gets darker or lighter,** and so does one that's hard to tell from another you chose. The browser's console and `board.check()` both say what changed and why. Give two names exactly the same color to keep them alike.
- Names without a color of their own get one from the palette, or gray.

## The font

**The font is the one the reader's device uses,** unless you add Inter with `import "@awrylabs/scrutable/inter"`. It's inside the file, so nothing is fetched and it works offline. It covers Latin letters. Other alphabets use the reader's own font, and so does everything if Inter can't load. It adds 66 KB, or 51 KB zipped. `scrutable.js` has it already. Inter's license lets anyone include it, as long as the license goes along, so publish `inter-license.txt` and Scrutable's own `LICENSE` beside your files.

**To use your own font,** load it on the page, such as with `@font-face`, and name it: `look: { font: "Your Font" }`. Scrutable never fetches it. Letters it doesn't have come from the reader's own font.

## Settings for the reader

| Setting | In `look` | As an attribute on the page's `<html>` | On the device |
| --- | --- | --- | --- |
| **High contrast:** black or white backgrounds, thicker lines, and at least 7 to 1 for text, chart lines and shapes, apart from the shades of heat tables and maps | `contrast: "high"` | `data-contrast="high"` | "Increase contrast" or similar |
| **Less movement** | `motion: "reduced"` | `data-motion="reduced"` | "Reduce motion" |
| **Patterns:** tilted lines on each fill color, and dots on shaded maps, closer together for a stronger shade. The dots of `change`, the dots of a map and the shades of heat tables have none. Lines always have their own marks inside, and a categorical map always has its patterns, stronger with this | `textures: true` | `data-textures="on"` | No device has this |

Any one of the three is enough, and none can turn off what another asked for. The charts change as soon as an attribute or the device does, and keep their filters.

Patterns are in downloaded pictures too. The middle of an Overlap stays solid, and so do the small rings in the key or the list.

A device's forced colors, such as Windows contrast themes, replace all of these colors with the reader's own. Bars, gauges and levels are solid then. In `change`, the solid dots stay solid and the hollow ones stay hollow. In a survey, the pale bars are only outlines. A stacked bar has a pattern for each piece, and the same one beside its name. A heat table has no shades then, only its numbers. A map keeps its shades, because without them it would show only where places are. Dots on a map keep their colors too. A categorical map has only its patterns.

**Charts move once when they load, and when their numbers change.** It all stops in under a second. With less movement, they don't move, and pictures that move are left out of the Menu.

## How it looks

Each chart is a rounded card on a tinted background, two across where there's room. The dashboard paints that background itself, so it looks the same on any page. A line on its own is shaded down to zero, unless it has a target, a comparison or a projection, or its scale leaves zero out. It has a dot at each date when there are 12 or fewer, and otherwise only at the latest. Every color has to have enough contrast with everything it can appear on: the background, a card, the track behind a bar, and the tint behind anything chosen. The shades of a heat table and a map are the exception. A heat table has the number in every cell. On a map, every place has an outline, and its number is in its tooltip and the table.

**A chart with lines always has its last date under it, and the first unless the screen is very narrow or the text is very large.** Dates between them, such as every year, appear only when all of them fit with space around each, so a small chart may have none. One too close to the last date is left out.

**Bars, stacked bars, gauges, levels, Overlaps, Sankey charts, surveys and process maps have a border** in a stronger shade of their color: darker in light mode, and lighter in dark mode.

**Lines are always solid, so a break means a missing or hidden number.** What tells them apart, besides color, is marks along the inside: dashes, dots, or a hollow line. A projection of one line is hollow too.

## How it moves

**Charts move when they load and when their numbers change.** At first, bars and the pieces of a stacked bar grow, the boxes of a process map get taller, a Before/After goes from the old number to the new one, distributions stand up from the floor, lines and density charts run across from left to right, an Overlap opens, a gauge fills, and a level's bubble slides into place. After that, each part shifts from where it was to where it's going. A curve and a density chart fade to their new shapes instead, heat tables and maps fade to their new shades (a categorical map changes at once), and dots on a map grow or shrink. A map also slides and grows to the place someone chooses, unless more than 300 places are in view. A trend with more than 5,000 points changes at once, because moving that many would stutter. So does a map with more than 120 places or dots. Nothing repeats, and it all stops in under a second. Only the play button goes on for longer, and people start and pause it themselves. With less movement, the finished chart is simply there, and pictures that move are left out of the Menu.

The page has the finished numbers, words and table from the start, so motion never delays a screen reader, a copy or the 508 checker. Nothing moves in a `number` or `pill` view, and heat tables and maps don't move when they load.
