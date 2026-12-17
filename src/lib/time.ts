/** Formats a time of day as "HH:mm" in Norwegian style. */
export function formatClock(date: Date): string {
  return date.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' })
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
