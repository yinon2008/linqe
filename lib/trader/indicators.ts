import type { Candle } from './types.ts'
import { nyParts } from './time.ts'

export type Series = (number | null)[]

export function sma(v: number[], n: number): Series {
  const out: Series = new Array(v.length).fill(null)
  let sum = 0
  for (let i = 0; i < v.length; i++) {
    sum += v[i]
    if (i >= n) sum -= v[i - n]
    if (i >= n - 1) out[i] = sum / n
  }
  return out
}

/** EMA seeded with the SMA of the first n values. */
export function ema(v: number[], n: number): Series {
  const out: Series = new Array(v.length).fill(null)
  if (v.length < n) return out
  const k = 2 / (n + 1)
  let prev = 0
  for (let i = 0; i < n; i++) prev += v[i]
  prev /= n
  out[n - 1] = prev
  for (let i = n; i < v.length; i++) {
    prev = v[i] * k + prev * (1 - k)
    out[i] = prev
  }
  return out
}

/** Wilder RSI. */
export function rsi(closes: number[], n = 14): Series {
  const out: Series = new Array(closes.length).fill(null)
  if (closes.length <= n) return out
  let gain = 0
  let loss = 0
  for (let i = 1; i <= n; i++) {
    const d = closes[i] - closes[i - 1]
    if (d > 0) gain += d
    else loss -= d
  }
  gain /= n
  loss /= n
  const val = () => (loss === 0 ? (gain === 0 ? 50 : 100) : 100 - 100 / (1 + gain / loss))
  out[n] = val()
  for (let i = n + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1]
    gain = (gain * (n - 1) + Math.max(d, 0)) / n
    loss = (loss * (n - 1) + Math.max(-d, 0)) / n
    out[i] = val()
  }
  return out
}

/** Wilder ATR. */
export function atr(c: Candle[], n = 14): Series {
  const out: Series = new Array(c.length).fill(null)
  if (c.length < n) return out
  const tr = c.map((x, i) =>
    i === 0 ? x.h - x.l : Math.max(x.h - x.l, Math.abs(x.h - c[i - 1].c), Math.abs(x.l - c[i - 1].c)),
  )
  let prev = 0
  for (let i = 0; i < n; i++) prev += tr[i]
  prev /= n
  out[n - 1] = prev
  for (let i = n; i < c.length; i++) {
    prev = (prev * (n - 1) + tr[i]) / n
    out[i] = prev
  }
  return out
}

/** Latest ATR as a plain positive number; falls back to the average range, then to a tiny epsilon. */
export function lastAtr(c: Candle[], n = 14): number {
  const a = atr(c, n)
  const v = a[a.length - 1]
  if (v != null && v > 0) return v
  if (c.length === 0) return 1e-9
  const avg = c.reduce((s, x) => s + (x.h - x.l), 0) / c.length
  if (avg > 0) return avg
  return Math.max(Math.abs(c[c.length - 1].c) * 1e-4, 1e-9)
}

export function macd(closes: number[], fast = 12, slow = 26, sig = 9): { macd: Series; signal: Series; hist: Series } {
  const f = ema(closes, fast)
  const s = ema(closes, slow)
  const line: Series = closes.map((_, i) => (f[i] != null && s[i] != null ? (f[i] as number) - (s[i] as number) : null))
  const start = line.findIndex((x) => x != null)
  const signal: Series = new Array(closes.length).fill(null)
  if (start >= 0) {
    const sg = ema(line.slice(start) as number[], sig)
    for (let i = 0; i < sg.length; i++) signal[start + i] = sg[i]
  }
  const hist: Series = line.map((x, i) => (x != null && signal[i] != null ? x - (signal[i] as number) : null))
  return { macd: line, signal, hist }
}

export function bollinger(closes: number[], n = 20, k = 2): { mid: Series; upper: Series; lower: Series } {
  const mid = sma(closes, n)
  const upper: Series = new Array(closes.length).fill(null)
  const lower: Series = new Array(closes.length).fill(null)
  for (let i = n - 1; i < closes.length; i++) {
    const m = mid[i] as number
    let s = 0
    for (let j = i - n + 1; j <= i; j++) s += (closes[j] - m) ** 2
    const sd = Math.sqrt(s / n)
    upper[i] = m + k * sd
    lower[i] = m - k * sd
  }
  return { mid, upper, lower }
}

/** Session VWAP, resetting on each NY calendar date. Null where volume is missing. */
export function vwap(c: Candle[]): Series {
  const out: Series = new Array(c.length).fill(null)
  let pv = 0
  let vol = 0
  let day = ''
  for (let i = 0; i < c.length; i++) {
    const x = c[i]
    if (x.v == null || x.t === 0) continue
    const d = nyParts(x.t).date
    if (d !== day) {
      day = d
      pv = 0
      vol = 0
    }
    pv += ((x.h + x.l + x.c) / 3) * x.v
    vol += x.v
    if (vol > 0) out[i] = pv / vol
  }
  return out
}
