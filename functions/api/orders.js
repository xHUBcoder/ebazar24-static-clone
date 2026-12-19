import { json } from "../_lib.js";

export async function onRequestPost({ request, env }) {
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
    lines.push({ name: product.name, price: product.price, qty });
  }
  const delivery = area === "dhaka" ? (subtotal >= 2000 ? 0 : 60) : 120;
  const total = subtotal + delivery;
  const orderNo = "MD" + Date.now().toString().slice(-8);
  const inserted = await env.DB.prepare(
    "INSERT INTO orders(order_no,customer_name,mobile,address,area,subtotal,delivery,total) VALUES(?,?,?,?,?,?,?,?)"
  ).bind(orderNo, name, mobile, address, area, subtotal, delivery, total).run();
  const orderId = inserted.meta.last_row_id;
  for (const line of lines) {
    await env.DB.prepare(
      "INSERT INTO order_items(order_id,product_name,price,qty) VALUES(?,?,?,?)"
    ).bind(orderId, line.name, line.price, line.qty).run();
  }
  return json({ order_no: orderNo, subtotal, delivery, total }, 201);
}
