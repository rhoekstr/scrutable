// The ends of a gauge and a level: round, written in full, and past every number on them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { format } from "../src/data/format.ts";
import { reachOf } from "../src/draw/gauge.ts";
import { pastOf } from "../src/draw/level.ts";
import { random } from "./made-up.ts";

test("every number fits, and the ends are written exactly as they are", () => {
  const next = random(3);
  for (const code of [",.0f", ",.1f", ".0%", ".1%", "$,.1f millions", "$,.0f thousands"]) {
    const write = format(code);
    for (let i = 0; i < 500; i++) {
      const size = 10 ** (next() * 12 - 4), numbers = Array.from({ length: 1 + Math.floor(next() * 3) }, () => (next() - 0.3) * size), [low, high] = [numbers[0]!, numbers[0]! + (i % 2) * next() * size];
      const { first, last } = reachOf(numbers, {}, write), past = pastOf(numbers, [low, high], undefined, write);
      for (const [from, to, ends] of [[first, last, [first, last]], [low - past, high + past, [past]]] as const) {
        const where = `${code}: ${numbers} from ${from} to ${to}`;
        assert.ok(from <= Math.min(...numbers) && to >= Math.max(...numbers) && from < to, where);
        for (const end of ends) assert.ok(Math.abs(end / write.step - Math.round(end / write.step)) < 1e-4, where);
      }
    }
  }
});
test("nothing but zeros still makes a gauge and a level", () => {
  const write = format(",.0f");
  assert.deepEqual(reachOf([0], {}, write), { first: 0, last: 1 });
  assert.equal(pastOf([0], [0, 0], undefined, write), 1);
});
