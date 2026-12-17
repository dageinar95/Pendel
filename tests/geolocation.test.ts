import { describe, expect, it } from 'vitest'
import { positionErrorMessage } from '../src/lib/geolocation'

describe('positionErrorMessage', () => {
  it('explains a denied permission', () => {
    expect(positionErrorMessage(1)).toContain('tilgang')
  })

  it('gives a different message for each known code', () => {
    const messages = new Set([1, 2, 3].map(positionErrorMessage))
    expect(messages.size).toBe(3)
  })

  it('has a fallback for unknown codes', () => {
    expect(positionErrorMessage(99)).toBe('Kunne ikke finne posisjonen din.')
  })
})
