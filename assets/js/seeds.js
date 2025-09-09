// assets/js/seeds.js
// -----------------------------------------------------------------------------
// Loads all JSON seed bundles that power the comment generator.
// Adds support for ▸ chunks.json  (salutation / opening / closing sentences)
// -----------------------------------------------------------------------------

export const BASE = window.SEEDS_BASE || "/assets/seeds";

// ───────────── generic fetch helpers ─────────────
async function fetchJson(url, opts = {}) {
  const r = await fetch(url, { cache: "no-store", ...opts });
  if (!r.ok) throw new Error(`Fetch failed: ${url} (${r.status})`);
  return r.json();
}

async function safe(url, fallback) {
  try { return await fetchJson(url); }
  catch (e) {
    console.warn(`[seeds] ${url} unavailable – using fallback`, e);
    return fallback;
  }
}

// ───────────── region normaliser ─────────────
// Produces { regions:{code→{label,article}}, states:{abbr→{name,region}} }
function canonicalizeRegions(raw) {
  const out = { regions: {}, states: {} };
  if (!raw || typeof raw !== "object") return out;

  // region groups
  Object.entries(raw.groups || {}).forEach(([code, obj = {}]) => {
    out.regions[code] = { label: String(obj.label || code), article: obj.article || "" };
  });

  // items list
  (raw.items || []).forEach(item => {
    const { id, kind, label, region_id } = item || {};
    if (!id) return;

    if (kind === "region") {
      if (!out.regions[id]) out.regions[id] = { label: String(label || id), article: "" };
    } else if (kind === "state" || kind === "territory") {
      out.states[id] = { name: String(label || id), region: region_id || "" };
      if (region_id && !out.regions[region_id]) {
        out.regions[region_id] = { label: region_id, article: "" };
      }
    }
  });

  return out;
}

// ───────────── public loaders ─────────────
export async function loadSeeds() {
  // The index order here determines the keys in the returned object.
  const [
    rolesIndex,
    issuesRaw,
    regionsRaw,
    patterns,
    connectors,
    config,
    chunksRaw    // salutation / opening / closing
  ] = await Promise.all([
    safe(`${BASE}/roles.index.json`, []),
    safe(`${BASE}/issues.json`, {}),
    safe(`${BASE}/regions.json`, { groups: {}, items: [] }),
    safe(`${BASE}/patterns.json`, {}),
    safe(`${BASE}/connectors.json`, {}),
    safe(`${BASE}/config.json`, {}),
    safe(`${BASE}/chunks.json`, {})          // optional but supported
  ]);

  return {
    rolesIndex: Array.isArray(rolesIndex) ? rolesIndex : [],
    issues:     issuesRaw   || {},
    regions:    canonicalizeRegions(regionsRaw),
    patterns:   patterns    || {},
    connectors: connectors  || {},
    config:     config      || {},
    chunks:     chunksRaw   || {}
  };
}

export async function loadRole(rid) {
  return fetchJson(`${BASE}/roles/${rid}.json`);
}
