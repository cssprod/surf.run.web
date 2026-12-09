// Short vibrations for phones. navigator.vibrate is missing on iOS Safari and may be
// refused inside sandboxed frames, so every call is a quiet no-op when it cannot run.

export type HapticPattern = 'tap' | 'coin' | 'hit' | 'land' | 'big' | 'success';

const PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 10,
  coin: 8,
  land: 18,
  hit: [30, 40, 60],
  big: [20, 30, 20, 30, 80],
  success: [15, 40, 15],
};
const COIN_GAP_MS = 83; // at most ~12 coin buzzes a second

let enabled = true;
let lastCoin = -Infinity;

export function setHaptics(on: boolean): void {
  enabled = on;
}

export function vibrate(pattern: HapticPattern): void {
  if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  if (pattern === 'coin') {
    const now = performance.now();
    if (now - lastCoin < COIN_GAP_MS) return;
    lastCoin = now;
  }
  try {
    navigator.vibrate(PATTERNS[pattern]);
  } catch {
    // refused (sandboxed frame, no user activation yet): ignore
  }
}
