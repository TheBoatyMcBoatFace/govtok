// src/worker.js
import * as subscribe from "../functions/api/subscribe.js";
//import * as events from "../functions/api/events.js";
import * as stats from "../functions/api/stats.js";
import * as contact from "../functions/api/contact.js";
import * as submission from "../functions/api/submission.js";

function withCommonHeaders(resp) {
  if (!(resp instanceof Response)) {
    if (resp && typeof resp === "object") {
      return new Response(JSON.stringify(resp), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("Not found", { status: 404 });
  }
  const h = new Headers(resp.headers || {});
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("Permissions-Policy", "geolocation=(), microphone=()");
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set("Cross-Origin-Resource-Policy", "cross-origin");
  return new Response(resp.body, { status: resp.status ?? 200, headers: h });
}

function pickHandler(mod, method) {
  if (method === "GET"     && typeof mod.onRequestGet      === "function") return mod.onRequestGet;
  if (method === "POST"    && typeof mod.onRequestPost     === "function") return mod.onRequestPost;
  if (method === "OPTIONS" && typeof mod.onRequestOptions  === "function") return mod.onRequestOptions;
  if (typeof mod.onRequest === "function") return mod.onRequest;
  if (typeof mod.fetch     === "function") return ({ request, env, ctx }) => mod.fetch(request, env, ctx);
  return null;
}

async function call(mod, method, args) {
  const handler = pickHandler(mod, method);
  if (!handler) {
    if (method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": args.request.headers.get("Origin") || "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization",
          "Vary": "Origin",
        },
      });
    }
    return new Response(JSON.stringify({ error: "Handler not implemented" }), {
      status: 501,
      headers: { "content-type": "application/json" },
    });
  }
  return handler(args);
}

export default {
  async fetch(request, env, ctx) {
    try {
      const { pathname } = new URL(request.url);

      if (pathname === "/api/subscribe" && (request.method === "POST" || request.method === "OPTIONS")) {
        return withCommonHeaders(await call(subscribe, request.method, { request, env, ctx }));
      }
      // TODO: reenable later for whatever
      // if (pathname === "/api/events" && (request.method === "POST" || request.method === "OPTIONS")) {
        // return withCommonHeaders(await call(events, request.method, { request, env, ctx }));
      // }
      if (pathname === "/api/contact" && (request.method === "POST" || request.method === "OPTIONS")) {
        return withCommonHeaders(await call(contact, request.method, { request, env, ctx }));
      }
      if (pathname === "/api/submission" && (request.method === "POST" || request.method === "OPTIONS")) {
          return withCommonHeaders(await call(submission, request.method, { request, env, ctx }));
      }
      if (pathname === "/api/stats" && (request.method === "GET" || request.method === "OPTIONS")) {
        return withCommonHeaders(await call(stats, request.method, { request, env, ctx }));
      }

      // Let Pages/Assets handle everything else
      return new Response(null, { status: 404 });
    } catch (err) {
      console.error("Worker error:", err);
      return new Response(JSON.stringify({ error: "Server error" }), {
        status: 500,
        headers: { "content-type": "application/json" },
      });
    }
  },
};
