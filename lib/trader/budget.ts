// Budget planner: for a cash amount and a holding time, which current setups fit and what similar
// setups did in the recent past. Rule-based only; the "estimate" is the measured past average, not a forecast.
import type { Analysis, Ctx, Instrument, Timeframe } from './types.ts'
import { confluence } from './strategies/index.ts'
import { backtest, summarize } from './backtest.ts'
import type { Stats } from './backtest.ts'
import { isRth } from './time.ts'

export type Horizon = { id: string; label: string; tf: Timeframe; maxBars: number; minutes: number }

/** Holding times the planner offers. Each one is analysed on the candle size that suits it. */
export const HORIZONS: Horizon[] = [
  { id: 'm30', label: 'עד חצי שעה', tf: '1m', maxBars: 30, minutes: 30 },
  { id: 'h2', label: 'עד שעתיים', tf: '5m', maxBars: 24, minutes: 120 },
  { id: 'day', label: 'עד סוף היום', tf: '15m', maxBars: 26, minutes: 390 },
  { id: 'days', label: 'כמה ימים', tf: '1h', maxBars: 21, minutes: 3 * 390 },
  { id: 'weeks', label: 'כמה שבועות', tf: '1d', maxBars: 15, minutes: 15 * 390 },
]

/** Fewer past cases than this and the history says nothing reliable. */
export const MIN_SAMPLE = 8

/** Assumed round-trip trading friction (spread and slippage) a past average must beat to count as positive. */
export const FRICTION = 0.0005

export type Tier = 'proven' | 'thin' | 'weak'

export type Pick = {
  inst: Instrument
  strategyId: string
  grade: 'A' | 'B' | 'C'
  entry: number
  stop: number
  target: number
  shares: number
  /** Money actually put in (shares x entry); can be below the budget when only whole shares are allowed. */
  cost: number
  profitIfTarget: number
  lossIfStop: number
  stats: Stats
  /** Past average result of this strategy on this symbol, in dollars for this position size. */
  expected: number
  tier: Tier
  /** How many strategies currently agree on this direction. */
  agree: number
}

export type PlanResult = { pick: Pick | null; reason: 'ok' | 'no-setup' | 'too-expensive' | 'not-tradable' }

const floor4 = (x: number) => Math.floor(x * 10000) / 10000

/**
 * Plan one symbol. Only long setups are considered: a cash budget cannot sell short.
 * When several strategies have a setup, the one with the best measured history is used.
 */
export function planSymbol(inst: Instrument, ctx: Ctx, budget: number, horizon: Horizon, fractional: boolean): PlanResult {
  if (inst.kind !== 'stock' && inst.kind !== 'etf') return { pick: null, reason: 'not-tradable' }
  if (!(budget > 0)) return { pick: null, reason: 'too-expensive' }
  const longs = confluence(ctx).results.filter((r): r is Analysis & { setup: NonNullable<Analysis['setup']> } => r.status === 'setup' && !!r.setup && r.setup.dir === 'long')
  if (longs.length === 0) return { pick: null, reason: 'no-setup' }

  // past signals count only when the market was open: that is when the trade could really be taken
  const allow = ctx.hasTime && ctx.tf !== '1d' ? (x: { t: number }) => isRth(x.t) : undefined
  let best: Pick | null = null
  let affordable = false
  for (const r of longs) {
    const s = r.setup
    const target = s.targets[0]
    if (!(s.entry > 0) || !(s.stop > 0) || !(s.stop < s.entry) || !(target > s.entry)) continue
    const shares = fractional ? floor4(budget / s.entry) : Math.floor(budget / s.entry)
    if (!(shares > 0)) continue
    affordable = true
    const cost = shares * s.entry
    const stats = summarize(backtest(r.strategyId, ctx, { maxBars: horizon.maxBars, dir: 'long', allow }))
    const tier: Tier = stats.n < MIN_SAMPLE ? 'thin' : stats.avgRet > FRICTION ? 'proven' : 'weak'
    const pick: Pick = {
      inst,
      strategyId: r.strategyId,
      grade: s.grade,
      entry: s.entry,
      stop: s.stop,
      target,
      shares,
      cost,
      profitIfTarget: shares * (target - s.entry),
      lossIfStop: shares * (s.entry - s.stop),
      stats,
      expected: cost * stats.avgRet,
      tier,
      agree: longs.length,
    }
    if (!best || rankPick(pick) > rankPick(best)) best = pick
  }
  if (!best) return { pick: null, reason: affordable ? 'no-setup' : 'too-expensive' }
  return { pick: best, reason: 'ok' }
}

const TIER_RANK: Record<Tier, number> = { proven: 2, thin: 1, weak: 0 }

/** Higher is better: proven history first, then the size of the measured average, then agreement. */
export function rankPick(p: Pick): number {
  const hist = p.tier === 'thin' ? 0 : Math.max(-0.05, Math.min(0.05, p.stats.avgRet))
  return TIER_RANK[p.tier] * 1000 + hist * 10000 + p.agree
}

/** Liquid, widely traded names the planner scans. Tight spreads matter for small accounts. */
export const BUDGET_UNIVERSE = [
  'SPY', 'QQQ', 'NVDA', 'AAPL', 'MSFT', 'AMZN', 'META', 'GOOGL', 'TSLA', 'AMD', 'AVGO', 'NFLX', 'PLTR', 'INTC', 'MU', 'ORCL',
  'CRM', 'ADBE', 'QCOM', 'UBER', 'COIN', 'HOOD', 'SMCI', 'SHOP', 'PYPL', 'BAC', 'JPM', 'GS', 'WMT', 'COST', 'DIS', 'NKE',
  'BA', 'XOM', 'CVX', 'KO', 'PFE', 'F', 'T', 'CSCO',
]
