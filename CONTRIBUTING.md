# Contributing to Scrutable

Scrutable draws accessible charts that filter each other, from one plain table. It has the [MIT license](LICENSE). Please open an issue before you write a lot of code.

## What fits

- **Everyone gets the same information.** Every chart works from the keyboard, has a summary in words, and has a real data table. Color is never the only difference between two things.
- **The numbers are honest.** Missing is never zero. Anything that can't be added up is left out, and the chart says why.
- **It runs anywhere.** It has no runtime dependencies, collects nothing, and works offline and under a strict content security policy.
- **It's plain.** Settings and messages use everyday words. An error says how to fix the problem.

## What doesn't fit

- A chart that can't be read without a mouse or without seeing it.
- Anything that sends data somewhere, or loads code, fonts or styles from another site.
- Forecasting. Scrutable shows projections that come with the data, and doesn't make its own.
- Claims that a page is "508 compliant". No automatic check can know that.

## Versions

Every change that people can notice gets a new version and an entry in [CHANGELOG.md](CHANGELOG.md):

- **A fix** raises the last number, such as 1.0.0 to 1.0.1.
- **Something new** raises the middle one, such as 1.0.0 to 1.1.0.
- **A change that breaks code already using Scrutable** raises the first one, such as 1.4.2 to 2.0.0.

The number is in `package.json`, `package-lock.json`, the README and the playground. Keep the words "This is version 1.0.0." on the playground, with the new number, because awrylabs.com reads them.

## Build and test

You need Node 22.18 or later.

```bash
npm install
```

```bash
npx playwright install chromium
```

```bash
npm run types
```

```bash
npm test
```

```bash
npm run test:page
```

That uses Chromium. To test in Firefox and WebKit too, run `npx playwright install firefox webkit` once, then `BROWSER=firefox npm run test:page` and `BROWSER=webkit npm run test:page`.

`npm run proof` serves a sample dashboard and the playground on your own computer. [How it works](docs/HOW_IT_WORKS.md) explains the code, and lists every command and setting.

## If you use a coding agent

Point it at this page and at [the part about the code](docs/HOW_IT_WORKS.md#the-code) first. Read and test what it wrote yourself before you open a pull request, and say in the pull request that you used one.

## The accessibility checks

The page tests run two checkers: Scrutable's own, and [axe](https://github.com/dequelabs/axe-core). Both have to find nothing wrong in light mode, dark mode and forced colors, and at 320 pixels wide. For a new chart or control, also try these yourself:

1. Do everything with only the keyboard. You should always see where focus is.
2. Read the summary without looking at the chart. It should make sense alone.
3. Turn on high contrast and patterns, one at a time.
4. Make the text twice the size.

If you test with a screen reader, say which one, and which browser.

## A good pull request

- Does one thing, and says why it's needed.
- Has a test that fails without the change.
- Checks numbers against something other than Scrutable, such as sums done by hand or in DuckDB.
- Updates [How it works](docs/HOW_IT_WORKS.md) when a setting or behavior changes, and the [examples](examples/README.md) when there's a better way to do something.
- Includes a picture for anything people will see, in light and dark.
- Says what you didn't test.
- Has no private data, passwords or real people's records, including in test data.

## Publish to npm

Only the maintainer does this. The package is `@awrylabs/scrutable`. The `package.json` at the top is marked private, so it can't be published by accident.

First run all of the tests, and sign in with `npm login`. The first time, also change "Get it" in the README, which says Scrutable isn't on npm. Then make the package, and look through `dist/npm`, because everything in it becomes public.

```bash
npm run package
```

```bash
npm publish ./dist/npm
```

A version can't be published twice, and after 72 hours it usually can't be taken back.
