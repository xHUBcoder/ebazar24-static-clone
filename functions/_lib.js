export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export function isAdmin(request, env) {
  const given = request.headers.get("x-admin-password") || "";
  return Boolean(env.ADMIN_PASSWORD) && given === env.ADMIN_PASSWORD;
}

export function unauthorized() {
  return json({ error: "Unauthorized" }, 401);
}

export const DEFAULT_SETTINGS = {
  store_name: "MD Store",
  phone: "01318630088",
  whatsapp: "8801318630088",
  messenger: "webitfirm",
  delivery_dhaka: "60",
  delivery_outside: "120",
  free_delivery_min: "2000",
};

let catalogReady = false;
export async function ensureCatalog(env) {
  if (catalogReady) return;
  try {
    const ready = await env.DB.prepare("SELECT value FROM settings WHERE key='_ready2'").first();
    if (ready) { catalogReady = true; return; }
  } catch {}
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS categories(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE,sort INTEGER DEFAULT 0,active INTEGER DEFAULT 1)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS sizes(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE,sort INTEGER DEFAULT 0,active INTEGER DEFAULT 1)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS colors(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE,hex TEXT DEFAULT '#16a34a',sort INTEGER DEFAULT 0,active INTEGER DEFAULT 1)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS incomplete_orders(id INTEGER PRIMARY KEY AUTOINCREMENT,session_id TEXT UNIQUE,customer_name TEXT,mobile TEXT,address TEXT,area TEXT DEFAULT 'dhaka',items TEXT DEFAULT '[]',subtotal INTEGER DEFAULT 0,delivery INTEGER DEFAULT 0,total INTEGER DEFAULT 0,ip TEXT,source TEXT DEFAULT 'store',created_at TEXT DEFAULT CURRENT_TIMESTAMP,updated_at TEXT DEFAULT CURRENT_TIMESTAMP)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS blocked_ips(ip TEXT PRIMARY KEY,reason TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS landing_pages(id INTEGER PRIMARY KEY AUTOINCREMENT,slug TEXT UNIQUE NOT NULL,title TEXT,product_id INTEGER,sections TEXT DEFAULT '[]',active INTEGER DEFAULT 1,created_at TEXT DEFAULT CURRENT_TIMESTAMP,updated_at TEXT DEFAULT CURRENT_TIMESTAMP)"),
  ]);
  try { await env.DB.prepare("ALTER TABLE orders ADD COLUMN ip TEXT").run(); } catch {}
  for (const col of ["sizes", "colors"]) {
    try { await env.DB.prepare(`ALTER TABLE products ADD COLUMN ${col} TEXT DEFAULT '[]'`).run(); } catch {}
  }
  const catCount = await env.DB.prepare("SELECT COUNT(*) AS c FROM categories").first();
  if (!catCount.c) {
    const cats = ["Fashion", "Electronics", "Home & Living", "Beauty & Personal Care"];
    for (let i = 0; i < cats.length; i++)
      await env.DB.prepare("INSERT OR IGNORE INTO categories(name,sort) VALUES(?,?)").bind(cats[i], i + 1).run();
  }
  const sizeCount = await env.DB.prepare("SELECT COUNT(*) AS c FROM sizes").first();
  if (!sizeCount.c) {
    const sizes = ["S", "M", "L", "XL", "XXL"];
    for (let i = 0; i < sizes.length; i++)
      await env.DB.prepare("INSERT OR IGNORE INTO sizes(name,sort) VALUES(?,?)").bind(sizes[i], i + 1).run();
  }
  const colorCount = await env.DB.prepare("SELECT COUNT(*) AS c FROM colors").first();
  if (!colorCount.c) {
    const colors = [["Black", "#111827"], ["White", "#ffffff"], ["Red", "#dc2626"], ["Green", "#16a34a"], ["Blue", "#2563eb"]];
    for (let i = 0; i < colors.length; i++)
      await env.DB.prepare("INSERT OR IGNORE INTO colors(name,hex,sort) VALUES(?,?,?)").bind(colors[i][0], colors[i][1], i + 1).run();
  }
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS))
    await env.DB.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)").bind(key, value).run();
  await env.DB.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('_ready2','1')").run();
  catalogReady = true;
}

export async function catalogData(env, admin = false) {
  await ensureCatalog(env);
  const where = admin ? "" : "WHERE active=1";
  const [categories, sizes, colors, settingRows] = await Promise.all([
    env.DB.prepare(`SELECT * FROM categories ${where} ORDER BY sort,id`).all(),
    env.DB.prepare(`SELECT * FROM sizes ${where} ORDER BY sort,id`).all(),
    env.DB.prepare(`SELECT * FROM colors ${where} ORDER BY sort,id`).all(),
    env.DB.prepare("SELECT key,value FROM settings").all(),
  ]);
  const settings = { ...DEFAULT_SETTINGS };
  for (const row of settingRows.results) if (!row.key.startsWith("_")) settings[row.key] = row.value;
  return { categories: categories.results, sizes: sizes.results, colors: colors.results, settings };
}

export function clientIp(request) {
  return request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
}

export async function isBlocked(env, ip) {
  if (!ip) return false;
  try {
    const row = await env.DB.prepare("SELECT ip FROM blocked_ips WHERE ip=?").bind(ip).first();
    return Boolean(row);
  } catch { return false; }
}
