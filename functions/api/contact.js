// functions/api/contact.js
import { EmailMessage } from "cloudflare:email";

const allowedOrigins = new Set([
  "https://govtok.us",
  "http://localhost:8788",
  "http://127.0.0.1:8788",
  "http://localhost:8787",
]);

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": allowedOrigins.has(origin) ? origin : "https://govtok.us",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

async function verifyTurnstile(secret, token, ip) {
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ secret, response: token, remoteip: ip || "" }),
  });
  const data = await res.json().catch(() => ({}));
  console.log("[contact] turnstile verify result:", JSON.stringify(data));
  return data?.success === true;
}

export async function onRequestOptions({ request }) {
  const origin = request.headers.get("Origin") || "";
  return new Response(null, { status: 204, headers: corsHeaders(origin) });
}

export async function onRequestPost({ request, env }) {
  const origin  = request.headers.get("Origin") || "";
  const headers = corsHeaders(origin);

  try {
    if (!allowedOrigins.has(origin)) {
      console.warn("[contact] blocked origin:", origin);
      return new Response(JSON.stringify({ error: "Origin not allowed" }), { status: 403, headers });
    }

    const ip  = request.headers.get("CF-Connecting-IP") || "";
    const cf  = request.cf || {};

    const data = await request.json().catch(() => ({}));
    console.log("[contact] incoming body:", data);

    const name    = (data.name || "").trim();
    const email   = (data.email || "").trim();
    const topic   = (data.topic || "").trim();
    const message = (data.message || "").trim();
    const token   = (data["cf-turnstile-response"] || data.cf_turnstile_token || "").trim();

    if (!email || !message || !topic) {
      return new Response(JSON.stringify({ error: "Email, topic, and message are required." }), { status: 400, headers });
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return new Response(JSON.stringify({ error: "Invalid email address." }), { status: 400, headers });
    }
    if (!token) {
      return new Response(JSON.stringify({ error: "Missing Turnstile token." }), { status: 400, headers });
    }

    const ok = await verifyTurnstile(env.CF_TURNSTILE_SECRET_KEY, token, ip);
    if (!ok) {
      return new Response(JSON.stringify({ error: "Verification failed." }), { status: 403, headers });
    }

    const subject = `GovTok contact: ${topic}${name ? ` — ${name}` : ""}`;
    const body =
`New contact form submission

Name: ${name || "—"}
Email: ${email}
Topic: ${topic}

Message:
${message}

—
IP: ${ip}
Country: ${cf.country || ""} | Region: ${cf.region || ""} | City: ${cf.city || ""} | TZ: ${cf.timezone || ""}`;

    // Generate unique Message-ID
    const messageId = `<${crypto.randomUUID()}@govtok.us>`;

    const raw = [
      `From: GovTok Contact <${env.FROM_EMAIL}>`,
      `To: ${env.DESTINATION_EMAIL}`,
      `Reply-To: ${email}`,
      `Subject: ${subject}`,
      `Message-ID: ${messageId}`,
      `Date: ${new Date().toUTCString()}`,
      `MIME-Version: 1.0`,
      `Content-Type: text/plain; charset=utf-8`,
      ``,
      body
    ].join("\r\n");

    console.log("[contact] sending email:", { from: env.FROM_EMAIL, to: env.DESTINATION_EMAIL, subject, messageId });

    const msg = new EmailMessage(env.FROM_EMAIL, env.DESTINATION_EMAIL, raw);
    await env.EMAIL.send(msg);

    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  } catch (err) {
    console.error("[/api/contact] error:", err);
    return new Response(JSON.stringify({ error: String(err?.message || err) }), { status: 500, headers });
  }
}
