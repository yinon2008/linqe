// New York time helpers. All session logic in the analyzer is in NY time.

export type NyParts = { date: string; minutes: number; dow: number }

const fmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  weekday: 'short',
  hourCycle: 'h23',
})

const DOW: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
const cache = new Map<number, NyParts>()

/** NY calendar date (YYYY-MM-DD), minutes since NY midnight and day of week for a unix-seconds timestamp. */
export function nyParts(t: number): NyParts {
  const hit = cache.get(t)
  if (hit) return hit
  const p: Record<string, string> = {}
  for (const part of fmt.formatToParts(new Date(t * 1000))) p[part.type] = part.value
  const out: NyParts = {
    date: `${p.year}-${p.month}-${p.day}`,
    minutes: Number(p.hour) * 60 + Number(p.minute),
    dow: DOW[p.weekday] ?? 0,
  }
  if (cache.size > 20000) cache.clear()
  cache.set(t, out)
  return out
}

export const RTH_OPEN = 9 * 60 + 30
export const RTH_CLOSE = 16 * 60

export function isRth(t: number): boolean {
  const m = nyParts(t).minutes
  return m >= RTH_OPEN && m < RTH_CLOSE
}

export function fmtNyTime(t: number, withDate: boolean): string {
  const p = nyParts(t)
  const hh = String(Math.floor(p.minutes / 60)).padStart(2, '0')
  const mm = String(p.minutes % 60).padStart(2, '0')
  return withDate ? `${p.date.slice(8, 10)}/${p.date.slice(5, 7)} ${hh}:${mm}` : `${hh}:${mm}`
}
