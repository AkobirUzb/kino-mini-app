const corsHeaders = {
  "Access-Control-Allow-Origin": "https://akobiruzb.github.io",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Telegram-Init-Data",
  "Access-Control-Max-Age": "86400"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" }
  });
}

async function sha256(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}

function cleanMovie(body) {
  const title = String(body.title || "").trim();
  const command = String(body.command || "").trim();
  if (!title || !/^\/[a-zA-Z0-9_]+$/.test(command)) {
    throw new Error("Kino nomi va to‘g‘ri bot buyrug‘i shart.");
  }
  return {
    title,
    command,
    category: String(body.category || "Other").trim() || "Other",
    description: String(body.description || "").trim(),
    release_year: body.release_year ? Number(body.release_year) : null,
    poster_url: String(body.poster_url || "").trim(),
    banner_shape: body.banner_shape === "custom" ? "custom" : "rectangle",
    polygon_points: JSON.stringify(Array.isArray(body.polygon_points) ? body.polygon_points : [[0,0],[100,0],[100,100],[0,100]]),
    crop_settings: JSON.stringify(body.crop_settings && typeof body.crop_settings === "object" ? body.crop_settings : {}),
    sort_order: Number(body.sort_order || 0),
    is_active: body.is_active === 0 ? 0 : 1
  };
}


async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
}
function hex(bytes) { return [...bytes].map(b => b.toString(16).padStart(2, "0")).join(""); }
async function telegramUser(request, env) {
  if (!env.BOT_TOKEN) throw new Error("Telegram autentifikatsiyasi sozlanmagan: BOT_TOKEN secret kerak.");
  const raw = request.headers.get("X-Telegram-Init-Data") || "";
  if (!raw) throw new Error("Telegram Mini App ma'lumoti topilmadi. Bot ichidan oching.");
  const params = new URLSearchParams(raw);
  const receivedHash = params.get("hash") || "";
  params.delete("hash");
  params.delete("signature");
  const dataCheck = [...params.entries()].sort(([a],[b]) => a.localeCompare(b)).map(([k,v]) => k + "=" + v).join("\\n");
  const secret = await hmac(new TextEncoder().encode("WebAppData"), env.BOT_TOKEN);
  const expected = hex(await hmac(secret, dataCheck));
  if (!receivedHash || expected.length !== receivedHash.length || !crypto.subtle.timingSafeEqual) {
    if (expected !== receivedHash) throw new Error("Telegram tasdiqlash ma'lumoti noto'g'ri.");
  } else {
    const a = new TextEncoder().encode(expected), b = new TextEncoder().encode(receivedHash);
    if (a.length !== b.length) throw new Error("Telegram tasdiqlash ma'lumoti noto'g'ri.");
    let diff = 0; for (let i=0;i<a.length;i++) diff |= a[i]^b[i];
    if (diff) throw new Error("Telegram tasdiqlash ma'lumoti noto'g'ri.");
  }
  const authDate = Number(params.get("auth_date") || 0);
  if (!authDate || Math.abs(Date.now()/1000-authDate) > 86400) throw new Error("Telegram sessiyasi eskirgan. Mini App'ni qayta oching.");
  const user = JSON.parse(params.get("user") || "null");
  if (!user || !user.id) throw new Error("Telegram foydalanuvchisi aniqlanmadi.");
  return user;
}
async function ensureUser(request, env) {
  const user = await telegramUser(request, env);
  await env.DB.prepare("INSERT INTO users (telegram_id, first_name, last_name, username, photo_url) VALUES (?, ?, ?, ?, ?) ON CONFLICT(telegram_id) DO UPDATE SET first_name=excluded.first_name,last_name=excluded.last_name,username=excluded.username,photo_url=excluded.photo_url,updated_at=CURRENT_TIMESTAMP")
    .bind(String(user.id), user.first_name || "", user.last_name || "", user.username || "", user.photo_url || "").run();
  return user;
}
\nasync function requireAdmin(request, env) {
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return false;
  const tokenHash = await sha256(token);
  const session = await env.DB.prepare(
    "SELECT id FROM admin_sessions WHERE token_hash = ? AND expires_at > datetime('now')"
  ).bind(tokenHash).first();
  return !!session;
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
    const url = new URL(request.url);
    try {

      if (url.pathname.startsWith("/me")) {
        const user = await ensureUser(request, env);
        if (request.method === "GET" && url.pathname === "/me") {
          const { results } = await env.DB.prepare("SELECT m.id,m.title,m.command,m.category,m.description,m.release_year,m.poster_url FROM favorites f JOIN movies m ON m.id=f.movie_id WHERE f.telegram_id=? AND m.is_active=1 ORDER BY f.created_at DESC").bind(String(user.id)).all();
          return json({ user: { id: String(user.id), first_name: user.first_name || "", last_name: user.last_name || "", username: user.username || "", photo_url: user.photo_url || "" }, favorites: results });
        }
        if (request.method === "POST" && url.pathname === "/me/favorites") {
          const body = await request.json();
          const movieId = Number(body.movie_id);
          if (!Number.isInteger(movieId) || movieId < 1) return json({ error: "Kino ID noto'g'ri." }, 400);
          const movie = await env.DB.prepare("SELECT id FROM movies WHERE id=? AND is_active=1").bind(movieId).first();
          if (!movie) return json({ error: "Kino topilmadi." }, 404);
          await env.DB.prepare("INSERT OR IGNORE INTO favorites (telegram_id,movie_id) VALUES (?,?)").bind(String(user.id),movieId).run();
          return json({ ok: true });
        }
        const favMatch = url.pathname.match(/^\\/me\\/favorites\\/(\\d+)$/);
        if (request.method === "DELETE" && favMatch) {
          await env.DB.prepare("DELETE FROM favorites WHERE telegram_id=? AND movie_id=?").bind(String(user.id),Number(favMatch[1])).run();
          return json({ ok: true });
        }
      }
\n      if (request.method === "GET" && url.pathname === "/movies") {
        const { results } = await env.DB.prepare(
          "SELECT id,title,command,category,description,release_year,poster_url,banner_shape,polygon_points,crop_settings,sort_order,is_active FROM movies WHERE is_active = 1 ORDER BY sort_order,id"
        ).all();
        const movies = results.map(m => ({
          ...m,
          polygon_points: JSON.parse(m.polygon_points || "[]"),
          crop_settings: JSON.parse(m.crop_settings || "{}")
        }));
        return json({ movies });
      }

      if (request.method === "POST" && url.pathname === "/admin/login") {
        const body = await request.json();
        if (!env.ADMIN_PASSWORD || body.password !== env.ADMIN_PASSWORD) {
          return json({ error: "Parol noto‘g‘ri." }, 401);
        }
        const token = crypto.randomUUID() + crypto.randomUUID();
        const tokenHash = await sha256(token);
        await env.DB.prepare(
          "INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?, datetime('now', '+12 hours'))"
        ).bind(tokenHash).run();
        return json({ token, expires_in: 43200 });
      }

      if (!await requireAdmin(request, env)) return json({ error: "Admin login talab qilinadi." }, 401);

      if (request.method === "POST" && url.pathname === "/movies") {
        const movie = cleanMovie(await request.json());
        const result = await env.DB.prepare(
          "INSERT INTO movies (title,command,category,description,release_year,poster_url,banner_shape,polygon_points,crop_settings,sort_order,is_active) VALUES (?,?,?,?,?,?,?,?,?,?,?)"
        ).bind(movie.title,movie.command,movie.category,movie.description,movie.release_year,movie.poster_url,movie.banner_shape,movie.polygon_points,movie.crop_settings,movie.sort_order,movie.is_active).run();
        return json({ ok: true, id: result.meta.last_row_id }, 201);
      }

      const match = url.pathname.match(/^\/movies\/(\d+)$/);
      if (match && request.method === "PUT") {
        const id = Number(match[1]);
        const movie = cleanMovie(await request.json());
        await env.DB.prepare(
          "UPDATE movies SET title=?,command=?,category=?,description=?,release_year=?,poster_url=?,banner_shape=?,polygon_points=?,crop_settings=?,sort_order=?,is_active=?,updated_at=CURRENT_TIMESTAMP WHERE id=?"
        ).bind(movie.title,movie.command,movie.category,movie.description,movie.release_year,movie.poster_url,movie.banner_shape,movie.polygon_points,movie.crop_settings,movie.sort_order,movie.is_active,id).run();
        return json({ ok: true, id });
      }
      if (match && request.method === "DELETE") {
        await env.DB.prepare("DELETE FROM movies WHERE id = ?").bind(Number(match[1])).run();
        return json({ ok: true });
      }

      if (request.method === "POST" && url.pathname === "/admin/logout") {
        const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
        if (token) await env.DB.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").bind(await sha256(token)).run();
        return json({ ok: true });
      }

      return json({ error: "Endpoint topilmadi." }, 404);
    } catch (error) {
      if (String(error.message).includes("UNIQUE constraint failed")) return json({ error: "Bu bot buyrug‘i allaqachon mavjud." }, 409);
      return json({ error: error.message || "Server xatosi." }, 400);
    }
  }
};
