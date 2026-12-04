// Mapping to and from the public Yahoo Finance chart endpoint.
import type { Candle, Timeframe } from './types.ts'

export function yahooParams(tf: Timeframe): { interval: string; range: string } {
  switch (tf) {
    case '1m':
      return { interval: '1m', range: '5d' }
    case '5m':
      return { interval: '5m', range: '1mo' }
    case '15m':
      return { interval: '15m', range: '1mo' }
    case '1h':
      return { interval: '60m', range: '3mo' }
    case '1d':
      return { interval: '1d', range: '2y' }
  }
}

/** The timeframe used for the "higher timeframe trend" check. */
export function htfOf(tf: Timeframe): Timeframe | null {
  switch (tf) {
    case '1m':
      return '15m'
    case '5m':
    case '15m':
      return '1h'
    case '1h':
      return '1d'
    case '1d':
      return null
  }
}

export function isTimeframe(x: string): x is Timeframe {
  return x === '1m' || x === '5m' || x === '15m' || x === '1h' || x === '1d'
}

/**
 * Extended-hours data often contains bad prints: a single trade far from the market that shows up
 * as a huge wick. Left in, they look like liquidity levels and sweeps that never happened.
 * Wicks of candles outside the regular session are capped at 3x the median candle range.
 */
export function clampExtendedWicks(c: Candle[], isRegular: (t: number) => boolean): Candle[] {
  if (c.length < 10) return c
  // extended-hours candles are much smaller than regular ones, so measure against their own median
  const ext = c.filter((x) => !isRegular(x.t))
  const pool = ext.length >= 10 ? ext : c
  const ranges = pool.map((x) => x.h - x.l).sort((a, b) => a - b)
  const cap = ranges[ranges.length >> 1] * 3
  if (!(cap > 0)) return c
  return c.map((x) => {
    if (isRegular(x.t)) return x
    const top = Math.max(x.o, x.c)
    const bot = Math.min(x.o, x.c)
    if (x.h - top <= cap && bot - x.l <= cap) return x
    return { ...x, h: Math.min(x.h, top + cap), l: Math.max(x.l, bot - cap) }
  })
}

/**
 * Keep only candles that have finished. While a market is trading Yahoo returns the bar that is
 * still forming and, after it, a "live" row stamped with the current time (o=h=l=c, volume 0).
 * Strategies read the last candle as a closed one, so both must go.
 */
export function closedOnly(c: Candle[], tf: Timeframe, nowSec: number): Candle[] {
  // a daily bar is stamped at the session open and closes 6.5 hours later
  const span = tf === '1d' ? 23400 : tf === '1h' ? 3600 : tf === '15m' ? 900 : tf === '5m' ? 300 : 60
  let n = c.length
  while (n > 0 && c[n - 1].t + span > nowSec) n--
  // a live row can also trail a finished bar (after the close): it sits inside the previous interval
  if (tf !== '1d' && n >= 2 && c[n - 1].t - c[n - 2].t < span) n--
  return n === c.length ? c : c.slice(0, n)
}

/** Turn a Yahoo chart response into candles. Rows with any missing OHLC value are dropped. */
export function parseYahooChart(json: unknown): Candle[] {
  const chart = (json as { chart?: { error?: { description?: string } | null; result?: unknown[] | null } } | null)?.chart
  if (!chart) throw new Error('תשובה לא צפויה ממקור הנתונים.')
  if (chart.error) throw new Error(chart.error.description || 'מקור הנתונים החזיר שגיאה.')
  const res = chart.result?.[0] as
    | { timestamp?: number[]; indicators?: { quote?: { open?: (number | null)[]; high?: (number | null)[]; low?: (number | null)[]; close?: (number | null)[]; volume?: (number | null)[] }[] } }
    | undefined
  const ts = res?.timestamp
  const q = res?.indicators?.quote?.[0]
  if (!ts || !q) return []
  const out: Candle[] = []
  for (let i = 0; i < ts.length; i++) {
    const o = q.open?.[i]
    const h = q.high?.[i]
    const l = q.low?.[i]
    const c = q.close?.[i]
    if (o == null || h == null || l == null || c == null) continue
    if (![o, h, l, c].every(Number.isFinite)) continue
    out.push({ t: ts[i], o, h: Math.max(h, o, c), l: Math.min(l, o, c), c, v: q.volume?.[i] ?? 0 })
  }
  return out
}

export type Live = { price: number; t: number }

/** The latest traded price from the same chart response (regular session), or null when absent. */
export function parseYahooLive(json: unknown): Live | null {
  const meta = (json as { chart?: { result?: { meta?: { regularMarketPrice?: unknown; regularMarketTime?: unknown } }[] | null } } | null)?.chart?.result?.[0]?.meta
  const price = meta?.regularMarketPrice
  const t = meta?.regularMarketTime
  if (typeof price !== 'number' || typeof t !== 'number' || !(price > 0) || !Number.isFinite(price) || !(t > 0)) return null
  return { price, t }
}

const spanOf = (tf: Timeframe) => (tf === '1d' ? 23400 : tf === '1h' ? 3600 : tf === '15m' ? 900 : tf === '5m' ? 300 : 60)

/**
 * The candle that is still forming, built from the rows `closedOnly` dropped and the latest trade.
 * It is for display and for following open trades only: strategies never see it.
 */
export function formingCandle(all: Candle[], closedCount: number, tf: Timeframe, nowSec: number, live: Live | null): Candle | null {
  const rest = all.slice(closedCount)
  if (rest.length === 0) return null
  const first = rest[0]
  // rows left over after the close are not a forming bar
  if (first.t > nowSec || first.t + spanOf(tf) <= nowSec) return null
  let h = first.h
  let l = first.l
  let c = first.c
  let v = first.v ?? 0
  for (let i = 1; i < rest.length; i++) {
    h = Math.max(h, rest[i].h)
    l = Math.min(l, rest[i].l)
    c = rest[i].c
    v += rest[i].v ?? 0
  }
  if (live && live.t >= first.t && live.t <= nowSec + 5) {
    c = live.price
    h = Math.max(h, c)
    l = Math.min(l, c)
  }
  return { t: first.t, o: first.o, h, l, c, v }
}

/** The newest price in a chart response: the latest row or the regular-session trade, whichever is later. */
export function parseYahooLast(json: unknown): Live | null {
  const meta = parseYahooLive(json)
  let row: Live | null = null
  try {
    const rows = parseYahooChart(json)
    const k = rows[rows.length - 1]
    if (k && k.c > 0) row = { price: k.c, t: k.t }
  } catch {
    /* fall back to the meta price */
  }
  if (!meta) return row
  if (!row) return meta
  return row.t > meta.t ? row : meta
}

/** Fold one live trade into the forming candle; starts the next candle when the current one has closed. */
export function tickCandle(forming: Candle | null, lastClosedT: number, tf: Timeframe, tick: Live): Candle | null {
  const span = spanOf(tf)
  if (forming && tick.t >= forming.t && (tf === '1d' || tick.t < forming.t + span)) {
    if (tick.price === forming.c) return forming
    return { ...forming, h: Math.max(forming.h, tick.price), l: Math.min(forming.l, tick.price), c: tick.price }
  }
  if (tf === '1d') return forming
  // the candle after the last known one; anything further away means a gap we cannot place
  const prevT = forming ? forming.t : lastClosedT
  const nextT = prevT + span
  if (tick.t >= nextT && tick.t < nextT + span) return { t: nextT, o: tick.price, h: tick.price, l: tick.price, c: tick.price, v: 0 }
  return forming
}
