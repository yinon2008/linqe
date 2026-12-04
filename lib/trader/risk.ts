// Position sizing, grading and generic risk warnings.
import type { Condition, Ctx, Dir, Grade, Instrument } from './types.ts'
import { lastAtr } from './indicators.ts'
import { trendOf } from './structure.ts'
import { nyParts, RTH_OPEN, RTH_CLOSE } from './time.ts'

export type Size = { units: number; unitLabel: string; riskUsd: number; microUnits?: number; microLabel?: string; note?: string }

/** How many shares / contracts fit the chosen risk. Stocks are capped at 4x account value (day-trading margin). */
export function positionSize(inst: Instrument, entry: number, stop: number, account: number, riskPct: number): Size {
  const dist = Math.abs(entry - stop)
  const budget = (account * riskPct) / 100
  if (inst.kind === 'index') return { units: 0, unitLabel: '', riskUsd: 0, note: 'מדד לא נסחר ישירות — ניתוח בלבד.' }
  if (!(dist > 0) || !(budget > 0) || !Number.isFinite(dist)) {
    return { units: 0, unitLabel: inst.kind === 'future' ? 'חוזים' : 'מניות', riskUsd: 0, note: 'אין מרחק בין כניסה לסטופ או שלא הוגדר סיכון.' }
  }
  if (inst.kind === 'future') {
    const pv = inst.pointValue ?? 1
    const units = Math.floor(budget / (dist * pv))
    const out: Size = { units, unitLabel: 'חוזים', riskUsd: units * dist * pv }
    if (inst.micro) {
      out.microUnits = Math.floor(budget / (dist * inst.micro.pointValue))
      out.microLabel = `מיקרו (${inst.micro.symbol})`
    }
    if (units === 0) out.note = 'הסיכון שהגדרת קטן מדי לחוזה מלא אחד.'
    return out
  }
  let units = Math.floor(budget / dist)
  let note: string | undefined
  const cap = Math.floor((account * 4) / entry)
  if (units > cap) {
    units = Math.max(cap, 0)
    note = 'הכמות הוגבלה לפי כוח הקנייה (פי 4 מהחשבון).'
  }
  if (units === 0) note = 'הסיכון שהגדרת קטן מדי למניה אחת.'
  return { units, unitLabel: 'מניות', riskUsd: units * dist, note }
}

/** Reward-to-risk ratio for one target. */
export function rr(entry: number, stop: number, target: number): number {
  const risk = Math.abs(entry - stop)
  if (!(risk > 0)) return 0
  return Math.abs(target - entry) / risk
}

/** Grade from the share of optional (non-required) conditions that are met. */
export function gradeOf(conditions: Condition[]): Grade {
  const opt = conditions.filter((c) => !c.required)
  if (opt.length === 0) return 'B'
  const share = opt.filter((c) => c.met).length / opt.length
  return share >= 2 / 3 ? 'A' : share >= 1 / 3 ? 'B' : 'C'
}

/** Warnings that apply to any setup regardless of strategy. */
export function commonRisks(ctx: Ctx, plan: { dir: Dir; entry: number; stop: number; targets: number[] }): string[] {
  const out: string[] = []
  const c = ctx.candles
  if (c.length === 0) return out
  const a = lastAtr(c)
  const dist = Math.abs(plan.entry - plan.stop)

  if (ctx.htf && ctx.htf.length >= 20) {
    const t = trendOf(ctx.htf)
    if (t !== 'neutral' && t !== plan.dir) out.push('העסקה נגד המגמה בטיימפריים הגבוה יותר — סיכוי נמוך יותר.')
  }
  if (dist < a * 0.3) out.push('הסטופ צמוד מאוד (פחות מ-0.3 ATR) — תנודה רגילה עלולה להוציא אותך.')
  if (dist > a * 3) out.push('הסטופ רחוק מאוד (יותר מ-3 ATR) — ההפסד למניה גדול, הקטן כמות.')
  if (plan.targets.length && rr(plan.entry, plan.stop, plan.targets[0]) < 1.5) {
    out.push('יחס סיכוי/סיכון ליעד הראשון נמוך מ-1.5 — העסקה לא משתלמת סטטיסטית.')
  }
  if (ctx.hasVolume && c.length >= 21) {
    const last = c[c.length - 1].v
    const avg = c.slice(-21, -1).reduce((s, x) => s + (x.v ?? 0), 0) / 20
    if (last != null && avg > 0 && last < avg * 0.7) out.push('הנפח בנר האחרון חלש מהממוצע — אין אישור מהשוק.')
  }
  if (ctx.hasTime && ctx.tf !== '1d' && ctx.tf !== '1h') {
    const m = nyParts(c[c.length - 1].t).minutes
    if (m >= RTH_OPEN && m < RTH_OPEN + 15) out.push('רבע השעה הראשונה של המסחר — תנודתיות גבוהה ופריצות שווא.')
    else if (m >= 11 * 60 + 30 && m < 13 * 60 + 30) out.push('שעות הצהריים בניו יורק — נפח נמוך ותנועות איטיות.')
    else if (m >= RTH_CLOSE - 15 && m < RTH_CLOSE) outPushClose(out)
    else if (ctx.kind !== 'future' && (m < RTH_OPEN || m >= RTH_CLOSE)) out.push('מחוץ לשעות המסחר הרגילות — נזילות דלה ומרווחים רחבים.')
  }
  return out
}

function outPushClose(out: string[]) {
  out.push('רבע השעה האחרונה לפני הסגירה — אין זמן לעסקה להתפתח.')
}
