import { describe, expect, it } from 'vitest'
import { formatDepartsIn, formatDuration } from '../src/lib/time'

describe('formatDepartsIn', () => {
  const now = new Date('2026-12-17T12:00:00Z')
  const inMinutes = (m: number) => new Date(now.getTime() + m * 60_000)

  it('says "nå" when it leaves now or has left', () => {
    expect(formatDepartsIn(now, now)).toBe('nå')
    expect(formatDepartsIn(inMinutes(-2), now)).toBe('nå')
  })

  it('counts whole minutes, rounding down', () => {
    expect(formatDepartsIn(inMinutes(1), now)).toBe('om 1 min')
    expect(formatDepartsIn(inMinutes(12.9), now)).toBe('om 12 min')
  })

  it('switches to the clock time an hour or more away', () => {
    expect(formatDepartsIn(inMinutes(60), now)).toMatch(/^kl\. \d\d[:.]\d\d$/)
  })
})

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
