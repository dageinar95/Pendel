import { describe, expect, it } from 'vitest'
import { formatDuration } from './time'

describe('formatDuration', () => {
  it('shows minutes only under an hour', () => {
    expect(formatDuration(34 * 60_000)).toBe('34 min')
  })

  it('shows whole hours without minutes', () => {
    expect(formatDuration(120 * 60_000)).toBe('2 t')
  })

  it('shows hours and minutes', () => {
    expect(formatDuration(65 * 60_000)).toBe('1 t 5 min')
  })
})
