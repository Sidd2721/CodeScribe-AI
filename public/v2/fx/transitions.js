/**
 * CodeScribe AI v2 — View Transitions
 * Uses View Transitions API (220ms fade + 8px shift) with plain fallback.
 */

import { isReducedMotion } from './motion.js';

export async function transitionView(rootEl, renderFn) {
  if (isReducedMotion()) {
    await renderFn();
    return;
  }

  if (typeof document !== 'undefined' && typeof document.startViewTransition === 'function') {
    const vt = document.startViewTransition(async () => {
      await renderFn();
    });
    try {
      await vt.finished;
    } catch {
      // Ignore aborted transition errors
    }
    return;
  }

  await renderFn();
  if (rootEl && typeof rootEl.animate === 'function') {
    rootEl.animate(
      [
        { opacity: 0.72, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
    );
  }
}
