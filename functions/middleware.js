export async function onRequest(context) {
  const { request, env, next } = context;

  const resp = await next();

  const origin = request.headers.get("Origin") || "";
  const allow =
    env.CORS_ORIGIN === "*" ||
    (env.CORS_ORIGIN && origin && origin === env.CORS_ORIGIN);

  const headers = new Headers(resp.headers);
  if (allow) {
    headers.set("Access-Control-Allow-Origin", origin || env.CORS_ORIGIN || "*");
    headers.set("Vary", "Origin");
    headers.set("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type");
  }

  // security-ish
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "geolocation=(), microphone=()");
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Cross-Origin-Resource-Policy", "cross-origin");

  return new Response(await resp.text(), {
    status: resp.status,
    headers
  });
}

// Handle preflight *generically* so each API doesn’t need to
export const onRequestOptions = async ({ request, env }) => {
  const origin = request.headers.get("Origin") || "";
  const headers = new Headers({
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  if (env.CORS_ORIGIN === "*" || origin === env.CORS_ORIGIN) {
    headers.set("Access-Control-Allow-Origin", origin || env.CORS_ORIGIN || "*");
    headers.set("Vary", "Origin");
  }
  return new Response(null, { status: 204, headers });
};
