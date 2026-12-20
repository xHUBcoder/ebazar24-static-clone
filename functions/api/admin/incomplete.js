import { json, isAdmin, unauthorized, ensureCatalog } from "../../_lib.js";

export async function onRequestGet({ request, env }) {
  if (!isAdmin(request, env)) return unauthorized();
  await ensureCatalog(env);
  const { results } = await env.DB.prepare("SELECT * FROM incomplete_orders ORDER BY updated_at DESC, id DESC").all();
  for (const r of results) { try { r.items = JSON.parse(r.items || "[]"); } catch { r.items = []; } }
  return json({ incomplete: results });
}

export async function onRequestPost({ request, env }) {
  if (!isAdmin(request, env)) return unauthorized();
  await ensureCatalog(env);
  const b = await request.json().catch(() => ({}));
  const id = parseInt(b.id, 10);
  if (!id) return json({ error: "id required" }, 400);
  const row = await env.DB.prepare("SELECT * FROM incomplete_orders WHERE id=?").bind(id).first();
  if (!row) return json({ error: "Not found" }, 404);
  if (b.action === "delete") {
    await env.DB.prepare("DELETE FROM incomplete_orders WHERE id=?").bind(id).run();
    return json({ ok: true });
  }
  if (b.action === "complete") {
    let items = []; try { items = JSON.parse(row.items || "[]"); } catch {}
    if (!items.length) return json({ error: "এই incomplete order-এ কোনো product নেই" }, 400);
    if (!row.customer_name || !row.mobile || !row.address)
      return json({ error: "নাম, mobile আর ঠিকানা ছাড়া complete করা যাবে না" }, 400);
    const orderNo = "MD" + Date.now().toString().slice(-8);
    const inserted = await env.DB.prepare(
      "INSERT INTO orders(order_no,customer_name,mobile,address,area,subtotal,delivery,total) VALUES(?,?,?,?,?,?,?,?)"
    ).bind(orderNo, row.customer_name, row.mobile, row.address, row.area, row.subtotal, row.delivery, row.total).run();
    for (const line of items)
      await env.DB.prepare("INSERT INTO order_items(order_id,product_name,price,qty) VALUES(?,?,?,?)")
        .bind(inserted.meta.last_row_id, line.name, line.price, line.qty).run();
    await env.DB.prepare("DELETE FROM incomplete_orders WHERE id=?").bind(id).run();
    return json({ ok: true, order_no: orderNo });
  }
  return json({ error: "Invalid action" }, 400);
}
