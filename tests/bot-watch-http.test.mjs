import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { webcrypto } from "node:crypto";

const source = fs.readFileSync(
  new URL("../cloudflare/qasoskorlar-bot-api.js", import.meta.url),
  "utf8"
);
const context = {
  crypto: webcrypto,
  TextEncoder,
  URLSearchParams,
  URL,
  Request,
  Response,
  Date,
  console,
  fetch: async (input, options = {}) => {
    if (String(input) === "https://kino-shari-admin-api.akobir-orolov2010.workers.dev/me") {
      if (options.headers?.Authorization === "Bearer " + "A".repeat(43)) return Response.json({ user: { id: "123456789" } });
      return Response.json({ error: "invalid session" }, { status: 401 });
    }
    throw new Error("Unexpected external API call in validation test");
  }
};
vm.runInNewContext(
  source.replace("export default {", "globalThis.__worker = {"),
  context
);
const worker = context.__worker;

const token = "bot-worker-http-test-token";
const now = Math.floor(Date.now() / 1000);
const user = JSON.stringify({ id: 123456789, first_name: "Test" });
const params = new URLSearchParams({ auth_date: String(now), user });
const checkString = [...params.entries()]
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([key, value]) => key + "=" + value)
  .join("\n");
const webAppKey = await webcrypto.subtle.importKey(
  "raw",
  new TextEncoder().encode("WebAppData"),
  { name: "HMAC", hash: "SHA-256" },
  false,
  ["sign"]
);
const secret = await webcrypto.subtle.sign(
  "HMAC",
  webAppKey,
  new TextEncoder().encode(token)
);
const signingKey = await webcrypto.subtle.importKey(
  "raw",
  secret,
  { name: "HMAC", hash: "SHA-256" },
  false,
  ["sign"]
);
const hash = [...new Uint8Array(await webcrypto.subtle.sign(
  "HMAC",
  signingKey,
  new TextEncoder().encode(checkString)
))].map(byte => byte.toString(16).padStart(2, "0")).join("");
params.set("hash", hash);
const initData = params.toString();

async function send(body) {
  return worker.fetch(new Request("https://test.invalid/watch", {
    method: "POST",
    headers: {
      Origin: "https://akobiruzb.github.io",
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData
    },
    body
  }), {
    TELEGRAM_BOT_TOKEN: token,
    VIDEO_FILE_IDS: "{}"
  });
}

for (const [label, body] of [
  ["null JSON body", "null"],
  ["array JSON body", "[]"],
  ["non-string command", JSON.stringify({ command: 123 })],
  ["missing command", JSON.stringify({})]
]) {
  const response = await send(body);
  assert.equal(response.status, 400, label + " must return HTTP 400");
}
const validCommand = await send(JSON.stringify({ command: "/example" }));
assert.equal(validCommand.status, 409, "valid command reaches the configured-mapping check");

console.log("Bot Worker HTTP payload tests: 5 passed, 0 failed");

async function sendWithBrowserSession(body, token) {
  return worker.fetch(new Request("https://test.invalid/watch", {
    method: "POST",
    headers: {
      Origin: "https://akobiruzb.github.io",
      "Content-Type": "application/json",
      Authorization: "Bearer " + token
    },
    body
  }), {
    TELEGRAM_BOT_TOKEN: token,
    VIDEO_FILE_IDS: "{}"
  });
}
const browserValid = await sendWithBrowserSession(JSON.stringify({ command: "/example" }), "A".repeat(43));
assert.equal(browserValid.status, 409, "verified browser session reaches the configured-mapping check");
const browserInvalid = await sendWithBrowserSession(JSON.stringify({ command: "/example" }), "B".repeat(43));
assert.equal(browserInvalid.status, 401, "invalid browser session is rejected");

console.log("Bot Worker browser-session tests: 2 passed, 0 failed");

