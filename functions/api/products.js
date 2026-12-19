import { json, ensureCatalog } from "../_lib.js";

export async function onRequestGet({ env }) {
  await ensureCatalog(env);
  const { results } = await env.DB.prepare(
    `SELECT p.id, p.name, p.category, p.price, p.old_price, p.emoji, p.sizes, p.colors,
      (SELECT GROUP_CONCAT(id) FROM (SELECT id FROM product_images WHERE product_id = p.id ORDER BY sort, id)) AS image_ids
     FROM products p WHERE p.active = 1 ORDER BY p.id`
  ).all();
  for (const p of results) {
    p.image_ids = p.image_ids ? p.image_ids.split(",").map(Number) : [];
    try { p.sizes = JSON.parse(p.sizes || "[]"); } catch { p.sizes = []; }
    try { p.colors = JSON.parse(p.colors || "[]"); } catch { p.colors = []; }
  }
  return json({ products: results });
}
