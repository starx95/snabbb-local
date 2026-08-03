function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const allowed = new Set([
    "https://inventory.mrburstudio.com",
    "https://sso.mrburstudio.com",
  ]);

  return {
    "Access-Control-Allow-Origin": allowed.has(origin) ? origin : "https://inventory.mrburstudio.com",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

export default {
  async fetch(request, env) {
    const headers = corsHeaders(request);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    // Example route
    const url = new URL(request.url);
    if (url.pathname === "/api/inventory/sign-up") {
      if (request.method !== "POST") {
        return new Response("Method Not Allowed", { status: 405, headers });
      }

      const body = await request.json();

      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json", ...headers },
      });
    }

    return new Response("Not Found", { status: 404, headers });
  },
};