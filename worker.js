const corsHeaders = {
  "Access-Control-Allow-Origin": "https://akobiruzb.github.io",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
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

async function requireAdmin(request, env) {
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
      if (request.method === "GET" && url.pathname === "/movies") {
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
