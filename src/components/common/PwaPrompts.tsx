import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { useStore } from '../../state/store';

const IOS_HINT_KEY = 'beautify.iosInstallHintDismissed';

/** iOS Safari (no beforeinstallprompt) running in the browser tab. */
function isIosTab() {
  if (!/iP(hone|ad|od)/.test(navigator.userAgent)) return false;
  const standalone =
    // iOS Safari
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    // Desktop browsers / Android
    window.matchMedia('(display-mode: standalone)').matches ||
    // Flutter wrapper
    (window as Window & { flutter_inappwebview?: unknown }).flutter_inappwebview != null;
  return !standalone;
}

/**
 * Install/app affordances across platforms:
 *  - Install banner via beforeinstallprompt (Android + desktop Chromium).
 *  - iOS Safari gets a one-time "Share → Add to Home Screen" hint instead
 *    (it fires no install event), dismissible via localStorage.
 *  - Service-worker updates self-apply (registerType 'autoUpdates') — no
 *    banner needed.
 */
export function PwaPrompts() {
  const glSupported = useStore((s) => s.glSupported);
  const [glDismissed, setGlDismissed] = useState(false);
  const [installEvent, setInstallEvent] = useState<Event | null>(null);
  const [iosHint, setIosHint] = useState(false);
  const showGlBanner = !glSupported && !glDismissed;

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    // iOS never fires the event — show the manual-install hint once.
    if (isIosTab() && localStorage.getItem(IOS_HINT_KEY) !== '1') setIosHint(true);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  useEffect(() => {
    registerSW({ immediate: true });
  }, []);

  if (glSupported && !installEvent && !iosHint) return null;

  const dismissIosHint = () => {
    setIosHint(false);
    try {
      localStorage.setItem(IOS_HINT_KEY, '1');
    } catch {
      // Private mode: banner just returns next visit.
    }
  };

  return (
    <div className="pwa-prompts">
      {showGlBanner && (
        <div className="pwa-prompts__item pwa-prompts__item--warn" role="alert">
          <span>
            This browser has graphics (WebGL2) disabled, so Beautify can't edit
            photos. Enable hardware acceleration (Chrome: Settings → System) or
            use Safari.
          </span>
          <button className="pwa-prompts__btn" onClick={() => setGlDismissed(true)}>
            Got it
          </button>
        </div>
      )}
      {installEvent && (
        <div className="pwa-prompts__item">
          <span>Install Beautify for offline editing.</span>
          <button
            className="pwa-prompts__btn"
            onClick={() => {
              (installEvent as Event & { prompt(): Promise<void> }).prompt();
              setInstallEvent(null);
            }}
          >
            Install
          </button>
        </div>
      )}
      {iosHint && (
        <div className="pwa-prompts__item">
          <span>Add to Home Screen (Share menu) for full-screen + offline.</span>
          <button className="pwa-prompts__btn" onClick={dismissIosHint}>
            Got it
          </button>
        </div>
      )}
    </div>
  );
}
