/**
 * Haptic feedback — Android only (navigator.vibrate); silently no-op on iOS,
 * desktop, and unsupported browsers.
 */
function vibrate(pattern: number | number[]) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch {
      /* ignore */
    }
  }
}

export const HAPTIC = {
  tap: 8,
  tick: 4,
  confirm: [10, 40, 14],
  error: [30, 60, 30],
};

export function hapticTap() {
  vibrate(HAPTIC.tap);
}

export function hapticTick() {
  vibrate(HAPTIC.tick);
}

export function hapticConfirm() {
  vibrate(HAPTIC.confirm);
}
