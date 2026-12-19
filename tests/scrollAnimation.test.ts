import { describe, expect, it } from 'vitest'
import { collapseScale, scrollFrame } from '../src/lib/scrollAnimation'

describe('scrollFrame', () => {
  it('starts at the old position and ends at the new one', () => {
    // An entry that was 72 px further down (dy = 72) slides up into place.
    expect(scrollFrame(72, 0, 1).offsetY).toBe(72) // start: remaining = 1
    expect(scrollFrame(72, 0, 0.5).offsetY).toBe(36)
    expect(scrollFrame(72, 0, 0).offsetY).toBe(0) // end
  })

  it('unfolds an entry that grew, revealing it gradually', () => {
    // A row (64 px) becoming the main card (300 px): 236 px hidden at the start.
    expect(scrollFrame(72, 236, 1).clipBottom).toBe(236)
    expect(scrollFrame(72, 236, 0.25).clipBottom).toBe(59)
    expect(scrollFrame(72, 236, 0).clipBottom).toBe(0)
  })

  it('hides nothing for an entry that did not grow', () => {
    expect(scrollFrame(-72, 0, 0.5).clipBottom).toBe(0)
  })
})

describe('collapseScale', () => {
  it('shrinks the content as much as the card shrinks', () => {
    expect(collapseScale(288, 72)).toBe(0.25) // a 288 px card into a 72 px row
  })

  it('never grows the content', () => {
    expect(collapseScale(60, 72)).toBe(1)
    expect(collapseScale(0, 72)).toBe(1)
  })
})
