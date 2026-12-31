import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { webcrypto } from "node:crypto";

const source = fs.readFileSync(new URL("../worker.js", import.meta.url), "utf8");
const context = {
  crypto: webcrypto,
  TextEncoder,
  URL,
  Request,
  Response,
  Date,
  console
};
vm.runInNewContext(
  source.replace("export default {", "globalThis.__worker = {"),
  context
);
const worker = context.__worker;

const queries = [];
const DB = {
  prepare(sql) {
    const statement = {
      values: [],
      bind(...values) {
        this.values = values;
        return this;
      },
      async first() {
        queries.push({ sql, values: this.values, method: "first" });
        return null;
      },
      async run() {
        queries.push({ sql, values: this.values, method: "run" });
        return { success: true, meta: { changes: 1, last_row_id: 1 } };
      },
      async all() {
        queries.push({ sql, values: this.values, method: "all" });
        return { results: [] };
      }
    };
    return statement;
  }
};
const env = { DB, ADMIN_PASSWORD: "test-only-admin-password" };

async function request(path, method, body, authorization) {
  const headers = { "Content-Type": "application/json" };
  if (authorization) headers.Authorization = authorization;
  return worker.fetch(new Request("https://admin-test.invalid" + path, {
    method,
    headers,
    body
  }), env);
}

const unauthorized = await request("/movies", "POST", JSON.stringify({
  title: "Blocked", command: "/blocked"
}));
assert.equal(unauthorized.status, 401, "admin write without session is rejected");

const malformedLogin = await request("/admin/login", "POST", "{");
assert.equal(malformedLogin.status, 400, "malformed login JSON is rejected");

const wrongPassword = await request("/admin/login", "POST", JSON.stringify({
  password: "wrong-password"
}));
assert.equal(wrongPassword.status, 401, "wrong admin password is rejected");

const login = await request("/admin/login", "POST", JSON.stringify({
  password: env.ADMIN_PASSWORD
}));
assert.equal(login.status, 200, "correct admin password creates a session");
const session = await login.json();
assert.equal(typeof session.token, "string", "login returns a session token");
assert.equal(session.expires_in, 43200, "session expiry is bounded to 12 hours");

console.log("Admin Worker HTTP auth tests: 4 passed, 0 failed");
