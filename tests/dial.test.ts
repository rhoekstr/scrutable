// The ends of a gauge and a level: round, written in full, and past every number on them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { format } from "../src/data/format.ts";
import { endsOf } from "../src/draw/gauge.ts";
import { pastOf } from "../src/draw/level.ts";
import { random } from "./made-up.ts";

test("every number fits, and the ends are written exactly as they are", () => {
  const next = random(3);
  for (const code of [",.0f", ",.1f", ".0%", ".1%", "$,.1f millions", "$,.0f thousands"]) {
    const write = format(code);
    for (let i = 0; i < 500; i++) {
      const size = 10 ** (next() * 12 - 4), numbers = Array.from({ length: 1 + Math.floor(next() * 3) }, () => (next() - 0.3) * size), [low, high] = [numbers[0]!, numbers[0]! + (i % 2) * next() * size];
      const { first, last } = endsOf(numbers, {}, write), past = pastOf(numbers, [low, high], undefined, write);
      for (const [from, to, ends] of [[first, last, [first, last]], [low - past, high + past, [past]]] as const) {
        const where = `${code}: ${numbers} from ${from} to ${to}`;
        assert.ok(from <= Math.min(...numbers) && to >= Math.max(...numbers) && from < to, where);
        for (const end of ends) assert.ok(Math.abs(end / write.step - Math.round(end / write.step)) < 1e-4, where);
      }
    }
  }
});
test("noise from adding up decimals doesn't stretch an end an app chose", () => {
  const percent = format(".1%"), plain = format(",.1f");
  assert.equal(pastOf([0.85], [0.9, 0.9], 0.05, percent), 0.05);
  assert.deepEqual(endsOf([0.1 + 0.2], { to: 0.3 }, plain), { first: 0, last: 0.3 });
  assert.deepEqual(endsOf([-385], { from: -5000, to: -400 }, format(",.0f")), { first: -5000, last: 0 });
  assert.ok(100 + pastOf([100], [100, 100], 1e-20, plain) > 100);
});
test("nothing but zeros still makes a gauge and a level", () => {
  const write = format(",.0f");
  assert.deepEqual(endsOf([0], {}, write), { first: 0, last: 1 });
  assert.equal(pastOf([0], [0, 0], undefined, write), 1);
});
