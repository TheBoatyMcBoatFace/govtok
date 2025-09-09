// scripts/build.mjs
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import nunjucks from "nunjucks";
import yaml from "js-yaml";
import { buildCreatorsData } from "./creators.mjs";
import { generateSitemap } from "./sitemap.mjs";
import { buildShareConfig }  from "./share-config.mjs";
import { buildShareManifest } from "./share-manifest.mjs";


const ROOT    = process.cwd();
const TPL_DIR = path.join(ROOT, "templates");
const OUT_DIR = path.join(ROOT, "site");

// ---------- config (CFG) ----------
const cfgPath = path.join(ROOT, "build.config.json");
const CFG = JSON.parse(await fsp.readFile(cfgPath, "utf8"));
// allow env to override keys in build.config.json
for (const k of Object.keys(CFG)) if (process.env[k]) CFG[k] = process.env[k];

// ---------- load DATA from templates/data ----------
const DATA = {};
const DATA_DIR = path.join(TPL_DIR, "data");
if (fs.existsSync(DATA_DIR)) {
  for (const entry of await fsp.readdir(DATA_DIR, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const full = path.join(DATA_DIR, entry.name);
    const raw  = await fsp.readFile(full, "utf8");
    const base = entry.name.toLowerCase();

    try {
      if (base.endsWith(".yml") || base.endsWith(".yaml")) {
        const key = path.basename(entry.name, path.extname(entry.name)).toLowerCase();
        DATA[key] = yaml.load(raw) || {};
      } else if (base.endsWith(".json")) {
        const key = path.basename(entry.name, path.extname(entry.name)).toLowerCase();
        DATA[key] = JSON.parse(raw);
      }
    } catch (e) {
      console.error(`✗ Failed to parse data file: ${path.relative(ROOT, full)}`);
      console.error(e);
      process.exit(1);
    }
  }
}

// ---------- creators aggregation (must run BEFORE rendering) ----------
await buildCreatorsData({
  tplDir: TPL_DIR,
  outDir: OUT_DIR,
  tmpDir: path.join(ROOT, "tmp"),
  data: DATA,  // mutated in place → DATA.creators = { creators, warnings }
  cfg: CFG,
  fetchOembed: true, // set to false to skip TikTok oEmbed at build
  maxFeatured: 6
});
console.log("✓ creators loaded →", (DATA.creators?.creators || []).length);

// ---------- build share-config JSON (YAML → tmp/seeds) ----------
await buildShareConfig({ root: ROOT });

// ---------- nunjucks env ----------
const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(TPL_DIR), {
  autoescape: true,
  noCache: true
});
// make CFG & DATA globally available in templates
env.addGlobal("CFG", CFG);
env.addGlobal("DATA", DATA);

// ---------- ensure output dir ----------
await fsp.mkdir(OUT_DIR, { recursive: true });

// ---------- helpers ----------
const SKIP_DIRS = new Set([
  "layout", "layouts",
  "components",
  "macros",
  "partials"
]);

function shouldSkip(relPath) {
  const parts = relPath.split(path.sep);
  return SKIP_DIRS.has(parts[0]);
}

function isRenderable(relPath) {
  return relPath.endsWith(".html") || relPath.endsWith(".njk");
}

function outPathFor(relPath) {
  let outRel = relPath;

  // collapse "pages/" prefix so templates/pages/foo.njk -> site/foo.html
  if (outRel.startsWith("pages" + path.sep)) {
    outRel = outRel.slice(("pages" + path.sep).length);
  }

  // Write .njk → .html; keep .html as-is
  if (outRel.endsWith(".njk")) {
    outRel = outRel.replace(/\.njk$/i, ".html");
  }

  return path.join(OUT_DIR, outRel);
}

async function renderFile(inFile) {
  const rel = path.relative(TPL_DIR, inFile);

  if (shouldSkip(rel)) return;
  if (!isRenderable(rel)) return;

  const outPath = outPathFor(rel);

  try {
    // Combine CFG + expose DATA too, while letting templates access globals
    const html = env.render(rel, { ...CFG, DATA });

    // optional: support ${VAR} tokens (back-compat)
    const withDollarVars = html.replace(/\$\{(\w+)\}/g, (_, k) => CFG[k] ?? "");

    await fsp.mkdir(path.dirname(outPath), { recursive: true });
    await fsp.writeFile(outPath, withDollarVars, "utf8");
    console.log("✓ rendered", rel, "→", path.relative(ROOT, outPath));
  } catch (err) {
    // friendlier nunjucks error surfacing
    console.error("✗ Render failed:", rel);
    if (err && err.message) console.error(err.message);
    else console.error(err);
    process.exit(1);
  }
}

async function walk(dir) {
  const items = await fsp.readdir(dir, { withFileTypes: true });
  for (const it of items) {
    const p = path.join(dir, it.name);
    if (it.isDirectory()) await walk(p);
    else await renderFile(p);
  }
}

async function copyDir(src, dest) {
  await fsp.mkdir(dest, { recursive: true });
  for (const entry of await fsp.readdir(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) await copyDir(s, d);
    else await fsp.copyFile(s, d);
  }
}

async function pathExists(p) {
  try { await fsp.access(p); return true; }
  catch { return false; }
}

// Copy specific files/dirs from templates root → site root
async function copyExtras() {
  const extras = [
    "carbon.txt",
    ".assetsignore",
    "robots.txt",
    "sitemap.xml",
    ".well-known", // copy the entire directory if present
  ];

  for (const name of extras) {
    const src = path.join(TPL_DIR, name);
    const dest = path.join(OUT_DIR, name);
    if (!(await pathExists(src))) continue;

    const stat = await fsp.stat(src);
    if (stat.isDirectory()) {
      await copyDir(src, dest);
      console.log(`✓ copied dir ${name} → ${path.relative(ROOT, dest)}`);
    } else {
      await fsp.copyFile(src, dest);
      console.log(`✓ copied ${name} → ${path.relative(ROOT, dest)}`);
    }
  }
}

// ---------- build steps ----------

// 1) Render templates -> site/**
await walk(TPL_DIR);

// 1.5) Copy extra files/dirs from templates root -> site root
await copyExtras();

// 1.8) Build share manifests of images/videos under CFG.SHARE_MEDIA_DIRS (or auto-discover)
//     This writes manifest.json into each media dir *inside* /assets, so it gets copied next.
await buildShareManifest({ root: ROOT, cfg: CFG });

// 2) Copy assets -> site/assets/**
await copyDir(path.join(ROOT, "assets"), path.join(ROOT, "site", "assets"));
console.log("✓ copied assets → site/assets");

// 3) Copy built seeds -> site/assets/seeds/**
const SEEDS_FROM = path.join(ROOT, "tmp", "seeds");
const SEEDS_TO   = path.join(ROOT, "site", "assets", "seeds");

try {
  await fsp.access(SEEDS_FROM);
  await copyDir(SEEDS_FROM, SEEDS_TO);
  console.log(`✓ copied seeds → ${path.relative(ROOT, SEEDS_TO)}`);
} catch {
  console.warn(`[WARN] No seeds found at ${path.relative(ROOT, SEEDS_FROM)}. Did you run "python scripts/build_seeds.py"?`);
}

// 4) Generate sitemap via separate module
await generateSitemap({
  siteDir: OUT_DIR,
  baseUrl: CFG.SITE_URL || process.env.SITE_URL
});

console.log("Done.");

