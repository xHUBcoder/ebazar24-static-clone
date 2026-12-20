import { json, isAdmin, unauthorized, ensureCatalog } from "../../_lib.js";

function parseSections(v) {
  const list = Array.isArray(v) ? v.slice(0, 30) : [];
  return list.map(s => ({
    type: String(s.type || "text").slice(0, 30),
    title: String(s.title || "").slice(0, 300),
    body: String(s.body || "").slice(0, 3000),
  }));
}

export async function onRequestGet({ request, env }) {
  if (!isAdmin(request, env)) return unauthorized();
  await ensureCatalog(env);
  const { results } = await env.DB.prepare("SELECT * FROM landing_pages ORDER BY id DESC").all();
  for (const r of results) { try { r.sections = JSON.parse(r.sections || "[]"); } catch { r.sections = []; } }
  return json({ pages: results });
}

export async function onRequestPost({ request, env }) {
  if (!isAdmin(request, env)) return unauthorized();
  await ensureCatalog(env);
  const b = await request.json().catch(() => ({}));
  if (b.action === "delete") {
    await env.DB.prepare("DELETE FROM landing_pages WHERE id=?").bind(parseInt(b.id, 10)).run();
    return json({ ok: true });
  }
  const slug = String(b.slug || "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  const title = String(b.title || "").trim().slice(0, 200);
  if (!slug || !title) return json({ error: "Slug আর title লাগবে" }, 400);
  const sections = JSON.stringify(parseSections(b.sections));
  const productId = parseInt(b.product_id, 10) || null;
  const active = b.active === 0 ? 0 : 1;
  try {
    if (b.id) {
      await env.DB.prepare("UPDATE landing_pages SET slug=?,title=?,product_id=?,sections=?,active=?,updated_at=CURRENT_TIMESTAMP WHERE id=?")
        .bind(slug, title, productId, sections, active, parseInt(b.id, 10)).run();
      return json({ ok: true, id: parseInt(b.id, 10), slug });
    }
    const r = await env.DB.prepare("INSERT INTO landing_pages(slug,title,product_id,sections,active) VALUES(?,?,?,?,?)")
      .bind(slug, title, productId, sections, active).run();
    return json({ ok: true, id: r.meta.last_row_id, slug }, 201);
  } catch {
    return json({ error: "এই slug-এ আগেই landing page আছে" }, 400);
  }
}
