// A short haptic "tick", e.g. each time the selected departure changes.
//
// Android browsers support navigator.vibrate. Safari on iPhone does not, so
// there we use a known workaround: from iOS 18, toggling a "switch" checkbox
// (<input type="checkbox" switch>) gives a small haptic tap, also when the
// toggle is done from code. The switch is hidden and only used for this.
// iOS may only allow it right after a touch, and iOS 17 and older have no
// haptics for web pages at all. In those cases tick() simply does nothing.

/** The hidden switch's label, created on first use. Clicking a label toggles its input. */
let hiddenSwitchLabel: HTMLLabelElement | null = null

export function tick(): void {
  // `in` checks whether the browser has the function at all (Safari doesn't).
  if ('vibrate' in navigator) {
    navigator.vibrate(8) // 8 ms: a light tick, not a buzz
    return
  }
  getHiddenSwitchLabel().click()
}

function getHiddenSwitchLabel(): HTMLLabelElement {
  if (hiddenSwitchLabel === null) {
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.setAttribute('switch', '') // the iOS 18 switch style, which comes with haptics
    const label = document.createElement('label')
    label.setAttribute('aria-hidden', 'true') // not something a screen reader should announce
    label.style.display = 'none'
    label.append(input)
    document.body.append(label)
    hiddenSwitchLabel = label
  }
  return hiddenSwitchLabel
}
