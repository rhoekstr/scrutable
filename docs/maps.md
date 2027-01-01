# How to make a map: choropleth, hex map, points, flows or a drill-down

You don't draw anything or look up any borders. Say where things are, and Scrutable does the rest:

| Your rows have | You get | Start with |
| --- | --- | --- |
| The name of a place, such as Ohio | A Filled Map, or every place the same size | [Filled maps: shade each place by its number](#filled-maps-shade-each-place-by-its-number) |
| A latitude and a longitude | A dot for each, or a map that opens from states to counties to dots | [Map stacks: go from states to counties to dots](#map-stacks-go-from-states-to-counties-to-dots) |
| Your own districts or areas | The same maps, with your shapes | [Your own places](#your-own-places-geojson-or-a-shapefile) |
| Where something came from, and where it went | Arrows | [Flow maps: show what goes from place to place](#flow-maps-show-what-goes-from-place-to-place) |

```js
import "@awrylabs/scrutable/map";
import { usStates } from "@awrylabs/scrutable/us-states";

// In your dashboard's views:
{ kind: "map", title: "Visits by state", value: "visits", by: "state", places: usStates }
```

**Then choose how it looks.** `tiles` makes [every place the same size](#tile-maps-give-every-place-the-same-size), `across` colors each place by [its largest category](#categorical-maps-color-each-place-by-its-largest-category), and [dots](#point-maps-put-a-dot-at-each-place-sized-by-its-number) show exact places.

**The other charts follow the map.** Choose a state, and the map goes in to it while the other charts are about that state. [Bars of the same places](#put-bars-beside-it-that-go-where-the-map-goes) go to its counties too. [Try it in the playground](https://scrutable.awrylabs.com/#maps).

## Filled maps: shade each place by its number

A filled map, or choropleth map, shades each place by its number, and a larger number gets a stronger shade. The shapes are in files of their own, so a page loads only the ones it uses:

```js
import { usStates } from "@awrylabs/scrutable/us-states";

{ kind: "map", title: "Trees planted in each state", value: "planted", by: "state", places: usStates, width: "full" }
```

| Import | Shapes | A name can be | Zipped |
| --- | --- | --- | --- |
| `/us-states` | `usStates`: 50 states, the District of Columbia and 5 territories | "North Carolina", "NC" or "37" | 20 KB |
| `/us-counties` | `usCounties`: 3,235 counties, and what each state has in their place | "Wake County, North Carolina", "Wake County, NC" or "37183" | 291 KB |
| `/us-metro-areas` | `usMetroAreas`: 935 metro and micro areas | "Asheville, NC" or "11700" | 75 KB |
| `/us-congress` | `usCongress`: 441 districts of the 119th Congress | "North Carolina, district 11", "NC-11" or "3711" | 46 KB |

All four are from the US Census Bureau, 2025, with simpler outlines. All the counties at once load in under half a second, based on testing on our own system. A district below 10 has two digits in its code, such as "NC-01", and a state with one district has "AK-AL".

- **Choose it** when where things are matters. To compare numbers, bars are easier to read, because a large place looks like more even when its number is small. A tile map gives every place the same size.
- **`by` is a category column with places.** Capitals don't matter, and a Census number needs all of its digits, such as "01" for Alabama. Two ways to write the same place in one column are refused. The table, the tooltip and the summary have the one you send, so "Wake County, NC" reads better than "37183".
- **A name that isn't on the map is never lost.** A line at the bottom has up to three of them with their numbers, and says how many more there are. All of them are in the table.
- **A place with no number is empty,** and the key says "No data". A hidden one is gray, and the key says "Hidden".
- **Choosing a place zooms in to it,** with its neighbors around it, empty. Choose one to add it, or choose the first again to go back. A tile map on its own stays whole.
- **Shades work as they do in [a heat table](charts.md#heat-table-a-heat-map-with-its-numbers):** 7 of them, with a second color below zero, and a key with both ends. [Patterns](looks.md#settings-for-the-reader) add dots to them.
- **Each place has its letters where they fit,** such as NC. A place without a code has its name, as your data writes it.
- **By keyboard,** the map is one stop for Tab. The arrow keys go to the place beside this one, Page Up and Page Down go through every name in order, and Home and End go to the first and the last. Typing the start of a name goes straight to it. Space or Enter filters by it.

**Good to know**

- **Older county codes need shapes from the same years.** Connecticut had 8 counties until 2022, and has 9 planning regions here. Codes such as 02261, 02270, 46113 and 51515 aren't here either. For those, use the Census Bureau's file for your data's year with `placesFrom()`, as in [Your own places](#your-own-places-geojson-or-a-shapefile).
- **It's what you'd see from above a globe,** centered on the places in the data. So a map of three states shows those three, with their neighbors in outline. When the data covers most of the land, all of it shows. A map refuses places that are farther apart than one side of the globe.
- **Far places get a small map of their own:** Alaska, Hawaii and the territories. A line says they aren't to scale. `apart: ["Alaska"]` chooses which ones, and with counties, metro areas or districts, that's everything in Alaska. `apart: []` puts them all on one map.
- **`regions: true` pulls regions a little apart,** with a gap between them. The US comes with the four Census regions: Northeast, Midwest, South and West. They all keep one scale, so sizes can still be compared. It works on maps with `across` and on maps of dots too. The names of the regions aren't written on the map. They're in the tooltip, the table, the CSV and Info, and a screen reader hears each place's region with its name.
  - Name your own with the places in each: `regions: { Pacific: ["CA", "OR", "WA"], "New England": ["CT", "ME", "MA", "NH", "RI", "VT"] }`. Places in none of them stay together. A place can be in only one.
  - Choose regions at the edges of the map, or ones side by side that fill it, as the Census regions do. One with others all around it can cover part of a neighbor, as Colorado and Utah on their own would cover part of Nevada.
- **A small place can be hard to press,** such as Rhode Island. It's easier with the arrow keys, at full size, as a tile, or from a menu, so add `by` to the dashboard's `filters`.
- It can't have a target, a comparison, a projection, a description or a sentence of its own, and it can't be a small chart.

## Locations: a latitude and a longitude

For dots, or a map that opens from states to dots, each row needs a latitude and a longitude in degrees. They're number columns that aren't added up, so they need `across: "none"`, and `overTime: "all"` if the table has dates:

```js
columns: {
  city: { type: "category", label: "City" },
  lat: { type: "number", label: "Latitude", format: ".2f", across: "none", overTime: "all" },
  lon: { type: "number", label: "Longitude", format: ".2f", across: "none", overTime: "all" },
  visits: { type: "number", label: "Visits", format: ",.0f", overTime: "sum" },
}
```

Then a map says which two they are: `at: { latitude: "lat", longitude: "lon" }`. Scrutable works out the state and the county from the shapes, so the map needs no column for either.

## Map stacks: go from states to counties to dots

A map stack is several maps in one. It starts with its first layer. Choose a state there, and it shows that state's counties. Choose a county, and there's a dot for each location in it. It's also called a drill-down map or a zoom map.

```js
import { usCounties } from "@awrylabs/scrutable/us-counties";
import { usStates } from "@awrylabs/scrutable/us-states";

{ kind: "map", title: "Volunteer hours", value: "hours", by: "garden", at: { latitude: "lat", longitude: "lon" },
  layers: [{ places: usStates }, { places: usCounties, tiles: "hexagons" }, { dots: true }] }
```

- **`layers` has one to five maps, the largest places first.** Any of them can be filled or tiles, and your own shapes work too. Dots or bars go last.
- **It can end with bars,** such as `{ bars: "city" }`, for smaller places that have names in the data and no shapes. See [End with bars](#end-with-bars-for-places-without-shapes).
- **Each layer has its own settings:** `places`, `tiles`, `across` and `scale`, or `shade` and `scale` for dots. `apart` and `regions` are only for the first layer.
- **The data can start from locations, or from the names of places:**
  - **With locations,** `by` has the name of each one, and `at` has the columns with its latitude and longitude. Scrutable works out which state and county each one is in from the shapes, and adds them up. Without a layer of dots, the map stops at the areas.
  - **With names,** `by` has the places of the last layer with shapes, such as counties, and there's no `at` and no dots. The state in a county's name says where it belongs, and with other places, it's whichever larger one most of the shape is in.
- **Choosing an area filters every chart,** and so does going back up.
- **A column that says the same thing is the same filter.** For bars by state, add a column of states to your data. When it matches the map in every row, its menu, its bars and the map all move together. It needs the map's full names, such as "North Carolina" and not "NC".
- **The names over the map are the way back,** such as "All states › Texas › Travis County". Choose one before the last to go back to it.
- **Other filters move it too,** apart from dates. When one leaves locations in only one state, the map goes in to that state, and comes back out when the filter is gone.

**Good to know**

- **A location outside every shape is still counted,** and a line under the map lists it, such as "Not in any state: Paris".
- **There can be 20,000 locations at most.** Working out their areas takes less than a second when the data loads, based on testing on our own system.
- **An area with too much in it doesn't open:** more than 1,000 locations for dots, or 300 places for tiles. Choosing it still filters every chart.
- **Each layer counts toward the 8 columns** that a dashboard can split and filter by, and so does a layer of bars. Bars split by one of the same columns don't add another.
- **`levels: [usStates, usCounties]` is a short way to write** filled layers with dots after them.

### Put bars beside it that go where the map goes

Split a bar chart by the same places, and it goes from layer to layer with the map:

```js
{ kind: "map", title: "Homes without internet", value: "offline", by: "county", layers: [{ places: usStates }, { places: usCounties }] },
{ kind: "bars", title: "{level} with the most homes without internet", value: "offline", by: "state" }
```

1. At first, it has a bar for each state.
2. **Choose Ohio,** in the map or the bars, and Ohio's bar is on top with a bar for each of its counties under it.
3. **Choose Holmes County,** and it's highlighted among the others. When it's far down the list, the counties around it show, with a button for more above and another for more below.
4. Choose Ohio's bar again to go back to every state.

- **It happens by itself** when the map is a stack and one of its layers shows the places in the bars' `by`. That can be the map's own `by`, the column in `{ bars: "city" }`, or a column such as `state` that matches a layer in every row, with full names such as "North Carolina" and not "NC". With `follow: false`, the bars keep the places in `by`.
- **To be sure that they follow, add `follow: true`.** If no map has their places, such as when the states are written "NC" or one row has the wrong one, the dashboard says so.
- **Bars never show larger places than their own.** Bars by county start with counties, unless they have `follow: true`, which starts them at the map's first layer. Use it when the data has only the smallest places, such as gardens with a latitude and longitude: `by: "garden", follow: true`.
- **`{level}` in the title** is what the bars show now: "States", then "Counties". It works in the map's own title too.
- **Each bar has its own place's number.** Choosing one county doesn't change what Ohio's bar says. Other filters, such as a year or a department, still do.
- **A large place's bar can be cut short,** so the smaller ones can still be compared. Two lines cross it, and a line under the chart says so.
- **With two or more states chosen,** the map shows all their counties, and so do the bars, without a bar for each state.
- **When someone chooses a county without its state,** such as from a menu, the bars stay on the states, with its state highlighted.
- Upright bars lie down while a larger place is on top.
- **The table and the CSV have the larger places first,** so leave those rows out when you add up the rest.
- **With two map stacks that have the same places,** bars follow the first one in `views`. They don't follow a Flow Map.

[map-from-states-to-counties-to-cities.ts](../examples/map-from-states-to-counties-to-cities.ts) is a complete one.

### End with bars, for places without shapes

There are no shapes for most cities. If the data has a column with their names, the last layer can be a bar chart:

```js
{ kind: "map", title: "Homes, from states to cities", value: "homes", by: "county",
  layers: [{ places: usStates }, { places: usCounties }, { bars: "city" }] }
```

Choose a state, then a county, and the map's card shows a bar for each city there. Choosing a city filters every chart. With `at`, `bars` can be the same column as `by`, for bars of the locations themselves. A Flow Map can't end with bars.

## Point maps: put a dot at each place, sized by its number

A point map, or bubble map, puts a dot at each latitude and longitude, and a larger number covers more area. With a rate, such as a percent, the dots are one size, and their shade shows the number. Mapmakers call the first kind a proportional symbol map. It needs [two columns for the location](#locations-a-latitude-and-a-longitude):

```js
{ kind: "map", title: "Visits in each city", value: "visits", by: "city", at: { latitude: "lat", longitude: "lon" }, places: usStates }
```

- **Choose it** when the data is about points, such as cities, clinics or stations. For whole states or districts, shade them instead.
- **A number that adds up sets the size.** Four times the number is four times the area, so the dot is twice as wide. The key shows two sizes. No dot is less than 6 pixels wide, so very small numbers and zero all look the same size. Below zero, dots are hollow.
- **The largest number showing has the largest dot,** so after a filter, the same size can stand for a different number, and the key says which. That's why sizes can't have a `scale`.
- **People aren't good at judging the size of circles.** To compare numbers closely, put bars beside the map.
- **A rate sets the shade,** and those dots are all one size. `scale` can set the shades, as on other maps.
- **`shade` adds a second number.** `value` still sets the size, and `shade: "share"` sets the shade, such as visits by size and the share of people who came back by shade. `value` has to add up, and `shade` can be an amount or a rate. `scale` then sets where the shades start and end. A dot with no number for its shade is the color of the card, which is white in light mode. A dashed edge means the first number is below zero.
- **Choosing a dot leaves only that one, and zooms in to the place it's in,** such as its state.

**Good to know**

- **`places` are the shapes behind the dots.** Each dot belongs to the place it's in, so a dot in Alaska goes on Alaska's small map. Shapes are simpler than real coasts, so a dot a little outside one still counts: up to about 110 kilometers from Alaska, and less from a smaller state. That can include a city just over a border. Some small islands aren't in the shapes of the states, such as Nantucket and Vieques, so dots there aren't on that map.
- **A dot outside every place is listed at the bottom,** the same as a name that isn't on a filled map. So is a name with no location, or one on the far side of the globe from the rest.
- **One name is one dot.** Two locations more than about a kilometer apart are refused, such as two cities called Springfield. Write "Springfield, IL" and "Springfield, MO" instead.
- **Names are written beside the dots where they fit,** up to 40 of them, for the largest numbers. The others are in the tooltip and the table.
- **Dots can overlap.** Small ones go on top, and people can see through the ones with no shade. Shaded dots are solid, so one can cover another. The keyboard and the table still reach every dot.
- **A tap or a click on a dot's name counts,** and so does one up to about 12 pixels from the dot's edge. The keys are the same as on other maps, and so is what it can't have, such as a target.
- **Up to 1,000 dots.** With more names, use a larger area, such as cities in place of addresses.
- **A dot can be one person.** A map of homes can say who someone is, even with no name on it. Whoever provides the data decides whether that's all right.
- **Hiding small counts doesn't hide where they are.** A hidden number still has a small gray dot at its exact place, with its name. Leave out any place that shouldn't show.

## Flow maps: show what goes from place to place

A flow map has an arrow for each of the largest flows, such as people moving, goods shipped or trips. It's also called an origin-destination map. Use one when the places matter, and a Sankey when the steps do. Give a map a second column of places, `to`, with where each row ends:

```js
{ kind: "map", title: "Where people moved", value: "people", by: "from", to: "to", places: usStates }
```

- **The 12 largest flows are arrows,** wider for larger numbers. The key says how many there are in all, and the table has every one.
- **Each place is shaded by its net:** what came in, minus what went out. For people moving, that's net migration. Places that gained have one color, and places that lost have the other. What stayed in a place isn't in its net.
- **Point at a place** for its net, what came in, what went out, what stayed, and its three largest flows. Point at an arrow for its own number.
- **Choosing a place keeps everything that starts or ends there,** in every chart. The arrows are then its own largest flows, and the other places are shaded by what they gained from it or lost to it. A flow map with one layer stays whole, because the other end of an arrow can be anywhere.
- **It can be a map stack:** `layers: [{ places: usStates }, { places: usCounties }]`, with counties in `by` and `to`. Choose a state to see the flows between its counties. A line under the map has what came from outside the state, and what left.
- **With locations instead of names,** `at` has the latitude and longitude where each row starts, and `toAt` where it ends. Then a layer can be dots, sized by everything that came in or went out.

```js
{ kind: "map", title: "Bus trips", value: "trips", by: "stop", to: "lastStop", at: { latitude: "lat", longitude: "lon" },
  toAt: { latitude: "lastLat", longitude: "lastLon" }, layers: [{ places: usStates }, { dots: true }] }
```

**Good to know**

- **`value` has to add up,** so it can't be a rate. A flow map can't have `across` or `shade`, because the net is its shade. Up to 50,000 different pairs of places fit on one layer.
- **Two flow maps with the same `by`, `to` and places are one filter.**
- **It has two tables.** The first has each place's net, with what came in, went out and stayed. With more than 50 places, it shows the 25 highest and the 25 lowest, and the CSV has them all. The second has every flow, largest first.
- **Numbers below zero aren't drawn,** and a line says how many there are.

## Tile maps: give every place the same size

On an ordinary map, Texas is easy to see and Rhode Island isn't. A tile map draws every place as a hexagon, a circle or a square of the same size, about where the place is. It's also called a hex map, a hexbin map of states, or a tile grid map.

```js
import { usStates } from "@awrylabs/scrutable/us-states";

// Places on a map. Each tile is about where its place is.
{ kind: "map", title: "Share still alive", value: "share", by: "state", places: usStates, tiles: "hexagons" },

// Names that aren't on a map. Leave out places, and the tiles go in order by name.
{ kind: "map", title: "Visits to each branch", value: "visits", by: "branch", tiles: "circles" }
```

- **Choose it** when small places matter as much as large ones. When real borders or distances matter, leave out `tiles`.
- **`tiles` is `"hexagons"`, `"circles"` or `"squares"`.** More neighbors stay together with hexagons and circles, because each can have six others beside it, and a square has four.
- **With `places`, each tile is about where its place is,** with neighbors together and in the right direction. Scrutable works that out from the shapes, so it works for your own places too. The same places always get the same tiles, whatever the numbers are.
- **A tile has its place's code,** such as NC. A place without a code has its name, which wraps and is cut short when it still doesn't fit. So give your own places a `code`. The whole name is in the tooltip and the table, and a screen reader hears it.
- **Without `places`, the names go in order,** for things that aren't on a map, such as teams. Bars are better for comparing numbers, so use this for a quick look at many names.
- **Everything else is the same as on a map of shapes,** such as `scale`, `across`, choosing a place and the keyboard.

**Good to know**

- **When the data covers most of the map,** a place with no data gets an empty tile, apart from the far ones. Otherwise, only the places in the data have tiles.
- **Far places,** such as Alaska and Hawaii, go together at the lower left. `apart` chooses which ones, the same as on a map of shapes.
- **It can't have** `regions`, or dots in the same layer. In a map stack, dots can be the layer after it. Without `places`, it can't have `apart` either.
- **Up to 300 tiles,** and that counts the empty ones. Every county in one state fits, and the whole country's don't, so put them under the states in a map stack.

## Categorical maps: color each place by its largest category

A categorical map can color each state by the tree planted most there. Each place gets the color and pattern of the category with the largest number, and Esri calls this a predominance map. It's a filled map with `across`, a category column:

```js
{ kind: "map", title: "Tree planted most in each state", value: "planted", by: "state", across: "tree", places: usStates }
```

- **Choose it** to see where each category leads. **It hides by how much:** a category can lead with 30% or with 90%, and the map looks the same. So the tooltip and the table have its share, and the numbers for the others. To compare the numbers themselves, use a heat table with the same `across`.
- **A category has the same color here as in every other chart,** and the look's `colors` can choose it. Each one has a pattern too, so nothing depends on color.
- **Up to 5 categories get a color of their own,** the ones that lead in the most places. The rest share the look of "Others". It takes up to 13 categories, so join the smallest ones in the data if there are more.
- **The key filters.** Choose a category there, and the map shows only the places where it's the largest. Its share is still of everything in that place. With the keyboard, Tab goes from the map to each category in the key.

**Good to know**

- **Two that are exactly even are "Tied",** in dark gray. A hidden place is pale gray. A place with no numbers at all says "No data".
- **When small counts are hidden,** a place says "Hidden" if a hidden category could be the largest. With a rate, or with any number in that column below zero, that's every place with a hidden category.
- **With a rate, the largest is the highest rate,** and not the most people or things. So a category with very few of them can lead. A rate has no share to show.
- It can't have dots in the same layer, though a map stack can have them after it. It can't have a `scale` either, because its colors aren't shades.

## Your own places: GeoJSON or a shapefile

Your own places, such as districts, come from GeoJSON:

```js
import { placesFrom } from "@awrylabs/scrutable/map";

const districts = placesFrom({ data: await (await fetch("districts.json")).json(), name: "DISTRICT", code: "CODE", source: "City of Example, 2026", what: "district" });
```

Then use `places: districts` in the view.

- `name` is the property with each one's name. `code` is one with a short code, such as "D1", for the label on the map. `also: ["..."]` lists any others that your data might use in place of the name.
- **A name wins over another place's code.** A code that two places share finds neither of them, and it's listed at the bottom as not on the map.
- `source` says who made the shapes, for Info, and `what` is what one of them is called.
- `apart` lists the ones that get small maps, or tiles at the lower left, unless a view says otherwise.
- `regions` has the names in each region, such as `regions: { North: ["1", "2"], South: ["3"] }`, for a view with `regions: true`.
- **Up to about 500 places and 100,000 points in all works well.** With more, filters stay fast, but loading, resizing, full size and the 508 checker slow down. More than a million points is refused. Simplify very detailed shapes first, because every point is drawn.
- **Each place needs one entry,** in a list of shapes (a FeatureCollection). Two entries with the same name are refused, so put a place with several parts in one entry, as a MultiPolygon.
- `groups` has the names of places that share one small map, such as `groups: { Islands: ["8", "9"] }` with `apart: ["Islands"]`.
- **It fills areas only,** so points and lines are skipped. It needs longitudes and latitudes, as GeoJSON always has.

**A shapefile works too.** Most governments publish boundaries as one, in a zip. `readShapefile()` turns it into GeoJSON:

```js
import { placesFrom, readShapefile } from "@awrylabs/scrutable/map";

const zip = await (await fetch("wards.zip")).arrayBuffer();
const wards = placesFrom({ data: await readShapefile(zip), name: "WARD", source: "City of Example, 2026", what: "ward" });
```

The zip needs one shapefile, with its .shp and .dbf files, and its shapes have to be polygons in degrees (WGS 84 or NAD 83).

## Maps: one layer, or a stack of them

Every map is made of layers, and each layer is one of these types:

| Map type | A layer has | Shows |
| --- | --- | --- |
| **Filled Map** | `places` | Each place in its own shape, with a shade for its number, or with `across`, the color of its largest category |
| **Tile Map:** a Hex Map, a Circle Map or a Square Map | `places` and `tiles` | Each place as a hexagon, a circle or a square of the same size |
| **Point Map** | `dots: true` | A dot at each location, sized or shaded by its number |
| **Bars,** at the end of a stack | `bars: "city"` | A bar for each name in that column |

Any of them can also be a **Flow Map**, with arrows for what goes from place to place.

**A map with one layer needs no list.** Its settings go right on the view, as in the examples under each type below. For a Point Map, that's `at` and `places`, and not `dots: true`. To add up locations without showing them, write `layers: [{ places: usStates }]` with `at`. **A map with more is a map stack.**
