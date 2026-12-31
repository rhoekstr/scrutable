// The playground's made-up samples.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SAMPLES } from "../playground/samples.ts";
import { usCounties } from "../src/places/us-counties.ts";

test("a sample's data is the same every time", () => {
  for (const { name, data } of SAMPLES) assert.deepEqual(data(usCounties), data(usCounties), name);
});
