// Generates PWA icon rasters from the committed source SVG (public/icons/icon.svg).
// Outputs are gitignored; regenerate with `npm run generate-icons` (runs in prebuild).
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import sharp from 'sharp';

const SRC = path.resolve(process.cwd(), 'public/icons/icon.svg');
const OUT_DIR = path.resolve(process.cwd(), 'public/icons');
const SRC_SIZE = 512;

const TARGETS = [
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
  // Maskable: artwork inset into the safe zone (~80%), full-bleed background.
  { file: 'icon-maskable-192.png', size: 192, inset: true },
  { file: 'icon-maskable-512.png', size: 512, inset: true },
  { file: 'apple-touch-icon.png', size: 180 },
];

const svg = await readFile(SRC, 'utf8');

function insetSvg(size) {
  const inner = Math.round(size * 0.76);
  const pad = Math.round((size - inner) / 2);
  const body = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    `<rect width="${size}" height="${size}" fill="#0F1115"/>` +
    `<svg x="${pad}" y="${pad}" width="${inner}" height="${inner}" viewBox="0 0 ${SRC_SIZE} ${SRC_SIZE}">${body}</svg>` +
    `</svg>`
  );
}

await mkdir(OUT_DIR, { recursive: true });
for (const { file, size, inset } of TARGETS) {
  const source = inset ? insetSvg(size) : svg;
  await sharp(Buffer.from(source)).resize(size, size).png().toFile(path.join(OUT_DIR, file));
  console.log(`wrote ${file} (${size}x${size}${inset ? ', maskable' : ''})`);
}
