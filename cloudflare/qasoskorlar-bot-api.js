const ALLOWED_ORIGIN = "https://akobiruzb.github.io";
function cors(origin) {
  return {
    "Access-Control-Allow-Origin": origin === ALLOWED_ORIGIN ? ALLOWED_ORIGIN : "null",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Telegram-Init-Data",
    "Vary": "Origin"
  };
}
function hex(bytes) {
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function verifyTelegramInitData(initData, token) {
  if (!initData || !token) return null;
  const params = new URLSearchParams(initData);
  const receivedHash = params.get("hash");
  if (!receivedHash) return null;
  params.delete("hash");
  const checkString = [...params.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => key + "=" + value).join("\n");
  const encoder = new TextEncoder();
  const webAppKey = await crypto.subtle.importKey("raw", encoder.encode("WebAppData"),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const secret = await crypto.subtle.sign("HMAC", webAppKey, encoder.encode(token));
  const signingKey = await crypto.subtle.importKey("raw", secret,
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const calculatedHash = hex(await crypto.subtle.sign("HMAC", signingKey, encoder.encode(checkString)));
  if (calculatedHash.length !== receivedHash.length) return null;
  let diff = 0;
  for (let i = 0; i < calculatedHash.length; i++) diff |= calculatedHash.charCodeAt(i) ^ receivedHash.charCodeAt(i);
  if (diff !== 0) return null;
  const authDate = Number(params.get("auth_date"));
  const nowSeconds = Date.now() / 1000;
  if (!Number.isSafeInteger(authDate) || authDate < 1 ||
      authDate > nowSeconds + 30 || nowSeconds - authDate > 86400) return null;
  try {
    const user = JSON.parse(params.get("user") || "null");
    const validId =
      (typeof user?.id === "number" && Number.isSafeInteger(user.id) && user.id > 0) ||
      (typeof user?.id === "string" && /^\d{1,16}$/.test(user.id) &&
        Number.isSafeInteger(Number(user.id)) && Number(user.id) > 0);
    if (!user || typeof user !== "object" || Array.isArray(user) || !validId) return null;
    for (const [field, maxLength] of [
      ["first_name", 256], ["last_name", 256], ["username", 64], ["photo_url", 2048]
    ]) {
      if (user[field] !== undefined &&
          (typeof user[field] !== "string" || user[field].length > maxLength)) return null;
    }
    return user;
  } catch { return null; }
}

async function resolveWatchUser(request, env) {
  const initData = request.headers.get("X-Telegram-Init-Data") || "";
  if (initData) return verifyTelegramInitData(initData, env.TELEGRAM_BOT_TOKEN);
  const authorization = request.headers.get("Authorization") || "";
  if (!/^Bearer\s+[A-Za-z0-9_-]{32,128}$/i.test(authorization)) return null;
  try {
    const response = await fetch("https://kino-shari-admin-api.akobir-orolov2010.workers.dev/me", {
      headers: { "Authorization": authorization },
      redirect: "manual"
    });
    if (!response.ok) return null;
    const payload = await response.json();
    const id = Number(payload?.user?.id);
    if (!Number.isSafeInteger(id) || id < 1) return null;
    return { id };
  } catch {
    return null;
  }
}
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const headers = cors(origin);
    const url = new URL(request.url);
    if (url.pathname === "/setup-helper" && request.method === "GET") {
      if (!env.HELPER_BOT_TOKEN || !env.HELPER_WEBHOOK_SECRET || url.searchParams.get("key") !== env.HELPER_WEBHOOK_SECRET)
        return new Response("Unauthorized", { status: 401 });
      const webhookUrl = new URL("/helper-webhook", request.url).toString();
      const setup = await fetch("https://api.telegram.org/bot" + env.HELPER_BOT_TOKEN + "/setWebhook", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: webhookUrl, secret_token: env.HELPER_WEBHOOK_SECRET, allowed_updates: ["message"] })
      });
      const result = await setup.json();
      return Response.json(result, { status: setup.ok ? 200 : 502 });
    }
    if (url.pathname === "/helper-webhook" && request.method === "POST") {
      if (!env.HELPER_WEBHOOK_SECRET || request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.HELPER_WEBHOOK_SECRET)
        return new Response("Unauthorized", { status: 401 });
      let update;
      try { update = await request.json(); } catch { return new Response("Bad Request", { status: 400 }); }
      const message = update.message;
      const chatId = message?.chat?.id;
      const video = message?.video || message?.document;
      if (chatId && video?.file_id && env.HELPER_BOT_TOKEN) {
        const kind = message.video ? "video" : "document";
        const reply = "FILE_ID (" + kind + "):\\n" + video.file_id;
        await fetch("https://api.telegram.org/bot" + env.HELPER_BOT_TOKEN + "/sendMessage", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text: reply })
        });
      }
      return new Response("OK");
    }
    if (request.method === "OPTIONS") return new Response(null, { headers });
    if (origin !== ALLOWED_ORIGIN) return Response.json({ error: "Origin ruxsat etilmagan." }, { status: 403, headers });
    if (url.pathname !== "/watch" || request.method !== "POST")
      return Response.json({ error: "Endpoint topilmadi." }, { status: 404, headers });
    if (!env.TELEGRAM_BOT_TOKEN)
      return Response.json({ error: "TELEGRAM_BOT_TOKEN Secret sozlanmagan." }, { status: 503, headers });
    const user = await resolveWatchUser(request, env);
    if (!user) return Response.json({ error: "Telegram sessiyasi tasdiqlanmadi. Qayta kiring." }, { status: 401, headers });
    let body;
    try { body = await request.json(); } catch {
      return Response.json({ error: "So‘rov formati noto‘g‘ri." }, { status: 400, headers });
    }
    if (!body || typeof body !== "object" || Array.isArray(body) || typeof body.command !== "string") {
      return Response.json({ error: "So‘rov ma’lumoti noto‘g‘ri." }, { status: 400, headers });
    }
    const command = body.command;
    if (!/^\/[a-zA-Z0-9_]{1,64}$/.test(command))
      return Response.json({ error: "Kino buyrug‘i noto‘g‘ri." }, { status: 400, headers });
    let mapping;
    try { mapping = JSON.parse(env.VIDEO_FILE_IDS || "{}"); } catch {
      return Response.json({ error: "VIDEO_FILE_IDS JSON formati noto‘g‘ri." }, { status: 500, headers });
    }
    const fileIds = mapping[command];
    if (!Array.isArray(fileIds) || fileIds.length === 0 || fileIds.some(id => typeof id !== "string" || !id.trim()))
      return Response.json({ error: command + " uchun video file_id hali sozlanmagan." }, { status: 409, headers });
    let sent = 0;
    for (const fileId of fileIds) {
      const r = await fetch("https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/sendVideo", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: user.id, video: fileId, protect_content: true })
      });
      const result = await r.json();
      if (!r.ok || !result.ok)
        return Response.json({ error: "Telegram videoni yubora olmadi.", sent, detail: result.description || "Telegram API xatosi." }, { status: 502, headers });
      sent++;
    }
    return Response.json({ ok: true, sent }, { headers });
  }
};