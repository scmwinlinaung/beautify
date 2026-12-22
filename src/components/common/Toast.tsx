import { useEffect } from 'react';
import { useStore } from '../../state/store';

export function Toast() {
  const toast = useStore((s) => s.toast);
  const dismissToast = useStore((s) => s.dismissToast);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => dismissToast(toast.id), 2600);
    return () => clearTimeout(t);
  }, [toast, dismissToast]);

  if (!toast) return null;
  return (
    <div className={`toast${toast.kind === 'error' ? ' toast--error' : ''}`} role="status">
      {toast.message}
    </div>
  );
}
