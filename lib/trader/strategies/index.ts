// Strategy registry.
import type { Analysis, Ctx, Strategy } from '../types.ts'
import { disabled, notEnough } from './helpers.ts'
import { tjr, obFvg, silverBullet, po3, ote } from './smc.ts'
import { orb, breakRetest, gap } from './breakout.ts'
import { emaPullback, vwapStrategy, macdStrategy } from './trend.ts'
import { rsiDivergence, bollingerStrategy, supplyDemand } from './reversal.ts'
import { candlePatterns, doubleTopBottom, headShoulders } from './patterns.ts'
import { turtleSoup, flag, squeeze, donchian, superTrendStrategy, rsi2, ichimoku, prevDay } from './advanced.ts'

export const STRATEGIES: Strategy[] = [
  tjr, obFvg, silverBullet, po3, ote,
  orb, breakRetest, gap,
  emaPullback, vwapStrategy, macdStrategy,
  rsiDivergence, bollingerStrategy, supplyDemand,
  candlePatterns, doubleTopBottom, headShoulders,
  turtleSoup, flag, squeeze, donchian, prevDay, superTrendStrategy, ichimoku, rsi2,
]

export const MIN_CANDLES = 30

/** Why a strategy cannot run on this data, or null when it can. */
export function disabledReason(s: Strategy, ctx: Pick<Ctx, 'hasTime' | 'hasVolume'>): string | null {
  if (s.needsTime && !ctx.hasTime) return 'השיטה תלויה בשעות המסחר, ובצילום מסך אין שעות. היא זמינה רק עם סימול.'
  if (s.needsVolume && !ctx.hasVolume) return 'השיטה תלויה בנפח המסחר, שלא זמין בנתונים האלה.'
  return null
}

export function getStrategy(id: string): Strategy | undefined {
  return STRATEGIES.find((s) => s.id === id)
}

/** Run one strategy safely: never throws, never returns a setup built on bad data. */
export function runStrategy(id: string, ctx: Ctx): Analysis {
  const s = getStrategy(id)
  if (!s) return disabled(id, 'אסטרטגיה לא מוכרת.')
  const why = disabledReason(s, ctx)
  if (why) return disabled(id, why)
  if (ctx.candles.length < MIN_CANDLES) return notEnough(id)
  try {
    return s.analyze(ctx)
  } catch {
    return { ...notEnough(id), summary: 'הניתוח נכשל על הנתונים האלה.' }
  }
}

export type Confluence = { long: string[]; short: string[]; results: Analysis[] }

/** Run every strategy and report which ones currently have a complete setup in each direction. */
export function confluence(ctx: Ctx): Confluence {
  const results = STRATEGIES.map((s) => runStrategy(s.id, ctx))
  return {
    long: results.filter((r) => r.status === 'setup' && r.bias === 'long').map((r) => r.strategyId),
    short: results.filter((r) => r.status === 'setup' && r.bias === 'short').map((r) => r.strategyId),
    results,
  }
}
