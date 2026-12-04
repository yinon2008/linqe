// Helpers for building candle series in tests.
import type { Candle, Ctx } from './types.ts'

/** 2025-12-05 09:30 New York. */
export const BASE_T = 1764945000

/** Candles from a list of closes: open = previous close, wicks = spread beyond the body. 5-minute spacing. */
export function mk(closes: number[], spread = 0.5, startT = BASE_T, step = 300): Candle[] {
  return closes.map((c, i) => {
    const o = i === 0 ? c : closes[i - 1]
    return { t: startT + i * step, o, h: Math.max(o, c) + spread, l: Math.min(o, c) - spread, c, v: 1000 }
  })
}

/** Candles from explicit [o, h, l, c, v?] rows. */
export function fromOHLC(rows: number[][], startT = BASE_T, step = 300): Candle[] {
  return rows.map((r, i) => ({ t: startT + i * step, o: r[0], h: r[1], l: r[2], c: r[3], v: r[4] ?? 1000 }))
}

export function ctxOf(candles: Candle[], over: Partial<Ctx> = {}): Ctx {
  return { candles, htf: null, tf: '5m', kind: 'stock', hasTime: true, hasVolume: true, ...over }
}

/** Deterministic random walk (LCG) for robustness tests. */
export function randomWalk(seed: number, n = 200): Candle[] {
  let s = seed >>> 0
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
  const out: Candle[] = []
  let p = 100
  for (let i = 0; i < n; i++) {
    const o = p
    const c = o + (rnd() - 0.5) * 2
    const h = Math.max(o, c) + rnd() * 0.8
    const l = Math.min(o, c) - rnd() * 0.8
    out.push({ t: BASE_T + i * 300, o, h, l, c, v: Math.round(500 + rnd() * 1500) })
    p = c
  }
  return out
}

/** Linear ramp of closes from a to b in n steps (inclusive of b, exclusive of a). */
export function ramp(a: number, b: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => a + ((b - a) * (i + 1)) / n)
}
