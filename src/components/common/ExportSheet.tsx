import { useEffect, useState } from 'react';
import { useStore } from '../../state/store';
import { cropPixelDims } from '../../lib/params';
import { exportImage, type ExportFormat } from '../../lib/image/export';

const FORMATS: { id: ExportFormat; label: string; hint: string }[] = [
  { id: 'jpeg', label: 'JPEG', hint: 'Smaller files' },
  { id: 'png', label: 'PNG', hint: 'Lossless' },
];

export function ExportSheet() {
  const open = useStore((s) => s.exportOpen);
  const setExportOpen = useStore((s) => s.setExportOpen);
  const width = useStore((s) => s.width);
  const height = useStore((s) => s.height);
  const state = useStore((s) => s.state);
  const showToast = useStore((s) => s.showToast);
  const [format, setFormat] = useState<ExportFormat>('jpeg');
  const [busy, setBusy] = useState(false);

  // Escape closes the sheet (desktop); never while a save is in flight.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) setExportOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, setExportOpen]);

  if (!open) return null;
  const dims = cropPixelDims(state, width, height);
  const outW = Math.round(dims.w);
  const outH = Math.round(dims.h);

  const save = () => {
    if (busy) return;
    setBusy(true);
    void exportImage(format)
      .then(() => setExportOpen(false))
      .catch((e) => {
        if ((e as Error)?.name !== 'AbortError') showToast('Could not save the photo', 'error');
      })
      .finally(() => setBusy(false));
  };

  return (
    <div
      className="sheet-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Save photo"
      onClick={() => !busy && setExportOpen(false)}
    >
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet__head">
          <span className="sheet__title">Save photo</span>
          <span className="sheet__dims">
            {outW}×{outH}
          </span>
        </div>
        <div className="sheet__formats">
          {FORMATS.map((f) => (
            <button
              key={f.id}
              className={`chip${format === f.id ? ' is-active' : ''}`}
              onClick={() => setFormat(f.id)}
            >
              {f.label} <span className="sheet__hint">{f.hint}</span>
            </button>
          ))}
        </div>
        <button className="sheet__save" disabled={busy} onClick={save}>
          {busy ? 'Saving…' : 'Save photo'}
        </button>
      </div>
    </div>
  );
}
