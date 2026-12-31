import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { webcrypto } from "node:crypto";

const source = fs.readFileSync(new URL("../worker.js", import.meta.url), "utf8");
const states = new Map();
const sessions = new Map();
const users = new Map();
const queries = [];
const DB = {
  prepare(sql) {
    let values = [];
    return {
      bind(...args) { values = args; return this; },
      async first() {
        queries.push({ sql, values, method: "first" });
        if (sql.includes("DELETE FROM telegram_login_states") && sql.includes("RETURNING")) { const state = states.get(values[0]); states.delete(values[0]); return state || null; }
        if (sql.includes("FROM user_sessions")) {
          const session = sessions.get(values[0]);
          return session ? { telegram_id: session.telegram_id } : null;
        }
        if (sql.includes("FROM users WHERE telegram_id")) return users.get(values[0]) || null;
        return null;
      },
      async run() {
        queries.push({ sql, values, method: "run" });
        if (sql.includes("INSERT INTO telegram_login_states")) {
          states.set(values[0], { code_verifier: values[1], nonce: values[2] });
        } else if (sql.includes("DELETE FROM telegram_login_states WHERE state_hash")) {
          states.delete(values[0]);
        } else if (sql.includes("INSERT INTO users")) {
          users.set(values[0], {
            telegram_id: values[0], first_name: values[1], last_name: values[2],
            username: values[3], photo_url: values[4]
          });
        } else if (sql.includes("INSERT INTO user_sessions")) {
          sessions.set(values[0], { telegram_id: values[1] });
        } else if (sql.includes("DELETE FROM user_sessions")) {
          sessions.delete(values[0]);
        }
        return { success: true, meta: { changes: 1 } };
      },
      async all() {
        queries.push({ sql, values, method: "all" });
        return { results: [] };
      }
    };
  }
};

const keyPair = await webcrypto.subtle.generateKey({
  name: "RSASSA-PKCS1-v1_5",
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: "SHA-256"
}, true, ["sign", "verify"]);
const publicJwk = await webcrypto.subtle.exportKey("jwk", keyPair.publicKey);
publicJwk.kid = "test-key";
publicJwk.alg = "RS256";
publicJwk.use = "sig";

function b64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
async function hash(value) {
  const digest = await webcrypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

let mockFetchCalls = [];
let signedIdToken = "";
let expectedVerifier = "";
const context = {
  crypto: webcrypto, TextEncoder, TextDecoder, URL, URLSearchParams, Request, Response,
  Date, console, btoa, atob,
  fetch: async (input, options = {}) => {
    const url = String(input);
    mockFetchCalls.push({ url, options });
    if (url === "https://oauth.telegram.org/token") {
      const form = new URLSearchParams(options.body);
      assert.equal(form.get("code_verifier"), expectedVerifier);
      assert.match(options.headers.Authorization, /^Basic /);
      return Response.json({ id_token: signedIdToken });
    }
    if (url === "https://oauth.telegram.org/.well-known/jwks.json") {
      return Response.json({ keys: [publicJwk] });
    }
    throw new Error("Unexpected external request: " + url);
  }
};
vm.runInNewContext(source.replace("export default {", "globalThis.__worker = {"), context);
const worker = context.__worker;
const env = {
  DB,
  TELEGRAM_LOGIN_CLIENT_ID: "test-client-id",
  TELEGRAM_LOGIN_CLIENT_SECRET: "test-client-secret"
};
async function request(path, method = "GET", headers = {}) {
  return worker.fetch(new Request("https://admin-test.invalid" + path, { method, headers }), env);
}

// Start: PKCE/state/nonce are generated server-side; client secret is never put in the URL.
const start = await request("/auth/telegram/start");
assert.equal(start.status, 302);
const authUrl = new URL(start.headers.get("Location"));
assert.equal(authUrl.origin, "https://oauth.telegram.org");
assert.equal(authUrl.pathname, "/auth");
assert.equal(authUrl.searchParams.get("client_id"), "test-client-id");
assert.equal(authUrl.searchParams.get("redirect_uri"), "https://kino-shari-admin-api.akobir-orolov2010.workers.dev/auth/telegram/callback");
assert.equal(authUrl.searchParams.get("scope"), "openid profile telegram:bot_access");
assert.equal(authUrl.searchParams.get("code_challenge_method"), "S256");
assert.ok(authUrl.searchParams.get("code_challenge"));
assert.ok(authUrl.searchParams.get("state"));
assert.ok(authUrl.searchParams.get("nonce"));
assert.equal(authUrl.href.includes("test-client-secret"), false);
assert.equal(states.size, 1);

const state = authUrl.searchParams.get("state");
const loginState = states.get(await hash(state));
assert.ok(loginState);
expectedVerifier = loginState.code_verifier;

// Create a real RS256-signed ID token with the exact nonce generated above.
const now = Math.floor(Date.now() / 1000);
const header = b64url(new TextEncoder().encode(JSON.stringify({ alg: "RS256", kid: "test-key", typ: "JWT" })));
const payload = b64url(new TextEncoder().encode(JSON.stringify({
  iss: "https://oauth.telegram.org",
  aud: "test-client-id",
  sub: "123456789",
  id: 123456789,
  iat: now,
  exp: now + 3600,
  nonce: loginState.nonce,
  name: "Test User",
  given_name: "Test",
  family_name: "User",
  preferred_username: "test_user",
  picture: "https://cdn.example.invalid/avatar.jpg"
})));
const signingInput = header + "." + payload;
const signature = await webcrypto.subtle.sign(
  "RSASSA-PKCS1-v1_5", keyPair.privateKey, new TextEncoder().encode(signingInput)
);
signedIdToken = signingInput + "." + b64url(new Uint8Array(signature));

const callback = await request("/auth/telegram/callback?code=one-time-code&state=" + encodeURIComponent(state));
assert.equal(callback.status, 302);
const callbackLocation = callback.headers.get("Location");
assert.ok(callbackLocation.startsWith("https://akobiruzb.github.io/#telegram_login="));
const sessionToken = new URL(callbackLocation).hash.slice("#telegram_login=".length);
assert.match(sessionToken, /^[A-Za-z0-9_-]{32,128}$/);
assert.equal(states.size, 0, "OIDC state is single-use");
assert.equal(users.get("123456789").first_name, "Test");
assert.equal(users.get("123456789").username, "test_user");
assert.equal(sessions.size, 1, "a hashed browser session is stored");

const sessionHash = await hash(sessionToken);
assert.ok(sessions.has(sessionHash));
assert.ok(mockFetchCalls.some(call => call.url === "https://oauth.telegram.org/token"));
assert.ok(mockFetchCalls.some(call => call.url === "https://oauth.telegram.org/.well-known/jwks.json"));

// The new browser session can access the same profile/favorites API as Mini App initData.
const profile = await worker.fetch(new Request("https://admin-test.invalid/me", {
  headers: { Authorization: "Bearer " + sessionToken }
}), env);
assert.equal(profile.status, 200);
const profileData = await profile.json();
assert.equal(profileData.user.id, "123456789");
assert.equal(profileData.user.first_name, "Test");

// Logout revokes the server-side session.
const logout = await worker.fetch(new Request("https://admin-test.invalid/auth/telegram/logout", {
  method: "POST",
  headers: { Authorization: "Bearer " + sessionToken }
}), env);
assert.equal(logout.status, 200);
assert.equal(sessions.size, 0);

console.log("Telegram OIDC tests: PKCE start, RS256 verification, profile session and logout passed.");
