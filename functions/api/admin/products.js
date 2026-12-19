import { json, isAdmin, unauthorized } from "../../_lib.js";

export async function onRequestGet({ request, env }) {
  if (!isAdmin(request, env)) return unauthorized();
  const { results } = await env.DB.prepare(
    "SELECT id,name,category,price,old_price,emoji,active FROM products ORDER BY id"
  ).all();
  return json({ products: results });
}

export async function onRequestPost({ request, env }) {
  if (!isAdmin(request, env)) return unauthorized();
  const b = await request.json().catch(() => ({}));
  const name = String(b.name || "").trim();
  const category = String(b.category || "").trim();
  const price = parseInt(b.price, 10);
  if (!name || !category || !(price > 0)) return json({ error: "Name, category and price required" }, 400);
  const oldPrice = parseInt(b.old_price, 10) || 0;
  const emoji = String(b.emoji || "🛍️").slice(0, 8);
  if (b.id) {
    await env.DB.prepare(
      "UPDATE products SET name=?,category=?,price=?,old_price=?,emoji=?,active=? WHERE id=?"
    ).bind(name, category, price, oldPrice, emoji, b.active === 0 ? 0 : 1, parseInt(b.id, 10)).run();
    return json({ ok: true, id: parseInt(b.id, 10) });
  }
  const r = await env.DB.prepare(
    "INSERT INTO products(name,category,price,old_price,emoji,active) VALUES(?,?,?,?,?,1)"
  ).bind(name, category, price, oldPrice, emoji).run();
  return json({ ok: true, id: r.meta.last_row_id }, 201);
}

export async function onRequestDelete({ request, env }) {
  if (!isAdmin(request, env)) return unauthorized();
  const url = new URL(request.url);
  const id = parseInt(url.searchParams.get("id"), 10);
  if (!id) return json({ error: "id required" }, 400);
  await env.DB.prepare("DELETE FROM products WHERE id=?").bind(id).run();
  return json({ ok: true });
}
