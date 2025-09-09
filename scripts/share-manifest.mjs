// scripts/share-manifest.mjs
// Build share-card manifests directly from directories (no hardcoded lists)

import { promises as fsp } from "node:fs";
import fs from "node:fs";
import path from "node:path";

const IMG_EXT = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".svg"]);
const VID_EXT = new Set([".mp4", ".webm", ".mov", ".m4v", ".ogg"]);

function toPosix(p) { return p.split(path.sep).join("/"); }
async function exists(p) { try { await fsp.access(p); return true; } catch { return false; } }

function cleanAlt(basename) {
  const base = basename
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\b(\d{3,4}x\d{3,4}|@2x)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return base ? base[0].toUpperCase() + base.slice(1) : "Share card";
}

async function readDirDeep(dir) {
  const out = [];
  const stack = [dir];
  while (stack.length) {
    const d = stack.pop();
    let ents;
    try { ents = await fsp.readdir(d, { withFileTypes: true }); }
    catch { continue; }
    for (const e of ents) {
      const fp = path.join(d, e.name);
      if (e.isDirectory()) stack.push(fp);
      else out.push(fp);
    }
  }
  return out;
}

function classify(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (IMG_EXT.has(ext)) return "image";
  if (VID_EXT.has(ext)) return "video";
  return null;
}

function urlFromAbs(root, absPath, base = "/") {
  const rel = toPosix(path.relative(root, absPath));
  return (base.endsWith("/") ? base : base + "/") + rel;
}

/**
 * Build manifests for one or more media dirs.
 *
 * @param {Object} opts
 * @param {string} opts.root       - repo root (usually process.cwd())
 * @param {Object} opts.cfg        - build.config.json contents
 *   Recognized keys (all optional):
 *     - SHARE_MEDIA_DIRS: [ "assets/img/shares/vertical", ... ]
 *     - SHARE_MANIFEST_NAME: "manifest.json"
 *     - SHARE_RECURSIVE: true (default)
 *     - ASSETS_BASE_URL: "/"   (prefix for URLs)
 *     - ASSETS_DIR: "assets"   (used only for auto-discovery)
 */
export async function buildShareManifest({ root, cfg = {} } = {}) {
  const {
    SHARE_MEDIA_DIRS,
    SHARE_MANIFEST_NAME = "manifest.json",
    SHARE_RECURSIVE = true,
    ASSETS_BASE_URL = "/",
    ASSETS_DIR = "assets"
  } = cfg || {};

  // 1) Determine which directories to process (config-first)
  let mediaDirs = Array.isArray(SHARE_MEDIA_DIRS) ? [...SHARE_MEDIA_DIRS] : [];

  // 2) If not specified, auto-discover any directories under ASSETS_DIR containing “shares”
  if (mediaDirs.length === 0) {
    const assetsAbs = path.join(root, ASSETS_DIR);
    if (fs.existsSync(assetsAbs)) {
      const all = await readDirDeep(assetsAbs);
      const dirSet = new Set();
      for (const p of all) {
        const type = classify(p);
        if (!type) continue;
        const dir = path.dirname(p);
        // Require "shares" to be in the path to avoid scooping all assets
        if (toPosix(dir).includes("/shares/") || toPosix(dir).endsWith("/shares")) {
          dirSet.add(dir);
        }
      }
      mediaDirs = [...dirSet].sort();
    }
  }

  if (mediaDirs.length === 0) {
    console.warn("⚠️  [share-manifest] No media directories found. Set CFG.SHARE_MEDIA_DIRS to control this.");
    return [];
  }

  const results = [];

  for (const relDir of mediaDirs) {
    const absDir = path.isAbsolute(relDir) ? relDir : path.join(root, relDir);
    if (!(await exists(absDir))) {
      console.warn(`⚠️  [share-manifest] Skipping missing dir: ${path.relative(root, absDir)}`);
      continue;
    }

    // Gather files
    const files = SHARE_RECURSIVE ? await readDirDeep(absDir) : (await fsp.readdir(absDir)).map(n => path.join(absDir, n));
    const mediaFiles = files.filter(fp => classify(fp));

    if (!mediaFiles.length) {
      console.warn(`ℹ️  [share-manifest] No media in ${path.relative(root, absDir)}`);
      continue;
    }

    // Group by basename to pair video with poster image if present
    const byBase = new Map();
    for (const fp of mediaFiles) {
      const ext = path.extname(fp).toLowerCase();
      const base = path.join(path.dirname(fp), path.basename(fp, ext));
      const type = classify(fp);
      if (!type) continue;
      if (!byBase.has(base)) byBase.set(base, { images: [], videos: [] });
      if (type === "image") byBase.get(base).images.push(fp);
      else byBase.get(base).videos.push(fp);
    }

    // Build manifest entries
    const items = [];
    for (const [base, group] of byBase) {
      const posterImg = group.images[0] || null; // first image becomes poster if a video exists

      // Emit videos (with poster if available)
      for (const v of group.videos) {
        items.push({
          type: "video",
          src: urlFromAbs(root, v, ASSETS_BASE_URL),
          ...(posterImg ? { poster: urlFromAbs(root, posterImg, ASSETS_BASE_URL) } : {}),
          alt: cleanAlt(path.basename(base))
        });
      }

      // Emit standalone images (only if there was no video twin)
      if (group.videos.length === 0) {
        for (const img of group.images) {
          items.push({
            type: "image",
            src: urlFromAbs(root, img, ASSETS_BASE_URL),
            alt: cleanAlt(path.basename(img))
          });
        }
      }
    }

    // Deterministic sort by src
    items.sort((a, b) => a.src.localeCompare(b.src));

    const manifestPath = path.join(absDir, SHARE_MANIFEST_NAME);
    await fsp.writeFile(manifestPath, JSON.stringify(items, null, 2), "utf8");
    results.push({ dir: absDir, count: items.length, out: manifestPath });

    console.log(`✓ share-manifest → ${path.relative(root, manifestPath)} (${items.length} items)`);
  }

  return results;
}
