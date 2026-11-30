/**
 * Converts every PNG/JPG in assets/images (recursively) to WebP using sharp.
 * - Quality 82 for photos (JPG source), 85 for graphics (PNG source)
 * - Skips files already smaller than 60 KB (icons, tiny graphics)
 * - Writes the .webp alongside the original; does NOT delete originals
 * - Safe to re-run: skips if the .webp already exists and is newer than source
 */
"use strict";
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "assets", "images");
const MIN_SIZE = 60 * 1024; // skip tiny files

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) files.push(...walk(full));
    else if (/\.(png|jpg|jpeg)$/i.test(e.name)) files.push(full);
  }
  return files;
}

async function convert(src) {
  const stat = fs.statSync(src);
  if (stat.size < MIN_SIZE) return { skipped: true, reason: "too small" };

  const ext = path.extname(src).toLowerCase();
  const dest = src.replace(/\.(png|jpg|jpeg)$/i, ".webp");

  if (fs.existsSync(dest)) {
    const destStat = fs.statSync(dest);
    if (destStat.mtimeMs >= stat.mtimeMs) return { skipped: true, reason: "already converted" };
  }

  const quality = ext === ".png" ? 85 : 82;
  await sharp(src).webp({ quality, effort: 4 }).toFile(dest);

  const before = stat.size;
  const after = fs.statSync(dest).size;
  const saving = ((1 - after / before) * 100).toFixed(1);
  return { skipped: false, before, after, saving };
}

(async () => {
  const files = walk(ROOT);
  console.log(`Found ${files.length} PNG/JPG files.\n`);

  let totalBefore = 0, totalAfter = 0, converted = 0, skipped = 0;

  for (const f of files) {
    const rel = path.relative(ROOT, f);
    try {
      const r = await convert(f);
      if (r.skipped) {
        skipped++;
        process.stdout.write(`  skip  ${rel} (${r.reason})\n`);
      } else {
        converted++;
        totalBefore += r.before;
        totalAfter += r.after;
        process.stdout.write(`  ✓  ${rel}  ${(r.before/1024).toFixed(0)} KB → ${(r.after/1024).toFixed(0)} KB  (-${r.saving}%)\n`);
      }
    } catch (e) {
      process.stdout.write(`  ERROR  ${rel}: ${e.message}\n`);
    }
  }

  const savedMB = ((totalBefore - totalAfter) / 1024 / 1024).toFixed(1);
  console.log(`\nDone. Converted ${converted}, skipped ${skipped}.`);
  console.log(`Total saved: ${savedMB} MB (${(totalBefore/1024/1024).toFixed(1)} MB → ${(totalAfter/1024/1024).toFixed(1)} MB)`);
})();
