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
