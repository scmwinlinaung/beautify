// Downloads the on-device ML models into public/models/ (gitignored).
// Self-hosted so the PWA's CacheFirst runtime rules keep them available offline.
// Runs automatically via predev/prebuild; safe to run manually: `npm run fetch-models`.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const OUT_DIR = path.resolve(process.cwd(), 'public/models');

// Each entry tries URLs in order until one succeeds.
const MODELS = [
  {
    file: 'face_landmarker.task',
    urls: [
      'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
    ],
  },
  {
    file: 'selfie_segmenter.tflite',
    urls: [
      'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
      'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite',
    ],
  },
  {
    // Multiclass selfie segmentation (skin/hair/clothes) — powers the
    // AI skin mask for Face Retouch. Apache-2.0.
    file: 'selfie_multiclass_256x256.tflite',
    urls: [
      'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite',
      'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite',
    ],
  },
];

async function fetchToFile(urls, dest) {
  let lastErr;
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.byteLength < 1024) throw new Error(`suspiciously small (${buf.byteLength} B)`);
      await writeFile(dest, buf);
      return buf.byteLength;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

await mkdir(OUT_DIR, { recursive: true });

let failed = false;
for (const { file, urls } of MODELS) {
  const dest = path.join(OUT_DIR, file);
  process.stdout.write(`Fetching ${file} … `);
  try {
    const bytes = await fetchToFile(urls, dest);
    console.log(`ok (${(bytes / 1024 / 1024).toFixed(1)} MB)`);
  } catch (err) {
    failed = true;
    console.log(`FAILED — ${err?.message ?? err}`);
    console.log(`  tried: ${urls.join('\n         ')}`);
  }
}

if (failed) {
  console.error('\nOne or more models could not be downloaded.');
  console.error('Face Retouch / Cutout tools will fail until `npm run fetch-models` succeeds.');
  process.exitCode = 1;
}
