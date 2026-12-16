/**
 * CodeScribe AI v2 — Motion Helpers (Tier 1/2/3)
 * Respects both OS prefers-reduced-motion and in-app reduce-motion toggle.
 */

export function isReducedMotion() {
  if (typeof document !== 'undefined' && document.documentElement?.dataset?.reduceMotion === 'true') {
    return true;
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

export function setReduceMotion(enabled) {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.dataset.reduceMotion = enabled ? 'true' : 'false';
  }
}

/**
 * Pause animations/timers when target element is offscreen or tab is hidden.
 */
export function observeActivity(targetEl, onActiveChange) {
  let inView = true;
  let visible = typeof document === 'undefined' ? true : document.visibilityState !== 'hidden';
  let lastActive = inView && visible;

  function emit() {
    const active = inView && visible && !isReducedMotion();
    if (active !== lastActive) {
      lastActive = active;
      onActiveChange(active);
    }
  }

  let io = null;
  if (typeof IntersectionObserver !== 'undefined' && targetEl) {
    io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          inView = entry.isIntersecting;
          emit();
        }
      },
      { threshold: 0.05 },
    );
    io.observe(targetEl);
  }

  function onVis() {
    visible = document.visibilityState !== 'hidden';
    emit();
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVis);
  }

  return () => {
    if (io) io.disconnect();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVis);
    }
  };
}

/**
 * Tier 1: Micro-feedback (100-160ms)
 * Tier 2: State/surface transition (160-240ms)
 * Tier 3: Explanatory/tour beat (240-360ms, disabled in reduced motion)
 */
export function runMotionTier(el, { tier = 2, keyframes = null, duration = null, easing = 'cubic-bezier(0.23, 1, 0.32, 1)' } = {}) {
  if (!el || isReducedMotion() || typeof el.animate !== 'function') {
    return null;
  }
  const defaultDur = tier === 1 ? 140 : tier === 3 ? 300 : 200;
  const frames = keyframes || [
    { opacity: 0, transform: 'translateY(8px)' },
    { opacity: 1, transform: 'translateY(0)' },
  ];
  return el.animate(frames, {
    duration: duration ?? defaultDur,
    easing,
    fill: 'both',
  });
}
