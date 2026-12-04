// Trend group: EMA 9/21 pullback, VWAP, MACD.
import type { Annotation, Strategy } from '../types.ts'
import { COLORS } from '../types.ts'
import { ema, macd, vwap } from '../indicators.ts'
import { both, cond, htfCond, maxHigh, minLow, pickTargets } from './helpers.ts'
import type { Draft, View } from './helpers.ts'

const closes = (v: View) => v.c.map((x) => x.c)

function emaCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const cl = closes(v)
  const e9 = ema(cl, 9)
  const e21 = ema(cl, 21)
  const e50 = ema(cl, 50)
  const ann: Annotation[] = [
    { type: 'series', values: e9, color: COLORS.blue, label: 'EMA 9' },
    { type: 'series', values: e21, color: COLORS.amber, label: 'EMA 21' },
  ]
  const f = e9[n - 1]
  const s = e21[n - 1]
  const sPrev = e21[n - 6]
  if (f == null || s == null || sPrev == null) {
    return { conditions: [cond('מספיק נרות לחישוב הממוצעים', false)], plan: null, ann, recency: 0 }
  }
  const trend = f > s && s > sPrev
  let pull = -1
  for (let i = n - 1; i >= n - 5; i--) {
    const x9 = e9[i]
    const x21 = e21[i]
    if (x9 != null && x21 != null && c[i].l <= x9 && c[i].l >= x21 - a * 0.3) {
      pull = i
      break
    }
  }
  const last = c[n - 1]
  const confirm = last.c > f && last.c > last.o
  const conditions = [
    cond(v.w('מגמה עולה: EMA 9 מעל EMA 21, ו-EMA 21 עולה', 'מגמה יורדת: EMA 9 מתחת ל-EMA 21, ו-EMA 21 יורד'), trend),
    cond('תיקון: המחיר חזר לאזור שבין הממוצעים ב-5 הנרות האחרונים', pull >= 0),
    cond(v.w('נר אישור: נר ירוק שנסגר מעל EMA 9', 'נר אישור: נר אדום שנסגר מתחת ל-EMA 9'), confirm),
  ]
  if (pull < 0) return { conditions, plan: null, ann, recency: 0 }
  ann.push({ type: 'marker', i: pull, price: c[pull].l, color: COLORS.amber, label: 'תיקון', above: false })
  const entry = last.c
  const stop = Math.min(minLow(c, pull, n - 1), s) - a * 0.1
  const targets = pickTargets(entry, stop, [maxHigh(c, n - 30, n - 1)])
  conditions.push(...htfCond(v))
  const x50 = e50[n - 1]
  if (x50 != null) conditions.push(cond(v.w('המחיר מעל EMA 50', 'המחיר מתחת ל-EMA 50'), last.c > x50, false))
  conditions.push(cond('התיקון רדוד (לא נגע ב-EMA 21)', c[pull].l > s, false))
  return { conditions, plan: { entry, stop, targets }, ann, recency: pull }
}

function vwapCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const vw = vwap(c)
  const ann: Annotation[] = [{ type: 'series', values: vw, color: COLORS.violet, label: 'VWAP' }]
  const w = vw[n - 1]
  if (w == null || n < 12) return { conditions: [cond('VWAP זמין (צריך נפח ושעות)', false)], plan: null, ann, recency: 0 }
  let above = 0
  for (let i = n - 10; i < n; i++) if (vw[i] != null && c[i].c > (vw[i] as number)) above++
  const side = above >= 7
  let touch = -1
  for (let i = n - 1; i >= n - 5; i--) {
    if (vw[i] != null && c[i].l <= (vw[i] as number) + a * 0.15) {
      touch = i
      break
    }
  }
  const last = c[n - 1]
  const reject = last.c > w && last.c > last.o
  const conditions = [
    cond(v.w('המחיר נסחר מעל ה-VWAP (רוב 10 הנרות האחרונים)', 'המחיר נסחר מתחת ל-VWAP (רוב 10 הנרות האחרונים)'), side),
    cond('המחיר חזר לגעת ב-VWAP ב-5 הנרות האחרונים', touch >= 0),
    cond(v.w('דחייה: נר ירוק שנסגר מעל ה-VWAP', 'דחייה: נר אדום שנסגר מתחת ל-VWAP'), reject),
  ]
  const extraRisks: string[] = []
  if (Math.abs(last.c - w) > a * 2) extraRisks.push('המחיר רחוק מאוד מה-VWAP (יותר מ-2 ATR) — נוטה לחזור אליו לפני המשך.')
  if (touch < 0) return { conditions, plan: null, ann, recency: 0, extraRisks }
  ann.push({ type: 'marker', i: touch, price: c[touch].l, color: COLORS.amber, label: 'נגיעה ב-VWAP', above: false })
  const entry = last.c
  const stop = Math.min(minLow(c, touch, n - 1), w) - a * 0.2
  const targets = pickTargets(entry, stop, [maxHigh(c, n - 60, n - 1)])
  const wPrev = vw[n - 6]
  if (wPrev != null) conditions.push(cond(v.w('ה-VWAP עצמו עולה', 'ה-VWAP עצמו יורד'), w > wPrev, false))
  conditions.push(...htfCond(v))
  return { conditions, plan: { entry, stop, targets }, ann, recency: touch, extraRisks }
}

function macdCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const cl = closes(v)
  const m = macd(cl)
  const e50 = ema(cl, 50)
  const ann: Annotation[] = []
  const h = m.hist
  if (h[n - 1] == null || h[n - 7] == null) {
    return { conditions: [cond('מספיק נרות לחישוב MACD (35 לפחות)', false)], plan: null, ann, recency: 0 }
  }
  let cross = -1
  for (let i = n - 1; i >= n - 5; i--) {
    if ((h[i] as number) > 0 && (h[i - 1] as number) <= 0) {
      cross = i
      break
    }
  }
  const expanding = (h[n - 1] as number) > 0 && (h[n - 1] as number) > (h[n - 2] as number)
  const conditions = [
    cond(v.w('קו ה-MACD חצה מעל קו הסיגנל ב-5 הנרות האחרונים', 'קו ה-MACD חצה מתחת לקו הסיגנל ב-5 הנרות האחרונים'), cross >= 0),
    cond('ההיסטוגרמה מתרחבת (המומנטום מתחזק)', expanding),
  ]
  if (cross < 0) return { conditions, plan: null, ann, recency: 0 }
  ann.push({ type: 'marker', i: cross, price: c[cross].l, color: v.col, label: 'חציית MACD', above: false })
  const last = c[n - 1]
  const entry = last.c
  const stop = minLow(c, n - 10, n - 1) - a * 0.1
  const targets = pickTargets(entry, stop, [])
  conditions.push(cond(v.w('MACD מעל קו האפס (עם המגמה)', 'MACD מתחת לקו האפס (עם המגמה)'), (m.macd[n - 1] as number) > 0, false))
  const x50 = e50[n - 1]
  if (x50 != null) conditions.push(cond(v.w('המחיר מעל EMA 50', 'המחיר מתחת ל-EMA 50'), last.c > x50, false))
  conditions.push(...htfCond(v))
  return { conditions, plan: { entry, stop, targets }, ann, recency: cross }
}

export const emaPullback: Strategy = {
  id: 'ema',
  name: 'EMA 9/21 Pullback',
  group: 'מגמה',
  needsTime: false,
  needsVolume: false,
  explain: [
    'שני ממוצעים נעים: מהיר (9) ואיטי (21). כשהמהיר מעל האיטי והאיטי עולה — יש מגמת עלייה.',
    'לא רודפים אחרי המחיר. מחכים שהוא יתקן חזרה לאזור שבין שני הממוצעים.',
    'נכנסים כשנר אישור נסגר חזרה בכיוון המגמה.',
    'סטופ מתחת לשפל התיקון. אם המחיר שובר את EMA 21 בחוזקה — המגמה בסכנה.',
  ],
  analyze: (ctx) => both('ema', ctx, emaCore),
}

export const vwapStrategy: Strategy = {
  id: 'vwap',
  name: 'VWAP',
  group: 'מגמה',
  needsTime: true,
  needsVolume: true,
  explain: [
    'VWAP הוא המחיר הממוצע של היום משוקלל לפי נפח — "המחיר ההוגן" שלפיו מוסדיים מודדים את עצמם.',
    'מעל ה-VWAP הקונים שולטים, מתחתיו המוכרים.',
    'הכניסה: המחיר חוזר לגעת ב-VWAP בכיוון המגמה ונדחה ממנו.',
    'כשהמחיר רחוק מאוד מה-VWAP הוא נוטה לחזור אליו — לא נכנסים שם בכיוון המגמה.',
  ],
  analyze: (ctx) => both('vwap', ctx, vwapCore),
}

export const macdStrategy: Strategy = {
  id: 'macd',
  name: 'MACD',
  group: 'מגמה',
  needsTime: false,
  needsVolume: false,
  explain: [
    'MACD מודד מומנטום: ההפרש בין ממוצע מהיר (12) לאיטי (26).',
    'כשקו ה-MACD חוצה את קו הסיגנל כלפי מעלה — המומנטום עובר לקונים.',
    'היסטוגרמה שמתרחבת אומרת שהמומנטום מתחזק.',
    'אינדיקטור מפגר: הוא מאשר מהלך שכבר התחיל, ולכן עובד טוב במגמה וגרוע בשוק צדדי.',
  ],
  analyze: (ctx) => both('macd', ctx, macdCore),
}
