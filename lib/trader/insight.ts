// Plain-language read-outs built on top of the strategy results: market pulse, readiness and one overall verdict.
import type { Analysis, Ctx, Dir } from './types.ts'
import { ema, rsi, vwap } from './indicators.ts'
import { trendOf } from './structure.ts'

export type Factor = { label: string; value: -1 | 0 | 1; text: string }
export type Pulse = { score: number; label: string; factors: Factor[] }

const sign = (d: Dir | 'neutral'): -1 | 0 | 1 => (d === 'long' ? 1 : d === 'short' ? -1 : 0)

/** Direction of the market right now, from -100 (falling hard) to +100 (rising hard), with the reasons in plain words. */
export function marketPulse(ctx: Ctx): Pulse {
  const c = ctx.candles
  const factors: Factor[] = []
  if (c.length < 30) return { score: 0, label: 'אין מספיק מידע', factors }
  const closes = c.map((x) => x.c)
  const last = closes[closes.length - 1]

  const st = sign(trendOf(c))
  factors.push({
    label: 'מבנה המחיר',
    value: st,
    text: st > 0 ? 'המחיר בונה שיאים ושפלים עולים' : st < 0 ? 'המחיר בונה שיאים ושפלים יורדים' : 'אין כיוון ברור במבנה',
  })

  const e9 = ema(closes, 9)[closes.length - 1]
  const e21 = ema(closes, 21)[closes.length - 1]
  if (e9 != null && e21 != null) {
    const tol = Math.abs(e21) * 0.0002
    const v: -1 | 0 | 1 = e9 - e21 > tol ? 1 : e21 - e9 > tol ? -1 : 0
    factors.push({
      label: 'ממוצעים נעים',
      value: v,
      text: v > 0 ? 'הממוצע המהיר מעל האיטי — מומנטום חיובי' : v < 0 ? 'הממוצע המהיר מתחת לאיטי — מומנטום שלילי' : 'הממוצעים צמודים — אין מומנטום',
    })
  }

  const r = rsi(closes)[closes.length - 1]
  if (r != null) {
    const v: -1 | 0 | 1 = r > 55 ? 1 : r < 45 ? -1 : 0
    const stretched = r >= 70 ? ' (מתוח למעלה — עלול לתקן)' : r <= 30 ? ' (מתוח למטה — עלול לקפוץ)' : ''
    factors.push({
      label: 'עוצמה (RSI)',
      value: v,
      text: `${v > 0 ? 'הקונים חזקים יותר' : v < 0 ? 'המוכרים חזקים יותר' : 'כוחות שקולים'}${stretched}`,
    })
  }

  if (ctx.hasTime && ctx.hasVolume && ctx.tf !== '1d') {
    const w = vwap(c)[c.length - 1]
    if (w != null) {
      const v: -1 | 0 | 1 = last > w ? 1 : last < w ? -1 : 0
      factors.push({
        label: 'מחיר ממוצע יומי (VWAP)',
        value: v,
        text: v > 0 ? 'המחיר מעל הממוצע של היום — הקונים שולטים' : v < 0 ? 'המחיר מתחת לממוצע של היום — המוכרים שולטים' : 'המחיר על הממוצע של היום',
      })
    }
  }

  if (ctx.htf && ctx.htf.length >= 30) {
    const v = sign(trendOf(ctx.htf))
    factors.push({
      label: 'התמונה הגדולה',
      value: v,
      text: v > 0 ? 'בטווח הזמן הגבוה המגמה עולה' : v < 0 ? 'בטווח הזמן הגבוה המגמה יורדת' : 'בטווח הזמן הגבוה אין מגמה',
    })
  }

  const sum = factors.reduce((s, f) => s + f.value, 0)
  const score = factors.length ? Math.round((sum / factors.length) * 100) : 0
  const label = score >= 60 ? 'עולה חזק' : score >= 20 ? 'נוטה לעלות' : score > -20 ? 'מדשדש' : score > -60 ? 'נוטה לרדת' : 'יורד חזק'
  return { score, label, factors }
}

/** 0–100: how much of a strategy's checklist is satisfied right now. Below 70 means a required step is still missing. */
export function readiness(a: Analysis): number {
  if (a.status === 'disabled' || a.status === 'no-data') return 0
  const req = a.conditions.filter((x) => x.required)
  const opt = a.conditions.filter((x) => !x.required)
  const reqShare = req.length ? req.filter((x) => x.met).length / req.length : 0
  const optShare = opt.length ? opt.filter((x) => x.met).length / opt.length : 1
  if (a.status === 'setup') return Math.round(70 + optShare * 30)
  return Math.min(69, Math.round(reqShare * 69))
}

export type VerdictKind = 'long' | 'short' | 'mixed' | 'wait'
export type Verdict = {
  kind: VerdictKind
  longCount: number
  shortCount: number
  /** Strongest complete setup, in the majority direction. */
  best: Analysis | null
  /** When nothing is complete: the strategy closest to completing. */
  closest: Analysis | null
  /** First required step the closest strategy is still waiting for. */
  missing: string | null
}

const GRADE = { A: 3, B: 2, C: 1 }

/** One overall answer from all strategy results. */
export function overall(results: Analysis[]): Verdict {
  const setups = results.filter((r) => r.status === 'setup' && r.setup)
  const longs = setups.filter((r) => r.setup!.dir === 'long')
  const shorts = setups.filter((r) => r.setup!.dir === 'short')
  const rank = (a: Analysis, b: Analysis) => GRADE[b.setup!.grade] - GRADE[a.setup!.grade] || readiness(b) - readiness(a)
  if (setups.length) {
    const kind: VerdictKind = longs.length && shorts.length ? 'mixed' : longs.length ? 'long' : 'short'
    const pool = longs.length >= shorts.length ? longs : shorts
    return { kind, longCount: longs.length, shortCount: shorts.length, best: [...pool].sort(rank)[0], closest: null, missing: null }
  }
  const open = results.filter((r) => r.status === 'no-setup' && r.conditions.length > 0)
  const closest = open.length ? [...open].sort((a, b) => readiness(b) - readiness(a))[0] : null
  const missing = closest?.conditions.find((x) => x.required && !x.met)?.label ?? null
  return { kind: 'wait', longCount: 0, shortCount: 0, best: null, closest, missing }
}
