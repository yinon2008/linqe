// One plain answer for the instrument on screen: do the system's own rules support buying right now?
// Every check is shown to the user; "buy" needs all of them. This is a rule check, not advice.
import type { Analysis, Kind } from './types.ts'
import type { Stats } from './backtest.ts'
import { FRICTION, MIN_SAMPLE } from './budget.ts'
import { rr } from './risk.ts'

export type Check = { ok: boolean; text: string }
export type Decision = { buy: boolean; checks: Check[] }

export type DecisionInput = {
  shown: Analysis | null
  kind: Kind
  /** Latest traded price, or null when there is none (screenshots). */
  live: number | null
  /** Past results of the shown strategy on this instrument, long side; null when not measured. */
  stats: Stats | null
  marketOpen: boolean
  /** Strategies that currently have a complete short setup. */
  shortCount: number
}

const pct = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(2)}%`

export function decide(d: DecisionInput): Decision {
  const checks: Check[] = []
  const s = d.shown && d.shown.status === 'setup' ? d.shown.setup : null
  if (d.kind === 'index') return { buy: false, checks: [{ ok: false, text: 'מדד לא נסחר ישירות — אפשר רק לנתח אותו.' }] }

  if (!s) checks.push({ ok: false, text: 'אין כרגע סטאפ מלא: לא כל תנאי החובה של השיטה מתקיימים.' })
  else if (s.dir === 'short') checks.push({ ok: false, text: 'הסטאפ שזוהה הוא לירידה (שורט), לא לקנייה.' })
  else checks.push({ ok: true, text: `סטאפ מלא לעלייה, דירוג ${s.grade}.` })
  const long = s && s.dir === 'long' ? s : null

  if (long) {
    checks.push(d.shortCount === 0 ? { ok: true, text: 'אף שיטה אחרת לא מזהה כרגע סטאפ לירידה.' } : { ok: false, text: `${d.shortCount === 1 ? 'שיטה אחת מזהה' : `${d.shortCount} שיטות מזהות`} במקביל סטאפ לירידה — השיטות חלוקות.` })

    const ratio = rr(long.entry, long.stop, long.targets[0])
    checks.push(ratio >= 1.5 ? { ok: true, text: `הרווח האפשרי ליעד הראשון גדול פי ${ratio.toFixed(1)} מהסיכון.` } : { ok: false, text: `הרווח האפשרי קטן מדי מול הסיכון (פי ${ratio.toFixed(1)}, נדרש לפחות 1.5).` })

    const st = d.stats
    if (!st) checks.push({ ok: false, text: 'אין בדיקת עבר לנתונים האלה, אז אי אפשר לדעת אם השיטה עובדת כאן.' })
    else if (st.n < MIN_SAMPLE) checks.push({ ok: false, text: `רק ${st.n} איתותים דומים בעבר — מעט מדי כדי לדעת אם השיטה עובדת כאן.` })
    else if (st.avgRet > FRICTION) checks.push({ ok: true, text: `ב-${st.n} איתותים דומים בעבר השיטה הרוויחה כאן בממוצע ${pct(st.avgRet)} לעסקה (${Math.round(st.winRate * 100)}% ברווח).` })
    else checks.push({ ok: false, text: `ב-${st.n} איתותים דומים בעבר השיטה לא הרוויחה כאן: ממוצע ${pct(st.avgRet)} לעסקה.` })

    if (d.live == null) checks.push({ ok: false, text: 'אין מחיר חי, אז אי אפשר לוודא שהמחיר עדיין באזור הכניסה.' })
    else if (d.live <= long.stop) checks.push({ ok: false, text: 'המחיר החי כבר ירד אל הסטופ — הסטאפ בוטל.' })
    else if (d.live >= long.targets[0]) checks.push({ ok: false, text: 'המחיר החי כבר הגיע ליעד — מאוחר מדי להיכנס.' })
    else if (d.live > long.entry + (long.entry - long.stop) * 0.5) checks.push({ ok: false, text: 'המחיר החי כבר ברח מעל הכניסה — מי שקונה עכשיו רודף אחרי המחיר.' })
    else checks.push({ ok: true, text: 'המחיר החי עדיין באזור הכניסה.' })

    checks.push(d.marketOpen ? { ok: true, text: 'השוק פתוח ונסחר עכשיו.' } : { ok: false, text: 'השוק סגור כרגע — המחיר בפתיחה יכול להיות אחר.' })
  }
  return { buy: checks.length > 0 && checks.every((c) => c.ok), checks }
}
