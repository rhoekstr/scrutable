# How Scrutable's code works

This is for people who work on Scrutable itself. To use it, start with [the README](../README.md). To send a change, see [CONTRIBUTING.md](../CONTRIBUTING.md).

## The path from table to charts

1. **`table(spec, data)`** checks the table and turns names into numbers. A problem stops it with a message that says how to fix it.
2. **Scrutable reads the views** and keeps only the columns they use. It sorts the rows by date and adds up the ones that match on everything that's left.
3. **Each view asks a question,** such as "employees, by department, for each date". A worker, which is a script that runs in the background, does the counting so the page doesn't freeze. Without one, the page counts.
4. **The charts are drawn** as real HTML and SVG.
5. **The 508 checker** measures the finished page, and fixes contrast and small controls.

A filter goes back to step 3. A mistake in the settings stops with a `SpecError`, and leaves the page as it was. Its message says what to write, with the closest name when one looks misspelled, such as `Did you mean "region"?`. So an app can send the message back to whoever wrote the settings, a person or an AI model.

## The code

| Folder | Job | Never touches |
| --- | --- | --- |
| `src/data` | The table, filters, math and formats | The page |
| `src/look` | Colors, contrast and styles. The colors are in `theme.ts` and `palettes.ts` | The data |
| `src/check` | The 508 checker | The data |
| `src/parts` | What each import adds: a chart, its styles and the checks only it needs. A chart that isn't here is always loaded | The other charts |
| `src/places` | The shapes of US states, counties, metro areas and congressional districts, each for a file of its own. `proof/make-places.mjs` makes them from the Census Bureau's files, and `proof/make-settings.ts` makes the playground's county settings from them | The page |
| `src/draw` | Charts, controls, Info and Menu, exports and announcements | The math |
| `src/builder` | The dashboard builder, and the file reader in `read.ts`. What each chart asks for, and what data it needs, is in `charts.ts` | The math |
| `proof` | Pages that show it working | |
| `examples` | Complete dashboards to copy, which go in the npm package. A test draws each one | |
| `npm` | What goes in the npm package, and its README | |
| `playground` | A page for the public to try it on, with made-up data. Each part shows one idea, with a few steps to try, and its data is in `playground/samples`. `npm run build` puts it in `dist/playground`. Each push to `main` runs the tests, then publishes that folder at https://scrutable.awrylabs.com | The inside of Scrutable, apart from shapes, `phasesFrom()` and one helper that finds where a place is. It uses the built file. The builder's page, in `playground/builder`, is built from `src` |

To add a kind of chart:

1. Give it a type in `ViewSpec` in `src/draw/view.ts`, and say what it can do in `KINDS` in `src/draw/kinds.ts`.
2. Draw it in a file of its own in `src/draw`. Ask how wide it is with `widthOf()`, so the page is laid out once for all the charts. When a list beside the picture changes how wide it is, write the list in `names()`.
3. Add it in `src/parts/<kind>.ts` with `addPart()`, along with its styles, its checks and its small version. `Part` in `src/draw/parts.ts` says what each piece is for.
4. List it in `src/parts/all.ts` and `npm/parts.ts`, in the table of imports in [options.md](options.md#add-the-charts-you-need) and in `npm/README.md`, and with an example in `tests/page/parts.test.ts`. Put it in a file in `examples` too, and in the tables of charts in both READMEs. The tests say if one is missing from the imports, the sizes or the examples.
5. Add it to the builder, in `FIELDS` and `CHARTS` in `src/builder/charts.ts`, or to `KINDS_LEFT` if the builder can't make it yet. A new setting for any chart goes in `FIELDS`, or in `LEFT_TO_CODE` with the reason. A test says if one is missing.

The page, speed and notebook commands need a browser. Get it once with `npx playwright install chromium`. To test in the others too, add `firefox webkit`.

| Command | What it does |
| --- | --- |
| `npm run build` | Makes the files in `dist` |
| `npm run package` | Makes the npm package in `dist/npm`. `npm/package.mjs` says what goes in, and stops if there's anything else |
| `npm run proof` | Builds, then serves a sample dashboard at http://127.0.0.1:8010, the playground at `/playground/`, the builder at `/playground/builder/`, and the speed page at `/speed`. Open the address yourself |
| `npm test` | Tests the data and colors, and compares 12 questions with DuckDB after each of 100 random filters |
| `npm run test:page` | Tests real pages in Chromium, by keyboard and with axe. `BROWSER=firefox npm run test:page` or `BROWSER=webkit` runs them there. GitHub runs them in Chromium only |
| `npm run share-picture` | Makes `playground/share.png` again, for links to the playground. Run it when the look changes |
| `npm run speed` | Times filters on up to 5 million rows |
| `npm run measure` | Measures the sizes, times and memory on the playground's "Add it to a page" part, and puts them in `playground/measured.json`. The tests say when the sizes are out of date |
| `npm run notebook` | Runs it in JupyterLab. Needs `jupyterlab`, `anywidget` and `pandas`. Set `JUPYTER` if the `jupyter` command is somewhere else |
| `npm run types` | Checks types |
