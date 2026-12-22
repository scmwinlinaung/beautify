/**
 * Ref callback for horizontal strips: maps vertical mouse-wheel movement to
 * horizontal scrolling. Touch and trackpads scroll natively, but desktop
 * mice can't scroll a strip whose scrollbar is hidden without this.
 * (React root wheel listeners are passive, so this attaches its own
 * non-passive listener; React 19 runs the returned fn as ref cleanup.)
 */
export function hScroll(el: HTMLElement | null): (() => void) | undefined {
  if (!el) return;
  const onWheel = (e: WheelEvent) => {
    if (e.deltaY === 0 || el.scrollWidth <= el.clientWidth) return;
    e.preventDefault();
    // Firefox reports lines, not pixels.
    el.scrollLeft += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
  };
  el.addEventListener('wheel', onWheel, { passive: false });
  return () => el.removeEventListener('wheel', onWheel);
}
