// functions/random.js (for Cloudflare Pages Functions)
// or index.js if deploying as a standalone Worker

export async function onRequest(context) {
  const number = Math.random(); // 0.0 → 0.9999
  return new Response(JSON.stringify({ number }), {
    headers: { "content-type": "application/json" },
  });
}
