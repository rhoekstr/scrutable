import assert from "node:assert/strict";
import { test } from "node:test";
import { COUNTY_SETTINGS } from "../playground/samples/settings.ts";
import { usCounties } from "../src/places/us-counties.ts";

test("every county on the playground has its real setting", () => {
  assert.equal(COUNTY_SETTINGS.length, usCounties.places.length, "run node proof/make-settings.ts again");
  const of = (name: string) => ["metro", "small city", "rural"][Number(COUNTY_SETTINGS[usCounties.places.findIndex(p => p.name === name)])];
  for (const [setting, ...names] of [
    ["metro", "Franklin County, Ohio", "Cuyahoga County, Ohio", "Hamilton County, Ohio", "Cook County, Illinois", "Los Angeles County, California", "District of Columbia, District of Columbia", "Buncombe County, North Carolina", "Honolulu County, Hawaii", "Anchorage Municipality, Alaska"],
    ["small city", "Athens County, Ohio", "Reeves County, Texas"],
    ["rural", "Meigs County, Ohio", "Swain County, North Carolina", "Loup County, Nebraska"],
  ]) for (const name of names) assert.equal(of(name), setting, name);
});
