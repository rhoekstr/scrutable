import { test } from "node:test";
import assert from "node:assert/strict";
import { contrast, nudge, readHex } from "../src/look/color.ts";
import { makeTheme, SHAPE, TEXT } from "../src/look/theme.ts";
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

test("every color in both themes passes, and a pale accent is reported as fixed", () => {
  for (const mode of ["light", "dark"] as const) {
    const { colors } = makeTheme({}, mode);
    for (const [name, color] of Object.entries(colors)) if (!["background", "line"].includes(name)) {
      const under = name.startsWith("on-") ? name.slice(3) : "background"; // Some text is drawn on top of a color.
      assert.ok(ratio(color, colors[under]!) >= (under !== "background" || ["ink", "soft"].includes(name) ? TEXT : SHAPE), `${mode} ${name}`);
    }
  }
  const { fixes, colors } = makeTheme({ accent: "#ffe680" }, "light");
  assert.equal(fixes.length, 1);
  assert.ok(fixes[0]!.detail.includes(`became ${colors["series-1"]}`));
  assert.equal(makeTheme({}, "light").fixes.length, 0);
});
