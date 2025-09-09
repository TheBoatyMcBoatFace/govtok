// assets/js/compose.js
// -----------------------------------------------------------------------------
// Comment generator – builds a final letter by:
//   1) Salutation (chunks.salutation; inserted verbatim)
//   2) Intro sentence (role opener; falls back to chunks.opening.defaults)
//   3) Pattern-driven body (paragraph slots)
//   4) Personal note (optional; appended to last body paragraph)
//   5) Ask line (optional; from role banks)
//   6) Final closing line (chunks.closing; inserted verbatim)
//   7) Line-break styling for BODY ONLY (salutation/closing untouched)
// -----------------------------------------------------------------------------
/* eslint-disable no-console */

// ──────────────────────────── tiny helpers ──────────────────────────────
function pick(arr) {
  return Array.isArray(arr) && arr.length
    ? arr[Math.floor(Math.random() * arr.length)]
    : "";
}

export function replaceTokens(str, ctx) {
  if (!str) return "";
  const regionRaw = ctx.region     || "my area";
  const regionDef = ctx.region_def || regionRaw;
  const roleWord  = ctx.role_label || ctx.role || "my community";
  const rule      = ctx.rule_name  || "Roadless Rule";

  return String(str)
    .replaceAll(" in {region}", ` in ${regionDef}`)
    .replaceAll("In {region}",  `In ${regionDef}`)
    .replaceAll("{region_def}", regionDef)
    .replaceAll("{region}",     regionRaw)
    .replaceAll("{state}",      ctx.state || "my state")
    .replaceAll("{role}",       roleWord)
    .replaceAll("{role_label}", roleWord)
    .replaceAll("{rule_name}",  rule);
}

function insertLineBreaks(text, every = 0, style = "blank") {
  if (!text || !Number.isFinite(every) || every < 2) return text;

  const sentences = [];
  // Simple sentence splitter; DO NOT use on salutation/closing
  String(text).replace(/[^.?!]+[.?!]+|\S+$/g, m => { sentences.push(m.trim()); });
  if (!sentences.length) return text;

  const parts = [];
  for (let i = 0; i < sentences.length; i++) {
    parts.push(sentences[i]);
    const atBoundary = (i + 1) % every === 0;
    const notLast    = i !== sentences.length - 1;
    if (atBoundary && notLast) parts.push(style === "single" ? "\n" : "\n\n");
  }
  return parts.join(" ");
}

function applyFormat(line, fmt, connectors = {}) {
  if (!fmt) return line;
  const [key, stub = "{text}"] = String(fmt).split(":", 2);
  const lead = pick(connectors[key] || []);
  return (lead ? `${lead} ` : "") + stub.replace("{text}", line);
}

function tidy(s) {
  if (!s) return "";
  let out = String(s)
    .replace(/[ \t]+/g, " ")
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .trim();
  if (out && !/[.?!)]$/.test(out)) out += ".";
  return out;
}

// ─────────────────────────── slot resolver ──────────────────────────────
function resolveSlot(slot, ctx, role, issue, chunks, connectors) {
  if (!slot) return "";
  if (slot.literal) return replaceTokens(slot.literal, ctx);

  if (slot.pick) {
    const path = slot.pick.replace("{tone}", ctx.tone || "serious").split(".");
    const root = { role, issue, chunks };
    let cur    = root;
    for (const p of path) cur = cur?.[p];

    const raw = pick(Array.isArray(cur) ? cur : []);
    if (!raw) return "";
    const replaced = replaceTokens(raw, ctx);
    return applyFormat(replaced, slot.format, connectors);
  }
  return "";
}

// ──────────────────────────── assemble() ────────────────────────────────
export function assemble(args, banks, roleData) {
  const { role, roleLabel, tone, issueId, location, user_line } = args;
  const { config, patterns, connectors, issues, regions, chunks } = banks;
  const issue = issues?.[issueId];

  // Context with article-aware region_def
  const regionMeta = Object.values(regions?.regions || {})
    .find(v => v.label === (location?.region || ""));
  const ctx = {
    role, role_label: roleLabel, tone,
    region:     location?.region || "",
    region_def: regionMeta
      ? `${regionMeta.article ? `${regionMeta.article} ` : ""}${regionMeta.label}`
      : (location?.region || ""),
    state:      location?.state  || "",
    rule_name:  config?.rule_name || "Roadless Rule",
  };

  // 0) Salutation (VERBATIM – no tidy, no line-splitting)
  const sal = replaceTokens(
    pick(chunks?.salutation?.[tone] || chunks?.salutation?.default || []),
    ctx
  );

  // 1) Intro sentence (role opener in tone → fallback to opening.defaults)
  const intro = replaceTokens(
    pick(roleData?.banks?.openers?.[tone] || chunks?.opening?.defaults || []),
    ctx
  );

  // 2) Pattern-driven body
  const patternPool = Object.entries(patterns?.patterns || {})
    .flatMap(([, def]) => Array(Math.max(1, def.weight || 1)).fill(def));
  const pattern = patternPool.length
    ? patternPool[Math.floor(Math.random() * patternPool.length)]
    : null;

  const bodyParas = [];
  if (pattern?.paragraphs) {
    for (const para of pattern.paragraphs) {
      const lines = [];
      for (const slot of (para.slots || [])) {
        if (slot.if === "has_region" && !ctx.region) continue;
        if (slot.if === "has_state"  && !ctx.state)  continue;
        if (typeof slot.maybe === "number" && Math.random() > slot.maybe) continue;

        const txt = resolveSlot(
          slot, ctx, roleData, issue, chunks, connectors?.connectors || connectors || {}
        );
        if (txt) lines.push(tidy(txt));
      }
      if (lines.length) bodyParas.push(lines.join(" "));
    }
  }

  // 3) Put intro at top of first body paragraph
  if (intro) {
    if (bodyParas.length) bodyParas[0] = tidy(`${intro} ${bodyParas[0]}`);
    else bodyParas.push(intro);
  }

  // 4) Personal note → append to last body paragraph
  if (user_line) {
    const note = tidy(user_line);
    if (bodyParas.length) {
      bodyParas[bodyParas.length - 1] = tidy(`${bodyParas.at(-1)} ${note}`);
    } else {
      bodyParas.push(note);
    }
  }

  // 5) Ask line (optional, before closing)
  const ask = replaceTokens(
    pick(roleData?.banks?.asks?.[tone] || roleData?.banks?.asks?.serious || []),
    ctx
  );
  if (ask) bodyParas.push(tidy(ask));

  // 6) Final closing (VERBATIM – no tidy, no line-splitting)
  const closing = replaceTokens(
    pick(chunks?.closing?.[tone] || chunks?.closing?.default || []),
    ctx
  );

  // 7) Assemble — salutation & closing are raw; line breaks only for BODY
  const every = Number(config?.defaults?.line_break_every) || 3;

  const parts = [];
  if (sal) parts.push(sal); // VERBATIM
  for (const p of bodyParas) parts.push(insertLineBreaks(p, every));
  if (closing) parts.push(closing); // VERBATIM

  return parts.filter(Boolean).join("\n\n");
}
