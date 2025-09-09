/* --------------------------------------------------------------
   Share page — templates-first, param-aware (defensive)
   Works with either:
     { script:{}, caption:{}, defaults:{}, hashtags:{} }
   or:
     { templates:{script:{}, caption:{}}, defaults:{}, hashtags:{} }
   Uses URL params: ?role=&issue=&state=&region=&user=
   -------------------------------------------------------------- */
document.addEventListener("DOMContentLoaded", () => {
  const $   = (s) => document.querySelector(s);
  const tc  = (s="") => s.replace(/[-_]/g," ").replace(/\b\w/g, m => m.toUpperCase()).trim();
  const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();
  const pick  = (a) => (Array.isArray(a) && a.length ? a[(Math.random()*a.length)|0] : "");
  const normArr = (v) => Array.isArray(v) ? v : (typeof v === "string" && v.trim() ? [v] : []);
  const firstNonEmpty = (...arrs) => {
    for (const a of arrs) if (Array.isArray(a) && a.length) return a;
    return [];
  };

  // URL params
  const q = new URLSearchParams(location.search);
  const roleId   = clean(q.get("role"));
  const issueId  = clean(q.get("issue"));
  const state    = clean(q.get("state"));
  const regionId = clean(q.get("region"));
  const userLine = clean(q.get("user"));
  const hasParams = !!(roleId || issueId || state || regionId || userLine);

  Promise.all([
    fetch("/assets/seeds/share.config.json", { cache: "no-store" })
      .then(r => r.ok ? r.json() : Promise.reject(new Error("share.config.json not found")))
      .catch(err => { console.warn("[share] config load failed:", err); return null; }),
    fetch("/assets/seeds/regions.json", { cache: "no-store" })
      .then(r => r.ok ? r.json() : ({}))
      .catch(() => ({})),
    fetch("/assets/seeds/issues.json", { cache: "no-store" })
      .then(r => r.ok ? r.json() : ({}))
      .catch(() => ({})),
    roleId
      ? fetch(`/assets/seeds/roles/${roleId}.json`, { cache: "no-store" })
          .then(r => r.ok ? r.json() : ({}))
          .catch(() => ({}))
      : Promise.resolve({})
  ]).then(([cfgRaw, regions, issues, roleMeta]) => {
    if (!cfgRaw) return hardHydrate();

    // Accept flat or nested
    const root = cfgRaw.templates || cfgRaw;

    // Consolidated, non-empty defaults (fixes earlier short-circuit bug)
    const cfg = {
      script: {
        scripts_param_aware: normArr(root?.script?.scripts_param_aware),
        cta_short: root?.script?.cta_short || ""
      },
      caption: { patterns: normArr(root?.caption?.patterns) },
      defaults: {
        random_scripts  : firstNonEmpty(normArr(cfgRaw?.defaults?.random_scripts),  normArr(root?.defaults?.random_scripts)),
        random_captions : firstNonEmpty(normArr(cfgRaw?.defaults?.random_captions), normArr(root?.defaults?.random_captions)),
        script          : (cfgRaw?.defaults?.script   || root?.defaults?.script   || "").toString(),
        caption         : (cfgRaw?.defaults?.caption  || root?.defaults?.caption  || "").toString(),
        role_label      : (cfgRaw?.defaults?.role_label || root?.defaults?.role_label || "").toString(),
        location        : (cfgRaw?.defaults?.location || root?.defaults?.location || "").toString(),
        personal        : (cfgRaw?.defaults?.personal || root?.defaults?.personal || "").toString()
      },
      hashtags: cfgRaw?.hashtags || root?.hashtags || {}
    };

    // Build a friendly location phrase (region → article + label; else state; else default)
    function regionToPhrase(id) {
      if (!id) return "";
      // Prefer groups (article + label)
      const grp = regions?.groups?.[id];
      if (grp && grp.label) return `in ${grp.article ? grp.article + " " : ""}${grp.label}`;
      // Fallback: items list
      const item = Array.isArray(regions?.items) ? regions.items.find(x => x.id === id && x.kind === "region") : null;
      if (item?.label) return `in ${item.label}`;
      return "";
    }
    let location_phrase = "";
    if (regionId) location_phrase = regionToPhrase(regionId);
    else if (state) location_phrase = `in ${state}`;
    else if (cfg.defaults.location) location_phrase = cfg.defaults.location;

    // Light context — ONLY safe fields
    const ctx = {
      role_label       : roleMeta?.label || (roleId ? tc(roleId) : (cfg.defaults.role_label || "")),
      issue_label      : issues?.[issueId]?.label || (issueId ? tc(issueId) : ""), // keep blank if unknown; templates can pipe with ||fallback
      location_phrase,
      location_clause  : location_phrase, // backward-compat
      personalized_line: userLine || cfg.defaults.personal || "",
      cta_short        : cfg.script.cta_short || "comment NOW — link in bio.",
      hashtags         : buildHashtags(cfg.hashtags)
    };

    // Render
    let script = "";
    let caption = "";

    // If we have any param context and patterns, try the param-aware scripts
    if (hasParams && cfg.script.scripts_param_aware.length) {
      script = renderTemplate(pick(cfg.script.scripts_param_aware), ctx).trim();
      // Only use caption patterns if we have an issue_label; otherwise prefer random captions (avoids "Support our  • …")
      if (ctx.issue_label && cfg.caption.patterns.length) {
        caption = renderTemplate(pick(cfg.caption.patterns), ctx).trim();
      }
    }

    // Fallbacks — ALWAYS produce something
    if (!script) {
      if (cfg.defaults.random_scripts.length) {
        script = renderTemplate(pick(cfg.defaults.random_scripts), ctx).trim();
      }
      if (!script && cfg.defaults.script) {
        script = renderTemplate(cfg.defaults.script, ctx).trim();
      }
      if (!script) {
        script = "Roads spark fires and muddy headwaters. Keep roadless protections strong — comment today (link in bio).";
        console.warn("[share] Using hard fallback script.");
      }
    }

    if (!caption) {
      if (cfg.defaults.random_captions.length) {
        caption = renderTemplate(pick(cfg.defaults.random_captions), ctx).trim();
      }
      if (!caption && cfg.defaults.caption) {
        caption = renderTemplate(cfg.defaults.caption, ctx).trim();
      }
      if (!caption) {
        caption = `Protect headwaters & habitats. ${ctx.hashtags || "#RoadlessRule #GovTok"}`;
        console.warn("[share] Using hard fallback caption.");
      }
    }

    hydrate({ script, caption });
    wireCopy();
    wireTikTok();
  });

  /* ---------- helpers ---------- */

  function renderTemplate(tpl, map) {
    if (!tpl) return "";
    // Supports {{token}} and {{token||fallback}}
    return String(tpl).replace(/{{\s*([^}]+)\s*}}/g, (_, expr) => {
      const [key, fb=""] = expr.split("||").map(s => s.trim());
      const val = (map[key] ?? "").toString().trim();
      return val || fb || "";
    });
  }

  function buildHashtags(h) {
    const global = h?.global || [];
    const max    = h?.limits?.max_caption_hashtags ?? 5;
    const seen   = new Set(); const out = [];
    for (let t of global) {
      t = String(t || "").trim(); if (!t) continue;
      if (t[0] !== "#") t = "#"+t;
      const k = t.toLowerCase();
      if (!seen.has(k)) { seen.add(k); out.push(t); }
      if (out.length >= max) break;
    }
    return out.join(" ");
  }

  function hydrate({ script = "", caption = "" }) {
    const s  = $("#scriptBox");  if (s)  s.textContent  = script;
    const cp = $("#captionBox"); if (cp) cp.textContent = caption;
  }

  function hardHydrate() {
    hydrate({
      script : "Copy failed to load. Refresh the page.",
      caption: "#GovTok"
    });
  }

  function wireCopy() {
    document.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-copy-target]"); if (!btn) return;
      const target = document.querySelector(btn.getAttribute("data-copy-target")); if (!target) return;
      const text = target.innerText || target.textContent || "";
      (navigator.clipboard?.writeText(text) || Promise.reject()).then(() => {
        const t = btn.textContent; btn.textContent = "Copied!"; setTimeout(()=>btn.textContent=t,1200);
      }).catch(() => {
        const ta=document.createElement("textarea"); ta.value=text; ta.setAttribute("readonly",""); ta.style.position="fixed"; ta.style.left="-9999px";
        document.body.appendChild(ta); ta.select(); try{document.execCommand("copy");}catch{} document.body.removeChild(ta);
        const t = btn.textContent; btn.textContent = "Copied!"; setTimeout(()=>btn.textContent=t,1200);
      });
    });
  }

  function wireTikTok() {
    const up = "https://www.tiktok.com/upload?lang=en";
    ["#openTikTokBtn", "#openTikTokBtn2"].forEach(id => { const a=$(id); if(a) a.href=up; });
  }
});
