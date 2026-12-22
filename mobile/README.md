# Beautify mobile (Flutter wrapper)

A thin Flutter WebView wrapper around the Beautify PWA. **All photo
processing runs in the web app inside the WebView** — the wrapper adds
nothing to the pipeline, so editing performance matches the PWA itself.
Everything stays on-device; there are no API calls or accounts.

## Build

The production domain (`https://beautify.asia`) is baked in as the default;
plain builds just work once the PWA is live there:

```sh
# Android
flutter build apk --release

# iOS
flutter build ipa
```

Point at a different deployment (staging, LAN dev server) at build time:

```sh
flutter build apk --release --dart-define=BEAUTIFY_URL=http://192.168.1.20:5173/
```

An empty `BEAUTIFY_URL` (`--dart-define=BEAUTIFY_URL=`) shows a one-time URL
entry screen instead.

Serve the PWA over **HTTPS** — required by getUserMedia (camera capture),
service workers (offline cache), and iOS install behavior.

## What the wrapper adds

| Capability | How |
| --- | --- |
| Camera capture | `onPermissionRequest` grants the WebView's getUserMedia camera; Android manifest + iOS `NSCameraUsageDescription` are declared |
| Photo import | `<input type=file>` handled natively by both WebViews (no plugin needed) |
| Export / save | The PWA detects the wrapper and hands the encoded photo to the `saveFile` JS bridge → native share sheet (Save to Photos, Files, …). Plain http(s) downloads also route through `onDownloadStartRequest` → share |
| Offline + fast second launch | Android: a `ServiceWorkerClient` is attached before the first WebView is created, so the PWA's Workbox service worker runs and caches the ~45 MB of MediaPipe wasm/models. iOS: WKWebView has **no service worker support**, so models come from the HTTP cache — first load per session may re-download on iOS if the host sends short cache headers |
| Performance | Hybrid composition (Android), opaque compositing, page zoom disabled (the editor owns all gestures), back-forward swipe gestures disabled so edge swipes reach the editor |
| Android back button | Steps back through WebView history before exiting |

## Package names

- Android applicationId: `com.boolean_tech.beautify`
- iOS bundle ID: `com.booleantech.beautify` (underscores are not valid in
  iOS bundle IDs)

## Platform notes / known caveats

- **iOS camera** needs iOS 15+ (WKWebView gained getUserMedia in iOS 15);
  on older iOS the PWA shows its graceful camera-unavailable state.
- **blob: downloads** cannot be fetched by native code, which is exactly why
  the `saveFile` bridge exists; the PWA prefers it whenever the wrapper's
  JS bridge is present.
- **iOS model caching** is weaker than Android (no service worker). If first
  load on iOS feels slow, serve the model files with long-lived
  `Cache-Control` headers.
- **Apple review (Guideline 4.2)**: pure WebView apps risk rejection on the
  App Store. Distributing via TestFlight, enterprise, or sideloading avoids
  the review; a native shell is the long-term fix if App Store presence
  matters.
- Requires Android WebView (Chromium) with WebGL2 — all Android System
  WebView versions from the last few years qualify.

## Dev commands

```sh
flutter pub get
flutter analyze
flutter test
flutter run            # uses the URL entry screen
```
