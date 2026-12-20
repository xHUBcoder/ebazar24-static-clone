import { json, isAdmin, unauthorized, ensureCatalog } from "../../_lib.js";

export async function onRequestGet({ request, env }) {
  if (!isAdmin(request, env)) return unauthorized();
  await ensureCatalog(env);
  const { results } = await env.DB.prepare("SELECT * FROM blocked_ips ORDER BY created_at DESC").all();
  return json({ blocked: results });
}

export async function onRequestPost({ request, env }) {
  if (!isAdmin(request, env)) return unauthorized();
  await ensureCatalog(env);
  const b = await request.json().catch(() => ({}));
  const ip = String(b.ip || "").trim().slice(0, 60);
  if (!ip) return json({ error: "IP required" }, 400);
  if (b.action === "unblock") {
    await env.DB.prepare("DELETE FROM blocked_ips WHERE ip=?").bind(ip).run();
  } else {
    await env.DB.prepare("INSERT OR REPLACE INTO blocked_ips(ip,reason) VALUES(?,?)")
      .bind(ip, String(b.reason || "Blocked by admin").slice(0, 200)).run();
  }
  const { results } = await env.DB.prepare("SELECT * FROM blocked_ips ORDER BY created_at DESC").all();
  return json({ ok: true, blocked: results });
}
