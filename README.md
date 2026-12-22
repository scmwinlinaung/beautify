# Beautify

Free, mobile-first **PWA photo editor** — no account, no watermark, no server. Everything
runs on-device in the browser. Installable and fully offline-capable.

Feature set is inspired by ByteDance's Hypic app, implemented entirely from scratch
(no copied assets, models, or code).

## Features

- **Import** from gallery / drag-drop, EXIF orientation handled
- **Crop** — free + aspect presets, 90° rotate, flip H/V (non-destructive UV transform)
- **Adjust** — brightness, contrast, saturation, exposure, temperature, highlights,
  shadows, sharpen, vignette
- **Filters** — 19 parametric presets with intensity slider
- **Face retouch** — skin smoothing (frequency separation, eye/mouth protected),
  face brightness, face slim + eye enlarge (landmark-driven mesh warp)
- **Cutout** — on-device person segmentation, feathered matte, 8 solid + 6 gradient
  procedural backgrounds
- **Export** — full working resolution (≤4096px), JPEG/PNG, share sheet or download
- **Editor UX** — press-and-hold compare, per-gesture undo/redo, haptic ticks
  (Android), half-res rendering mid-gesture

## How it works

Single WebGL2 pipeline, collapsed into passes as the edit state allows:

```
source → base (crop UV + adjustments) → filter → warp (face) → skin (blur+combine)
       → composite (cutout bg + compare) → canvas / export FBO
```

- Crop/rotate/flip are baked into the base pass sampling — no resampling, masks and
  warps live in "display" (post-rotation) space.
- Face landmarks via MediaPipe **FaceLandmarker** (self-hosted wasm, GPU→CPU fallback);
  detection runs debounced on every geometry change on a ≤640px snapshot.
- Person masks via MediaPipe **ImageSegmenter**; the confidence mask is copied out
  immediately (MPMask lifetime), then thresholded + feathered on the CPU.
- Displacement field for slim/eye warps is a cached 160px RG16F texture (RGBA8-encoded
  fallback), rebuilt only when slider values change.
- WebGL context loss is fully handled (rebuild programs + re-upload textures) —
  required on iOS Safari.

## Models

The two MediaPipe model files are **not** committed. `npm run fetch-models` downloads
them into `public/models/` (gitignored); `predev`/`prebuild` run it automatically.
Workbox caches them CacheFirst after first download, so ML tools work offline.

## Develop

```bash
npm install          # also needs a one-time `npm run fetch-models`
npm run dev
npm run typecheck
npm run test         # vitest — crop math, history, decode sizing
npm run build        # fetches models, generates icons, emits dist/ with SW
npm run preview      # test the built PWA (service worker needs this, not dev)
```

Deploy `dist/` to any static host. For a subpath (e.g. GitHub Pages):

```bash
VITE_BASE=/beautify/ npm run build
```

## Stack

Vite 8 · React 19 · TypeScript · zustand · vite-plugin-pwa (Workbox) ·
@mediapipe/tasks-vision · vitest. No UI kit, no router, no backend.

## iOS / Android notes

- iPhone Safari: EXIF-oriented import, compare hold, share-sheet export verified
  flow; WebGL context loss recovery built in.
- Android Chrome: haptic ticks via `navigator.vibrate`, install prompt banner.
- HEIC import on Android may fail (decode limitation) — an error toast is shown.
