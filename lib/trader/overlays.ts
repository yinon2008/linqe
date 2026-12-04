// Chart overlays the user can switch on: moving averages, VWAP, Bollinger bands and the day's key price levels.
// Everything is computed from the candles on screen; nothing here feeds the buy / do-not-buy rules.
import type { Annotation, Candle, Timeframe } from './types.ts'
import { COLORS } from './types.ts'
import { bollinger, ema, vwap } from './indicators.ts'
import { isRth, nyParts, RTH_OPEN } from './time.ts'

export type OverlayFlags = { volume: boolean; ema9: boolean; ema21: boolean; ema200: boolean; vwap: boolean; bb: boolean; levels: boolean }

export const DEFAULT_OVERLAYS: OverlayFlags = { volume: true, ema9: false, ema21: false, ema200: false, vwap: true, bb: false, levels: true }

export const OVERLAY_KEYS: (keyof OverlayFlags)[] = ['volume', 'ema9', 'ema21', 'ema200', 'vwap', 'bb', 'levels']

export function validOverlays(x: unknown): x is OverlayFlags {
  const o = x as Record<string, unknown> | null
  return !!o && typeof o === 'object' && OVERLAY_KEYS.every((k) => typeof o[k] === 'boolean')
}

export type KeyLevels = {
  /** Index of the first candle of the current session day; the lines start there. */
  from: number
  prevHigh: number
  prevLow: number
  prevClose: number
  /** First regular-hours price of the current day; null before the open. */
  open: number | null
  /** Pre-market range of the current day; null when there were no pre-market candles. */
  preHigh: number | null
  preLow: number | null
}

/** Yesterday's regular-hours high, low and close, plus today's open and pre-market range. Intraday candles with real timestamps only. */
export function keyLevels(c: Candle[]): KeyLevels | null {
  const n = c.length
  if (n < 2 || c[n - 1].t === 0) return null
  const today = nyParts(c[n - 1].t).date
  let from = n - 1
  while (from > 0 && nyParts(c[from - 1].t).date === today) from--
  // the most recent earlier day that has regular-hours candles
  let prevDate = ''
  let prevHigh = -Infinity
  let prevLow = Infinity
  let prevClose = NaN
  for (let i = from - 1; i >= 0; i--) {
    const d = nyParts(c[i].t).date
    if (prevDate && d !== prevDate) break
    if (!isRth(c[i].t)) continue
    if (!prevDate) {
      prevDate = d
      prevClose = c[i].c
    }
    prevHigh = Math.max(prevHigh, c[i].h)
    prevLow = Math.min(prevLow, c[i].l)
  }
  if (!prevDate) return null
  let open: number | null = null
  let preHigh: number | null = null
  let preLow: number | null = null
  for (let i = from; i < n; i++) {
    if (isRth(c[i].t)) {
      if (open == null) open = c[i].o
    } else if (nyParts(c[i].t).minutes < RTH_OPEN) {
      preHigh = preHigh == null ? c[i].h : Math.max(preHigh, c[i].h)
      preLow = preLow == null ? c[i].l : Math.min(preLow, c[i].l)
    }
  }
  return { from, prevHigh, prevLow, prevClose, open, preHigh, preLow }
}

/**
 * Today's regular-hours volume so far against the average of earlier days up to the same time of day.
 * 2 means twice the usual volume for this hour. Null when there is not enough history or no volume yet.
 */
export function relVolume(c: Candle[]): { ratio: number; days: number } | null {
  const n = c.length
  if (n < 2 || c[n - 1].t === 0) return null
  const last = nyParts(c[n - 1].t)
  const sums = new Map<string, number>()
  for (const k of c) {
    if (k.v == null || !isRth(k.t)) continue
    const p = nyParts(k.t)
    if (p.minutes > last.minutes) continue
    sums.set(p.date, (sums.get(p.date) ?? 0) + k.v)
  }
  const today = sums.get(last.date) ?? 0
  sums.delete(last.date)
  const prior = Array.from(sums.values()).filter((v) => v > 0)
  if (!(today > 0) || prior.length < 3) return null
  const avg = prior.reduce((a, b) => a + b, 0) / prior.length
  return avg > 0 ? { ratio: today / avg, days: prior.length } : null
}

export function overlayAnnotations(c: Candle[], tf: Timeframe, hasTime: boolean, hasVolume: boolean, f: OverlayFlags): Annotation[] {
  const out: Annotation[] = []
  if (c.length < 2) return out
  const closes = c.map((x) => x.c)
  if (f.bb) {
    const b = bollinger(closes)
    out.push({ type: 'series', values: b.upper, color: COLORS.gray }, { type: 'series', values: b.lower, color: COLORS.gray })
  }
  if (f.ema200) out.push({ type: 'series', values: ema(closes, 200), color: COLORS.violet, label: 'EMA 200' })
  if (f.ema21) out.push({ type: 'series', values: ema(closes, 21), color: COLORS.amber, label: 'EMA 21' })
  if (f.ema9) out.push({ type: 'series', values: ema(closes, 9), color: COLORS.blue, label: 'EMA 9' })
  if (f.vwap && hasTime && hasVolume && tf !== '1d') out.push({ type: 'series', values: vwap(c), color: '#f472b6', label: 'VWAP' })
  if (f.levels && hasTime && tf !== '1d') {
    const k = keyLevels(c)
    if (k) {
      const line = (price: number, label: string, color: string) => out.push({ type: 'hline', i1: k.from, price, color, label, dashed: true })
      line(k.prevHigh, 'שיא אתמול', COLORS.gray)
      line(k.prevLow, 'שפל אתמול', COLORS.gray)
      line(k.prevClose, 'סגירה אתמול', COLORS.gray)
      if (k.open != null) line(k.open, 'פתיחת היום', COLORS.blue)
      if (k.preHigh != null && k.preLow != null) {
        line(k.preHigh, 'שיא טרום-מסחר', COLORS.violet)
        line(k.preLow, 'שפל טרום-מסחר', COLORS.violet)
      }
    }
  }
  return out
}
