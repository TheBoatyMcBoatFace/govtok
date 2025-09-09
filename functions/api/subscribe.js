// functions/api/subscribe.js

// ---------- helpers ----------
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function getClientIP(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("x-forwarded-for") ||
    ""
  );
}

async function parseBody(request) {
  const data = await request.json();
  console.log("[subscribe] incoming body keys:", Object.keys(data || {}));

  const email = String(data.email || "").trim();
  if (!email) return { error: "Missing email" };

  const name       = String(data.name || email.split("@")[0]).trim();
  const zip        = String(data.zip || "").trim();
  const utm        = (data.utm && typeof data.utm === "object") ? data.utm : {};
  const referrer   = String(data.referrer || "").trim();
  const signup_url = String(data.signup_url || request.url).trim();

  // ✅ accept all common token field names; prefer the hyphenated key
  const cfToken =
    String(
      data["cf-turnstile-response"] ||
      data.cf_turnstile_token ||
      data.cfTurnstileToken ||
      ""
    ).trim();

  return { email, name, zip, utm, referrer, signup_url, cfToken };
}

async function verifyTurnstile({ secret, token, ip }) {
  console.log("[subscribe] turnstile: verifying");
  const res = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      body: new URLSearchParams({
        secret: secret || "",
        response: token || "",
        remoteip: ip || "",
      }),
      headers: { "content-type": "application/x-www-form-urlencoded" },
    }
  );

  const text = await res.text();
  let parsed = {};
  try { parsed = JSON.parse(text); } catch {}

  console.log("[subscribe] turnstile status:", res.status, "body:", text);
  // Return both success flag and any error codes for clearer responses
  return { ok: parsed?.success === true, codes: parsed?.["error-codes"] || [] };
}

async function saveSignupToD1(env, { email, zip, signup_ip, signup_url, referrer, utm }) {
  console.log("[subscribe] d1: insert start");
  await env.DB
    .prepare(
      `INSERT INTO signups (email, zip, signup_ip, signup_url, referrer, utm_json, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, datetime('now'))`
    )
    .bind(email, zip, signup_ip, signup_url, referrer, JSON.stringify(utm || {}))
    .run();
  console.log("[subscribe] d1: insert ok");
}

function resolveLists(env) {
  let lists = [3];
  try {
    if (env.EMAIL_LISTS) lists = JSON.parse(env.EMAIL_LISTS);
  } catch (e) {
    console.log("[subscribe] EMAIL_LISTS parse error, using default [3]:", String(e));
  }
  console.log("[subscribe] lists:", lists);
  return lists;
}

function buildLM(env) {
  const apiUser  = env.EMAIL_API_USER;
  const apiToken = env.EMAIL_API_TOKEN;
  const baseRaw  = (env.EMAIL_API_URL || "").trim().replace(/\/+$/, "");

  if (!baseRaw) throw new Error("EMAIL_API_URL is not set");
  if (!/^https?:\/\//i.test(baseRaw)) {
    throw new Error(`EMAIL_API_URL must include scheme, e.g. https://example.com (got: ${baseRaw})`);
  }
  if (!apiUser || !apiToken) {
    throw new Error("EMAIL_API_USER and EMAIL_API_TOKEN must be set");
  }

  const auth = "Basic " + btoa(`${apiUser}:${apiToken}`);
  return { auth, base: baseRaw };
}

async function lmCreateOrUpsert({ auth, base }, payload) {
  const outcome = { attempted: false, created: false, upserted: false, error: false };

  console.log("[subscribe] listmonk: POST /api/subscribers payload:", JSON.stringify(payload));
  try {
    const createResp = await fetch(`${base}/api/subscribers`, {
      method: "POST",
      headers: {
        "Authorization": auth,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const createText = await createResp.text();
    console.log("[subscribe] listmonk: POST status:", createResp.status, "body:", createText);
    outcome.attempted = true;

    if (createResp.ok) {
      outcome.created = true;
      return outcome;
    }

    if (createResp.status !== 409) {
      outcome.error = true;
      outcome.details = "Create failed";
      outcome.response = createText;
      return outcome;
    }

    // Duplicate -> look up id, then add to lists
    console.log("[subscribe] duplicate subscriber, performing upsert to lists");

    const safeEmail = payload.email.replace(/'/g, "''");
    const query = encodeURIComponent(`subscribers.email = '${safeEmail}'`);

    const lookupUrl = `${base}/api/subscribers?query=${query}&per_page=1`;
    console.log("[subscribe] listmonk: GET", lookupUrl);

    const lookupResp = await fetch(lookupUrl, { headers: { Authorization: auth } });
    const lookupText = await lookupResp.text();
    console.log("[subscribe] listmonk: GET status:", lookupResp.status, "body:", lookupText);

    if (!lookupResp.ok) {
      outcome.error = true;
      outcome.details = "Lookup failed";
      outcome.response = lookupText;
      return outcome;
    }

    let lookupJson = {};
    try { lookupJson = JSON.parse(lookupText); } catch {}

    const id = lookupJson?.data?.results?.[0]?.id;
    if (!id) {
      outcome.error = true;
      outcome.details = "Duplicate but subscriber id not found";
      return outcome;
    }

    const listsPayload = {
      ids: [id],
      action: "add",
      target_list_ids: payload.lists,
      status: "unconfirmed",
    };
    console.log("[subscribe] listmonk: PUT /api/subscribers/lists payload:", JSON.stringify(listsPayload));

    const listsResp = await fetch(`${base}/api/subscribers/lists`, {
      method: "PUT",
      headers: {
        Authorization: auth,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(listsPayload),
    });

    const listsText = await listsResp.text();
    console.log("[subscribe] listmonk: PUT status:", listsResp.status, "body:", listsText);

    if (listsResp.ok) {
      outcome.upserted = true;
    } else {
      outcome.error = true;
      outcome.details = "List update failed";
      outcome.response = listsText;
    }
  } catch (e) {
    console.log("[subscribe] listmonk exception:", String(e?.stack || e));
    outcome.error = true;
    outcome.details = "Exception during Listmonk interaction";
  }

  return outcome;
}

// ---------- entry ----------
export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    console.log("[subscribe] start");

    // parse input
    const parsed = await parseBody(request);
    if (parsed.error) return json({ error: parsed.error }, 400);

    const { email, name, zip, utm, referrer, signup_url, cfToken } = parsed;

    // request-derived
    const signup_ip = getClientIP(request);
    console.log("[subscribe] client ip:", signup_ip);

    // Turnstile verify (uses unified token names + returns codes)
    const v = await verifyTurnstile({
      secret: env.CF_TURNSTILE_SECRET_KEY,  // <-- ensure this matches your dashboard secret
      token: cfToken,
      ip: signup_ip,
    });
    if (!v.ok) {
      return json({ error: "Turnstile verification failed", codes: v.codes }, 400);
    }

    // D1 save (always done)
    await saveSignupToD1(env, { email, zip, signup_ip, signup_url, referrer, utm });

    // Listmonk (soft-fail)
    const lists = resolveLists(env);
    const { auth, base } = buildLM(env);
    console.log("[subscribe] listmonk base:", base);
    const lmPayload = {
      email,
      name,
      status: "enabled",
      lists,
      attribs: {
        zip,
        signup_meta: { signup_ip, signup_url, referrer, utm },
      },
    };

    const lmOutcome = await lmCreateOrUpsert({ auth, base }, lmPayload);

    if (lmOutcome.error) {
      console.log("[subscribe] SOFT-FAIL: proceeding despite Listmonk issue:", JSON.stringify(lmOutcome));
      return json({ ok: true, listmonk: lmOutcome });
    }

    return json({ ok: true, listmonk: lmOutcome });
  } catch (err) {
    console.log("[subscribe] exception:", String(err?.stack || err));
    return json({ error: String(err?.message || err) }, 500);
  }
}
