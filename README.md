# Beautify

Free, mobile-first **PWA photo editor** — no account, no watermark, no server. Everything
runs on-device in the browser. Installable and fully offline-capable.
Production deployment: **https://beautify.asia**

Feature set is inspired by ByteDance's Hypic app, implemented entirely from scratch
(no copied assets, models, or code).

## Features

- **Import** from gallery / drag-drop / camera capture, EXIF orientation handled
- **Crop** — free + aspect presets, 90° rotate, flip H/V (non-destructive UV transform)
- **Adjust** — brightness, contrast, saturation, exposure, temperature, highlights,
  shadows, sharpen, vignette
- **Filters** — 19 parametric presets with intensity slider
- **Effects** — grain, glow, dream, ember/ice light leaks, halo (bloom + fade pipeline)
- **Face retouch** — skin smoothing with an **AI skin mask** (per-pixel face/body-skin
  classification, eye/mouth/teeth zones protected), face brightness, teeth whitening,
  dark-circle reduction, and landmark-driven mesh reshaping: slim, jaw, cheeks,
  forehead, nose, mouth width, eye size
- **Cutout** — on-device person segmentation, feathered matte, 8 solid + 6 gradient
  procedural backgrounds, or **portrait blur** (person sharp, background bokeh)
- **Export** — full working resolution (≤4096px), JPEG/PNG, share sheet or download
- **Editor UX** — press-and-hold compare, per-gesture undo/redo, haptic ticks
  (Android), half-res rendering mid-gesture, iPad/desktop landscape layout
  (dock rail + side panel)

## How it works

Single WebGL2 pipeline, collapsed into passes as the edit state allows:

```
source → base (crop UV + adjustments) → filter → warp (face) → skin (AI mask)
       → bokeh blur → bloom fx → composite (cutout bg + effects + compare)
       → canvas / export FBO
```

- Crop/rotate/flip are baked into the base pass sampling — no resampling, masks and
  warps live in "display" (post-rotation) space.
- Face landmarks via MediaPipe **FaceLandmarker** (self-hosted wasm, GPU→CPU fallback);
  detection runs debounced on every geometry change on a ≤640px snapshot.
- Person masks via MediaPipe **ImageSegmenter** (selfie_segmenter); the confidence
  mask is copied out immediately (MPMask lifetime), then thresholded + feathered.
- **AI skin mask** via MediaPipe **selfie_multiclass_256x256** — face-skin +
  body-skin classes combine into per-pixel skin confidence that replaces the
  geometric face-oval approximation (instant procedural mask first, model mask
  upgrades it async). Eyes, brows, lips and hair leave the smoothing region
  automatically.
- Displacement field for reshaping is a cached 160px RG16F texture (RGBA8-encoded
  fallback), rebuilt only when slider values change.
- WebGL context loss is fully handled (rebuild programs + re-upload textures) —
  required on iOS Safari.

## Models

All three MediaPipe model files (Apache-2.0) are **not** committed. `npm run
fetch-models` downloads them into `public/models/` (gitignored); `predev`/
`prebuild` run it automatically. Workbox caches them CacheFirst after first
download, so ML tools work offline.

| File | Used by |
| --- | --- |
| `face_landmarker.task` | Face retouch (landmarks, reshaping warp, skin/detail zones) |
| `selfie_segmenter.tflite` | Cutout backgrounds + portrait blur |
| `selfie_multiclass_256x256.tflite` | AI skin mask for smoothing/brightness |

## Develop

```bash
npm install          # also needs a one-time `npm run fetch-models`
npm run dev
npm run typecheck
npm run test         # vitest — crop math, history, decode sizing, skin mask math
npm run build        # fetches models, generates icons, emits dist/ with SW
npm run preview      # test the built PWA (service worker needs this, not dev)
```

Icons are generated from the committed brand artwork `brand/app-icon.png` by
`npm run generate-icons` (part of `prebuild`).

## Deploy

`dist/` is fully static — deploy to any host serving **https://beautify.asia**
at the domain root (default `base: '/'`; subpaths need `VITE_BASE=/path/`).
HTTPS is required for camera capture, service worker, and installability.

## Flutter wrapper (mobile/)

`mobile/` contains a thin Flutter WebView wrapper around the deployed PWA
(Android `com.boolean_tech.beautify`, iOS `com.booleantech.beautify`) with the
production domain baked in, camera permission plumbing, and a native share
sheet for exports. See `mobile/README.md`.

## Stack

Vite 8 · React 19 · TypeScript · zustand · vite-plugin-pwa (Workbox) ·
@mediapipe/tasks-vision · vitest. No UI kit, no router, no backend.
Flutter wrapper: flutter_inappwebview · share_plus · path_provider.

## iOS / Android notes

- iPhone Safari: EXIF-oriented import, compare hold, share-sheet export verified
  flow; WebGL context loss recovery built in.
- Android Chrome: haptic ticks via `navigator.vibrate`, install prompt banner.
- HEIC import on Android may fail (decode limitation) — an error toast is shown.
- In-app camera capture needs iOS 15+ (WKWebView getUserMedia).
