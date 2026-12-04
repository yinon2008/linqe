// Walk-forward replay: what happened after each past setup of a strategy on the same candles.
// Deterministic and free of look-ahead: at every step the strategy only sees candles up to that bar.
import type { Candle, Ctx, Dir, Timeframe } from './types.ts'
import { runStrategy } from './strategies/index.ts'

export type Outcome = 'target' | 'stop' | 'time'

export type Trade = {
  /** Index of the signal candle in the full series. */
  i: number
  dir: Dir
  entry: number
  stop: number
  target: number
  exit: number
  /** Candles from fill to exit. */
  bars: number
  outcome: Outcome
  /** Return on the money put into the position, as a fraction (0.01 = +1%). Negative for a loss. */
  ret: number
}

export type BacktestOptions = {
  /** Give up on a trade after this many candles and close it at the market. */
  maxBars: number
  /** How many candles the strategy sees at each step. */
  window?: number
  /** Only count setups in this direction. */
  dir?: Dir
  /** How many candles a signal stays valid while waiting for price to reach the entry. */
  fillBars?: number
  /** Analyse only the last `lookback` candles of the series. */
  lookback?: number
  /** Signals on candles this rejects are ignored (e.g. outside regular trading hours). */
  allow?: (signal: Candle) => boolean
}

const SPAN: Record<Timeframe, number> = { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '1d': 86400 }

/** Close a trade that starts at candle `from` (the fill candle). */
function resolve(c: Candle[], from: number, dir: Dir, entry: number, stop: number, target: number, maxBars: number): { exit: number; bars: number; outcome: Outcome; last: number } {
  const long = dir === 'long'
  const end = Math.min(c.length - 1, from + maxBars)
  for (let j = from; j <= end; j++) {
    const x = c[j]
    // a gap through the stop fills at the open, which is worse than the stop price
    const hitStop = long ? x.l <= stop : x.h >= stop
    if (hitStop) {
      const gap = long ? Math.min(stop, x.o) : Math.max(stop, x.o)
      return { exit: j > from ? gap : stop, bars: j - from, outcome: 'stop', last: j }
    }
    // when one candle spans both levels the stop is assumed first; the fill candle never counts as a win
    const hitTarget = long ? x.h >= target : x.l <= target
    if (hitTarget && j > from) return { exit: target, bars: j - from, outcome: 'target', last: j }
  }
  return { exit: c[end].c, bars: end - from, outcome: 'time', last: end }
}

/** Replay one strategy over the series and return every trade it would have produced. */
export function backtest(strategyId: string, ctx: Ctx, opts: BacktestOptions): Trade[] {
  const c = ctx.candles
  const window = opts.window ?? 250
  const fillBars = opts.fillBars ?? 3
  const warm = Math.min(window, 60)
  const start = Math.max(warm, opts.lookback ? c.length - opts.lookback : warm)
  const htf = ctx.htf
  const htfSpan = htf && htf.length > 1 ? Math.min(SPAN['1d'], Math.max(60, htf[1].t - htf[0].t)) : 0
  const out: Trade[] = []
  let h = 0
  // the last candle is "now": it is the live signal, not history
  for (let i = start; i < c.length - 1; i++) {
    if (opts.allow && !opts.allow(c[i])) continue
    const slice = c.slice(Math.max(0, i + 1 - window), i + 1)
    let hs: Candle[] | null = null
    if (htf && ctx.hasTime) {
      while (h < htf.length && htf[h].t + htfSpan <= c[i].t) h++
      hs = h >= 20 ? htf.slice(Math.max(0, h - 120), h) : null
    }
    const a = runStrategy(strategyId, { ...ctx, candles: slice, htf: hs })
    if (a.status !== 'setup' || !a.setup) continue
    const s = a.setup
    if (opts.dir && s.dir !== opts.dir) continue
    const target = s.targets[0]
    if (!(Math.abs(s.entry - s.stop) > 0) || !Number.isFinite(target)) continue
    // wait for price to trade at the entry
    let fill = -1
    for (let j = i + 1; j <= Math.min(c.length - 1, i + fillBars); j++) {
      if (c[j].l <= s.entry && c[j].h >= s.entry) {
        fill = j
        break
      }
      // price ran to the target or through the stop without us: the signal is void
      const gone = s.dir === 'long' ? c[j].l <= s.stop || c[j].h >= target : c[j].h >= s.stop || c[j].l <= target
      if (gone) break
    }
    if (fill < 0) continue
    const r = resolve(c, fill, s.dir, s.entry, s.stop, target, opts.maxBars)
    const sign = s.dir === 'long' ? 1 : -1
    out.push({ i, dir: s.dir, entry: s.entry, stop: s.stop, target, exit: r.exit, bars: r.bars, outcome: r.outcome, ret: (sign * (r.exit - s.entry)) / Math.abs(s.entry) })
    // one position at a time
    i = Math.max(i, r.last)
  }
  return out
}

export type Stats = {
  n: number
  targets: number
  stops: number
  timeouts: number
  /** Share of trades that ended in profit (any exit). */
  winRate: number
  /** Share of trades that reached the target. */
  targetRate: number
  /** Mean return per trade, as a fraction of the money in the position. */
  avgRet: number
  bestRet: number
  worstRet: number
  /** Median candles in a trade. */
  medBars: number
}

export function summarize(trades: Trade[]): Stats {
  const n = trades.length
  if (n === 0) return { n: 0, targets: 0, stops: 0, timeouts: 0, winRate: 0, targetRate: 0, avgRet: 0, bestRet: 0, worstRet: 0, medBars: 0 }
  const targets = trades.filter((t) => t.outcome === 'target').length
  const stops = trades.filter((t) => t.outcome === 'stop').length
  const rets = trades.map((t) => t.ret)
  const bars = trades.map((t) => t.bars).sort((a, b) => a - b)
  return {
    n,
    targets,
    stops,
    timeouts: n - targets - stops,
    winRate: rets.filter((r) => r > 0).length / n,
    targetRate: targets / n,
    avgRet: rets.reduce((s, r) => s + r, 0) / n,
    bestRet: Math.max(...rets),
    worstRet: Math.min(...rets),
    medBars: bars[bars.length >> 1],
  }
}

export type Signal = { dir: Dir; entry: number; stop: number; target: number; t: number }
export type Followed = { state: 'waiting' | 'open' | 'target' | 'stop' | 'missed'; exit: number | null; ret: number | null; closedT: number | null }

/**
 * Follow one recorded signal through the candles that came after it, with the same rules the
 * replay uses: wait up to `fillBars` candles for the entry, then stop first, then target.
 */
export function follow(sig: Signal, candles: Candle[], fillBars = 3): Followed {
  const none = { exit: null, ret: null, closedT: null }
  let from = candles.findIndex((x) => x.t > sig.t)
  if (from < 0) return { state: 'waiting', ...none }
  let fill = -1
  for (let j = from; j < Math.min(candles.length, from + fillBars); j++) {
    if (candles[j].l <= sig.entry && candles[j].h >= sig.entry) {
      fill = j
      break
    }
    const gone = sig.dir === 'long' ? candles[j].l <= sig.stop || candles[j].h >= sig.target : candles[j].h >= sig.stop || candles[j].l <= sig.target
    if (gone) return { state: 'missed', ...none }
  }
  if (fill < 0) return candles.length - from >= fillBars ? { state: 'missed', ...none } : { state: 'waiting', ...none }
  const r = resolve(candles, fill, sig.dir, sig.entry, sig.stop, sig.target, candles.length)
  if (r.outcome === 'time') return { state: 'open', ...none }
  const sign = sig.dir === 'long' ? 1 : -1
  return { state: r.outcome, exit: r.exit, ret: (sign * (r.exit - sig.entry)) / Math.abs(sig.entry), closedT: candles[r.last].t }
}

/** The exact context the replay gave a strategy at candle `i`: what was knowable at that moment. */
export function ctxAt(ctx: Ctx, i: number, window = 250): Ctx {
  const c = ctx.candles
  const slice = c.slice(Math.max(0, i + 1 - window), i + 1)
  let hs: Candle[] | null = null
  const htf = ctx.htf
  if (htf && ctx.hasTime && htf.length > 1) {
    const span = Math.min(SPAN['1d'], Math.max(60, htf[1].t - htf[0].t))
    let h = 0
    while (h < htf.length && htf[h].t + span <= c[i].t) h++
    hs = h >= 20 ? htf.slice(Math.max(0, h - 120), h) : null
  }
  return { ...ctx, candles: slice, htf: hs }
}
