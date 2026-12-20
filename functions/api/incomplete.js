import { json, ensureCatalog, catalogData, clientIp, isBlocked } from "../_lib.js";

export async function onRequestPost({ request, env }) {
  await ensureCatalog(env);
  const ip = clientIp(request);
  if (await isBlocked(env, ip)) return json({ error: "Blocked" }, 403);
  const b = await request.json().catch(() => ({}));
  const sessionId = String(b.session_id || "").slice(0, 80);
  if (!sessionId) return json({ error: "session required" }, 400);
  const name = String(b.name || "").trim().slice(0, 120);
  const mobile = String(b.mobile || "").trim().slice(0, 20);
  const address = String(b.address || "").trim().slice(0, 400);
  if (!name && !mobile && !address) return json({ ok: true, skipped: true });
  const area = b.area === "outside" ? "outside" : "dhaka";
  const items = Array.isArray(b.items) ? b.items.slice(0, 30) : [];
  let subtotal = 0; const lines = [];
  for (const item of items) {
    const qty = Math.max(1, Math.min(99, parseInt(item.qty, 10) || 1));
    const product = await env.DB.prepare("SELECT id,name,price FROM products WHERE id=? AND active=1")
      .bind(parseInt(item.id, 10)).first();
    if (!product) continue;
    const variant = [item.size, item.color].filter(Boolean).map(x => String(x).slice(0, 40)).join(", ");
    subtotal += product.price * qty;
    lines.push({ id: product.id, name: variant ? `${product.name} (${variant})` : product.name, price: product.price, qty, size: item.size || "", color: item.color || "" });
  }
  const { settings } = await catalogData(env);
  const delivery = !lines.length ? 0 : area === "dhaka"
    ? (subtotal >= (parseInt(settings.free_delivery_min, 10) || 2000) ? 0 : (parseInt(settings.delivery_dhaka, 10) || 60))
    : (parseInt(settings.delivery_outside, 10) || 120);
  await env.DB.prepare(
    `INSERT INTO incomplete_orders(session_id,customer_name,mobile,address,area,items,subtotal,delivery,total,ip,source,updated_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)
     ON CONFLICT(session_id) DO UPDATE SET customer_name=excluded.customer_name,mobile=excluded.mobile,
       address=excluded.address,area=excluded.area,items=excluded.items,subtotal=excluded.subtotal,
       delivery=excluded.delivery,total=excluded.total,ip=excluded.ip,source=excluded.source,updated_at=CURRENT_TIMESTAMP`
  ).bind(sessionId, name, mobile, address, area, JSON.stringify(lines), subtotal, delivery, subtotal + delivery, ip, String(b.source || "store").slice(0, 80)).run();
  return json({ ok: true });
}
