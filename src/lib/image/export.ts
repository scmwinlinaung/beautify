import { useStore } from '../../state/store';
import { rendererRef } from '../../hooks/useEditorRenderer';
import { cropPixelDims } from '../params';
import { getFilterRecipe } from '../filters';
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
