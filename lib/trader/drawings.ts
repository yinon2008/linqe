// Drawings the user puts on the chart: lines, rectangles, Fibonacci levels.
// Points are anchored to candle time and price, so a drawing stays on the same spot when new candles
// arrive and when the timeframe changes.

export type Tool = 'cursor' | 'trend' | 'ray' | 'hline' | 'vline' | 'rect' | 'fib' | 'measure'

export type Point = { t: number; p: number }

export type Drawing =
  | { id: string; type: 'hline'; p: number }
  | { id: string; type: 'vline'; t: number }
  | { id: string; type: 'trend' | 'ray' | 'rect' | 'fib'; a: Point; b: Point }

export const TWO_POINT: Tool[] = ['trend', 'ray', 'rect', 'fib', 'measure']

export const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]

/**
 * Fractional candle index of a moment in time. Between two candles it interpolates, so overnight gaps
 * collapse the way they do on the chart; past either end it extends by `span` seconds per candle.
 */
export function xOfTime(times: number[], t: number, span: number): number {
  const n = times.length
  if (n === 0) return 0
  const step = span > 0 ? span : 60
  if (t <= times[0]) return (t - times[0]) / step
  if (t >= times[n - 1]) return n - 1 + (t - times[n - 1]) / step
  let lo = 0
  let hi = n - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (times[mid] <= t) lo = mid
    else hi = mid
  }
  const gap = times[hi] - times[lo]
  return lo + (gap > 0 ? (t - times[lo]) / gap : 0)
}

/** Inverse of xOfTime. */
export function timeOfX(times: number[], x: number, span: number): number {
  const n = times.length
  if (n === 0) return 0
  const step = span > 0 ? span : 60
  if (x <= 0) return times[0] + x * step
  if (x >= n - 1) return times[n - 1] + (x - (n - 1)) * step
  const i = Math.floor(x)
  return times[i] + (x - i) * (times[i + 1] - times[i])
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1
  const dy = y2 - y1
  const len = dx * dx + dy * dy
  const k = len > 0 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len)) : 0
  return Math.hypot(px - (x1 + k * dx), py - (y1 + k * dy))
}

export type Hit = 'a' | 'b' | 'body' | null

/**
 * What part of a drawing is under the pointer: an end handle, the body, or nothing.
 * `toX` and `toY` map time and price to pixels; `width` is the plot width (rays and levels run to it).
 */
export function hitTest(d: Drawing, px: number, py: number, toX: (t: number) => number, toY: (p: number) => number, width: number, tol = 6): Hit {
  if (d.type === 'hline') return Math.abs(py - toY(d.p)) <= tol ? 'body' : null
  if (d.type === 'vline') return Math.abs(px - toX(d.t)) <= tol ? 'body' : null
  const ax = toX(d.a.t)
  const ay = toY(d.a.p)
  const bx = toX(d.b.t)
  const by = toY(d.b.p)
  if (Math.hypot(px - ax, py - ay) <= tol + 2) return 'a'
  if (Math.hypot(px - bx, py - by) <= tol + 2) return 'b'
  if (d.type === 'trend') return distToSegment(px, py, ax, ay, bx, by) <= tol ? 'body' : null
  if (d.type === 'ray') {
    // from a through b, on to the edge of the plot
    const dx = bx - ax
    if (Math.abs(dx) < 1e-6) return distToSegment(px, py, ax, ay, bx, by) <= tol ? 'body' : null
    const ex = dx > 0 ? Math.max(width, bx) : Math.min(0, bx)
    const ey = ay + ((ex - ax) / dx) * (by - ay)
    return distToSegment(px, py, ax, ay, ex, ey) <= tol ? 'body' : null
  }
  const left = Math.min(ax, bx)
  const top = Math.min(ay, by)
  const bottom = Math.max(ay, by)
  if (d.type === 'rect') {
    const right = Math.max(ax, bx)
    return px >= left - tol && px <= right + tol && py >= top - tol && py <= bottom + tol ? 'body' : null
  }
  // fib: the levels run from the left anchor to the edge of the plot
  if (px < left - tol || py < top - tol || py > bottom + tol) return null
  for (const lv of FIB_LEVELS) if (Math.abs(py - (by + (ay - by) * lv)) <= tol) return 'body'
  return null
}

/** Move a whole drawing by a time and price offset. */
export function shift(d: Drawing, dt: number, dp: number): Drawing {
  if (d.type === 'hline') return { ...d, p: d.p + dp }
  if (d.type === 'vline') return { ...d, t: d.t + dt }
  return { ...d, a: { t: d.a.t + dt, p: d.a.p + dp }, b: { t: d.b.t + dt, p: d.b.p + dp } }
}

/** Move one end of a two-point drawing. */
export function setEnd(d: Drawing, end: 'a' | 'b', pt: Point): Drawing {
  if (d.type === 'hline' || d.type === 'vline') return d
  return end === 'a' ? { ...d, a: pt } : { ...d, b: pt }
}

/** Fibonacci prices between two anchors: level 0 at `b` (where the move ended), level 1 at `a` (where it began). */
export function fibPrices(a: number, b: number): { level: number; price: number }[] {
  return FIB_LEVELS.map((level) => ({ level, price: b + (a - b) * level }))
}

export type Measure = { dp: number; pct: number; bars: number }

export function measure(a: Point, b: Point, times: number[], span: number): Measure {
  return { dp: b.p - a.p, pct: a.p !== 0 ? (b.p - a.p) / a.p : 0, bars: Math.round(xOfTime(times, b.t, span) - xOfTime(times, a.t, span)) }
}

/** Magnet: the nearest of a candle's four prices when it is within `tol` (in price units), else the price itself. */
export function snapPrice(candle: { o: number; h: number; l: number; c: number } | undefined, p: number, tol: number): number {
  if (!candle) return p
  let best = p
  let gap = tol
  for (const v of [candle.o, candle.h, candle.l, candle.c]) {
    const g = Math.abs(v - p)
    if (g <= gap) {
      gap = g
      best = v
    }
  }
  return best
}

const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const point = (x: unknown): x is Point => !!x && typeof x === 'object' && num((x as Point).t) && num((x as Point).p)

/** Keeps only well-formed drawings from stored data. */
export function cleanDrawings(raw: unknown): Drawing[] {
  if (!Array.isArray(raw)) return []
  const out: Drawing[] = []
  for (const r of raw) {
    const d = r as { id?: unknown; type?: unknown; p?: unknown; t?: unknown; a?: unknown; b?: unknown } | null
    if (!d || typeof d.id !== 'string') continue
    if (d.type === 'hline' && num(d.p)) out.push({ id: d.id, type: 'hline', p: d.p })
    else if (d.type === 'vline' && num(d.t)) out.push({ id: d.id, type: 'vline', t: d.t })
    else if ((d.type === 'trend' || d.type === 'ray' || d.type === 'rect' || d.type === 'fib') && point(d.a) && point(d.b)) out.push({ id: d.id, type: d.type, a: { t: d.a.t, p: d.a.p }, b: { t: d.b.t, p: d.b.p } })
    if (out.length >= 60) break
  }
  return out
}
