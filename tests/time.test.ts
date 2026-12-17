import { describe, expect, it } from 'vitest'
import { clockParts, formatClock, formatDepartsIn, formatDuration } from '../src/lib/time'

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

/** A local time on the test day, e.g. local(8, 5). Local, because the clock shows the phone's time zone. */
function local(hour: number, minute: number): Date {
  return new Date(2026, 11, 17, hour, minute) // months count from 0, so 11 = December
}

describe('formatClock', () => {
  it('shows hours and minutes with two digits each', () => {
    expect(formatClock(local(8, 5))).toBe('08:05')
    expect(formatClock(local(23, 59))).toBe('23:59')
  })
})

describe('clockParts', () => {
  it('marks nothing when the time is as scheduled', () => {
    expect(clockParts(local(8, 10), local(8, 10))).toEqual({
      hours: '08',
      minutes: '10',
      hoursChanged: false,
      minutesChanged: false,
    })
  })

  it('marks only the minutes when a delay stays within the hour', () => {
    const parts = clockParts(local(8, 13), local(8, 10))
    expect(parts.minutesChanged).toBe(true)
    expect(parts.hoursChanged).toBe(false)
  })

  it('marks hours and minutes when a delay crosses the hour (07:58 -> 08:01)', () => {
    const parts = clockParts(local(8, 1), local(7, 58))
    expect(parts).toMatchObject({ hours: '08', minutes: '01', hoursChanged: true, minutesChanged: true })
  })

  it('marks only the hours for a delay of exactly one hour', () => {
    const parts = clockParts(local(9, 10), local(8, 10))
    expect(parts.hoursChanged).toBe(true)
    expect(parts.minutesChanged).toBe(false)
  })

  it('marks nothing for a delay of a few seconds that does not change the shown minute', () => {
    const aimed = local(8, 10)
    const expected = new Date(aimed.getTime() + 40_000) // 08:10:40, still shown as 08:10
    expect(clockParts(expected, aimed).minutesChanged).toBe(false)
  })
})
