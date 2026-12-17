import { describe, expect, it } from 'vitest'
import { iosVersion } from '../src/lib/haptics'

describe('iosVersion', () => {
  it('reads the version from an iPhone user agent', () => {
    const iphone =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
    expect(iosVersion(iphone)).toBe('18.1')
  })

  it('reads it from an iPad user agent', () => {
    const ipad = 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
    expect(iosVersion(ipad)).toBe('17.5')
  })

  it('is null on other devices', () => {
    const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
    expect(iosVersion(windows)).toBeNull()
  })
})
