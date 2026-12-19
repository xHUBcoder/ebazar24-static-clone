export async function onRequestGet({ request, env }) {
  const id = parseInt(new URL(request.url).searchParams.get("id"), 10);
  if (!id) return new Response("Not found", { status: 404 });
  const row = await env.DB.prepare(
    "SELECT data, content_type FROM product_images WHERE id = ?"
  ).bind(id).first();
  if (!row) return new Response("Not found", { status: 404 });
  const binary = atob(row.data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Response(bytes, {
    headers: {
      "Content-Type": row.content_type || "image/jpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
