import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { webcrypto } from "node:crypto";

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

// Telegram Mini App initData signature and freshness tests.
const authSource = source.slice(
  source.indexOf("async function hmac("),
  source.indexOf("\n\nasync function ensureUser", source.indexOf("async function hmac("))
);
assert.ok(authSource.length > 0, "Telegram auth function boundaries must exist");
const authContext = { crypto: webcrypto, TextEncoder, URLSearchParams, Date };
vm.runInNewContext(
  authSource + "\nglobalThis.telegramUser = telegramUser; globalThis.hmac = hmac;",
  authContext
);
const botToken = "unit-test-only-token";
const toHex = bytes => [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
async function makeInitData(userRaw, authDate) {
  const params = new URLSearchParams({ auth_date: String(authDate), user: userRaw });
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`).join("\n");
  const secret = await authContext.hmac(new TextEncoder().encode("WebAppData"), botToken);
  const hash = toHex(await authContext.hmac(secret, check));
  params.set("hash", hash);
  return params.toString();
}
async function expectTelegramBad(name, userRaw, authDate) {
  const initData = await makeInitData(userRaw, authDate);
  await assert.rejects(
    authContext.telegramUser(
      { headers: new Headers({ "X-Telegram-Init-Data": initData }) },
      { BOT_TOKEN: botToken }
    ),
    undefined,
    name
  );
}
const now = Math.floor(Date.now() / 1000);
const validUser = JSON.stringify({ id: 123456789, first_name: "Test", username: "kino_test" });
const validInitData = await makeInitData(validUser, now);
const parsedUser = await authContext.telegramUser(
  { headers: new Headers({ "X-Telegram-Init-Data": validInitData }) },
  { BOT_TOKEN: botToken }
);
assert.equal(parsedUser.id, 123456789, "valid signed Telegram initData is accepted");
await expectTelegramBad("stale Telegram auth_date rejected", validUser, now - 86401);
await expectTelegramBad("future Telegram auth_date rejected", validUser, now + 120);
await expectTelegramBad("malformed signed user JSON rejected", "{bad-json", now);
await expectTelegramBad("array Telegram user rejected", "[]", now);
await expectTelegramBad("invalid Telegram user ID rejected", JSON.stringify({ id: "abc" }), now);
await expectTelegramBad("overlong Telegram username rejected", JSON.stringify({ id: 123, username: "x".repeat(65) }), now);
const tampered = new URLSearchParams(validInitData);
tampered.set("hash", "0".repeat(64));
await assert.rejects(
  authContext.telegramUser(
    { headers: new Headers({ "X-Telegram-Init-Data": tampered.toString() }) },
    { BOT_TOKEN: botToken }
  ),
  undefined,
  "tampered Telegram initData signature rejected"
);
console.log("Telegram initData tests: 8 passed, 0 failed");



// Bot Worker Telegram initData validation tests.
const botSource = fs.readFileSync(
  new URL("../cloudflare/qasoskorlar-bot-api.js", import.meta.url), "utf8"
);
const botStart = botSource.indexOf("function hex(bytes) {");
const botEnd = botSource.indexOf("\nexport default", botStart);
assert.ok(botStart >= 0 && botEnd > botStart, "bot Telegram auth function boundaries must exist");
const botContext = { crypto: webcrypto, TextEncoder, URLSearchParams, Date };
vm.runInNewContext(
  botSource.slice(botStart, botEnd) +
    "\nglobalThis.verifyTelegramInitData = verifyTelegramInitData;",
  botContext
);
const botWorkerToken = "bot-worker-unit-test-token";
async function makeBotInitData(userRaw, authDate) {
  const params = new URLSearchParams({ auth_date: String(authDate), user: userRaw });
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => key + "=" + value).join("\\n");
  const webAppKey = await webcrypto.subtle.importKey(
    "raw", new TextEncoder().encode("WebAppData"),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const secret = await webcrypto.subtle.sign("HMAC", webAppKey, new TextEncoder().encode(botWorkerToken));
  const signingKey = await webcrypto.subtle.importKey(
    "raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const hash = [...new Uint8Array(await webcrypto.subtle.sign(
    "HMAC", signingKey, new TextEncoder().encode(check)
  ))].map(b => b.toString(16).padStart(2, "0")).join("");
  params.set("hash", hash);
  return params.toString();
}
const botNow = Math.floor(Date.now() / 1000);
const botValidUser = JSON.stringify({ id: 987654321, first_name: "Test", username: "kino_test" });
const botValid = await makeBotInitData(botValidUser, botNow);
assert.equal(
  (await botContext.verifyTelegramInitData(botValid, botWorkerToken))?.id,
  987654321,
  "bot Worker accepts valid signed Telegram initData"
);
assert.equal(
  await botContext.verifyTelegramInitData(await makeBotInitData(botValidUser, botNow - 86401), botWorkerToken),
  null,
  "bot Worker rejects stale auth_date"
);
assert.equal(
  await botContext.verifyTelegramInitData(await makeBotInitData(botValidUser, botNow + 120), botWorkerToken),
  null,
  "bot Worker rejects future auth_date"
);
assert.equal(
  await botContext.verifyTelegramInitData(await makeBotInitData(botValidUser, botNow + 0.5), botWorkerToken),
  null,
  "bot Worker rejects fractional auth_date"
);
assert.equal(
  await botContext.verifyTelegramInitData(await makeBotInitData(JSON.stringify({ id: "123456789" }), botNow), botWorkerToken)
    .then(user => user?.id),
  "123456789",
  "bot Worker accepts valid numeric-string Telegram ID"
);
assert.equal(
  await botContext.verifyTelegramInitData(await makeBotInitData(JSON.stringify({ id: 9007199254740992 }), botNow), botWorkerToken),
  null,
  "bot Worker rejects unsafe Telegram ID"
);
assert.equal(
  await botContext.verifyTelegramInitData(await makeBotInitData("[]", botNow), botWorkerToken),
  null,
  "bot Worker rejects array user payload"
);
assert.equal(
  await botContext.verifyTelegramInitData(await makeBotInitData(JSON.stringify({ id: 123, first_name: "x".repeat(257) }), botNow), botWorkerToken),
  null,
  "bot Worker rejects overlong user profile fields"
);
const botTampered = new URLSearchParams(botValid);
botTampered.set("hash", "0".repeat(64));
assert.equal(
  await botContext.verifyTelegramInitData(botTampered.toString(), botWorkerToken),
  null,
  "bot Worker rejects tampered Telegram signature"
);
console.log("Bot Worker Telegram initData tests: 9 passed, 0 failed");
