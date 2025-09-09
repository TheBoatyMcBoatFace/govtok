// scripts/share-config.mjs
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import yaml from "js-yaml";

export async function buildShareConfig({ root }) {
  const SRC = path.join(root, "templates", "data", "share");
  const OUT = path.join(root, "tmp", "seeds", "share.config.json");

  const readYaml = p => yaml.load(fs.readFileSync(p, "utf8"));
  const hashtags  = readYaml(path.join(SRC, "hashtags.yml"));
  const templates = readYaml(path.join(SRC, "templates.yml"));

  await fsp.mkdir(path.dirname(OUT), { recursive: true });
  await fsp.writeFile(OUT, JSON.stringify({ hashtags, templates }, null, 2));
  console.log("✓ share config →", path.relative(root, OUT));
}

// allow standalone `node scripts/share-config.mjs`
if (import.meta.url === `file://${process.argv[1]}`) {
  await buildShareConfig({ root: process.cwd() });
}

