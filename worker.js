
const corsHeaders = {
  "Access-Control-Allow-Origin": "https://akobiruzb.github.io",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Telegram-Init-Data",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}

async function sha256(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

async function loginRateLimitKey(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  return sha256("kino-shari-admin-login:" + ip);
}

async function checkLoginBlock(env, key) {
  const row = await env.DB.prepare(
    "SELECT blocked_until FROM admin_login_attempts WHERE ip_hash = ?"
  ).bind(key).first();
  return !!(row?.blocked_until && Date.parse(row.blocked_until.replace(" ", "T") + "Z") > Date.now());
}

async function recordFailedLogin(env, key) {
  await env.DB.prepare(`
    INSERT INTO admin_login_attempts (ip_hash, attempts, window_started_at, blocked_until, updated_at)
    VALUES (?, 1, datetime('now'), NULL, datetime('now'))
    ON CONFLICT(ip_hash) DO UPDATE SET
      attempts = CASE
        WHEN window_started_at <= datetime('now', '-15 minutes') THEN 1
        ELSE attempts + 1
      END,
      window_started_at = CASE
        WHEN window_started_at <= datetime('now', '-15 minutes') THEN datetime('now')
        ELSE window_started_at
      END,
      blocked_until = CASE
        WHEN window_started_at <= datetime('now', '-15 minutes') THEN NULL
        WHEN attempts + 1 >= 5 THEN datetime('now', '+15 minutes')
        ELSE blocked_until
      END,
      updated_at = datetime('now')
  `).bind(key).run();
}

async function clearLoginFailures(env, key) {
  await env.DB.prepare("DELETE FROM admin_login_attempts WHERE ip_hash = ?").bind(key).run();
}

async function recordApiError(env, request, error) {
  try {
    const url = new URL(request.url);
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments.length > 1 && Number.isSafeInteger(Number(segments[1]))) {
      segments[1] = ":id";
    }
    const route = (segments.length ? "/" + segments.slice(0, 2).join("/") : "/").slice(0, 120);
    await env.DB.prepare(
      "INSERT INTO api_error_events (method, route, error_type) VALUES (?, ?, ?)"
    ).bind(request.method, route, String(error?.name || "Error").slice(0, 60)).run();
  } catch (loggingError) {
    console.error("Kino Shari error logging failed:", loggingError);
  }
}

function isPositiveSafeInteger(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function cleanMovie(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("So‘rov ma’lumoti noto‘g‘ri.");
  }
  if (typeof body.title !== "string" || typeof body.command !== "string") {
    throw new Error("Kino nomi va bot buyrug‘i matn bo‘lishi kerak.");
  }

  const title = body.title.trim();
  const command = body.command.trim();
  if (!title || title.length > 200 || !/^\/[a-zA-Z0-9_]+$/.test(command) || command.length > 64) {
    throw new Error("Kino nomi yoki bot buyrug‘i noto‘g‘ri.");
  }

  const category = typeof body.category === "string" ? body.category.trim() : "Other";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const posterUrl = typeof body.poster_url === "string" ? body.poster_url.trim() : "";
  const releaseYear = body.release_year === null || body.release_year === "" || body.release_year === undefined
    ? null
    : (typeof body.release_year === "number" || typeof body.release_year === "string"
      ? Number(body.release_year) : NaN);
  const sortOrder = body.sort_order === null || body.sort_order === "" || body.sort_order === undefined
    ? 0
    : (typeof body.sort_order === "number" || typeof body.sort_order === "string"
      ? Number(body.sort_order) : NaN);
  const points = body.polygon_points === undefined
    ? [[0, 0], [100, 0], [100, 100], [0, 100]]
    : body.polygon_points;
  const crop = body.crop_settings === undefined ? {} : body.crop_settings;

  if (category.length > 80 || description.length > 10000 || posterUrl.length > 2048) {
    throw new Error("Kino maydonlaridan biri ruxsat etilgan uzunlikdan oshdi.");
  }
  if (releaseYear !== null && (!Number.isSafeInteger(releaseYear) || releaseYear < 1888 || releaseYear > 2200)) {
    throw new Error("Chiqarilgan yil noto‘g‘ri.");
  }
  if (!Number.isSafeInteger(sortOrder) || Math.abs(sortOrder) > 1000000) {
    throw new Error("Saralash tartibi noto‘g‘ri.");
  }
  if (!Array.isArray(points) || points.length < 3 || points.length > 200 ||
      points.some(point => !Array.isArray(point) || point.length !== 2 ||
        typeof point[0] !== "number" || !Number.isFinite(point[0]) ||
        typeof point[1] !== "number" || !Number.isFinite(point[1]) ||
        point[0] < 0 || point[0] > 100 ||
        point[1] < 0 || point[1] > 100)) {
    throw new Error("Banner koordinatalari noto‘g‘ri.");
  }
  if (!crop || typeof crop !== "object" || Array.isArray(crop) ||
      JSON.stringify(crop).length > 10000) {
    throw new Error("Crop sozlamalari noto‘g‘ri.");
  }
  const cropZoom = crop.zoom === undefined ? 1 : crop.zoom;
  const cropX = crop.x === undefined ? 0 : crop.x;
  const cropY = crop.y === undefined ? 0 : crop.y;
  if (typeof cropZoom !== "number" || !Number.isFinite(cropZoom) || cropZoom < 1 || cropZoom > 3 ||
      typeof cropX !== "number" || !Number.isFinite(cropX) || cropX < -100 || cropX > 100 ||
      typeof cropY !== "number" || !Number.isFinite(cropY) || cropY < -100 || cropY > 100) {
    throw new Error("Crop qiymatlari ruxsat etilgan oraliqda emas.");
  }
  if (body.is_active !== undefined && ![0, 1, true, false].includes(body.is_active)) {
    throw new Error("Faollik qiymati noto‘g‘ri.");
  }

  return {
    title,
    command,
    category: category || "Other",
    description,
    release_year: releaseYear,
    poster_url: posterUrl,
    banner_shape: body.banner_shape === "custom" ? "custom" : "rectangle",
    polygon_points: JSON.stringify(points),
    crop_settings: JSON.stringify(crop),
    sort_order: sortOrder,
    is_active: body.is_active === 0 || body.is_active === false ? 0 : 1
  };
}

async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  return new Uint8Array(
    await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(message)
    )
  );
}

function hex(bytes) {
  return [...bytes]
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

async function telegramUser(request, env) {
  if (!env.BOT_TOKEN) {
    throw new Error("BOT_TOKEN secret sozlanmagan.");
  }

  const raw = request.headers.get("X-Telegram-Init-Data") || "";

  if (!raw) {
    throw new Error("Telegram Mini App ma'lumoti topilmadi. Bot ichidan oching.");
  }

  const params = new URLSearchParams(raw);
  const receivedHash = params.get("hash") || "";

  // Bot-token HMAC tekshiruvida faqat hash chiqariladi.
  // signature parametri bo‘lsa, data-check-string ichida qoladi.
  params.delete("hash");

  const dataCheck = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secret = await hmac(
    new TextEncoder().encode("WebAppData"),
    env.BOT_TOKEN
  );

  const expected = hex(await hmac(secret, dataCheck));

  if (
    !receivedHash ||
    expected.length !== receivedHash.length
  ) {
    throw new Error("Telegram tasdiqlash ma'lumoti noto'g'ri.");
  }

  const expectedBytes = new TextEncoder().encode(expected);
  const receivedBytes = new TextEncoder().encode(receivedHash);

  let hashDiff = 0;

  for (let i = 0; i < expectedBytes.length; i++) {
    hashDiff |= expectedBytes[i] ^ receivedBytes[i];
  }

  if (hashDiff !== 0) {
    throw new Error("Telegram tasdiqlash ma'lumoti noto'g'ri.");
  }

  const authDate = Number(params.get("auth_date") || 0);
  const nowSeconds = Date.now() / 1000;

  // Reject stale and implausibly future-dated Telegram init data.
  if (
    !Number.isSafeInteger(authDate) ||
    authDate < 1 ||
    authDate > nowSeconds + 30 ||
    nowSeconds - authDate > 86400
  ) {
    throw new Error("Telegram sessiyasi eskirgan yoki noto'g'ri. Mini App'ni qayta oching.");
  }

  let user;

  try {
    user = JSON.parse(params.get("user") || "null");
  } catch {
    throw new Error("Telegram foydalanuvchi ma'lumoti noto'g'ri.");
  }

  const validTelegramId =
    (typeof user?.id === "number" && Number.isSafeInteger(user.id) && user.id > 0) ||
    (typeof user?.id === "string" && /^\d{1,16}$/.test(user.id) &&
      Number.isSafeInteger(Number(user.id)) && Number(user.id) > 0);
  if (!user || typeof user !== "object" || Array.isArray(user) || !validTelegramId) {
    throw new Error("Telegram foydalanuvchisi aniqlanmadi.");
  }

  for (const [field, maxLength] of [
    ["first_name", 256],
    ["last_name", 256],
    ["username", 64],
    ["photo_url", 2048]
  ]) {
    if (user[field] !== undefined &&
        (typeof user[field] !== "string" || user[field].length > maxLength)) {
      throw new Error("Telegram foydalanuvchi ma'lumoti noto'g'ri.");
    }
  }

  return user;
}


const TELEGRAM_OIDC_ISSUER = "https://oauth.telegram.org";
const TELEGRAM_OIDC_JWKS = TELEGRAM_OIDC_ISSUER + "/.well-known/jwks.json";
const TELEGRAM_OIDC_REDIRECT_URI = "https://kino-shari-admin-api.akobir-orolov2010.workers.dev/auth/telegram/callback";
const BATTLEWORLD_SITE_ORIGIN = "https://akobiruzb.github.io";
function base64UrlEncode(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function base64UrlDecode(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}
function randomBase64Url(byteLength) {
  return base64UrlEncode(crypto.getRandomValues(new Uint8Array(byteLength)));
}
async function verifyTelegramIdToken(idToken, clientId, expectedNonce) {
  if (typeof idToken !== "string" || idToken.length > 16384) throw new Error("OIDC_TOKEN_INVALID");
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new Error("OIDC_TOKEN_INVALID");
  let header, claims;
  try {
    header = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[0])));
    claims = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[1])));
  } catch { throw new Error("OIDC_TOKEN_INVALID"); }
  if (header.alg !== "RS256" || typeof header.kid !== "string") throw new Error("OIDC_ALGORITHM_INVALID");
  const jwksResponse = await fetch(TELEGRAM_OIDC_JWKS, {
    headers: { "Accept": "application/json" },
    cf: { cacheTtl: 300, cacheEverything: true }
  });
  if (!jwksResponse.ok) throw new Error("OIDC_KEYS_UNAVAILABLE");
  const jwks = await jwksResponse.json();
  const jwk = Array.isArray(jwks.keys) ? jwks.keys.find(key =>
    key.kid === header.kid && key.kty === "RSA" && (!key.use || key.use === "sig")
  ) : null;
  if (!jwk) throw new Error("OIDC_KEY_NOT_FOUND");
  const publicKey = await crypto.subtle.importKey(
    "jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]
  );
  const validSignature = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5", publicKey, base64UrlDecode(parts[2]),
    new TextEncoder().encode(parts[0] + "." + parts[1])
  );
  if (!validSignature) throw new Error("OIDC_SIGNATURE_INVALID");
  const now = Math.floor(Date.now() / 1000);
  const audienceValid = typeof claims.aud === "string"
    ? claims.aud === clientId
    : Array.isArray(claims.aud) && claims.aud.includes(clientId);
  if (typeof claims.sub !== "string" || !claims.sub ||
      (Array.isArray(claims.aud) && claims.aud.length > 1 && claims.azp !== clientId) ||
      claims.iss !== TELEGRAM_OIDC_ISSUER || !audienceValid ||
      typeof claims.exp !== "number" || claims.exp <= now ||
      typeof claims.iat !== "number" || claims.iat > now + 30 ||
      claims.nonce !== expectedNonce) throw new Error("OIDC_CLAIMS_INVALID");
  const telegramId = claims.id === undefined ? claims.sub : claims.id;
  if (!/^[0-9]{1,16}$/.test(String(telegramId || ""))) throw new Error("OIDC_USER_INVALID");
  return { claims, telegramId: String(telegramId) };
}
async function telegramLoginStart(env) {
  const clientId = env.TELEGRAM_LOGIN_CLIENT_ID;
  if (!clientId || !env.TELEGRAM_LOGIN_CLIENT_SECRET) {
    return Response.redirect(BATTLEWORLD_SITE_ORIGIN + "/?telegram_login_error=not_configured", 302);
  }
  const state = randomBase64Url(32);
  const verifier = randomBase64Url(64);
  const nonce = randomBase64Url(32);
  const challengeDigest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const challenge = base64UrlEncode(new Uint8Array(challengeDigest));
  await env.DB.prepare("DELETE FROM telegram_login_states WHERE expires_at <= datetime('now')").run();
  await env.DB.prepare(
    "INSERT INTO telegram_login_states (state_hash, code_verifier, nonce, expires_at) VALUES (?, ?, ?, datetime('now', '+5 minutes'))"
  ).bind(await sha256(state), verifier, nonce).run();
  const authUrl = new URL(TELEGRAM_OIDC_ISSUER + "/auth");
  authUrl.searchParams.set("client_id", String(clientId));
  authUrl.searchParams.set("redirect_uri", TELEGRAM_OIDC_REDIRECT_URI);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("nonce", nonce);
  authUrl.searchParams.set("code_challenge", challenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  return Response.redirect(authUrl.toString(), 302);
}
async function telegramLoginCallback(request, env, url) {
  if (url.searchParams.get("error")) {
    return Response.redirect(BATTLEWORLD_SITE_ORIGIN + "/?telegram_login_error=denied", 302);
  }
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  if (!code || code.length > 2048 || !/^[A-Za-z0-9_-]{32,128}$/.test(state)) {
    return Response.redirect(BATTLEWORLD_SITE_ORIGIN + "/?telegram_login_error=invalid_response", 302);
  }
  if (!env.TELEGRAM_LOGIN_CLIENT_ID || !env.TELEGRAM_LOGIN_CLIENT_SECRET) {
    return Response.redirect(BATTLEWORLD_SITE_ORIGIN + "/?telegram_login_error=not_configured", 302);
  }
  try {
    const stateHash = await sha256(state);
    const loginState = await env.DB.prepare(
      "SELECT code_verifier, nonce FROM telegram_login_states WHERE state_hash = ? AND expires_at > datetime('now')"
    ).bind(stateHash).first();
    if (!loginState?.code_verifier || !loginState?.nonce) {
      return Response.redirect(BATTLEWORLD_SITE_ORIGIN + "/?telegram_login_error=expired", 302);
    }
    await env.DB.prepare("DELETE FROM telegram_login_states WHERE state_hash = ?").bind(stateHash).run();
    const form = new URLSearchParams({
      grant_type: "authorization_code", code, redirect_uri: TELEGRAM_OIDC_REDIRECT_URI,
      client_id: String(env.TELEGRAM_LOGIN_CLIENT_ID), code_verifier: loginState.code_verifier
    });
    const basicBytes = new TextEncoder().encode(
      String(env.TELEGRAM_LOGIN_CLIENT_ID) + ":" + String(env.TELEGRAM_LOGIN_CLIENT_SECRET)
    );
    let basicBinary = "";
    for (const byte of basicBytes) basicBinary += String.fromCharCode(byte);
    const tokenResponse = await fetch(TELEGRAM_OIDC_ISSUER + "/token", {
      method: "POST",
      headers: {
        "Authorization": "Basic " + btoa(basicBinary),
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept": "application/json"
      },
      body: form.toString()
    });
    if (!tokenResponse.ok) throw new Error("OIDC_TOKEN_EXCHANGE_FAILED");
    const tokenData = await tokenResponse.json();
    const verified = await verifyTelegramIdToken(
      tokenData.id_token, String(env.TELEGRAM_LOGIN_CLIENT_ID), loginState.nonce
    );
    const claims = verified.claims;
    const fullName = String(claims.name || "").trim();
    const firstName = String(claims.given_name || fullName.split(/\s+/)[0] || "").slice(0, 256);
    const lastName = String(claims.family_name || fullName.split(/\s+/).slice(1).join(" ") || "").slice(0, 256);
    const username = String(claims.preferred_username || "").replace(/^@/, "").slice(0, 64);
    const photoUrl = typeof claims.picture === "string" && /^https:\/\//i.test(claims.picture)
      ? claims.picture.slice(0, 2048) : "";
    await env.DB.prepare(
      "INSERT INTO users (telegram_id, first_name, last_name, username, photo_url) VALUES (?, ?, ?, ?, ?) ON CONFLICT(telegram_id) DO UPDATE SET first_name=excluded.first_name, last_name=excluded.last_name, username=excluded.username, photo_url=excluded.photo_url, updated_at=CURRENT_TIMESTAMP"
    ).bind(verified.telegramId, firstName, lastName, username, photoUrl).run();
    const sessionToken = randomBase64Url(32);
    await env.DB.prepare(
      "INSERT INTO user_sessions (token_hash, telegram_id, expires_at) VALUES (?, ?, datetime('now', '+12 hours'))"
    ).bind(await sha256(sessionToken), verified.telegramId).run();
    const destination = new URL(BATTLEWORLD_SITE_ORIGIN + "/");
    destination.hash = "telegram_login=" + sessionToken;
    return Response.redirect(destination.toString(), 302);
  } catch (error) {
    console.error("Telegram OIDC login failed:", String(error?.message || "unknown").slice(0, 80));
    return Response.redirect(BATTLEWORLD_SITE_ORIGIN + "/?telegram_login_error=login_failed", 302);
  }
}
async function authenticatedUser(request, env) {
  const initData = request.headers.get("X-Telegram-Init-Data") || "";
  if (initData) return telegramUser(request, env);
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer\s+([A-Za-z0-9_-]{32,128})$/i);
  if (!match) throw new Error("WEB_SESSION_REQUIRED");
  const tokenHash = await sha256(match[1]);
  const session = await env.DB.prepare(
    "SELECT telegram_id FROM user_sessions WHERE token_hash = ? AND expires_at > datetime('now')"
  ).bind(tokenHash).first();
  if (!session?.telegram_id) throw new Error("WEB_SESSION_INVALID");
  const user = await env.DB.prepare(
    "SELECT telegram_id, first_name, last_name, username, photo_url FROM users WHERE telegram_id = ?"
  ).bind(String(session.telegram_id)).first();
  if (!user) throw new Error("WEB_SESSION_INVALID");
  return {
    id: String(user.telegram_id), first_name: user.first_name || "",
    last_name: user.last_name || "", username: user.username || "", photo_url: user.photo_url || ""
  };
}

async function ensureUser(request, env) {
  const initData = request.headers.get("X-Telegram-Init-Data") || "";
  if (!initData) return authenticatedUser(request, env);
  const user = await telegramUser(request, env);
  await env.DB.prepare(
    "INSERT INTO users (telegram_id, first_name, last_name, username, photo_url) VALUES (?, ?, ?, ?, ?) ON CONFLICT(telegram_id) DO UPDATE SET first_name=excluded.first_name, last_name=excluded.last_name, username=excluded.username, photo_url=excluded.photo_url, updated_at=CURRENT_TIMESTAMP"
  ).bind(
    String(user.id), user.first_name || "", user.last_name || "",
    user.username || "", user.photo_url || ""
  ).run();
  return user;
}

const BATTLEWORLD_MAP_LAYOUT = [
  [256,245,190,122],[768,245,190,122],[1280,245,190,122],[1792,245,190,122],
  [256,760,190,122],[768,760,190,122],[1280,760,190,122],[1792,760,190,122]
];

function battleworldMapHash(value) {
  let hash = 2166136261;
  for (const character of String(value || "")) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function battleworldContinentPolygon(continent, index) {
  const [cx, cy, rx, ry] = BATTLEWORLD_MAP_LAYOUT[index] || BATTLEWORLD_MAP_LAYOUT[7];
  const seed = battleworldMapHash(continent.slug || continent.name || index);
  const phase = (seed % 997) / 997 * Math.PI * 2;
  const points = [];
  for (let i = 0; i < 72; i++) {
    const angle = i / 72 * Math.PI * 2;
    const wave = 1 + .105 * Math.sin(angle * 3 + phase)
      + .065 * Math.cos(angle * 5 - phase * .7)
      + .035 * Math.sin(angle * 9 + phase * 1.4);
    points.push([cx + Math.cos(angle) * rx * wave, cy + Math.sin(angle) * ry * wave]);
  }
  return points;
}

function battleworldPointInside(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i], [xj, yj] = points[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

async function requireAdmin(request, env) {
  const token = (request.headers.get("Authorization") || "")
    .replace(/^Bearer\s+/i, "");

  if (!token) return false;

  const tokenHash = await sha256(token);

  const session = await env.DB.prepare(
    "SELECT id FROM admin_sessions WHERE token_hash = ? AND expires_at > datetime('now')"
  )
    .bind(tokenHash)
    .first();

  return !!session;
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders
      });
    }

    const url = new URL(request.url);

    try {
      if (request.method === "GET" && url.pathname === "/auth/telegram/start") {
        return await telegramLoginStart(env);
      }
      if (request.method === "GET" && url.pathname === "/auth/telegram/callback") {
        return await telegramLoginCallback(request, env, url);
      }
      if (request.method === "POST" && url.pathname === "/auth/telegram/logout") {
        const authorization = request.headers.get("Authorization") || "";
        const match = authorization.match(/^Bearer\s+([A-Za-z0-9_-]{32,128})$/i);
        if (match) {
          await env.DB.prepare("DELETE FROM user_sessions WHERE token_hash = ?")
            .bind(await sha256(match[1])).run();
        }
        return json({ ok: true });
      }

      // USER PROFILE VA FAVORITES
      if (url.pathname === "/me" || url.pathname.startsWith("/me/")) {
        const user = await ensureUser(request, env);

        if (request.method === "GET" && url.pathname === "/me") {
          const { results } = await env.DB.prepare(
            `SELECT
               m.id,
               m.title,
               m.command,
               m.category,
               m.description,
               m.release_year,
               m.poster_url
             FROM favorites f
             JOIN movies m ON m.id = f.movie_id
             WHERE f.telegram_id = ? AND m.is_active = 1
             ORDER BY f.created_at DESC`
          )
            .bind(String(user.id))
            .all();

          return json({
            user: {
              id: String(user.id),
              first_name: user.first_name || "",
              last_name: user.last_name || "",
              username: user.username || "",
              photo_url: user.photo_url || ""
            },
            favorites: results
          });
        }

        if (
          request.method === "POST" &&
          url.pathname === "/me/favorites"
        ) {
          const body = await request.json();
          if (!body || typeof body !== "object" || Array.isArray(body)) {
            return json({ error: "So‘rov ma’lumoti noto‘g‘ri." }, 400);
          }
          const movieId = body.movie_id;

          if (!isPositiveSafeInteger(movieId)) {
            return json({ error: "Kino ID noto'g'ri." }, 400);
          }

          const movie = await env.DB.prepare(
            "SELECT id FROM movies WHERE id = ? AND is_active = 1"
          )
            .bind(movieId)
            .first();

          if (!movie) {
            return json({ error: "Kino topilmadi." }, 404);
          }

          await env.DB.prepare(
            "INSERT OR IGNORE INTO favorites (telegram_id, movie_id) VALUES (?, ?)"
          )
            .bind(String(user.id), movieId)
            .run();

          return json({ ok: true });
        }

        const favMatch = url.pathname.match(
          /^\/me\/favorites\/(\d+)$/
        );

        if (request.method === "DELETE" && favMatch) {
          const movieId = Number(favMatch[1]);
          if (!isPositiveSafeInteger(movieId)) {
            return json({ error: "Kino ID noto'g'ri." }, 400);
          }
          await env.DB.prepare(
            "DELETE FROM favorites WHERE telegram_id = ? AND movie_id = ?"
          )
            .bind(String(user.id), movieId)
            .run();

          return json({ ok: true });
        }

        return json({ error: "Endpoint topilmadi." }, 404);
      }

      // SAVE AN ADMIN-EDITED CONTINENT COASTLINE
      const continentPolygonMatch = url.pathname.match(/^\/continents\/(\d+)\/map-polygon$/);
      if (continentPolygonMatch && request.method === "PUT") {
        if (!(await requireAdmin(request, env))) return json({ error: "Admin ruxsati kerak." }, 401);
        const continentId = Number(continentPolygonMatch[1]);
        if (!Number.isSafeInteger(continentId) || continentId < 1) return json({ error: "Qit'a ID noto'g'ri." }, 400);
        const continent = await env.DB.prepare("SELECT id FROM continents WHERE id=? AND is_active=1").bind(continentId).first();
        if (!continent) return json({ error: "Qit'a topilmadi." }, 404);
        const body = await request.json();
        if (body?.reset === true) {
          await env.DB.prepare("UPDATE continents SET map_polygon=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(continentId).run();
          return json({ ok: true, continent_id: continentId, map_polygon: null });
        }
        if (!body || typeof body !== "object" || Array.isArray(body)) {
          return json({ error: "So‘rov ma’lumoti noto‘g‘ri." }, 400);
        }
        const points = body.points;
        if (!Array.isArray(points) || points.length < 3 || points.length > 200 ||
            points.some(p => !Array.isArray(p) || p.length !== 2 ||
              typeof p[0] !== "number" || !Number.isFinite(p[0]) ||
              typeof p[1] !== "number" || !Number.isFinite(p[1]) ||
              p[0] < 0 || p[0] > 2048 || p[1] < 0 || p[1] > 1024)) {
          return json({ error: "Chegara 3–200 ta to'g'ri koordinatadan iborat bo'lishi kerak." }, 400);
        }
        const normalized = points;
        const area = Math.abs(normalized.reduce((sum,p,i)=>{const q=normalized[(i+1)%normalized.length];return sum+p[0]*q[1]-q[0]*p[1]},0))/2;
        if (area < 500) return json({ error: "Qit'a shakli juda kichik yoki buzilgan." }, 400);
        const orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
        const onSegment=(a,b,p)=>Math.min(a[0],b[0])-1e-8<=p[0]&&p[0]<=Math.max(a[0],b[0])+1e-8&&Math.min(a[1],b[1])-1e-8<=p[1]&&p[1]<=Math.max(a[1],b[1])+1e-8;
        const intersects=(a,b,c,d)=>{const o1=orient(a,b,c),o2=orient(a,b,d),o3=orient(c,d,a),o4=orient(c,d,b);if(o1*o2<0&&o3*o4<0)return true;return (Math.abs(o1)<1e-8&&onSegment(a,b,c))||(Math.abs(o2)<1e-8&&onSegment(a,b,d))||(Math.abs(o3)<1e-8&&onSegment(c,d,a))||(Math.abs(o4)<1e-8&&onSegment(c,d,b))};
        for(let i=0;i<normalized.length;i++)for(let j=i+1;j<normalized.length;j++){
          if(j===(i+1)%normalized.length||i===(j+1)%normalized.length)continue;
          if(intersects(normalized[i],normalized[(i+1)%normalized.length],normalized[j],normalized[(j+1)%normalized.length]))return json({error:"Chegara chiziqlari kesishib qolmasligi kerak."},400);
        }
        const {results:anchoredCountries}=await env.DB.prepare("SELECT map_x,map_y FROM planets WHERE continent_id=? AND is_active=1 AND map_x IS NOT NULL AND map_y IS NOT NULL").bind(continentId).all();
        if(anchoredCountries.some(country=>!battleworldPointInside(Number(country.map_x),Number(country.map_y),normalized)))return json({error:"Yangi chegara saqlangan davlat nuqtasini tashqarida qoldiradi. Avval davlat nuqtasini ichkariga ko'chiring."},409);
        await env.DB.prepare("UPDATE continents SET map_polygon=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(JSON.stringify(normalized),continentId).run();
        return json({ ok: true, continent_id: continentId, map_polygon: normalized });
      }

      // PUBLIC CONTINENTS
      if (request.method === "GET" && url.pathname === "/continents") {
        const { results } = await env.DB.prepare(
          `SELECT
             c.id, c.slug, c.name, c.description, c.sort_order, c.is_active, c.map_polygon,
             (SELECT COUNT(*) FROM planets p
              WHERE p.continent_id = c.id AND p.is_active = 1) AS country_count
           FROM continents c
           WHERE c.is_active = 1
           ORDER BY c.sort_order, c.id`
        ).all();
        return json({ continents: results });
      }

      // PUBLIC PLANETS AND CROSS-PLANET LINKS
      if (request.method === "GET" && url.pathname === "/planets") {
        const { results: planetRows } = await env.DB.prepare(
          `SELECT
             p.id, p.slug, p.name, p.planet_type, p.description,
             p.accent_color, p.visual_theme,
             p.position_x, p.position_y, p.position_z,
             p.continent_id, p.map_x, p.map_y, c.slug AS continent_slug, c.name AS continent_name,
             p.sort_order, p.is_active,
             (SELECT COUNT(*) FROM movie_planets mp
              JOIN movies m ON m.id = mp.movie_id
              WHERE mp.planet_id = p.id AND mp.relation_type IN ('primary','tag') AND m.is_active = 1) AS movie_count,
             (SELECT group_concat(mp.movie_id, ',') FROM movie_planets mp
              JOIN movies m ON m.id = mp.movie_id
              WHERE mp.planet_id = p.id AND mp.relation_type IN ('primary','tag') AND m.is_active = 1) AS movie_ids
           FROM planets p
           LEFT JOIN continents c ON c.id = p.continent_id AND c.is_active = 1
           WHERE p.is_active = 1
           ORDER BY p.sort_order, p.id`
        ).all();

        const { results: linkRows } = await env.DB.prepare(
          `SELECT s.slug AS source_slug, t.slug AS target_slug, pl.label
             FROM planet_links pl
             JOIN planets s ON s.id = pl.source_planet_id AND s.is_active = 1
             JOIN planets t ON t.id = pl.target_planet_id AND t.is_active = 1
             ORDER BY pl.id`
        ).all();

        const planets = planetRows.map(planet => ({
          ...planet,
          movie_ids: planet.movie_ids
            ? planet.movie_ids.split(",").map(Number).filter(Number.isInteger)
            : []
        }));
        return json({ planets, links: linkRows });
      }

      // PUBLIC MOVIES LIST
      if (
        request.method === "GET" &&
        url.pathname === "/movies"
      ) {
        const { results } = await env.DB.prepare(
          `SELECT
             id, title, command, category, description,
             release_year, poster_url, banner_shape,
             polygon_points, crop_settings, globe_position, sort_order, is_active,
             (SELECT p.id FROM movie_planets mp JOIN planets p ON p.id = mp.planet_id
              WHERE mp.movie_id = movies.id AND mp.relation_type = 'primary' AND p.is_active = 1
              ORDER BY p.sort_order, p.id LIMIT 1) AS planet_id,
             (SELECT p.slug FROM movie_planets mp JOIN planets p ON p.id = mp.planet_id
              WHERE mp.movie_id = movies.id AND mp.relation_type = 'primary' AND p.is_active = 1
              ORDER BY p.sort_order, p.id LIMIT 1) AS planet_slug,
             (SELECT p.name FROM movie_planets mp JOIN planets p ON p.id = mp.planet_id
              WHERE mp.movie_id = movies.id AND mp.relation_type = 'primary' AND p.is_active = 1
              ORDER BY p.sort_order, p.id LIMIT 1) AS planet_name,
             (SELECT group_concat(mp.planet_id, ',') FROM movie_planets mp JOIN planets p ON p.id = mp.planet_id
              WHERE mp.movie_id = movies.id AND p.is_active = 1 AND p.planet_type != 'genre') AS country_ids
           FROM movies
           WHERE is_active = 1
           ORDER BY sort_order, id`
        ).all();

        const movies = results.map(movie => ({
          ...movie,
          country_ids: movie.country_ids
            ? movie.country_ids.split(",").map(Number).filter(Number.isInteger)
            : [],
          polygon_points: JSON.parse(movie.polygon_points || "[]"),
          crop_settings: JSON.parse(movie.crop_settings || "{}"),
          globe_position: (() => { try { return JSON.parse(movie.globe_position || "{}"); } catch { return {}; } })()
        }));

        return json({ movies });
      }

      // ADMIN LOGIN
      if (
        request.method === "POST" &&
        url.pathname === "/admin/login"
      ) {
        const rateKey = await loginRateLimitKey(request);
        if (await checkLoginBlock(env, rateKey)) {
          return json({ error: "Juda ko‘p noto‘g‘ri urinish. 15 daqiqadan keyin qayta urinib ko‘ring." }, 429);
        }

        let body;
        try {
          body = await request.json();
        } catch {
          return json({ error: "So‘rov formati noto‘g‘ri." }, 400);
        }

        if (!env.ADMIN_PASSWORD || typeof body?.password !== "string" || body.password !== env.ADMIN_PASSWORD) {
          await recordFailedLogin(env, rateKey);
          if (await checkLoginBlock(env, rateKey)) {
            return json({ error: "Juda ko‘p noto‘g‘ri urinish. 15 daqiqadan keyin qayta urinib ko‘ring." }, 429);
          }
          return json({ error: "Parol noto‘g‘ri." }, 401);
        }

        await clearLoginFailures(env, rateKey);
        const token = crypto.randomUUID() + crypto.randomUUID();
        const tokenHash = await sha256(token);

        await env.DB.prepare(
          "INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?, datetime('now', '+12 hours'))"
        )
          .bind(tokenHash)
          .run();

        return json({
          token,
          expires_in: 43200
        });
      }

      // ADMIN AUTHENTICATION
      if (!await requireAdmin(request, env)) {
        return json({ error: "Admin login talab qilinadi." }, 401);
      }

      // CREATE A BATTLEWORLD COUNTRY
      if (request.method === "POST" && url.pathname === "/countries") {
        const body = await request.json();
        if (!body || typeof body !== "object" || Array.isArray(body) ||
            typeof body.name !== "string" ||
            typeof body.continent_id !== "number" ||
            !Number.isSafeInteger(body.continent_id) || body.continent_id < 1 ||
            (body.slug !== undefined && typeof body.slug !== "string") ||
            (body.description !== undefined && typeof body.description !== "string")) {
          return json({ error: "Davlat ma'lumotlari noto'g'ri." }, 400);
        }
        const name = body.name.trim();
        const continentId = body.continent_id;
        const slug = String(body.slug || name)
          .normalize("NFKD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 80);

        if (!name || name.length > 80 || !slug) {
          return json({ error: "Davlat nomi 1–80 belgi bo‘lishi kerak." }, 400);
        }
        if (!Number.isSafeInteger(continentId) || continentId < 1) {
          return json({ error: "Qit'a tanlanishi shart." }, 400);
        }
        const continent = await env.DB.prepare(
          "SELECT id FROM continents WHERE id = ? AND is_active = 1"
        ).bind(continentId).first();
        if (!continent) return json({ error: "Qit'a topilmadi." }, 404);

        const exists = await env.DB.prepare(
          "SELECT id FROM planets WHERE slug = ?"
        ).bind(slug).first();
        if (exists) return json({ error: "Bu slug bilan davlat allaqachon mavjud." }, 409);

        const result = await env.DB.prepare(
          `INSERT INTO planets
            (slug, name, planet_type, description, continent_id, sort_order, is_active)
           VALUES (?, ?, 'studio', ?, ?, COALESCE((SELECT MAX(sort_order) + 1 FROM planets), 0), 1)`
        ).bind(slug, name, String(body.description || "").slice(0, 500), continentId).run();

        const country = await env.DB.prepare(
          "SELECT p.id,p.slug,p.name,p.planet_type,p.continent_id,c.slug AS continent_slug,c.name AS continent_name,p.description,p.sort_order,p.is_active FROM planets p LEFT JOIN continents c ON c.id=p.continent_id WHERE p.id=?"
        ).bind(result.meta.last_row_id).first();
        return json({ ok: true, country }, 201);
      }

      // REASSIGN A BATTLEWORLD COUNTRY TO A CONTINENT
      const countryContinentMatch = url.pathname.match(new RegExp("^/countries/(\\d+)/continent$"));
      if (countryContinentMatch && request.method === "PUT") {
        const countryId = Number(countryContinentMatch[1]);
        const body = await request.json();
        if (!Number.isSafeInteger(countryId) || countryId < 1) {
          return json({ error: "Davlat ID noto‘g‘ri." }, 400);
        }
        if (!body || typeof body !== "object" || Array.isArray(body) ||
            !Object.prototype.hasOwnProperty.call(body, "continent_id")) {
          return json({ error: "continent_id maydoni yuborilishi shart." }, 400);
        }
        if (body.continent_id !== null && typeof body.continent_id !== "number") {
          return json({ error: "Qit'a ID raqam yoki null bo'lishi kerak." }, 400);
        }
        const continentId = body.continent_id;
        if (continentId !== null && (!Number.isSafeInteger(continentId) || continentId < 1)) {
          return json({ error: "Qit'a ID noto‘g‘ri." }, 400);
        }
        if (continentId !== null) {
          const continent = await env.DB.prepare(
            "SELECT id FROM continents WHERE id = ? AND is_active = 1"
          ).bind(continentId).first();
          if (!continent) return json({ error: "Qit'a topilmadi." }, 404);
        }
        const country = await env.DB.prepare(
          "SELECT id FROM planets WHERE id = ? AND is_active = 1 AND planet_type != 'genre'"
        ).bind(countryId).first();
        if (!country) return json({ error: "Davlat topilmadi." }, 404);

        await env.DB.prepare(
          `UPDATE planets
             SET continent_id = ?,
                 map_x = CASE WHEN continent_id IS NOT ? THEN NULL ELSE map_x END,
                 map_y = CASE WHEN continent_id IS NOT ? THEN NULL ELSE map_y END,
                 updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`
        ).bind(continentId, continentId, continentId, countryId).run();

        const updated = await env.DB.prepare(
          `SELECT p.id,p.slug,p.name,p.planet_type,p.continent_id,
                  c.slug AS continent_slug,c.name AS continent_name,p.map_x,p.map_y
             FROM planets p
             LEFT JOIN continents c ON c.id = p.continent_id
            WHERE p.id = ?`
        ).bind(countryId).first();
        return json({ ok: true, country: updated });
      }

      // SAVE A COUNTRY'S PERSISTENT MAP ANCHOR
      const countryMapMatch = url.pathname.match(/^\/countries\/(\d+)\/map-position$/);
      if (countryMapMatch && request.method === "PUT") {
        const countryId = Number(countryMapMatch[1]);
        const body = await request.json();
        if (!Number.isSafeInteger(countryId) || countryId < 1) return json({ error: "Davlat ID noto‘g‘ri." }, 400);
        const country = await env.DB.prepare("SELECT id,continent_id FROM planets WHERE id=? AND is_active=1 AND planet_type!='genre'").bind(countryId).first();
        if (!country) return json({ error: "Davlat topilmadi." }, 404);
        if (body?.reset === true) {
          await env.DB.prepare("UPDATE planets SET map_x=NULL, map_y=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(countryId).run();
          return json({ ok: true, country_id: countryId, map_x: null, map_y: null });
        }
        if (!body || typeof body !== "object" || Array.isArray(body) ||
            typeof body.x !== "number" || typeof body.y !== "number") {
          return json({ error: "Xarita koordinatalari raqam bo‘lishi kerak." }, 400);
        }
        const x = body.x, y = body.y;
        if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 2048 || y < 0 || y > 1024) {
          return json({ error: "Xarita koordinatalari noto‘g‘ri (x: 0–2048, y: 0–1024)." }, 400);
        }
        const { results: activeContinents } = await env.DB.prepare(
          "SELECT id,slug,name,map_polygon FROM continents WHERE is_active=1 ORDER BY sort_order,id LIMIT 8"
        ).all();
        const continentIndex = activeContinents.findIndex(item => Number(item.id) === Number(country.continent_id));
        if (continentIndex < 0) return json({ error: "Davlat avval faol qit'aga biriktirilishi kerak." }, 400);
        const selectedContinent = activeContinents[continentIndex];
        let continentPolygon = battleworldContinentPolygon(selectedContinent, continentIndex);
        if (selectedContinent.map_polygon) { try { const saved=JSON.parse(selectedContinent.map_polygon); if(Array.isArray(saved)&&saved.length>=3&&saved.length<=200&&saved.every(p=>Array.isArray(p)&&p.length===2&&Number.isFinite(Number(p[0]))&&Number.isFinite(Number(p[1]))&&Number(p[0])>=0&&Number(p[0])<=2048&&Number(p[1])>=0&&Number(p[1])<=1024)) continentPolygon=saved; } catch {} }
        if (!battleworldPointInside(x, y, continentPolygon)) {
          return json({ error: "Koordinata tanlangan qit'a hududidan tashqarida." }, 400);
        }
        await env.DB.prepare("UPDATE planets SET map_x=?, map_y=?, updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(x, y, countryId).run();
        return json({ ok: true, country_id: countryId, map_x: x, map_y: y });
      }

      // ASSIGN A MOVIE TO MULTIPLE BATTLEWORLD COUNTRIES
      const countriesMatch = url.pathname.match(/^\/movies\/(\d+)\/countries$/);
      if (countriesMatch && request.method === "PUT") {
        const movieId = Number(countriesMatch[1]);
        if (!Number.isSafeInteger(movieId) || movieId < 1) {
          return json({ error: "Kino ID noto‘g‘ri." }, 400);
        }
        const body = await request.json();
        if (!body || typeof body !== "object" || Array.isArray(body) ||
            !Array.isArray(body.country_ids) || body.country_ids.length > 30 ||
            body.country_ids.some(id => typeof id !== "number")) {
          return json({ error: "country_ids ro‘yxati noto‘g‘ri (0–30 ta davlat)." }, 400);
        }
        const countryIds = [...new Set(body.country_ids)];
        if (countryIds.some(id => !Number.isSafeInteger(id) || id < 1)) {
          return json({ error: "Davlat ID noto‘g‘ri." }, 400);
        }
        const movie = await env.DB.prepare(
          "SELECT id FROM movies WHERE id = ?"
        ).bind(movieId).first();
        if (!movie) return json({ error: "Kino topilmadi." }, 404);

        if (countryIds.length) {
          const placeholders = countryIds.map(() => "?").join(",");
          const { results: validCountries } = await env.DB.prepare(
            `SELECT id FROM planets WHERE is_active = 1 AND planet_type != 'genre' AND id IN (${placeholders})`
          ).bind(...countryIds).all();
          if (validCountries.length !== countryIds.length) {
            return json({ error: "Ro‘yxatda mavjud bo‘lmagan yoki janr sifatida belgilangan davlat bor." }, 400);
          }
        }

        const statements = [
          env.DB.prepare(
            "DELETE FROM movie_planets WHERE movie_id = ? AND planet_id IN (SELECT id FROM planets WHERE planet_type != 'genre')"
          ).bind(movieId)
        ];
        countryIds.forEach((countryId, index) => {
          statements.push(env.DB.prepare(
            "INSERT INTO movie_planets (movie_id, planet_id, relation_type) VALUES (?, ?, ?) ON CONFLICT(movie_id, planet_id) DO UPDATE SET relation_type = excluded.relation_type"
          ).bind(movieId, countryId, index === 0 ? "primary" : "tag"));
        });
        await env.DB.batch(statements);

        const { results: assigned } = await env.DB.prepare(
          "SELECT p.id,p.slug,p.name,p.continent_id,c.name AS continent_name,mp.relation_type FROM movie_planets mp JOIN planets p ON p.id=mp.planet_id LEFT JOIN continents c ON c.id=p.continent_id WHERE mp.movie_id=? AND p.planet_type!='genre' ORDER BY CASE mp.relation_type WHEN 'primary' THEN 0 ELSE 1 END,p.sort_order,p.id"
        ).bind(movieId).all();
        return json({ ok: true, movie_id: movieId, countries: assigned });
      }

      // PIN / UNPIN A MOVIE TO A TERRITORY
      const planetMatch = url.pathname.match(/^\/movies\/(\d+)\/planet$/);

      if (planetMatch && request.method === "PUT") {
        const movieId = Number(planetMatch[1]);
        if (!Number.isSafeInteger(movieId) || movieId < 1) {
          return json({ error: "Kino ID noto‘g‘ri." }, 400);
        }

        const body = await request.json();
        if (!body || typeof body !== "object" || Array.isArray(body) ||
            !Object.prototype.hasOwnProperty.call(body, "planet_id")) {
          return json({ error: "Davlat ID yuborilishi shart." }, 400);
        }

        const movieExists = await env.DB.prepare(
          "SELECT id FROM movies WHERE id = ?"
        ).bind(movieId).first();

        if (!movieExists) return json({ error: "Kino topilmadi." }, 404);

        if (body.planet_id === null) {
          await env.DB.prepare(
            "DELETE FROM movie_planets WHERE movie_id = ? AND relation_type = 'primary'"
          ).bind(movieId).run();

          return json({ ok: true, pinned: false, movie_id: movieId });
        }

        if (typeof body.planet_id !== "number") {
          return json({ error: "Davlat ID raqam bo‘lishi kerak." }, 400);
        }
        const planetId = body.planet_id;
        if (!Number.isSafeInteger(planetId) || planetId < 1) {
          return json({ error: "Davlat ID noto‘g‘ri." }, 400);
        }

        const planet = await env.DB.prepare(
          "SELECT id, slug, name FROM planets WHERE id = ? AND is_active = 1"
        ).bind(planetId).first();

        if (!planet) return json({ error: "Tanlangan davlat topilmadi." }, 404);

        await env.DB.batch([
          env.DB.prepare(
            "DELETE FROM movie_planets WHERE movie_id = ? AND relation_type = 'primary'"
          ).bind(movieId),
          env.DB.prepare(
            "INSERT INTO movie_planets (movie_id, planet_id, relation_type) VALUES (?, ?, 'primary') ON CONFLICT(movie_id, planet_id) DO UPDATE SET relation_type = 'primary'"
          ).bind(movieId, planetId)
        ]);

        return json({
          ok: true,
          pinned: true,
          movie_id: movieId,
          planet_id: planet.id,
          planet_slug: planet.slug,
          planet_name: planet.name
        });
      }

      // SAVE A MOVIE'S NORMALIZED GLOBE POSITION
      const positionMatch = url.pathname.match(/^\/movies\/(\d+)\/globe-position$/);
      if (positionMatch && request.method === "PUT") {
        const movieId = Number(positionMatch[1]);
        if (!Number.isSafeInteger(movieId) || movieId < 1) {
          return json({ error: "Kino ID noto‘g‘ri." }, 400);
        }
        const body = await request.json();
        if (body && body.reset === true) {
          const result = await env.DB.prepare(
            "UPDATE movies SET globe_position = '{}', updated_at = CURRENT_TIMESTAMP WHERE id = ?"
          ).bind(movieId).run();
          if (!result.meta?.changes) {
            const exists = await env.DB.prepare("SELECT id FROM movies WHERE id = ?").bind(movieId).first();
            if (!exists) return json({ error: "Kino topilmadi." }, 404);
          }
          return json({ ok: true, id: movieId, globe_position: {} });
        }
        const point = body && body.position;
        if (!point || typeof point !== "object" || Array.isArray(point) ||
            typeof point.x !== "number" || !Number.isFinite(point.x) ||
            typeof point.y !== "number" || !Number.isFinite(point.y) ||
            typeof point.z !== "number" || !Number.isFinite(point.z)) {
          return json({ error: "Globus koordinatalari noto‘g‘ri." }, 400);
        }
        const vector = { x: point.x, y: point.y, z: point.z };
        const length = Math.hypot(vector.x, vector.y, vector.z);
        if (length < 0.0001 || length > 1000) {
          return json({ error: "Globus koordinatalari ruxsat etilgan oraliqda emas." }, 400);
        }
        const normalized = {
          x: Number((vector.x / length).toFixed(8)),
          y: Number((vector.y / length).toFixed(8)),
          z: Number((vector.z / length).toFixed(8))
        };
        const result = await env.DB.prepare(
          "UPDATE movies SET globe_position = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
        ).bind(JSON.stringify(normalized), movieId).run();
        if (!result.meta?.changes) {
          const exists = await env.DB.prepare("SELECT id FROM movies WHERE id = ?").bind(movieId).first();
          if (!exists) return json({ error: "Kino topilmadi." }, 404);
        }
        return json({ ok: true, id: movieId, globe_position: normalized });
      }

      // ADD MOVIE
      if (
        request.method === "POST" &&
        url.pathname === "/movies"
      ) {
        const movie = cleanMovie(await request.json());

        const result = await env.DB.prepare(
          `INSERT INTO movies (
            title, command, category, description, release_year,
            poster_url, banner_shape, polygon_points, crop_settings,
            sort_order, is_active
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            movie.title,
            movie.command,
            movie.category,
            movie.description,
            movie.release_year,
            movie.poster_url,
            movie.banner_shape,
            movie.polygon_points,
            movie.crop_settings,
            movie.sort_order,
            movie.is_active
          )
          .run();

        return json({
          ok: true,
          id: result.meta.last_row_id
        }, 201);
      }

      // UPDATE OR DELETE MOVIE
      const match = url.pathname.match(/^\/movies\/(\d+)$/);

      if (match && request.method === "PUT") {
        const id = Number(match[1]);
        if (!Number.isSafeInteger(id) || id < 1) {
          return json({ error: "Kino ID noto‘g‘ri." }, 400);
        }
        const existing = await env.DB.prepare("SELECT id FROM movies WHERE id = ?").bind(id).first();
        if (!existing) return json({ error: "Kino topilmadi." }, 404);
        const movie = cleanMovie(await request.json());

        await env.DB.prepare(
          `UPDATE movies SET
            title = ?,
            command = ?,
            category = ?,
            description = ?,
            release_year = ?,
            poster_url = ?,
            banner_shape = ?,
            polygon_points = ?,
            crop_settings = ?,
            sort_order = ?,
            is_active = ?,
            updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`
        )
          .bind(
            movie.title,
            movie.command,
            movie.category,
            movie.description,
            movie.release_year,
            movie.poster_url,
            movie.banner_shape,
            movie.polygon_points,
            movie.crop_settings,
            movie.sort_order,
            movie.is_active,
            id
          )
          .run();

        return json({ ok: true, id });
      }

      if (match && request.method === "DELETE") {
        const id = Number(match[1]);
        if (!Number.isSafeInteger(id) || id < 1) {
          return json({ error: "Kino ID noto‘g‘ri." }, 400);
        }
        const existing = await env.DB.prepare("SELECT id FROM movies WHERE id = ?").bind(id).first();
        if (!existing) return json({ error: "Kino topilmadi." }, 404);
        await env.DB.prepare("DELETE FROM movies WHERE id = ?").bind(id).run();
        return json({ ok: true });
      }

      // ADMIN LOGOUT
      if (
        request.method === "POST" &&
        url.pathname === "/admin/logout"
      ) {
        const token = (request.headers.get("Authorization") || "")
          .replace(/^Bearer\s+/i, "");

        if (token) {
          await env.DB.prepare(
            "DELETE FROM admin_sessions WHERE token_hash = ?"
          )
            .bind(await sha256(token))
            .run();
        }

        return json({ ok: true });
      }

      return json({ error: "Endpoint topilmadi." }, 404);

    } catch (error) {
      if (error instanceof SyntaxError) {
        return json({ error: "So‘rov JSON formati noto‘g‘ri." }, 400);
      }
      if (error instanceof Error && [
        "WEB_SESSION_REQUIRED",
        "WEB_SESSION_INVALID",
        "Telegram Mini App ma'lumoti topilmadi. Bot ichidan oching.",
        "Telegram tasdiqlash ma'lumoti noto'g'ri.",
        "Telegram foydalanuvchisi aniqlanmadi.",
        "Telegram sessiyasi eskirgan yoki noto'g'ri. Mini App'ni qayta oching."
      ].includes(error.message)) {
        return json({ error: "Telegram orqali kirish talab qilinadi. Qayta kiring." }, 401);
      }

      if (error instanceof Error && [
        "So‘rov ma’lumoti noto‘g‘ri.",
        "Kino nomi va bot buyrug‘i matn bo‘lishi kerak.",
        "Kino nomi yoki bot buyrug‘i noto‘g‘ri.",
        "Kino maydonlaridan biri ruxsat etilgan uzunlikdan oshdi.",
        "Chiqarilgan yil noto‘g‘ri.",
        "Saralash tartibi noto‘g‘ri.",
        "Banner koordinatalari noto‘g‘ri.",
        "Crop sozlamalari noto‘g‘ri.",
        "Crop qiymatlari ruxsat etilgan oraliqda emas.",
        "Faollik qiymati noto‘g‘ri.",
        "Kino nomi va to‘g‘ri bot buyrug‘i shart."
      ].includes(error.message)) {
        return json({ error: error.message }, 400);
      }

      if (
        String(error.message).includes("UNIQUE constraint failed")
      ) {
        return json({
          error: "Bu bot buyrug‘i allaqachon mavjud."
        }, 409);
      }

      console.error("Kino Shari admin API internal error:", error);
      await recordApiError(env, request, error);
      return json({ error: "Serverda ichki xatolik yuz berdi. Keyinroq qayta urinib ko‘ring." }, 500);
    }
  }
};
