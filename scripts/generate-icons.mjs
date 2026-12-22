// Generates PWA icon rasters from the committed brand artwork (brand/app-icon.png,
// the aperture-mark logo). Outputs are gitignored (favicon.png stays committed as a
// seed); regenerate with `npm run generate-icons` (runs in prebuild).
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import sharp from 'sharp';

const SRC = path.resolve(process.cwd(), 'brand/app-icon.png');
const OUT_DIR = path.resolve(process.cwd(), 'public');

// The artwork ships with generous margins around the mark, so every variant
// (maskable included) is a plain full-bleed resize — the mark sits inside the
// 80% safe zone in all of them.
const TARGETS = [
  { file: 'icons/icon-192.png', size: 192 },
  { file: 'icons/icon-512.png', size: 512 },
  { file: 'icons/icon-maskable-192.png', size: 192 },
  { file: 'icons/icon-maskable-512.png', size: 512 },
  { file: 'icons/apple-touch-icon.png', size: 180 },
  { file: 'favicon.png', size: 128 },
];

await mkdir(path.join(OUT_DIR, 'icons'), { recursive: true });
for (const { file, size } of TARGETS) {
  await sharp(SRC).resize(size, size).png().toFile(path.join(OUT_DIR, file));
  console.log(`wrote ${file} (${size}x${size})`);
}
