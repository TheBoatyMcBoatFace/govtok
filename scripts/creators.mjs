// scripts/creators.mjs
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import yaml from "js-yaml";

// Node 18+ has global fetch; if not, you can import('node-fetch')

/**
 * Load all YAML files under templates/data/creators, flatten the maps, validate,
 * and (optionally) prefetch TikTok oEmbed for featured creators.
 *
 * @param {Object} opts
 * @param {string} opts.tplDir       e.g., path.join(ROOT, "templates")
 * @param {string} opts.outDir       e.g., path.join(ROOT, "site")
 * @param {string} opts.tmpDir       e.g., path.join(ROOT, "tmp")
 * @param {Object} opts.data         reference to DATA already built in build.mjs
 * @param {Object} opts.cfg          reference to CFG
 * @param {boolean} [opts.fetchOembed]  enable profile oEmbed fetch (default: true)
 * @param {number}  [opts.maxFeatured]  cap profile embeds (default: 6)
 */
export async function buildCreatorsData({
  tplDir,
  outDir,
  tmpDir,
  data,
  cfg,
  fetchOembed = true,
  maxFeatured = 6
}) {
  const creatorsDir = path.join(tplDir, "data", "creators");
  const exists = await pathExists(creatorsDir);
  const warnings = [];
  const allCreators = [];

  if (!exists) {
    data.creators = { creators: [], warnings: ["No creators directory found"] };
    return data.creators;
  }

  // ---- Load categories/tags sets for validation (soft)
  const catSet = new Set(
    (data.creator_categories?.categories || [])
      .map(c => (c.id || c.slug || "").toString().trim())
      .filter(Boolean)
  );
  const tagSet = new Set(
    (data.creator_tags?.tags || [])
      .map(t => (t.slug || t.id || "").toString().trim())
      .filter(Boolean)
  );

  // ---- Read *.yml files and flatten maps under "creators"
  for (const entry of await fsp.readdir(creatorsDir, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    if (!/\.ya?ml$/i.test(entry.name)) continue;

    const full = path.join(creatorsDir, entry.name);
    const raw = await fsp.readFile(full, "utf8");
    let doc;
    try {
      doc = yaml.load(raw) || {};
    } catch (e) {
      warnings.push(`Failed to parse ${path.relative(tplDir, full)}: ${e.message}`);
      continue;
    }

    const map = doc?.creators;
    if (!map || typeof map !== "object") {
      warnings.push(`File ${entry.name} missing top-level "creators:" map; skipping`);
      continue;
    }

    for (const [idKey, objRaw] of Object.entries(map)) {
      if (!objRaw || typeof objRaw !== "object") continue;

      // Flatten & normalize
      const obj = { id: idKey, ...objRaw };
      obj.handle = normalizeHandle(obj.handle);

      // Validate required
      if (!obj.handle) {
        warnings.push(`Creator "${idKey}" missing handle; skipped`);
        continue;
      }

      // Normalize booleans/defaults
      obj.organization = !!obj.organization;
      obj.status = (obj.status || "active").toLowerCase().trim();
      obj.primary_category = String(obj.primary_category || "other").trim();

      // Validate category → fall back to "other" if unknown (soft)
      if (catSet.size && !catSet.has(obj.primary_category)) {
        warnings.push(
          `Creator "${obj.id}" unknown primary_category "${obj.primary_category}" → using "other"`
        );
        obj.primary_category = "other";
      }

      // Validate tags (soft filter unknowns)
      if (Array.isArray(obj.tags) && tagSet.size) {
        const [kept, dropped] = partition(obj.tags, t => tagSet.has(String(t).trim()));
        obj.tags = kept;
        if (dropped.length) {
          warnings.push(`Creator "${obj.id}" dropped unknown tags: ${dropped.join(", ")}`);
        }
      }

      // Embeddable gate: private/underage → not embeddable
      obj.embeddable = !["private", "underage"].includes(obj.status);

      allCreators.push(obj);
    }
  }

  // Deduplicate by handle (last-in wins)
  dedupeInPlace(allCreators, c => c.handle.toLowerCase());

  // ---- oEmbed for featured creators (cap quantity)
  const featured = allCreators.filter(c => c.featured && c.embeddable);
  if (fetchOembed && featured.length) {
    const capped = featured.slice(0, maxFeatured);

    const cacheDirTmp  = path.join(tmpDir || path.join(process.cwd(), "tmp"), "oembed", "creators");
    const cacheDirOut  = path.join(outDir, "assets", "oembed", "creators");
    await fsp.mkdir(cacheDirTmp, { recursive: true });
    await fsp.mkdir(cacheDirOut, { recursive: true });

    let embedLoadedCount = 0;

    for (const c of capped) {
      const profUrl = c.tiktok_profile_url || `https://www.tiktok.com/@${c.handle}`;
      const cacheName = `${c.handle}.json`;
      const tmpPath = path.join(cacheDirTmp, cacheName);
      const outPath = path.join(cacheDirOut, cacheName);

      // Reuse cache if < 24h old
      let json = null;
      if (await pathExists(tmpPath)) {
        const st = await fsp.stat(tmpPath);
        const ageMs = Date.now() - st.mtimeMs;
        if (ageMs < 24 * 60 * 60 * 1000) {
          try {
            json = JSON.parse(await fsp.readFile(tmpPath, "utf8"));
          } catch { /* ignore, we’ll refetch */ }
        }
      }

      if (!json) {
        try {
          const url = `https://www.tiktok.com/oembed?url=${encodeURIComponent(profUrl)}`;
          const res = await fetch(url, { redirect: "follow", headers: { "Accept": "application/json" } });
          if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
          json = await res.json();
          await fsp.writeFile(tmpPath, JSON.stringify(json, null, 2), "utf8");
        } catch (e) {
          warnings.push(`oEmbed failed for ${c.handle}: ${e.message}`);
          json = null;
        }
      }

      if (json?.html) {
        // Option A (SSR): attach embed html directly (template can use |safe)
        c._embed_html = json.html;
        // Option B (progressive): also ship JSON to site so client can lazy-load
        await fsp.writeFile(outPath, JSON.stringify(json, null, 2), "utf8");
        embedLoadedCount += 1;
      } else {
        // If not embeddable (private/underage), TikTok ignores /oembed
        // We just fall back to the normal card.
      }
    }

    if (featured.length > maxFeatured) {
      warnings.push(`Featured creators capped to ${maxFeatured} embeds (had ${featured.length}).`);
    }
    if (embedLoadedCount === 0 && featured.length > 0) {
      warnings.push("No oEmbed HTML retrieved; profile embeds will not render.");
    }
  }


  // build byCategory map for templates (avoids fragile template-side filtering)
  const byCategory = {};
  for (const c of allCreators) {
    const k = c.primary_category || "other";
    (byCategory[k] ||= []).push(c);
  }

  // optional: sort creators within each category by display_name then handle
  for (const k of Object.keys(byCategory)) {
    byCategory[k].sort((a, b) =>
      (a.display_name || a.handle).localeCompare(b.display_name || b.handle, "en", { sensitivity: "base" })
    );
  }

  data.creators = { creators: allCreators, byCategory, warnings };
  return data.creators;

}

// ----------------- utils -----------------

function normalizeHandle(h) {
  if (!h) return "";
  return String(h).trim().replace(/^@/, "");
}

function partition(arr, pred) {
  const a = [], b = [];
  for (const x of arr) (pred(x) ? a : b).push(x);
  return [a, b];
}

function dedupeInPlace(arr, keyFn) {
  const seen = new Map(); // key -> index
  for (let i = 0; i < arr.length; i++) {
    const k = keyFn(arr[i]);
    if (seen.has(k)) {
      const keepIdx = i;            // last-in wins
      const dropIdx = seen.get(k);  // earlier index to remove
      arr.splice(dropIdx, 1);
      // shift seen indices > dropIdx down by 1
      for (const [kk, idx] of seen) {
        if (idx > dropIdx) seen.set(kk, idx - 1);
      }
      seen.set(k, keepIdx - 1); // new index after splice
      i--; // adjust iteration
    } else {
      seen.set(k, i);
    }
  }
}

async function pathExists(p) {
  try { await fsp.access(p); return true; }
  catch { return false; }
}

// at bottom of scripts/creators.mjs
if (import.meta.main) {
  const ROOT = process.cwd();
  const TPL_DIR = path.join(ROOT, "templates");
  const OUT_DIR = path.join(ROOT, "site");
  const TMP_DIR = path.join(ROOT, "tmp");

  // Load minimal DATA context (categories/tags) if present
  const DATA = {};
  try {
    const cat = await fsp.readFile(path.join(TPL_DIR, "data", "creator_categories.yml"), "utf8");
    DATA.creator_categories = yaml.load(cat) || {};
  } catch {}
  try {
    const tags = await fsp.readFile(path.join(TPL_DIR, "data", "creator_tags.yml"), "utf8");
    DATA.creator_tags = yaml.load(tags) || {};
  } catch {}

  await fsp.mkdir(OUT_DIR, { recursive: true });

  const summary = await buildCreatorsData({
    tplDir: TPL_DIR,
    outDir: OUT_DIR,
    tmpDir: TMP_DIR,
    data: DATA,
    cfg: {},
    fetchOembed: true,
    maxFeatured: 6
  });

  console.log(`Creators loaded: ${summary.creators.length}`);
  if (summary.warnings?.length) {
    console.warn("Warnings:");
    for (const w of summary.warnings) console.warn(" -", w);
  }
}
