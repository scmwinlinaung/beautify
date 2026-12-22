/**
 * Copy MediaPipe's wasm runtime into public/ so Vite serves it verbatim in
 * dist/. (The previous viteStaticCopy approach nested node_modules/ inside
 * dest on v4, breaking every model load with a script-error on the glue js.)
 */
import { cpSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const dest = join(root, 'public', 'mediapipe', 'wasm');

cpSync(src, dest, { recursive: true });
console.log('[copy-wasm] copied MediaPipe wasm →', dest);
