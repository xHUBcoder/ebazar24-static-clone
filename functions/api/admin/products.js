import { json, isAdmin, unauthorized, ensureCatalog } from "../../_lib.js";

export async function onRequestGet({ request, env }) {
  if (!isAdmin(request, env)) return unauthorized();
  await ensureCatalog(env);
  const { results } = await env.DB.prepare(
    `SELECT p.id,p.name,p.category,p.price,p.old_price,p.emoji,p.active,p.sizes,p.colors,
      (SELECT GROUP_CONCAT(id) FROM (SELECT id FROM product_images WHERE product_id = p.id ORDER BY sort, id)) AS image_ids
     FROM products p ORDER BY p.id`
  ).all();
  for (const p of results) {
    p.image_ids = p.image_ids ? p.image_ids.split(",").map(Number) : [];
    try { p.sizes = JSON.parse(p.sizes || "[]"); } catch { p.sizes = []; }
    try { p.colors = JSON.parse(p.colors || "[]"); } catch { p.colors = []; }
  }
  return json({ products: results });
}

export async function onRequestPost({ request, env }) {
  if (!isAdmin(request, env)) return unauthorized();
  await ensureCatalog(env);
  const b = await request.json().catch(() => ({}));
  const name = String(b.name || "").trim();
  const category = String(b.category || "").trim();
  const price = parseInt(b.price, 10);
  if (!name || !category || !(price > 0)) return json({ error: "Name, category and price required" }, 400);
  const oldPrice = parseInt(b.old_price, 10) || 0;
  const emoji = String(b.emoji || "🛍️").slice(0, 8);
  const cleanList = v => JSON.stringify((Array.isArray(v) ? v : []).map(x => String(x).slice(0, 40)).slice(0, 30));
  const sizes = cleanList(b.sizes), colors = cleanList(b.colors);
  let productId;
  if (b.id) {
    productId = parseInt(b.id, 10);
    await env.DB.prepare(
      "UPDATE products SET name=?,category=?,price=?,old_price=?,emoji=?,active=?,sizes=?,colors=? WHERE id=?"
    ).bind(name, category, price, oldPrice, emoji, b.active === 0 ? 0 : 1, sizes, colors, productId).run();
  } else {
    const r = await env.DB.prepare(
      "INSERT INTO products(name,category,price,old_price,emoji,active,sizes,colors) VALUES(?,?,?,?,?,?,?,?)"
    ).bind(name, category, price, oldPrice, emoji, b.active === 0 ? 0 : 1, sizes, colors).run();
    productId = r.meta.last_row_id;
  }
  if (Array.isArray(b.delete_image_ids)) {
    for (const imageId of b.delete_image_ids.slice(0, 20)) {
      await env.DB.prepare("DELETE FROM product_images WHERE id=? AND product_id=?")
        .bind(parseInt(imageId, 10), productId).run();
    }
  }
  if (Array.isArray(b.images)) {
    for (const image of b.images.slice(0, 8)) {
      const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(image || ""));
      if (!match || match[2].length > 1800000) continue;
      await env.DB.prepare(
        "INSERT INTO product_images(product_id,data,content_type) VALUES(?,?,?)"
      ).bind(productId, match[2], match[1]).run();
    }
  }
  return json({ ok: true, id: productId }, b.id ? 200 : 201);
}

export async function onRequestDelete({ request, env }) {
  if (!isAdmin(request, env)) return unauthorized();
  const url = new URL(request.url);
  const id = parseInt(url.searchParams.get("id"), 10);
  if (!id) return json({ error: "id required" }, 400);
  await env.DB.prepare("DELETE FROM product_images WHERE product_id=?").bind(id).run();
  await env.DB.prepare("DELETE FROM products WHERE id=?").bind(id).run();
  return json({ ok: true });
}
