import { test } from "node:test";
import assert from "node:assert/strict";
import { contrast, mix, nudge, readHex } from "../src/look/color.ts";
import { PALETTES, type PaletteName } from "../src/look/palettes.ts";
import { SHADES, HIGH, makeTheme, SHAPE, TEXT } from "../src/look/theme.ts";
import { random } from "./made-up.ts";

const ratio = (a: string, b: string) => contrast(readHex(a), readHex(b));

test("contrast matches known values", () => {
  assert.equal(ratio("#000000", "#ffffff"), 21);
  assert.ok(Math.abs(ratio("#767676", "#ffffff") - 4.542) < 0.001);
});

test("any color can be nudged until it passes, on any background", () => {
  const next = random(5), color = () => "#" + Array.from({ length: 6 }, () => Math.floor(next() * 16).toString(16)).join("");
  for (let i = 0; i < 2000; i++) for (const least of [SHAPE, TEXT]) {
    const from = color(), background = color(), to = nudge(from, background, least);
    assert.ok(ratio(to, background) >= least, `${from} on ${background} became ${to}, which is ${ratio(to, background)}`);
    if (ratio(from, background) >= least) assert.equal(to, from);
  }
});

test("nudging keeps the hue", () => {
  const [r, g, b] = readHex(nudge("#ffd700", "#ffffff", SHAPE));
  assert.ok(r > g && g > b && b < 60, "a yellow stays a yellow");
});

test("every color passes in light, dark and high contrast, and a pale accent is reported as fixed", () => {
  const palettes: (PaletteName | string[])[] = [...Object.keys(PALETTES) as PaletteName[], ["#ffe680", "#ffffff", "#000000", "#808080", "#00ff41"]];
  for (const palette of palettes) for (const mode of ["light", "dark"] as const) for (const contrast of ["auto", "high"] as const) {
    const { colors } = makeTheme({ contrast, palette }, mode), isHigh = contrast === "high";
    const surfaces = ["ground", "background", "track"], chosen = [...surfaces, "wash"]; // The wash is behind anything chosen.
    // A pale color is always drawn with its rim, which is checked here like any other.
    for (const [name, color] of Object.entries(colors)) if (![...chosen, "line", "tint"].includes(name) && !/^(mid|pale|shade)-/.test(name)) {
      const isText = name.startsWith("on-") || ["ink", "soft", "accent"].includes(name);
      const under = name.startsWith("on-") ? [name.slice(3)] : /^(ink|accent|series.*)$/.test(name) ? chosen : surfaces; // Some text is drawn on top of a color.
      for (const surface of under) assert.ok(ratio(color, colors[surface]!) >= (isHigh ? HIGH : isText ? TEXT : SHAPE), `${mode} ${contrast} ${name} on ${surface}`);
    }
    // A heat table's numbers are on its shades, and each shade is stronger than the one before.
    for (const side of [1, 2]) {
      const steps = Array.from({ length: SHADES }, (_, i) => ratio(colors[`shade-${side}-${i + 1}`]!, colors.background!));
      assert.deepEqual(steps, steps.toSorted((a, b) => a - b), `${mode} ${contrast}`);
      for (let i = 1; i <= SHADES; i++) assert.ok(ratio(colors.ink!, colors[`shade-${side}-${i}`]!) >= (isHigh ? HIGH : TEXT), `${mode} ${contrast} ink on shade ${i}`);
    }
    // A name between two columns of a Sankey chart is on a light tint of its color.
    for (const name of [...Object.keys(colors).filter(c => c.startsWith("series")), "others"]) for (const text of ["ink", "soft"]) assert.ok(ratio(colors[text]!, mix(colors[name]!, colors.background!, 0.12)) >= (isHigh ? HIGH : TEXT), `${mode} ${contrast} ${text} on a tint of ${name}`);
    // Only these two are drawn on the darker shading, and a pale accent mustn't disappear there either.
    for (const accent of [undefined, "#ffe680", "#808080"]) {
      const { colors } = makeTheme({ contrast, palette, accent }, mode);
      for (const name of ["ink", "series-1"]) assert.ok(ratio(colors[name]!, colors.tint!) >= (isHigh ? HIGH : SHAPE), `${mode} ${contrast} ${name} on tint with ${accent}`);
    }
  }
  const { fixes, colors } = makeTheme({ accent: "#ffe680" }, "light");
  assert.equal(fixes.length, 1);
  assert.ok(fixes[0]!.detail.includes(`became ${colors["series-1"]}`));
  assert.equal(makeTheme({}, "light").fixes.length, 0);
});

test("an app can send its own palette, and hears what had to change", () => {
  const { colors, fixes } = makeTheme({ palette: ["#0F6E56", "#ffe680"] }, "light");
  assert.equal(colors["series-1"], "#0f6e56");
  assert.equal(colors["series-3"], PALETTES.violet.light[2], "Scrutable's own colors fill in the rest");
  assert.deepEqual(fixes.map(f => [f.rule, f.detail]), [["Palette colors", `#ffe680 became ${colors["series-2"]}, to reach a contrast of 3 to 1 against the background`]]);
  assert.equal(makeTheme({ palette: "navy", accent: "#0f6e56" }, "light").colors["series-1"], "#0f6e56", "an accent wins over the palette's first color");
  assert.throws(() => makeTheme({ palette: "beige" as "navy" }, "light"), /"beige" isn't a palette\. Use violet, .+, or a list/);
  for (const bad of [[], ["#000000", "#000000", "#000000", "#000000", "#000000", "#000000"]]) assert.throws(() => makeTheme({ palette: bad }, "light"), /a list of 1 to 5 colors/);
  assert.throws(() => makeTheme({ palette: ["red"] }, "light"), /isn't a color/);
});
