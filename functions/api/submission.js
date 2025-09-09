// functions/api/submission.js

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" }
  });
}

function getClientIP(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("x-forwarded-for") ||
    ""
  );
}

export async function onRequestPost({ request, env }) {
  try {
    const cl = Number(request.headers.get("content-length") || 0);
    if (cl > 64_000) return json({ error: "payload too large" }, 413);

    const ua = request.headers.get("User-Agent") || "";
    const ip = getClientIP(request);
    const body = await request.json().catch(() => ({}));

    const role = String(body.role || "").trim();
    const tone = String(body.tone || "").trim();
    const issue = String(body.issue || "").trim();
    let text = String(body.text || "").trim();

    if (!role || !tone || !issue || !text) {
      return json({ error: "role, tone, issue, and text are required" }, 400);
    }

    if (text.length < 20)  return json({ error: "text too short" }, 422);
    if (text.length > 5000) text = text.slice(0, 5000);   // hard cap

    const user_line = String(body.user_line || "").trim();
    let location_json = "{}"; try { location_json = JSON.stringify(body.location || {}); } catch {}
    let utm_json = "{}";       try { utm_json       = JSON.stringify(body.utm || {}); } catch {}
    const generator_url = String(body.generator_url || request.url || "").trim();
    const referrer      = String(body.referrer || "").trim();

    await env.DB.prepare(
      `INSERT INTO copied_comments
       (role, tone, issue, location_json, user_line, text, generator_url, referrer, utm_json, ua, ip, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, datetime('now'))`
    )
    .bind(role, tone, issue, location_json, user_line, text, generator_url, referrer, utm_json, ua, ip)
    .run();

    return json({ ok: true });
  } catch (e) {
    return json({ error: String(e?.message || e) }, 500);
  }
}
