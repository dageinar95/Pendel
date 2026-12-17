// A short haptic "tick", e.g. each time the selected departure changes.
//
// Android browsers support navigator.vibrate. Safari on iPhone does not, so
// there we use a known workaround: from iOS 18, toggling a "switch" checkbox
// (<input type="checkbox" switch>) gives a small haptic tap, also when the
// toggle is done from code. The switch is invisible and only used for this.
// It needs iOS 18 or newer and "System Haptics" turned on in the iPhone's
// settings, and iOS may only allow it right after a tap. Otherwise tick()
// simply does nothing.

export function tick(): void {
  // `in` checks whether the browser has the function at all (Safari doesn't).
  if ('vibrate' in navigator) {
    navigator.vibrate(8) // 8 ms: a light tick, not a buzz
    return
  }
  toggleHiddenSwitch()
}

/**
 * Adds an invisible switch to the page, toggles it by clicking its label (a
 * click on a label toggles its input), and removes it again. A fresh switch
 * each time, as in published examples of this workaround.
 */
function toggleHiddenSwitch(): void {
  const input = document.createElement('input')
  input.type = 'checkbox'
  input.setAttribute('switch', '') // the iOS 18 switch style, which comes with haptics

  const label = document.createElement('label')
  label.setAttribute('aria-hidden', 'true') // not something a screen reader should announce
  // Drawn (in case iOS ignores a switch that isn't), but invisible, tiny and untouchable.
  label.style.position = 'fixed'
  label.style.top = '0'
  label.style.left = '0'
  label.style.width = '1px'
  label.style.height = '1px'
  label.style.overflow = 'hidden'
  label.style.opacity = '0'
  label.style.pointerEvents = 'none'
  label.append(input)

  document.body.append(label)
  label.click()
  label.remove()
}

/**
 * The iOS version from a browser's user agent text, e.g. "18.1", or null when
 * it isn't an iPhone/iPad. Shown on the settings page, since haptics need iOS 18.
 * (iPhone user agents contain e.g. "iPhone OS 18_1 like Mac OS X".)
 */
export function iosVersion(userAgent: string): string | null {
  const match = userAgent.match(/(?:iPhone|iPad|CPU) OS (\d+)_(\d+)/)
  return match ? `${match[1]}.${match[2]}` : null
}
