import confetti from 'canvas-confetti';

let safeFireInstance: confetti.CreateTypes | null = null;

function getSafeFire(): confetti.CreateTypes | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }
  if (!safeFireInstance) {
    safeFireInstance = confetti.create(undefined, {
      resize: true,
      useWorker: false,
      disableForReducedMotion: true,
    });
  }
  return safeFireInstance;
}

export function fireSafeConfetti(options?: confetti.Options): void {
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (
      document.documentElement.clientWidth === 0 ||
      document.documentElement.clientHeight === 0
    ) {
      return;
    }
    const fire = getSafeFire();
    if (!fire) return;
    const p = fire(options);
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // Ignore animation cancellation
      });
    }
  } catch {
    // Non-blocking visual effect
  }
}
