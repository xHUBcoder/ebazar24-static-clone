import { json, catalogData, clientIp, isBlocked } from "../_lib.js";

export async function onRequestPost({ request, env }) {
  const ip = clientIp(request);
  if (await isBlocked(env, ip)) return json({ error: "আপনার IP block করা হয়েছে" }, 403);
  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  const name = String(body.name || "").trim();
  const mobile = String(body.mobile || "").trim();
  const address = String(body.address || "").trim();
  const area = body.area === "outside" ? "outside" : "dhaka";
  const items = Array.isArray(body.items) ? body.items : [];
  if (!name || !/^01\d{9}$/.test(mobile) || !address || !items.length) {
    return json({ error: "Name, valid mobile, address and items are required" }, 400);
  }
  let subtotal = 0;
  const lines = [];
  for (const item of items) {
    const qty = Math.max(1, Math.min(99, parseInt(item.qty, 10) || 1));
    const product = await env.DB.prepare(
      "SELECT id, name, price FROM products WHERE id = ? AND active = 1"
    ).bind(parseInt(item.id, 10)).first();
    if (!product) return json({ error: "Product not found" }, 400);
    subtotal += product.price * qty;
    const variant = [item.size, item.color].filter(Boolean).map(x => String(x).slice(0, 40)).join(", ");
    lines.push({ name: variant ? `${product.name} (${variant})` : product.name, price: product.price, qty });
  }
  const { settings } = await catalogData(env);
  const dDhaka = parseInt(settings.delivery_dhaka, 10) || 60;
  const dOutside = parseInt(settings.delivery_outside, 10) || 120;
  const freeMin = parseInt(settings.free_delivery_min, 10) || 2000;
  const delivery = area === "dhaka" ? (subtotal >= freeMin ? 0 : dDhaka) : dOutside;
  const total = subtotal + delivery;
  const orderNo = "MD" + Date.now().toString().slice(-8);
  const inserted = await env.DB.prepare(
    "INSERT INTO orders(order_no,customer_name,mobile,address,area,subtotal,delivery,total,ip) VALUES(?,?,?,?,?,?,?,?,?)"
  ).bind(orderNo, name, mobile, address, area, subtotal, delivery, total, ip).run();
  const orderId = inserted.meta.last_row_id;
  for (const line of lines) {
    await env.DB.prepare(
      "INSERT INTO order_items(order_id,product_name,price,qty) VALUES(?,?,?,?)"
    ).bind(orderId, line.name, line.price, line.qty).run();
  }
  if (body.session_id) { try { await env.DB.prepare("DELETE FROM incomplete_orders WHERE session_id=?").bind(String(body.session_id).slice(0, 80)).run(); } catch {} }
  return json({ order_no: orderNo, subtotal, delivery, total }, 201);
}
