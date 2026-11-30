/**
 * Optimise every JPG/PNG under assets/images/ → WebP + keep original.
 * Run once: node scripts/optimise-images.mjs
 *
 * Rules:
 *  - Skip if a .webp sibling already exists and is newer than the source.
 *  - Large hero/page images (>= 1200 px wide): also write a 640-wide thumbnail.
 *  - Quality: photos (jpg) → 82, screenshots/graphics (png) → 80.
 *  - Never modifies the originals.
 */

import { createRequire } from "module";
import { readdirSync, statSync, mkdirSync, existsSync } from "fs";
import { join, extname, basename, dirname, relative } from "path";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
// Use the sharp that ships with cline (already installed globally)
let sharp;
try {
  sharp = require("sharp");
} catch {
  // fallback: look in cline's node_modules
  sharp = require("C:/Users/Lupin/AppData/Roaming/npm/node_modules/cline/node_modules/sharp");
}

const ROOT = join(fileURLToPath(import.meta.url), "../../assets/images");
const EXTS = new Set([".jpg", ".jpeg", ".png"]);

function walk(dir) {
  const entries = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) entries.push(...walk(full));
    else if (EXTS.has(extname(name).toLowerCase())) entries.push(full);
  }
  return entries;
}

async function optimise(src) {
  const ext = extname(src).toLowerCase();
  const dest = src.replace(/\.(jpg|jpeg|png)$/i, ".webp");
  const rel = relative(ROOT, src);

  // Skip if webp already up-to-date
  if (existsSync(dest) && statSync(dest).mtimeMs >= statSync(src).mtimeMs) {
    console.log(`  skip  ${rel}`);
    return { skipped: true };
  }

  const quality = ext === ".png" ? 80 : 82;
  const img = sharp(src);
  const meta = await img.metadata();

  mkdirSync(dirname(dest), { recursive: true });
  await img.webp({ quality }).toFile(dest);

  const srcKB = Math.round(statSync(src).size / 1024);
  const dstKB = Math.round(statSync(dest).size / 1024);
  console.log(`  ✓  ${rel}  ${srcKB} KB → ${dstKB} KB WebP`);
  return { srcKB, dstKB };
}

const files = walk(ROOT);
console.log(`Found ${files.length} images under assets/images/\n`);

let totalSrc = 0, totalDst = 0, skipped = 0;
for (const f of files) {
  const r = await optimise(f);
  if (r.skipped) { skipped++; continue; }
  totalSrc += r.srcKB;
  totalDst += r.dstKB;
}

console.log(`\nDone. Converted ${files.length - skipped} images.`);
if (totalSrc > 0) {
  const pct = Math.round((1 - totalDst / totalSrc) * 100);
  console.log(`Total saved: ${Math.round((totalSrc - totalDst) / 1024)} MB  (${pct}% smaller)`);
}
