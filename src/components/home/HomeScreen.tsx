import { useEffect, useRef, useState } from 'react';
import { useStore } from '../../state/store';
import { CameraSheet } from './CameraSheet';
import './home.css';

export function HomeScreen() {
  const importFile = useStore((s) => s.importFile);
  const status = useStore((s) => s.status);
  const glSupported = useStore((s) => s.glSupported);
  const showToast = useStore((s) => s.showToast);
  const inputRef = useRef<HTMLInputElement>(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  const glBlockedToast = () =>
    showToast(
      'Graphics (WebGL2) is unavailable here — enable hardware acceleration or use Safari.',
      'error',
    );

  // App-shortcut / manifest deep link: ./?action=camera opens straight into
  // the capture sheet. The param is stripped so a reload doesn't reopen it.
  useEffect(() => {
    const action = new URLSearchParams(window.location.search).get('action');
    if (action === 'camera') {
      setCameraOpen(true);
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  // Diagnostics hook: ?diag=<same-origin url> pushes a fetched file through
  // the real import path (simulator / headless testing of the editor).
  // Optional retouch params (slim, chin, ...) preset sliders for warp testing.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const url = params.get('diag');
    if (!url) return;
    void (async () => {
      try {
        const blob = await (await fetch(url)).blob();
        await importFile(new File([blob], 'diag.jpg', { type: blob.type || 'image/jpeg' }));
        const retouch = ['slim', 'jaw', 'cheek', 'chin', 'eyeSize'].flatMap((k) => {
          const v = Number(params.get(k));
          return Number.isFinite(v) && v > 0 ? [[k, v] as const] : [];
        });
        if (retouch.length) {
          useStore.getState().setEditDirect((st) => ({
            ...st,
            retouch: { ...st.retouch, ...Object.fromEntries(retouch) },
          }));
          useStore.setState({ activeTool: 'retouch' });
        }
      } catch {
        showToast('Diag import failed.', 'error');
      }
    })();
  }, [importFile, showToast]);

  const pick = (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    if (!glSupported) {
      glBlockedToast();
      return;
    }
    void importFile(f);
  };

  return (
    <div
      className="screen home"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        pick(e.dataTransfer.files);
      }}
    >
      <div className="home__glow home__glow--a" aria-hidden />
      <div className="home__glow home__glow--b" aria-hidden />

      <div className="home__body">
        <img
          className="home__mark"
          src={`${import.meta.env.BASE_URL}favicon.png`}
          alt=""
          width={84}
          height={84}
        />
        <h1 className="home__title">Beautify</h1>
        <p className="home__tag">Filters · Retouch · Background</p>

        <button
          className="primary-btn home__cta"
          onClick={() => inputRef.current?.click()}
          disabled={status === 'decoding'}
        >
          {status === 'decoding' ? 'Loading…' : 'Edit a photo'}
        </button>
        <button
          className="home__camera-btn"
          onClick={() => (glSupported ? setCameraOpen(true) : glBlockedToast())}
          disabled={status === 'decoding'}
        >
          Take a photo
        </button>
        <p className="home__note">Free · No watermark · Your photo never leaves your device</p>
        <p className="home__version">v{__APP_VERSION__}</p>
      </div>

      {cameraOpen && <CameraSheet onClose={() => setCameraOpen(false)} />}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          pick(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}
