// A short haptic "tick", e.g. each time the selected departure changes.
//
// Only Android browsers can do this (navigator.vibrate). Safari on iPhone gives
// web pages no way to make haptic feedback: a known workaround (toggling a
// hidden iOS 18 "switch" checkbox) was tried on 2026-12-17 and gave no ticks,
// so it was removed. On iPhone, tick() does nothing.

export function tick(): void {
  // `in` checks whether the browser has the function at all (Safari doesn't).
  if ('vibrate' in navigator) {
    navigator.vibrate(8) // 8 ms: a light tick, not a buzz
  }
}
