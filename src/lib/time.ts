/** Formats a time of day as "HH:mm" (24-hour, Norwegian style), in the phone's time zone. */
export function formatClock(date: Date): string {
  const parts = clockParts(date, date)
  return `${parts.hours}:${parts.minutes}`
}

/** A clock time split into hours and minutes, each marked if it differs from the timetable. */
export interface ClockParts {
  /** Two digits, e.g. "08". */
  hours: string
  /** Two digits, e.g. "05". */
  minutes: string
  /** True when the expected hour is not the scheduled one (e.g. 07:58 delayed to 08:01). */
  hoursChanged: boolean
  /** True when the expected minutes are not the scheduled ones. */
  minutesChanged: boolean
}

/**
 * Splits the expected time into hours and minutes, and says which of them
 * differ from the scheduled (aimed) time as shown on screen. Used to colour
 * exactly the digits a delay changed, so it is clear the time already
 * includes the delay.
 */
export function clockParts(expected: Date, aimed: Date): ClockParts {
  const hours = twoDigits(expected.getHours())
  const minutes = twoDigits(expected.getMinutes())
  return {
    hours,
    minutes,
    hoursChanged: hours !== twoDigits(aimed.getHours()),
    minutesChanged: minutes !== twoDigits(aimed.getMinutes()),
  }
}

/** 5 -> "05", 12 -> "12". */
function twoDigits(value: number): string {
  return String(value).padStart(2, '0')
}

/**
 * Says when something leaves, relative to `now`: "nå", "om 1 min", "om 12 min".
 * An hour or more away it shows the clock time instead, which is easier to read.
 */
export function formatDepartsIn(departure: Date, now: Date): string {
  const minutes = Math.floor((departure.getTime() - now.getTime()) / 60_000)
  if (minutes <= 0) return 'nå'
  if (minutes < 60) return `om ${minutes} min`
  return `kl. ${formatClock(departure)}`
}

/** Formats a duration in milliseconds as e.g. "34 min" or "1 t 5 min". */
export function formatDuration(ms: number): string {
  const totalMinutes = Math.round(ms / 60_000)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours === 0) return `${minutes} min`
  if (minutes === 0) return `${hours} t`
  return `${hours} t ${minutes} min`
}
