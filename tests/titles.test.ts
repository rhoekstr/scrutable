// Titles that follow the filters.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkTitle, fillTitle, tagsFor } from "../src/draw/titles.ts";

const tags = tagsFor([["state", "State"], ["person", "Person"], ["kind", "Category"], ["\0area0 county", "County"], ["\0area1 state", "State"]]), DATES = "Jan 2026 to Dec 2026";
const fill = (title: string, chosen: Record<string, string[]> = {}) => fillTitle(title, tags, new Map(Object.entries(chosen).map(([column, names]) => [column, new Set(names)])), DATES);

test("a tag says all of them, how many are chosen, or the one that is", () => {
  assert.equal(fill("{state} population"), "All states population");
  assert.equal(fill("{state} population", { state: ["Ohio", "Texas", "Maine"] }), "Selected states (3) population");
  assert.equal(fill("{state} population", { state: ["New Hampshire"] }), "New Hampshire population");
  assert.equal(fill("Population of {state}, {dates}"), `Population of all states, ${DATES}`, "after the first word, it isn't a new sentence");
  assert.equal(fill("Population: {state}"), "Population: All states"); assert.equal(fill("Population: {state}", { state: ["Ohio", "Texas"] }), "Population: Selected states (2)");
  assert.equal(fill("Population of {state}", { state: ["Ohio", "Texas"] }), "Population of selected states (2)");
  assert.equal(fill("{kind}"), "All categories"); assert.equal(fill("{person:people}"), "All people"); assert.equal(fill("{person:people}", { person: ["$& Co"] }), "$& Co");
});

test("a layer of a map has the name of its places, and a title follows every filter with that name", () => {
  assert.equal(fill("{county}", { "\0area0 county": ["Wake"] }), "Wake");
  assert.equal(fill("{state}", { "\0area1 state": ["Ohio"] }), "Ohio"); assert.equal(fill("{state}", { state: ["Ohio"], "\0area1 state": ["Ohio"] }), "Ohio"); assert.equal(fill("{state}", { state: ["Maine"], "\0area1 state": ["Ohio"] }), "Selected states (2)");
});

test("a title that couldn't be filled in is refused, and says what to use", () => {
  assert.throws(() => checkTitle("{region} sales", tags), /The title "\{region\} sales" has \{region\}, which isn't something people can filter by here\. Use \{state\}, \{person\}, \{kind\}, \{county\} or \{dates\}\./);
  for (const title of ["{state", "state}", "{}", "{{state}}"]) assert.throws(() => checkTitle(title, tags), /brace without its pair|isn't something/, title);
  assert.throws(() => checkTitle("{state: }", tags), /no word after \{state:/); assert.throws(() => checkTitle("{dates:days}", tags), /words after \{dates\}/);
  for (const title of ["Plain", "{state} and {dates}", "{person:people}"]) assert.doesNotThrow(() => checkTitle(title, tags), title);
});
