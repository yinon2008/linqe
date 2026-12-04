// Reversal group: RSI divergence, Bollinger Bands, Supply & Demand.
import type { Annotation, Strategy } from '../types.ts'
import { COLORS } from '../types.ts'
import { bollinger, rsi } from '../indicators.ts'
import { both, cond, htfCond, maxHigh, minLow, pickTargets } from './helpers.ts'
import type { Draft, View } from './helpers.ts'

function rsiDivCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const r = rsi(c.map((x) => x.c))
  const ann: Annotation[] = []
  const lows = v.sw.filter((s) => s.kind === 'low' && r[s.i] != null)
  const L1 = lows[lows.length - 1]
  const L0 = lows[lows.length - 2]
  const div = !!L0 && !!L1 && L1.i >= n - 20 && L1.price < L0.price && (r[L1.i] as number) > (r[L0.i] as number)
  const extreme = div && Math.min(r[L0.i] as number, r[L1.i] as number) < 35
  const last = c[n - 1]
  const confirm = div && last.c > c[L1.i].h
  const conditions = [
    cond(
      v.w('דיברגנס חיובי: המחיר עשה שפל נמוך יותר, ה-RSI שפל גבוה יותר', 'דיברגנס שלילי: המחיר עשה שיא גבוה יותר, ה-RSI שיא נמוך יותר'),
      div,
    ),
    cond(v.w('ה-RSI היה באזור מכירת יתר (מתחת ל-35)', 'ה-RSI היה באזור קניית יתר (מעל 65)'), extreme),
    cond(v.w('אישור: סגירה מעל הגבוה של נר השפל', 'אישור: סגירה מתחת לנמוך של נר השיא'), confirm),
  ]
  if (!div) return { conditions, plan: null, ann, recency: 0 }
  ann.push({ type: 'line', i1: L0.i, p1: L0.price, i2: L1.i, p2: L1.price, color: COLORS.amber })
  ann.push({ type: 'marker', i: L1.i, price: L1.price, color: COLORS.amber, label: 'דיברגנס RSI', above: false })
  const entry = last.c
  const stop = L1.price - a * 0.1
  const targets = pickTargets(entry, stop, [maxHigh(c, L0.i, L1.i)])
  const now = r[n - 1]
  if (now != null) conditions.push(cond(v.w('ה-RSI חזר מעל 40', 'ה-RSI חזר מתחת ל-60'), now > 40, false))
  conditions.push(cond('המחיר עוד קרוב לנקודת ההיפוך (עד 2 ATR)', entry - L1.price <= a * 2, false))
  conditions.push(...htfCond(v))
  return { conditions, plan: { entry, stop, targets }, ann, recency: L1.i }
}

function bollingerCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const cl = c.map((x) => x.c)
  const b = bollinger(cl)
  const ann: Annotation[] = [
    { type: 'series', values: b.upper, color: COLORS.gray, label: 'Bollinger' },
    { type: 'series', values: b.mid, color: COLORS.gray },
    { type: 'series', values: b.lower, color: COLORS.gray },
  ]
  const up = b.upper[n - 1]
  const lo = b.lower[n - 1]
  const mid = b.mid[n - 1]
  if (up == null || lo == null || mid == null || n < 30) {
    return { conditions: [cond('מספיק נרות לחישוב הרצועות', false)], plan: null, ann, recency: 0 }
  }
  const width = (i: number) => (b.upper[i] as number) - (b.lower[i] as number)
  const from = Math.max(19, n - 120)
  const ws: number[] = []
  for (let i = from; i < n; i++) ws.push(width(i))
  const sorted = [...ws].sort((x, y) => x - y)
  const p20 = sorted[Math.floor(sorted.length * 0.2)]
  let squeeze = false
  for (let i = n - 6; i < n - 1; i++) if (i >= 19 && width(i) <= p20) squeeze = true
  const last = c[n - 1]

  // mode 1: breakout after a squeeze (in view space: close above the upper band)
  const breakout = squeeze && last.c > up
  // mode 2: mean reversion (in view space: closed below the lower band, now back inside)
  let tag = -1
  for (let i = n - 2; i >= n - 4; i--) {
    if (b.lower[i] != null && c[i].c < (b.lower[i] as number)) {
      tag = i
      break
    }
  }
  const revert = tag >= 0 && last.c > lo
  const confirm = last.c > last.o

  const conditions = [
    cond(
      v.w(
        'אירוע ברצועות: פריצה מעל הרצועה העליונה אחרי כיווץ, או חזרה פנימה אחרי סגירה מתחת לתחתונה',
        'אירוע ברצועות: שבירה מתחת לרצועה התחתונה אחרי כיווץ, או חזרה פנימה אחרי סגירה מעל העליונה',
      ),
      breakout || revert,
      true,
      breakout ? 'פריצה אחרי כיווץ' : revert ? 'חזרה לממוצע' : undefined,
    ),
    cond(v.w('נר אישור ירוק', 'נר אישור אדום'), confirm),
  ]
  if (!breakout && !revert) return { conditions, plan: null, ann, recency: 0 }
  if (breakout) {
    ann.push({ type: 'marker', i: n - 1, price: last.h, color: v.col, label: 'פריצה אחרי כיווץ', above: true })
    const entry = last.c
    const stop = Math.min(mid, entry - a * 0.5)
    const targets = pickTargets(entry, stop, [])
    conditions.push(cond('נר הפריצה חזק (גוף גדול)', Math.abs(last.c - last.o) >= (last.h - last.l) * 0.6, false))
    conditions.push(...htfCond(v))
    return { conditions, plan: { entry, stop, targets }, ann, recency: n - 1 }
  }
  ann.push({ type: 'marker', i: tag, price: c[tag].l, color: COLORS.amber, label: 'חריגה מהרצועה', above: false })
  const entry = last.c
  const stop = minLow(c, tag, n - 1) - a * 0.1
  const targets = pickTargets(entry, stop, [mid, up])
  const r = rsi(cl)[tag]
  if (r != null) conditions.push(cond(v.w('RSI במכירת יתר בזמן החריגה', 'RSI בקניית יתר בזמן החריגה'), r < 35, false))
  conditions.push(cond('הרצועות לא מתרחבות (אין מגמה חזקה נגדך)', width(n - 1) <= width(Math.max(19, n - 6)) * 1.2, false))
  return { conditions, plan: { entry, stop, targets }, ann, recency: tag }
}

function supplyDemandCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const ann: Annotation[] = []
  type Z = { top: number; bottom: number; i1: number; imp: number; size: number }
  let zone: Z | null = null
  for (let i = n - 4; i >= Math.max(4, n - 150) && !zone; i--) {
    const end = Math.min(i + 2, n - 1)
    const move = c[end].c - c[i].o
    if (move < a * 2 || !(c[i].c > c[i].o)) continue
    // base: up to 3 small candles right before the impulse
    let b0 = i
    while (b0 - 1 >= 0 && i - (b0 - 1) <= 3 && c[b0 - 1].h - c[b0 - 1].l < a) b0--
    if (b0 === i) continue
    const top = maxHigh(c, b0, i - 1)
    const bottom = minLow(c, b0, i - 1)
    // fresh: not revisited before the last two candles; never closed below
    let ok = true
    for (let j = end + 1; j < n; j++) {
      if (c[j].c < bottom) ok = false
      if (j < n - 2 && c[j].l <= top) ok = false
    }
    if (ok) zone = { top, bottom, i1: b0, imp: i, size: move }
  }
  const last = c[n - 1]
  const back = !!zone && last.l <= zone.top + a * 0.25 && last.c >= zone.bottom
  const conditions = [
    cond(v.w('אזור ביקוש טרי: בסיס קצר ואחריו זינוק חזק (2 ATR לפחות)', 'אזור היצע טרי: בסיס קצר ואחריו נפילה חזקה (2 ATR לפחות)'), !!zone),
    cond('המחיר חוזר עכשיו לאזור בפעם הראשונה', back),
  ]
  if (!zone) return { conditions, plan: null, ann, recency: 0 }
  ann.push({ type: 'zone', i1: zone.i1, i2: null, top: zone.top, bottom: zone.bottom, color: v.col, label: v.w('ביקוש', 'היצע') })
  const entry = zone.top
  const stop = zone.bottom - a * 0.1
  const targets = pickTargets(entry, stop, [maxHigh(c, zone.imp, n - 1)])
  conditions.push(cond('המהלך מהאזור היה חזק במיוחד (3 ATR ומעלה)', zone.size >= a * 3, false))
  conditions.push(cond('האזור צר (עד 1.5 ATR)', zone.top - zone.bottom <= a * 1.5, false))
  conditions.push(...htfCond(v))
  return { conditions, plan: { entry, stop, targets }, ann, recency: zone.imp }
}

export const rsiDivergence: Strategy = {
  id: 'rsidiv',
  name: 'RSI Divergence',
  group: 'היפוך',
  needsTime: false,
  needsVolume: false,
  explain: [
    'RSI מודד כמה חזקה התנועה האחרונה, בסולם 0–100. מתחת ל-30 "מכירת יתר", מעל 70 "קניית יתר".',
    'דיברגנס: המחיר עושה שפל חדש, אבל ה-RSI לא. המוכרים נחלשים למרות שהמחיר עוד יורד.',
    'זה סימן מוקדם להיפוך — אבל רק סימן. נכנסים רק אחרי נר אישור.',
    'סטופ מתחת לשפל האחרון. שיטת היפוך היא תמיד נגד המגמה, ולכן מסוכנת יותר.',
  ],
  analyze: (ctx) => both('rsidiv', ctx, rsiDivCore),
}

export const bollingerStrategy: Strategy = {
  id: 'bollinger',
  name: 'Bollinger Bands',
  group: 'היפוך',
  needsTime: false,
  needsVolume: false,
  explain: [
    'שלוש רצועות: ממוצע 20 באמצע, ושתי רצועות במרחק שתי סטיות תקן ממנו.',
    'כיווץ (squeeze): הרצועות מתקרבות — שקט לפני תנועה גדולה. פריצה אחרי כיווץ נוטה להמשיך.',
    'חזרה לממוצע: כשנר נסגר מחוץ לרצועה וחוזר פנימה, המחיר נוטה לחזור לרצועה האמצעית.',
    'המערכת מזהה איזה מהשני המצבים קורה עכשיו ומתכננת בהתאם.',
  ],
  analyze: (ctx) => both('bollinger', ctx, bollingerCore),
}

export const supplyDemand: Strategy = {
  id: 'supplydemand',
  name: 'Supply & Demand',
  group: 'היפוך',
  needsTime: false,
  needsVolume: false,
  explain: [
    'אזור ביקוש: מקום שממנו המחיר זינק בחוזקה. ההנחה היא שנשארו שם הוראות קנייה שלא מולאו.',
    'אזור היצע: אותו דבר הפוך — מקום שממנו המחיר נפל בחוזקה.',
    'האזור הוא ה"בסיס": כמה נרות קטנים רגע לפני המהלך החזק.',
    'נכנסים כשהמחיר חוזר לאזור בפעם הראשונה. אזור שכבר נבדק נחלש.',
  ],
  analyze: (ctx) => both('supplydemand', ctx, supplyDemandCore),
}
