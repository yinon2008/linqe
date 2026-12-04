// Market-structure primitives shared by the strategies.
import type { Candle, Ctx, Dir } from './types.ts'
import { ema, lastAtr } from './indicators.ts'
import { nyParts, RTH_OPEN, RTH_CLOSE } from './time.ts'

export type Swing = { i: number; price: number; kind: 'high' | 'low' }
export type StructEvent = { i: number; kind: 'BOS' | 'CHoCH'; dir: Dir; level: number; swingI: number }
export type Fvg = { i: number; dir: Dir; top: number; bottom: number; filled: boolean; touched: boolean }
export type OrderBlock = { i: number; dir: Dir; top: number; bottom: number; mitigated: boolean; touched: boolean; eventI: number }
export type Level = { price: number; kind: 'high' | 'low'; label: string; i: number }
export type Sweep = { i: number; level: number; side: 'high' | 'low'; label: string; extreme: number }

/** Pivot highs/lows: higher (lower) than the k candles on each side. A swing at i is only known at i + k. */
export function swings(c: Candle[], k = 3): Swing[] {
  const out: Swing[] = []
  for (let i = k; i < c.length - k; i++) {
    let hi = true
    let lo = true
    for (let j = 1; j <= k; j++) {
      if (!(c[i].h > c[i - j].h && c[i].h >= c[i + j].h)) hi = false
      if (!(c[i].l < c[i - j].l && c[i].l <= c[i + j].l)) lo = false
      if (!hi && !lo) break
    }
    if (hi) out.push({ i, price: c[i].h, kind: 'high' })
    if (lo) out.push({ i, price: c[i].l, kind: 'low' })
  }
  return out
}

/**
 * Break of structure: a close beyond the most recent confirmed swing.
 * BOS when it continues the current trend (or starts one), CHoCH when it flips it.
 */
export function structureEvents(c: Candle[], sw: Swing[], k = 3): StructEvent[] {
  const out: StructEvent[] = []
  let trend: Dir | null = null
  let hi: Swing | null = null
  let lo: Swing | null = null
  let p = 0
  for (let i = 0; i < c.length; i++) {
    while (p < sw.length && sw[p].i + k <= i) {
      if (sw[p].kind === 'high') hi = sw[p]
      else lo = sw[p]
      p++
    }
    if (hi && c[i].c > hi.price) {
      out.push({ i, kind: trend === 'short' ? 'CHoCH' : 'BOS', dir: 'long', level: hi.price, swingI: hi.i })
      trend = 'long'
      hi = null
    } else if (lo && c[i].c < lo.price) {
      out.push({ i, kind: trend === 'long' ? 'CHoCH' : 'BOS', dir: 'short', level: lo.price, swingI: lo.i })
      trend = 'short'
      lo = null
    }
  }
  return out
}

/** Trend from the last structure event; falls back to the slope of an EMA. */
export function trendOf(c: Candle[]): Dir | 'neutral' {
  if (c.length < 10) return 'neutral'
  const ev = structureEvents(c, swings(c))
  if (ev.length) return ev[ev.length - 1].dir
  const n = Math.min(50, Math.max(5, Math.floor(c.length / 2)))
  const e = ema(c.map((x) => x.c), n)
  const a = e[e.length - 1]
  const b = e[Math.max(0, e.length - 1 - Math.floor(n / 2))]
  if (a == null || b == null) return 'neutral'
  const d = a - b
  const tol = lastAtr(c) * 0.1
  return d > tol ? 'long' : d < -tol ? 'short' : 'neutral'
}

/** Fair value gaps: a 3-candle sequence where candle 1 and candle 3 do not overlap. i = middle candle. */
export function fvgs(c: Candle[]): Fvg[] {
  const out: Fvg[] = []
  for (let i = 1; i < c.length - 1; i++) {
    const a = c[i - 1]
    const b = c[i + 1]
    if (b.l > a.h) {
      const g: Fvg = { i, dir: 'long', top: b.l, bottom: a.h, filled: false, touched: false }
      for (let j = i + 2; j < c.length; j++) {
        if (c[j].l < g.top) g.touched = true
        if (c[j].l <= g.bottom) {
          g.filled = true
          break
        }
      }
      out.push(g)
    } else if (b.h < a.l) {
      const g: Fvg = { i, dir: 'short', top: a.l, bottom: b.h, filled: false, touched: false }
      for (let j = i + 2; j < c.length; j++) {
        if (c[j].h > g.bottom) g.touched = true
        if (c[j].h >= g.top) {
          g.filled = true
          break
        }
      }
      out.push(g)
    }
  }
  return out
}

/**
 * Order block: the last opposite-coloured candle at the origin of the move that broke structure.
 * mitigated = a later candle closed through the far side (the block failed).
 */
export function orderBlocks(c: Candle[], events: StructEvent[]): OrderBlock[] {
  const out: OrderBlock[] = []
  const seen = new Set<number>()
  for (const e of events) {
    // origin of the leg: extreme between the broken swing and the break
    let origin = e.swingI
    for (let j = e.swingI; j <= e.i; j++) {
      if (e.dir === 'long' ? c[j].l < c[origin].l : c[j].h > c[origin].h) origin = j
    }
    let ob = origin
    for (let j = origin; j >= Math.max(0, origin - 5); j--) {
      const opposite = e.dir === 'long' ? c[j].c < c[j].o : c[j].c > c[j].o
      if (opposite) {
        ob = j
        break
      }
    }
    if (seen.has(ob)) continue
    seen.add(ob)
    const b: OrderBlock = { i: ob, dir: e.dir, top: c[ob].h, bottom: c[ob].l, mitigated: false, touched: false, eventI: e.i }
    for (let j = e.i + 1; j < c.length; j++) {
      if (e.dir === 'long') {
        if (c[j].l <= b.top) b.touched = true
        if (c[j].c < b.bottom) {
          b.mitigated = true
          break
        }
      } else {
        if (c[j].h >= b.bottom) b.touched = true
        if (c[j].c > b.top) {
          b.mitigated = true
          break
        }
      }
    }
    out.push(b)
  }
  return out
}

/** Resting-liquidity levels: equal highs/lows, major swings, and (with timestamps) previous-day and session extremes. */
export function liquidityLevels(ctx: Ctx): Level[] {
  const c = ctx.candles
  const out: Level[] = []
  if (c.length < 7) return out
  const a = lastAtr(c)
  const sw = swings(c, 3)

  // equal highs / lows
  for (const kind of ['high', 'low'] as const) {
    const s = sw.filter((x) => x.kind === kind)
    for (let x = 0; x < s.length; x++) {
      for (let y = x + 1; y < s.length; y++) {
        if (Math.abs(s[x].price - s[y].price) <= a * 0.1) {
          out.push({
            price: kind === 'high' ? Math.max(s[x].price, s[y].price) : Math.min(s[x].price, s[y].price),
            kind,
            label: kind === 'high' ? 'שיאים שווים' : 'שפלים שווים',
            i: s[y].i,
          })
        }
      }
    }
  }

  // major swings
  for (const s of swings(c, 5)) {
    out.push({ price: s.price, kind: s.kind, label: s.kind === 'high' ? 'שיא קודם' : 'שפל קודם', i: s.i })
  }

  // time-based levels (intraday only)
  if (ctx.hasTime && ctx.tf !== '1d') {
    const fut = ctx.kind === 'future'
    // Futures trade from 18:00 NY: that evening belongs to the next day's session, so shift 6 hours
    // when working out which trading day a candle is in (Sunday evening counts as Monday).
    const parts = c.map((x) => ({ minutes: nyParts(x.t).minutes, date: nyParts(fut ? x.t + 6 * 3600 : x.t).date }))
    const today = parts[parts.length - 1].date
    const add = (label: string, pick: (idx: number) => boolean) => {
      let hi = -Infinity
      let lo = Infinity
      let last = -1
      for (let i = 0; i < c.length; i++) {
        if (!pick(i)) continue
        hi = Math.max(hi, c[i].h)
        lo = Math.min(lo, c[i].l)
        last = i
      }
      if (last < 0 || last >= c.length - 1) return
      out.push({ price: hi, kind: 'high', label: `גבוה ${label}`, i: last })
      out.push({ price: lo, kind: 'low', label: `נמוך ${label}`, i: last })
    }
    const prevDate = Array.from(new Set(parts.map((p) => p.date))).filter((d) => d < today).pop()
    if (prevDate) {
      add('יום קודם', (i) => parts[i].date === prevDate && (fut || (parts[i].minutes >= RTH_OPEN && parts[i].minutes < RTH_CLOSE)))
    }
    if (fut) {
      add('אסיה', (i) => parts[i].date === today && (parts[i].minutes >= 18 * 60 || parts[i].minutes < 3 * 60))
      add('לונדון', (i) => parts[i].date === today && parts[i].minutes >= 3 * 60 && parts[i].minutes < RTH_OPEN)
    } else {
      add('פרה-מרקט', (i) => parts[i].date === today && parts[i].minutes < RTH_OPEN)
    }
  }

  // de-duplicate near-identical levels, keeping the first label
  const dedup: Level[] = []
  for (const l of out.sort((x, y) => x.price - y.price || x.i - y.i)) {
    const prev = dedup[dedup.length - 1]
    if (prev && prev.kind === l.kind && Math.abs(prev.price - l.price) <= a * 0.02) {
      if (l.i < prev.i) prev.i = l.i
      // keep the outer price of the pair so longs and shorts are treated alike
      if (l.kind === 'high') prev.price = Math.max(prev.price, l.price)
      continue
    }
    dedup.push({ ...l })
  }
  return dedup
}

/** Liquidity sweep: a wick trades beyond a level and the candle closes back inside. Only the first test of each level counts. */
export function sweeps(c: Candle[], levels: Level[]): Sweep[] {
  const out: Sweep[] = []
  for (const l of levels) {
    for (let i = l.i + 1; i < c.length; i++) {
      if (l.kind === 'high') {
        if (c[i].c > l.price) break
        if (c[i].h > l.price) {
          out.push({ i, level: l.price, side: 'high', label: l.label, extreme: c[i].h })
          break
        }
      } else {
        if (c[i].c < l.price) break
        if (c[i].l < l.price) {
          out.push({ i, level: l.price, side: 'low', label: l.label, extreme: c[i].l })
          break
        }
      }
    }
  }
  return out.sort((x, y) => x.i - y.i)
}

/** Horizontal support/resistance: clusters of at least `minTouches` swing points within tol. */
export function srLevels(c: Candle[], minTouches = 2): { price: number; touches: number; lastI: number }[] {
  const a = lastAtr(c)
  const sw = swings(c, 3)
  const used = new Set<number>()
  const out: { price: number; touches: number; lastI: number }[] = []
  for (let x = 0; x < sw.length; x++) {
    if (used.has(x)) continue
    const group = [sw[x]]
    for (let y = x + 1; y < sw.length; y++) {
      if (!used.has(y) && Math.abs(sw[y].price - sw[x].price) <= a * 0.25) {
        group.push(sw[y])
        used.add(y)
      }
    }
    if (group.length >= minTouches) {
      out.push({
        price: group.reduce((s, g) => s + g.price, 0) / group.length,
        touches: group.length,
        lastI: Math.max(...group.map((g) => g.i)),
      })
    }
  }
  return out
}
