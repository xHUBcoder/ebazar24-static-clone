import { json } from "../_lib.js";

export async function onRequestGet({ env }) {
  const { results } = await env.DB.prepare(
    "SELECT id, name, category, price, old_price, emoji FROM products WHERE active = 1 ORDER BY id"
  ).all();
  return json({ products: results });
}
