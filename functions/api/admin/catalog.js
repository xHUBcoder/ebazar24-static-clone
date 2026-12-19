import { json, isAdmin, unauthorized, catalogData, ensureCatalog, DEFAULT_SETTINGS } from "../../_lib.js";

const TABLES = { category: "categories", size: "sizes", color: "colors" };

export async function onRequestGet({ request, env }) {
  if (!isAdmin(request, env)) return unauthorized();
  return json(await catalogData(env, true));
}

export async function onRequestPost({ request, env }) {
  if (!isAdmin(request, env)) return unauthorized();
  await ensureCatalog(env);
  const b = await request.json().catch(() => ({}));

  if (b.type === "settings") {
    const values = b.values && typeof b.values === "object" ? b.values : {};
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (key in values)
        await env.DB.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
          .bind(key, String(values[key] ?? "").slice(0, 200)).run();
    }
    return json({ ok: true, ...(await catalogData(env, true)) });
  }

  const table = TABLES[b.type];
  if (!table) return json({ error: "Invalid type" }, 400);
  const id = parseInt(b.id, 10) || 0;

  if (b.action === "delete") {
    if (!id) return json({ error: "id required" }, 400);
    await env.DB.prepare(`DELETE FROM ${table} WHERE id=?`).bind(id).run();
    return json({ ok: true, ...(await catalogData(env, true)) });
  }

  const name = String(b.name || "").trim().slice(0, 80);
  if (!name) return json({ error: "Name required" }, 400);
  const sort = parseInt(b.sort, 10) || 0;
  const active = b.active === 0 ? 0 : 1;
  try {
    if (b.type === "color") {
      const hex = /^#[0-9a-fA-F]{6}$/.test(String(b.hex || "")) ? b.hex : "#16a34a";
      if (id) await env.DB.prepare("UPDATE colors SET name=?,hex=?,sort=?,active=? WHERE id=?").bind(name, hex, sort, active, id).run();
      else await env.DB.prepare("INSERT INTO colors(name,hex,sort,active) VALUES(?,?,?,?)").bind(name, hex, sort, active).run();
    } else if (id) {
      await env.DB.prepare(`UPDATE ${table} SET name=?,sort=?,active=? WHERE id=?`).bind(name, sort, active, id).run();
    } else {
      await env.DB.prepare(`INSERT INTO ${table}(name,sort,active) VALUES(?,?,?)`).bind(name, sort, active).run();
    }
  } catch {
    return json({ error: "এই নামে আগেই আছে" }, 400);
  }
  return json({ ok: true, ...(await catalogData(env, true)) });
}
