import { test } from "node:test";
import assert from "node:assert/strict";
import { contrast, nudge, readHex } from "../src/look/color.ts";
import { HIGH, makeTheme, SHAPE, TEXT } from "../src/look/theme.ts";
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
  for (const mode of ["light", "dark"] as const) for (const contrast of ["auto", "high"] as const) {
    const { colors } = makeTheme({ contrast }, mode), isHigh = contrast === "high";
    const surfaces = ["ground", "background", "track"], chosen = [...surfaces, "wash"]; // The wash is behind anything chosen.
    for (const [name, color] of Object.entries(colors)) if (![...chosen, "line", "tint"].includes(name)) {
      const isText = name.startsWith("on-") || ["ink", "soft", "accent"].includes(name);
      const under = name.startsWith("on-") ? [name.slice(3)] : /^(ink|accent|series.*)$/.test(name) ? chosen : surfaces; // Some text is drawn on top of a color.
      for (const surface of under) assert.ok(ratio(color, colors[surface]!) >= (isHigh ? HIGH : isText ? TEXT : SHAPE), `${mode} ${contrast} ${name} on ${surface}`);
    }
    // Only these two are drawn on the darker shading, and a pale accent mustn't disappear there either.
    for (const accent of [undefined, "#ffe680", "#808080"]) {
      const { colors } = makeTheme({ contrast, accent }, mode);
      for (const name of ["ink", "series-1"]) assert.ok(ratio(colors[name]!, colors.tint!) >= (isHigh ? HIGH : SHAPE), `${mode} ${contrast} ${name} on tint with ${accent}`);
    }
  }
  const { fixes, colors } = makeTheme({ accent: "#ffe680" }, "light");
  assert.equal(fixes.length, 1);
  assert.ok(fixes[0]!.detail.includes(`became ${colors["series-1"]}`));
  assert.equal(makeTheme({}, "light").fixes.length, 0);
});
