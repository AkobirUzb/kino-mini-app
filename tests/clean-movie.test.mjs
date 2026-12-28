import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../worker.js", import.meta.url), "utf8");
const start = source.indexOf("function isPositiveSafeInteger(value) {");
const end = source.indexOf("\n\nasync function hmac", start);
assert.ok(start >= 0 && end > start, "validation function boundaries must exist");
const context = {};
vm.runInNewContext(
  source.slice(start, end) +
    "\nglobalThis.cleanMovie = cleanMovie; globalThis.isPositiveSafeInteger = isPositiveSafeInteger;",
  context
);
const cleanMovie = context.cleanMovie;
const isPositiveSafeInteger = context.isPositiveSafeInteger;

assert.equal(isPositiveSafeInteger(1), true);
assert.equal(isPositiveSafeInteger(9007199254740991), true);
assert.equal(isPositiveSafeInteger(0), false);
assert.equal(isPositiveSafeInteger(-1), false);
assert.equal(isPositiveSafeInteger("1"), false);
assert.equal(isPositiveSafeInteger(true), false);
assert.equal(isPositiveSafeInteger(1.5), false);
assert.equal(isPositiveSafeInteger(Number.MAX_SAFE_INTEGER + 1), false);

const valid = {
  title: "Example Movie",
  command: "/example_movie",
  category: "Other",
  release_year: 2026,
  description: "Test",
  poster_url: "https://example.com/poster.jpg",
  polygon_points: [[0,0],[100,0],[100,100],[0,100]],
  crop_settings: { zoom: 1.5, x: -20, y: 20 },
  is_active: 1
};
const expectOk = (name, body) => {
  assert.doesNotThrow(() => cleanMovie(body), name);
};
const expectBad = (name, body) => {
  assert.throws(() => cleanMovie(body), name);
};

expectOk("valid payload", valid);
expectOk("defaults for optional fields", { title: "A", command: "/a" });
expectOk("minimum year", { ...valid, release_year: 1888 });
expectOk("maximum year", { ...valid, release_year: 2200 });
expectOk("crop boundary values", { ...valid, crop_settings: { zoom: 3, x: -100, y: 100 } });
expectOk("inactive boolean", { ...valid, is_active: false });

expectBad("null payload", null);
expectBad("array payload", []);
expectBad("string title", { ...valid, title: 42 });
expectBad("empty title", { ...valid, title: "  " });
expectBad("title too long", { ...valid, title: "x".repeat(201) });
expectBad("command missing slash", { ...valid, command: "bad" });
expectBad("command with punctuation", { ...valid, command: "/bad-name" });
expectBad("command too long", { ...valid, command: "/" + "a".repeat(64) });
expectBad("year too early", { ...valid, release_year: 1887 });
expectBad("array year", { ...valid, release_year: [2026] });
expectBad("year too late", { ...valid, release_year: 2201 });
expectBad("fractional year", { ...valid, release_year: 2026.5 });
expectBad("sort order outside bound", { ...valid, sort_order: 1000001 });
expectBad("array sort order", { ...valid, sort_order: [1] });
expectBad("polygon too few points", { ...valid, polygon_points: [[0,0],[100,0]] });
expectBad("polygon string coordinate", { ...valid, polygon_points: [[0,0],["100",0],[100,100]] });
expectBad("polygon non-finite coordinate", { ...valid, polygon_points: [[0,0],[NaN,0],[100,100]] });
expectBad("polygon out of range", { ...valid, polygon_points: [[0,0],[101,0],[100,100]] });
expectBad("crop array", { ...valid, crop_settings: [] });
expectBad("crop zoom as string", { ...valid, crop_settings: { zoom: "2", x: 0, y: 0 } });
expectBad("crop x as null", { ...valid, crop_settings: { zoom: 2, x: null, y: 0 } });
expectBad("crop y out of range", { ...valid, crop_settings: { zoom: 2, x: 0, y: 101 } });
expectBad("active flag invalid", { ...valid, is_active: "yes" });

console.log("validation tests: 37 passed, 0 failed");
