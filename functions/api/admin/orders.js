import { json, isAdmin, unauthorized } from "../../_lib.js";

export async function onRequestGet({ request, env }) {
  if (!isAdmin(request, env)) return unauthorized();
  const { results: orders } = await env.DB.prepare(
    "SELECT * FROM orders ORDER BY id DESC LIMIT 200"
  ).all();
  for (const order of orders) {
    const { results } = await env.DB.prepare(
      "SELECT product_name,price,qty FROM order_items WHERE order_id=?"
    ).bind(order.id).all();
    order.items = results;
  }
  return json({ orders });
}

export async function onRequestPost({ request, env }) {
  if (!isAdmin(request, env)) return unauthorized();
  const b = await request.json().catch(() => ({}));
  const allowed = ["pending", "confirmed", "delivered", "cancelled"];
  if (!b.id || !allowed.includes(b.status)) return json({ error: "Valid id and status required" }, 400);
  await env.DB.prepare("UPDATE orders SET status=? WHERE id=?")
    .bind(b.status, parseInt(b.id, 10)).run();
  return json({ ok: true });
}
