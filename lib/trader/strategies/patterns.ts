// Pattern group: candlestick patterns, double top/bottom, head & shoulders.
import type { Annotation, Strategy } from '../types.ts'
import { COLORS } from '../types.ts'
import { ema } from '../indicators.ts'
import { both, cond, htfCond, maxHigh, minLow, pickTargets } from './helpers.ts'
import type { Draft, View } from './helpers.ts'

function candlesCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const ann: Annotation[] = []
  const x = c[n - 1]
  const p = c[n - 2]
  const pp = c[n - 3]
  const body = (k: typeof x) => Math.abs(k.c - k.o)
  const range = (k: typeof x) => k.h - k.l
  let name = ''
  let from = n - 1
  if (p.c < p.o && x.c > x.o && x.c >= p.o && x.o <= p.c && body(x) > body(p)) {
    name = v.w('Bullish Engulfing (נר עוטף עולה)', 'Bearish Engulfing (נר עוטף יורד)')
    from = n - 2
  } else if (range(x) > 0 && Math.min(x.o, x.c) - x.l >= range(x) * 0.6 && body(x) <= range(x) * 0.3) {
    name = v.w('Pin Bar / פטיש (פתיל תחתון ארוך)', 'Pin Bar / כוכב נופל (פתיל עליון ארוך)')
  } else if (p.h <= pp.h && p.l >= pp.l && x.c > pp.h) {
    name = v.w('Inside Bar שנפרץ למעלה', 'Inside Bar שנשבר למטה')
    from = n - 3
  } else if (pp.c < pp.o && body(pp) >= a * 0.7 && body(p) <= body(pp) * 0.35 && x.c > x.o && x.c > (pp.o + pp.c) / 2) {
    name = v.w('Morning Star (כוכב בוקר)', 'Evening Star (כוכב ערב)')
    from = n - 3
  }
  const low = minLow(c, from, n - 1)
  const e21 = ema(c.map((k) => k.c), 21)[n - 1]
  const nearSwing = v.sw.some((s) => s.kind === 'low' && s.i < from && s.i >= n - 80 && Math.abs(s.price - low) <= a * 0.5)
  const nearEma = e21 != null && Math.abs(low - e21) <= a * 0.4
  const conditions = [
    cond(v.w('תבנית נרות עולה בנר האחרון', 'תבנית נרות יורדת בנר האחרון'), !!name, true, name || undefined),
    cond(
      v.w('התבנית במקום משמעותי: ליד שפל קודם או EMA 21', 'התבנית במקום משמעותי: ליד שיא קודם או EMA 21'),
      !!name && (nearSwing || nearEma),
    ),
  ]
  if (!name) return { conditions, plan: null, ann, recency: 0 }
  ann.push({ type: 'marker', i: n - 1, price: low, color: v.col, label: name.split(' (')[0], above: false })
  const entry = x.c
  const stop = low - a * 0.1
  const targets = pickTargets(entry, stop, [maxHigh(c, n - 30, n - 2)])
  conditions.push(cond('נר האיתות גדול (לפחות 0.8 ATR)', range(x) >= a * 0.8, false))
  if (v.ctx.hasVolume && n >= 22) {
    const avg = c.slice(n - 21, n - 1).reduce((s, k) => s + (k.v ?? 0), 0) / 20
    conditions.push(cond('נפח מעל הממוצע בנר האיתות', (x.v ?? 0) > avg, false))
  }
  conditions.push(...htfCond(v))
  return { conditions, plan: { entry, stop, targets }, ann, recency: n - 1 }
}

// In view space (long) this is a double BOTTOM; mirrored it is a double top.
function doubleCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const ann: Annotation[] = []
  const lows = v.sw.filter((s) => s.kind === 'low')
  let found: { A: (typeof lows)[number]; B: (typeof lows)[number]; neck: number } | null = null
  for (let k = lows.length - 1; k >= 1 && !found; k--) {
    const B = lows[k]
    if (B.i < n - 60) break
    for (let j = k - 1; j >= 0; j--) {
      const A = lows[j]
      if (B.i - A.i < 5) continue
      if (B.i - A.i > 60) break
      if (Math.abs(A.price - B.price) > a * 0.3) continue
      const neck = maxHigh(c, A.i, B.i)
      if (neck - Math.min(A.price, B.price) < a * 1.5) continue
      if (minLow(c, A.i, B.i) < Math.min(A.price, B.price)) continue
      found = { A, B, neck }
      break
    }
  }
  const conditions = [cond(v.w('שני שפלים באותה רמה (Double Bottom)', 'שני שיאים באותה רמה (Double Top)'), !!found)]
  if (!found) {
    conditions.push(cond(v.w('סגירה מעל קו הצוואר', 'סגירה מתחת לקו הצוואר'), false))
    return { conditions, plan: null, ann, recency: 0 }
  }
  const { A, B, neck } = found
  const base = Math.min(A.price, B.price)
  const height = neck - base
  ann.push({ type: 'marker', i: A.i, price: A.price, color: COLORS.amber, label: '1', above: false })
  ann.push({ type: 'marker', i: B.i, price: B.price, color: COLORS.amber, label: '2', above: false })
  ann.push({ type: 'hline', i1: A.i, price: neck, color: COLORS.blue, label: 'קו צוואר' })
  let br = -1
  for (let i = B.i + 1; i < n; i++) {
    if (c[i].c > neck) {
      br = i
      break
    }
  }
  conditions.push(cond(v.w('סגירה מעל קו הצוואר', 'סגירה מתחת לקו הצוואר'), br >= 0))
  if (br < 0) return { conditions, plan: null, ann, recency: B.i }
  ann.push({ type: 'marker', i: br, price: c[br].h, color: v.col, label: 'פריצה', above: true })
  const entry = neck
  const stop = neck - height * 0.5
  const targets = [neck + height, neck + height * 1.5]
  let alive = true
  for (let i = br + 1; i < n; i++) if (c[i].c < stop || c[i].h >= targets[0]) alive = false
  conditions.push(cond('התבנית עדיין בתוקף (לא נשברה ולא הגיעה ליעד)', alive))
  conditions.push(cond(v.w('השפל השני לא נמוך מהראשון', 'השיא השני לא גבוה מהראשון'), B.price >= A.price, false))
  conditions.push(cond('המחיר עוד קרוב לקו הצוואר', c[n - 1].c - neck <= height * 0.5, false))
  conditions.push(...htfCond(v))
  return { conditions, plan: { entry, stop, targets }, ann, recency: br }
}

// In view space (long) this is an INVERSE head & shoulders; mirrored it is the classic top.
function hnsCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const ann: Annotation[] = []
  const lows = v.sw.filter((s) => s.kind === 'low')
  let f: { S1: (typeof lows)[number]; Hd: (typeof lows)[number]; S2: (typeof lows)[number]; neck: number } | null = null
  for (let k = lows.length - 1; k >= 2 && !f; k--) {
    const S2 = lows[k]
    const Hd = lows[k - 1]
    const S1 = lows[k - 2]
    if (S2.i < n - 80) break
    const neck = (maxHigh(c, S1.i, Hd.i) + maxHigh(c, Hd.i, S2.i)) / 2
    const depth = neck - Hd.price
    if (depth < a * 2) continue
    const tol = Math.max(a * 0.5, depth * 0.3)
    if (Hd.price < S1.price - a * 0.5 && Hd.price < S2.price - a * 0.5 && Math.abs(S1.price - S2.price) <= tol) f = { S1, Hd, S2, neck }
  }
  const conditions = [
    cond(v.w('שלושה שפלים: האמצעי (ראש) הנמוך ביותר, שני הכתפיים באותו גובה', 'שלושה שיאים: האמצעי (ראש) הגבוה ביותר, שני הכתפיים באותו גובה'), !!f),
  ]
  if (!f) {
    conditions.push(cond(v.w('סגירה מעל קו הצוואר', 'סגירה מתחת לקו הצוואר'), false))
    return { conditions, plan: null, ann, recency: 0 }
  }
  const { S1, Hd, S2, neck } = f
  const depth = neck - Hd.price
  ann.push({ type: 'marker', i: S1.i, price: S1.price, color: COLORS.amber, label: 'כתף', above: false })
  ann.push({ type: 'marker', i: Hd.i, price: Hd.price, color: COLORS.amber, label: 'ראש', above: false })
  ann.push({ type: 'marker', i: S2.i, price: S2.price, color: COLORS.amber, label: 'כתף', above: false })
  ann.push({ type: 'hline', i1: S1.i, price: neck, color: COLORS.blue, label: 'קו צוואר' })
  let br = -1
  for (let i = S2.i + 1; i < n; i++) {
    if (c[i].c > neck) {
      br = i
      break
    }
  }
  conditions.push(cond(v.w('סגירה מעל קו הצוואר', 'סגירה מתחת לקו הצוואר'), br >= 0))
  if (br < 0) return { conditions, plan: null, ann, recency: S2.i }
  ann.push({ type: 'marker', i: br, price: c[br].h, color: v.col, label: 'פריצה', above: true })
  const entry = neck
  const stop = S2.price - a * 0.1
  const targets = pickTargets(entry, stop, [neck + depth])
  let alive = true
  for (let i = br + 1; i < n; i++) if (c[i].c < stop || c[i].h >= neck + depth) alive = false
  conditions.push(cond('התבנית עדיין בתוקף (לא נשברה ולא הגיעה ליעד)', alive))
  conditions.push(cond('המחיר עוד קרוב לקו הצוואר', c[n - 1].c - neck <= depth * 0.5, false))
  conditions.push(...htfCond(v))
  return { conditions, plan: { entry, stop, targets }, ann, recency: br }
}

export const candlePatterns: Strategy = {
  id: 'candles',
  name: 'תבניות נרות',
  group: 'תבניות',
  needsTime: false,
  needsVolume: false,
  explain: [
    'נר בודד או שניים-שלושה נרות שמספרים מי ניצח: קונים או מוכרים.',
    'Engulfing: נר שבולע לגמרי את הנר שלפניו בכיוון ההפוך. Pin Bar: פתיל ארוך שמראה דחייה.',
    'Inside Bar: נר שכולו בתוך הקודם (התכווצות) ואז פריצה. Morning/Evening Star: שלושה נרות של היפוך.',
    'תבנית נרות שווה משהו רק במקום משמעותי — ליד תמיכה, התנגדות או ממוצע. באמצע שום מקום היא רעש.',
  ],
  analyze: (ctx) => both('candles', ctx, candlesCore),
}

export const doubleTopBottom: Strategy = {
  id: 'doubletop',
  name: 'Double Top / Bottom',
  group: 'תבניות',
  needsTime: false,
  needsVolume: false,
  explain: [
    'המחיר מנסה פעמיים לשבור רמה ונכשל — שני שיאים (או שפלים) באותו גובה.',
    'קו הצוואר הוא הנקודה הנמוכה בין שני השיאים. התבנית מאושרת רק כשנר נסגר מעבר לו.',
    'היעד: גובה התבנית, נמדד מקו הצוואר.',
    'בלי שבירה של קו הצוואר זו לא תבנית — רק שני שיאים.',
  ],
  analyze: (ctx) => both('doubletop', ctx, doubleCore),
}

export const headShoulders: Strategy = {
  id: 'hns',
  name: 'Head & Shoulders',
  group: 'תבניות',
  needsTime: false,
  needsVolume: false,
  explain: [
    'שלושה שיאים: האמצעי (ראש) הגבוה ביותר, ושניים נמוכים ממנו משני צדדיו (כתפיים).',
    'הכתף הימנית שלא מצליחה להגיע לגובה הראש מראה שהקונים נחלשים.',
    'האישור: סגירה מתחת לקו הצוואר שמחבר את השפלים שבין השיאים.',
    'היעד: המרחק מהראש לקו הצוואר. יש גם גרסה הפוכה (בתחתית), שמסמנת היפוך לעלייה.',
  ],
  analyze: (ctx) => both('hns', ctx, hnsCore),
}
