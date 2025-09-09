// scripts/sitemap.mjs
import fs from "node:fs/promises";
import path from "node:path";

export async function generateSitemap({ siteDir, baseUrl, outFile = "sitemap.xml" }) {
  if (!baseUrl) {
    console.warn("[WARN] SITE_URL not set; skipping sitemap.");
    return;
  }
  async function walk(dir) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const out = [];
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) out.push(...await walk(full));
      else if (e.isFile() && e.name.endsWith(".html")) out.push(full);
    }
    return out;
  }
  function toUrl(file) {
    const rel = path.relative(siteDir, file).replace(/\\/g, "/");
    let p = "/" + rel;
    if (p.endsWith("/index.html")) p = p.slice(0, -"index.html".length);
    if (p === "/index.html") p = "/";
    return new URL(p, baseUrl).toString();
  }

  const files = await walk(siteDir);
  const skip = new Set(["404.html"]);
  const kept = files.filter(f => !skip.has(path.basename(f)));

  const items = await Promise.all(kept.map(async f => {
    const stat = await fs.stat(f);
    return { loc: toUrl(f), lastmod: new Date(stat.mtimeMs).toISOString() };
  }));

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${items.map(i => `  <url><loc>${i.loc}</loc><lastmod>${i.lastmod}</lastmod></url>`).join("\n")}
</urlset>
`;
  await fs.writeFile(path.join(siteDir, outFile), xml, "utf8");
  console.log(`✓ sitemap.xml generated (${items.length} urls)`);
}

// allow `node scripts/sitemap.mjs` directly
if (import.meta.main) {
  const ROOT = process.cwd();
  const SITE_DIR = path.join(ROOT, "site");
  const BASE_URL = process.env.SITE_URL || "https://example.com";
  await generateSitemap({ siteDir: SITE_DIR, baseUrl: BASE_URL });
}
