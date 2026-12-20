import { json, ensureCatalog } from "../_lib.js";

export async function onRequestGet({ request, env }) {
  await ensureCatalog(env);
  const slug = new URL(request.url).searchParams.get("slug") || "";
  const page = await env.DB.prepare("SELECT * FROM landing_pages WHERE slug=? AND active=1").bind(slug).first();
  if (!page) return json({ error: "Landing page not found" }, 404);
  try { page.sections = JSON.parse(page.sections || "[]"); } catch { page.sections = []; }
  let product = null;
  if (page.product_id) {
    product = await env.DB.prepare(
      `SELECT p.id,p.name,p.category,p.price,p.old_price,p.emoji,p.sizes,p.colors,
        (SELECT GROUP_CONCAT(id) FROM (SELECT id FROM product_images WHERE product_id=p.id ORDER BY sort,id)) AS image_ids
       FROM products p WHERE p.id=? AND p.active=1`).bind(page.product_id).first();
    if (product) {
      product.image_ids = product.image_ids ? product.image_ids.split(",").map(Number) : [];
      try { product.sizes = JSON.parse(product.sizes || "[]"); } catch { product.sizes = []; }
      try { product.colors = JSON.parse(product.colors || "[]"); } catch { product.colors = []; }
    }
  }
  return json({ page, product });
}
