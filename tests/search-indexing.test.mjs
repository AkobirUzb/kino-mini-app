import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../app.js", import.meta.url), "utf8");
const aliasesStart = source.indexOf("const SEARCH_ALIASES = {");
const colorsStart = source.indexOf("const colors =", aliasesStart);
const functionsStart = source.indexOf("function normalizeSearch(value){");
const hintStart = source.indexOf("function updateSearchHint(", functionsStart);
assert.ok(aliasesStart >= 0 && colorsStart > aliasesStart, "search alias dictionary exists");
assert.ok(functionsStart >= 0 && hintStart > functionsStart, "search functions exist");

const searchSource =
  source.slice(aliasesStart, colorsStart) +
  source.slice(functionsStart, hintStart) +
  "\nglobalThis.__search = { normalizeSearch, movieSearchTerms, rankSearchResults };";
const context = vm.createContext({});
vm.runInContext(searchSource, context);
const { normalizeSearch, movieSearchTerms, rankSearchResults } = context.__search;

const newMovie = {
  id: 999999,
  title: "Yangi sarguzasht (New Adventure)",
  original_title: "New Adventure",
  title_en: "New Adventure",
  command: "/new_adventure",
  search_aliases: ["Brand New Alias", "Yangi sarguzasht"]
};
const terms = movieSearchTerms(newMovie);
assert.ok(terms.includes("new adventure"), "original/localized title is indexed");
assert.ok(terms.includes("brand new alias"), "admin-provided alias is indexed");
assert.ok(terms.includes("newadventure"), "compact spelling is indexed");
assert.equal(rankSearchResults([newMovie], normalizeSearch("brand new alias")).length, 1,
  "new movie is searchable by a newly supplied alias");
assert.equal(rankSearchResults([newMovie], normalizeSearch("new adventrue")).length, 1,
  "new movie is searchable with a common spelling transposition");

const anotherMovie = {
  title: "Spider-Man: Homecoming",
  original_title: "Spider-Man: Homecoming",
  command: "/spiderman_homecoming"
};
assert.ok(movieSearchTerms(anotherMovie).length > 0,
  "every movie receives generated search terms without a fixed catalogue list");

console.log("Search indexing tests passed: dynamic metadata, aliases, compact forms and typo tolerance.");
