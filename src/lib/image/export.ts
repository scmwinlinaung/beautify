import { useStore } from '../../state/store';
import { rendererRef } from '../../hooks/useEditorRenderer';
import { cropPixelDims } from '../params';
import { getFilterRecipe } from '../filters';
import { getEffectRecipe } from '../effects';
import { getBackground } from '../backgrounds';

export type ExportFormat = 'jpeg' | 'png';

const FORMAT_MIME: Record<ExportFormat, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
};

/** Renders at full working resolution and hands the result to the share sheet
 *  or a download. Returns how the file was delivered (for the toast). */
export async function exportImage(format: ExportFormat): Promise<'shared' | 'downloaded'> {
  const renderer = rendererRef.current;
  const { bitmap, width, height, state, showToast } = useStore.getState();
  if (!renderer || !bitmap || !width || !height) throw new Error('No photo to export');

  const dims = cropPixelDims(state, width, height);
  const outW = Math.max(1, Math.round(dims.w));
  const outH = Math.max(1, Math.round(dims.h));

  const canvas = renderer.renderToCanvas(
    {
      state,
      filterRecipe: getFilterRecipe(state.filter.id),
      effectRecipe: getEffectRecipe(state.effects.id),
      background: getBackground(state.cutout.backgroundId),
    },
    outW,
    outH,
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Encoding failed'))),
      FORMAT_MIME[format],
      format === 'jpeg' ? 0.92 : undefined,
    );
  });

  const ext = format === 'jpeg' ? 'jpg' : 'png';
  const file = new File([blob], `beautify-${Date.now()}.${ext}`, { type: FORMAT_MIME[format] });

  // Native wrapper (Flutter WebView): hand the bytes to the app over the
  // JS bridge — it opens the native share sheet (Save to Photos etc.).
  // blob: URLs don't survive the native download path, so this must come
  // before the web fallbacks.
  const bridge = (window as Window & { flutter_inappwebview?: { callHandler?: (name: string, ...args: unknown[]) => Promise<unknown> } }).flutter_inappwebview;
  if (typeof bridge?.callHandler === 'function') {
    try {
      const buf = new Uint8Array(await blob.arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i += 0x8000) {
        bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      }
      await bridge.callHandler('saveFile', file.name, FORMAT_MIME[format], btoa(bin));
      showToast('Sent to device', 'info');
      return 'shared';
    } catch {
      // Bridge rejected (e.g. user closed the share sheet) — fall through
      // to the web paths below.
    }
  }

  // Share sheet where available (iOS/Android), plain download otherwise.
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      showToast('Saved to Photos', 'info');
      return 'shared';
    } catch (e) {
      const name = (e as Error)?.name;
      if (name === 'AbortError') throw e; // user dismissed the share sheet
      // NotAllowedError (lost user gesture) or other share failures: fall
      // through to the download path rather than erroring out.
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  showToast('Photo downloaded', 'info');
  return 'downloaded';
}
