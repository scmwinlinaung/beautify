import { useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

/**
 * Two installable-app affordances:
 *  - Install banner via the browser's beforeinstallprompt (Android/desktop
 *    Chrome; iOS shows no event, where users install via Share → Add to Home).
 *  - Update banner when a new service worker is waiting (registerType 'prompt').
 */
export function PwaPrompts() {
  const [installEvent, setInstallEvent] = useState<Event | null>(null);
  const [updateReady, setUpdateReady] = useState(false);
  const [updating, setUpdating] = useState(false);
  const updateFn = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  useEffect(() => {
    // The returned fn applies the waiting worker (SKIP_WAITING + reload) —
    // kept in a ref and invoked only from the Reload button.
    updateFn.current = registerSW({
      immediate: true,
      onNeedRefresh: () => setUpdateReady(true),
    });
  }, []);

  if (!installEvent && !updateReady) return null;

  return (
    <div className="pwa-prompts">
      {updateReady && (
        <div className="pwa-prompts__item">
          <span>A new version is available.</span>
          <button
            className="pwa-prompts__btn"
            onClick={() => {
              setUpdating(true);
              void updateFn.current?.();
            }}
            disabled={updating}
          >
            {updating ? 'Updating…' : 'Reload'}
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
    </div>
  );
}
