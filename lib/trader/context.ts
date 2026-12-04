// The bigger picture around one instrument: its trend on every timeframe, the broad market, and how it compares.
// Information only. It is shown next to the decision; it does not change the buy / do-not-buy rules.
import type { Candle, Timeframe } from './types.ts'
import { trendOf } from './structure.ts'
import { nyParts } from './time.ts'

export type Trend = 'up' | 'down' | 'flat'

export function trendState(c: Candle[]): Trend {
  const d = trendOf(c)
  return d === 'long' ? 'up' : d === 'short' ? 'down' : 'flat'
}

/** Change of the live price against the previous session's close, from closed daily candles. */
export function sessionChange(daily: Candle[], live: { price: number; t: number } | null): number | null {
  const n = daily.length
  if (n < 2) return null
  const last = daily[n - 1]
  if (!live) return last.c / daily[n - 2].c - 1
  // after the close the newest daily candle is today's own session, so the reference is the one before it
  const prev = nyParts(live.t).date === nyParts(last.t).date ? daily[n - 2] : last
  return prev.c > 0 ? live.price / prev.c - 1 : null
}

export type FrameTrend = { tf: Timeframe; trend: Trend }

export type Alignment = { up: number; down: number; total: number; tone: Trend; label: string }

export function alignment(frames: FrameTrend[]): Alignment {
  const up = frames.filter((f) => f.trend === 'up').length
  const down = frames.filter((f) => f.trend === 'down').length
  const total = frames.length
  if (total === 0) return { up, down, total, tone: 'flat', label: 'אין נתונים' }
  if (up === total) return { up, down, total, tone: 'up', label: 'כל טווחי הזמן למעלה' }
  if (down === total) return { up, down, total, tone: 'down', label: 'כל טווחי הזמן למטה' }
  if (up >= total - 1 && down === 0) return { up, down, total, tone: 'up', label: 'רוב טווחי הזמן למעלה' }
  if (down >= total - 1 && up === 0) return { up, down, total, tone: 'down', label: 'רוב טווחי הזמן למטה' }
  return { up, down, total, tone: 'flat', label: 'טווחי הזמן לא מסכימים' }
}

export type VixMood = { tone: 'calm' | 'normal' | 'tense' | 'fear'; label: string }

/** Conventional reading of the VIX level. */
export function vixMood(level: number): VixMood {
  if (level < 15) return { tone: 'calm', label: 'שוק רגוע' }
  if (level < 20) return { tone: 'normal', label: 'תנודתיות רגילה' }
  if (level < 30) return { tone: 'tense', label: 'שוק מתוח' }
  return { tone: 'fear', label: 'פחד בשוק' }
}

export type MarketLeg = { trend: Trend; change: number | null }

export type MarketRead = { tone: Trend; label: string }

/** One line for the broad market from SPY and QQQ: both have to agree for it to count as a direction. */
export function marketRead(spy: MarketLeg | null, qqq: MarketLeg | null): MarketRead {
  const legs = [spy, qqq].filter((x): x is MarketLeg => !!x && x.change != null)
  if (legs.length === 0) return { tone: 'flat', label: 'אין נתוני שוק' }
  const up = legs.every((l) => (l.change as number) > 0.001 && l.trend !== 'down')
  const down = legs.every((l) => (l.change as number) < -0.001 && l.trend !== 'up')
  if (up) return { tone: 'up', label: 'השוק הכללי עולה היום' }
  if (down) return { tone: 'down', label: 'השוק הכללי יורד היום' }
  return { tone: 'flat', label: 'השוק הכללי בלי כיוון ברור' }
}

/** How the instrument moved today compared with SPY, in fractions (0.01 = one percentage point stronger). */
export function relStrength(change: number | null, spyChange: number | null): number | null {
  return change == null || spyChange == null ? null : change - spyChange
}
