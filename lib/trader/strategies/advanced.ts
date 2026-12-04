// Second wave of strategies: liquidity sweep reversal, flags, volatility squeeze, Donchian breakout,
// SuperTrend, RSI(2) pullback, Ichimoku and the previous-day level break.
// Each is written once for the long side; `both` mirrors it for shorts.
import type { Annotation, Candle, Strategy } from '../types.ts'
import { COLORS } from '../types.ts'
import { atr, bollinger, ema, rsi, sma } from '../indicators.ts'
import type { Series } from '../indicators.ts'
import { nyParts, RTH_OPEN, RTH_CLOSE } from '../time.ts'
import { both, cond, htfCond, levelsAbove, maxHigh, minLow, pickTargets } from './helpers.ts'
import type { Draft, View } from './helpers.ts'

const closes = (v: View) => v.c.map((x) => x.c)
const none = (label: string, ann: Annotation[] = []): Draft => ({ conditions: [cond(label, false)], plan: null, ann, recency: 0 })
const avgVol = (c: Candle[], from: number, to: number) => {
  let s = 0
  let k = 0
  for (let i = Math.max(0, from); i <= to; i++) {
    s += c[i].v ?? 0
    k++
  }
  return k ? s / k : 0
}

// ── Liquidity sweep reversal (Turtle Soup) ──────────────────────────────────
function turtleCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  if (n < 30) return none('מספיק נרות (30 לפחות)')
  const prior = minLow(c, n - 24, n - 4)
  let priorI = n - 4
  for (let i = n - 24; i <= n - 4; i++) if (c[i].l === prior) priorI = i
  let sweep = -1
  for (let i = n - 1; i >= n - 3; i--) {
    if (c[i].l < prior) {
      sweep = i
      break
    }
  }
  const last = c[n - 1]
  const ann: Annotation[] = [{ type: 'hline', i1: priorI, price: prior, color: COLORS.gray, label: 'שפל 20 נרות', dashed: true }]
  const conditions = [
    cond(v.w('המחיר ירד מתחת לשפל של 20 הנרות האחרונים (לקיחת נזילות)', 'המחיר עלה מעל השיא של 20 הנרות האחרונים (לקיחת נזילות)'), sweep >= 0),
    cond(v.w('הנר האחרון נסגר חזרה מעל השפל שנשבר', 'הנר האחרון נסגר חזרה מתחת לשיא שנשבר'), sweep >= 0 && last.c > prior),
    cond(v.w('נר אישור ירוק', 'נר אישור אדום'), last.c > last.o),
  ]
  if (sweep < 0) return { conditions, plan: null, ann, recency: 0 }
  const low = minLow(c, n - 3, n - 1)
  ann.push({ type: 'marker', i: sweep, price: c[sweep].l, color: COLORS.amber, label: 'שבירת שווא', above: false })
  const entry = last.c
  const stop = low - a * 0.1
  const targets = pickTargets(entry, stop, [maxHigh(c, n - 24, n - 1), ...levelsAbove(v, entry)])
  conditions.push(cond('השפל הקודם ותיק (לפחות 8 נרות לפני השבירה)', sweep - priorI >= 8, false))
  conditions.push(cond('השבירה עמוקה מספיק כדי לנקות סטופים (0.2 ATR)', prior - low >= a * 0.2, false))
  conditions.push(...htfCond(v))
  return { conditions, plan: { entry, stop, targets }, ann, recency: sweep }
}

// ── Flag (continuation) ─────────────────────────────────────────────────────
function flagCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  if (n < 30) return none('מספיק נרות (30 לפחות)')
  // top of the pole: the highest high before the last candle, with room for a flag after it
  let p1 = n - 15
  for (let i = n - 15; i <= n - 4; i++) if (c[i].h >= c[p1].h) p1 = i
  let p0 = Math.max(0, p1 - 10)
  for (let i = Math.max(0, p1 - 10); i <= p1; i++) if (c[i].l < c[p0].l) p0 = i
  const pole = c[p1].h - c[p0].l
  const hasPole = p1 > p0 && pole >= a * 3
  const flagLow = minLow(c, p1 + 1, n - 2)
  const flagHigh = maxHigh(c, p1 + 1, n - 2)
  const bars = n - 2 - p1
  const tight = bars >= 3 && flagLow >= c[p1].h - pole * 0.5
  const last = c[n - 1]
  const breakout = last.c > flagHigh && last.c > last.o
  const conditions = [
    cond(v.w('מוט: עלייה חדה של לפחות 3 ATR בתוך עד 10 נרות', 'מוט: ירידה חדה של לפחות 3 ATR בתוך עד 10 נרות'), hasPole),
    cond('דגל: לפחות 3 נרות של מנוחה שמחזירים עד חצי מהמוט', hasPole && tight),
    cond(v.w('פריצה: נר ירוק שנסגר מעל גג הדגל', 'פריצה: נר אדום שנסגר מתחת לרצפת הדגל'), hasPole && tight && breakout),
  ]
  const ann: Annotation[] = []
  if (!hasPole) return { conditions, plan: null, ann, recency: 0 }
  ann.push({ type: 'line', i1: p0, p1: c[p0].l, i2: p1, p2: c[p1].h, color: v.col })
  if (!tight) return { conditions, plan: null, ann, recency: p1 }
  ann.push({ type: 'zone', i1: p1 + 1, i2: n - 2, top: flagHigh, bottom: flagLow, color: COLORS.gray, label: 'דגל' })
  const entry = last.c
  const stop = flagLow - a * 0.1
  const targets = pickTargets(entry, stop, [entry + pole])
  conditions.push(cond('התיקון רדוד (עד 38% מהמוט)', flagLow >= c[p1].h - pole * 0.382, false))
  if (v.ctx.hasVolume) conditions.push(cond('הנפח יורד בזמן הדגל', avgVol(c, p1 + 1, n - 2) < avgVol(c, p0, p1), false))
  conditions.push(...htfCond(v))
  return { conditions, plan: { entry, stop, targets }, ann, recency: n - 1 }
}

// ── Volatility squeeze breakout ─────────────────────────────────────────────
function squeezeCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const cl = closes(v)
  const bb = bollinger(cl, 20, 2)
  const mid = ema(cl, 20)
  const at = atr(c, 20)
  if (n < 40 || bb.upper[n - 9] == null || at[n - 9] == null || mid[n - 9] == null) return none('מספיק נרות לחישוב (40 לפחות)')
  // squeezed: Bollinger Bands sit inside the Keltner channel
  let tight = 0
  let lastTight = -1
  for (let i = n - 8; i <= n - 2; i++) {
    const inside = (bb.upper[i] as number) < (mid[i] as number) + 1.5 * (at[i] as number) && (bb.lower[i] as number) > (mid[i] as number) - 1.5 * (at[i] as number)
    if (inside) {
      tight++
      lastTight = i
    }
  }
  const last = c[n - 1]
  const upPrev = bb.upper[n - 2] as number
  const fired = last.c > upPrev && last.c > last.o
  const m = mid[n - 1] as number
  const ann: Annotation[] = [
    { type: 'series', values: bb.upper, color: COLORS.gray, label: 'BB עליון' },
    { type: 'series', values: bb.lower, color: COLORS.gray, label: 'BB תחתון' },
  ]
  const conditions = [
    cond('כיווץ: רצועות בולינגר בתוך תעלת קלטנר ב-5 מתוך 7 הנרות האחרונים', tight >= 5),
    cond(v.w('שחרור: נר ירוק שנסגר מעל הרצועה העליונה', 'שחרור: נר אדום שנסגר מתחת לרצועה התחתונה'), fired),
    cond(v.w('הממוצע (EMA 20) עולה', 'הממוצע (EMA 20) יורד'), m > (mid[n - 4] as number)),
  ]
  if (tight < 5) return { conditions, plan: null, ann, recency: 0 }
  const entry = last.c
  const stop = Math.min(m, last.l) - a * 0.1
  const targets = pickTargets(entry, stop, [])
  conditions.push(cond('נר השחרור גדול (לפחות ATR אחד)', last.h - last.l >= a, false))
  if (v.ctx.hasVolume) conditions.push(cond('נפח מעל הממוצע בנר השחרור', (last.v ?? 0) > avgVol(c, n - 21, n - 2) * 1.2, false))
  conditions.push(...htfCond(v))
  return { conditions, plan: { entry, stop, targets }, ann, recency: lastTight }
}

// ── Donchian channel breakout ───────────────────────────────────────────────
function donchianCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const cl = closes(v)
  const e50 = ema(cl, 50)
  if (n < 55 || e50[n - 1] == null) return none('מספיק נרות (55 לפחות)')
  const top = maxHigh(c, n - 22, n - 3)
  const last = c[n - 1]
  const prev = c[n - 2]
  const fresh = last.c > top && c[n - 3].c <= top
  const trend = last.c > (e50[n - 1] as number)
  const ann: Annotation[] = [{ type: 'hline', i1: n - 22, price: top, color: COLORS.gray, label: 'שיא 20 נרות', dashed: true }]
  const conditions = [
    cond(v.w('פריצה טרייה: סגירה מעל השיא של 20 הנרות (בשני הנרות האחרונים)', 'פריצה טרייה: סגירה מתחת לשפל של 20 הנרות (בשני הנרות האחרונים)'), fresh),
    cond(v.w('המחיר מעל EMA 50 (פורצים רק עם המגמה)', 'המחיר מתחת ל-EMA 50 (פורצים רק עם המגמה)'), trend),
    cond(v.w('הנר האחרון ירוק', 'הנר האחרון אדום'), last.c > last.o),
  ]
  if (!fresh) return { conditions, plan: null, ann, recency: 0 }
  const b = prev.c > top ? n - 2 : n - 1
  ann.push({ type: 'marker', i: b, price: c[b].h, color: v.col, label: 'פריצה', above: true })
  const entry = last.c
  const stop = minLow(c, n - 10, n - 1) - a * 0.1
  const targets = pickTargets(entry, stop, levelsAbove(v, entry))
  conditions.push(cond('גוף נר הפריצה גדול (לפחות 0.6 ATR)', Math.abs(c[b].c - c[b].o) >= a * 0.6, false))
  if (v.ctx.hasVolume) conditions.push(cond('נפח מעל הממוצע בנר הפריצה', (c[b].v ?? 0) > avgVol(c, b - 20, b - 1) * 1.2, false))
  conditions.push(...htfCond(v))
  return { conditions, plan: { entry, stop, targets }, ann, recency: b }
}

// ── SuperTrend flip ─────────────────────────────────────────────────────────
export function superTrend(c: Candle[], period = 10, mult = 3): { line: Series; up: boolean[] } {
  const at = atr(c, period)
  const line: Series = []
  const up: boolean[] = []
  let fu = 0
  let fd = 0
  let dir = true
  let started = false
  for (let i = 0; i < c.length; i++) {
    const x = at[i]
    if (x == null) {
      line.push(null)
      up.push(true)
      continue
    }
    const mid = (c[i].h + c[i].l) / 2
    const bu = mid - mult * x
    const bd = mid + mult * x
    if (!started) {
      fu = bu
      fd = bd
      dir = c[i].c >= mid
      started = true
    } else {
      const nfu = c[i - 1].c > fu ? Math.max(bu, fu) : bu
      const nfd = c[i - 1].c < fd ? Math.min(bd, fd) : bd
      if (c[i].c > fd) dir = true
      else if (c[i].c < fu) dir = false
      fu = nfu
      fd = nfd
    }
    line.push(dir ? fu : fd)
    up.push(dir)
  }
  return { line, up }
}

function superCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const st = superTrend(c)
  if (n < 40 || st.line[n - 6] == null) return none('מספיק נרות (40 לפחות)')
  let flip = -1
  for (let i = n - 1; i >= n - 3; i--) {
    if (st.up[i] && !st.up[i - 1] && st.line[i - 1] != null) {
      flip = i
      break
    }
  }
  const last = c[n - 1]
  const line = st.line[n - 1] as number
  const ann: Annotation[] = [{ type: 'series', values: st.line, color: v.col, label: 'SuperTrend' }]
  const conditions = [
    cond(v.w('ה-SuperTrend התהפך לעלייה ב-3 הנרות האחרונים', 'ה-SuperTrend התהפך לירידה ב-3 הנרות האחרונים'), flip >= 0),
    cond(v.w('המחיר עדיין מעל קו ה-SuperTrend', 'המחיר עדיין מתחת לקו ה-SuperTrend'), st.up[n - 1] && last.c > line),
    cond('המחיר לא ברח: עד 2.5 ATR מהקו', last.c - line <= a * 2.5),
  ]
  if (flip < 0 || !st.up[n - 1]) return { conditions, plan: null, ann, recency: 0 }
  ann.push({ type: 'marker', i: flip, price: c[flip].l, color: v.col, label: 'היפוך', above: false })
  const entry = last.c
  const stop = line - a * 0.1
  const targets = pickTargets(entry, stop, levelsAbove(v, entry))
  const e50 = ema(closes(v), 50)[n - 1]
  if (e50 != null) conditions.push(cond(v.w('המחיר מעל EMA 50', 'המחיר מתחת ל-EMA 50'), last.c > e50, false))
  conditions.push(cond(v.w('הנר האחרון ירוק', 'הנר האחרון אדום'), last.c > last.o, false))
  conditions.push(...htfCond(v))
  return { conditions, plan: { entry, stop, targets }, ann, recency: flip }
}

// ── RSI(2) pullback (Connors) ───────────────────────────────────────────────
function rsi2Core(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const cl = closes(v)
  const s200 = sma(cl, 200)
  const r = rsi(cl, 2)
  const ann: Annotation[] = [{ type: 'series', values: s200, color: COLORS.violet, label: 'SMA 200' }]
  if (s200[n - 1] == null || r[n - 2] == null) return none('מספיק נרות לחישוב SMA 200 (200 לפחות)', ann)
  const last = c[n - 1]
  const trend = last.c > (s200[n - 1] as number)
  let dip = -1
  for (let i = n - 1; i >= n - 2; i--) {
    if ((r[i] as number) < 10) {
      dip = i
      break
    }
  }
  const conditions = [
    cond(v.w('מגמה ארוכה עולה: המחיר מעל SMA 200', 'מגמה ארוכה יורדת: המחיר מתחת ל-SMA 200'), trend),
    cond(v.w('ירידה חדה וקצרה: RSI(2) מתחת ל-10 בשני הנרות האחרונים', 'עלייה חדה וקצרה: RSI(2) מעל 90 בשני הנרות האחרונים'), dip >= 0),
    cond(v.w('נר אישור ירוק', 'נר אישור אדום'), last.c > last.o),
  ]
  if (dip < 0) return { conditions, plan: null, ann, recency: 0 }
  ann.push({ type: 'marker', i: dip, price: c[dip].l, color: COLORS.amber, label: 'RSI(2) קיצוני', above: false })
  const entry = last.c
  const stop = minLow(c, n - 3, n - 1) - a * 0.5
  const targets = pickTargets(entry, stop, [maxHigh(c, n - 10, n - 1)])
  const s5 = sma(cl, 5)[n - 1]
  if (s5 != null) conditions.push(cond(v.w('המחיר עדיין מתחת לממוצע הקצר (SMA 5) — יש לאן לחזור', 'המחיר עדיין מעל הממוצע הקצר (SMA 5) — יש לאן לחזור'), last.c < s5, false))
  conditions.push(cond('SMA 200 עצמו בכיוון המגמה', (s200[n - 1] as number) > (s200[n - 11] ?? Infinity), false))
  conditions.push(...htfCond(v))
  return { conditions, plan: { entry, stop, targets }, ann, recency: dip }
}

// ── Ichimoku ────────────────────────────────────────────────────────────────
const midOf = (c: Candle[], i: number, len: number): number | null => (i - len + 1 < 0 ? null : (maxHigh(c, i - len + 1, i) + minLow(c, i - len + 1, i)) / 2)

function ichimokuCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  if (n < 80) return none('מספיק נרות (80 לפחות)')
  const tenkan: Series = c.map((_, i) => midOf(c, i, 9))
  const kijun: Series = c.map((_, i) => midOf(c, i, 26))
  // the cloud drawn at candle i was computed 26 candles earlier
  const spanA: Series = c.map((_, i) => (i - 26 >= 0 && tenkan[i - 26] != null && kijun[i - 26] != null ? ((tenkan[i - 26] as number) + (kijun[i - 26] as number)) / 2 : null))
  const spanB: Series = c.map((_, i) => (i - 26 >= 0 ? midOf(c, i - 26, 52) : null))
  const A = spanA[n - 1]
  const B = spanB[n - 1]
  const t = tenkan[n - 1] as number
  const k = kijun[n - 1] as number
  if (A == null || B == null) return none('מספיק נרות (80 לפחות)')
  const last = c[n - 1]
  const above = last.c > Math.max(A, B)
  let cross = -1
  for (let i = n - 1; i >= n - 8; i--) {
    if ((tenkan[i] as number) > (kijun[i] as number) && (tenkan[i - 1] as number) <= (kijun[i - 1] as number)) {
      cross = i
      break
    }
  }
  const ann: Annotation[] = [
    { type: 'series', values: tenkan, color: COLORS.blue, label: 'Tenkan' },
    { type: 'series', values: kijun, color: COLORS.amber, label: 'Kijun' },
    { type: 'series', values: spanA, color: COLORS.gray, label: 'ענן A' },
    { type: 'series', values: spanB, color: COLORS.gray, label: 'ענן B' },
  ]
  const conditions = [
    cond(v.w('המחיר מעל הענן', 'המחיר מתחת לענן'), above),
    cond(v.w('Tenkan חצה מעל Kijun ב-8 הנרות האחרונים', 'Tenkan חצה מתחת ל-Kijun ב-8 הנרות האחרונים'), cross >= 0 && t > k),
    cond(v.w('המחיר נסגר מעל Kijun', 'המחיר נסגר מתחת ל-Kijun'), last.c > k),
  ]
  if (cross < 0 || !(last.c > k)) return { conditions, plan: null, ann, recency: 0 }
  ann.push({ type: 'marker', i: cross, price: c[cross].l, color: v.col, label: 'חציית TK', above: false })
  const entry = last.c
  const stop = k - a * 0.2
  const targets = pickTargets(entry, stop, levelsAbove(v, entry))
  conditions.push(cond(v.w('הענן שלפנינו ירוק (Span A מעל Span B)', 'הענן שלפנינו אדום (Span A מתחת ל-Span B)'), (t + k) / 2 > (midOf(c, n - 1, 52) as number), false))
  conditions.push(cond(v.w('Chikou: המחיר מעל המחיר של לפני 26 נרות', 'Chikou: המחיר מתחת למחיר של לפני 26 נרות'), last.c > c[n - 27].c, false))
  conditions.push(...htfCond(v))
  return { conditions, plan: { entry, stop, targets }, ann, recency: cross }
}

// ── Previous-day high / low break and hold ──────────────────────────────────
const INTRADAY = ['1m', '5m', '15m']

function pdhCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const ann: Annotation[] = []
  if (!INTRADAY.includes(v.ctx.tf)) return none('טיימפריים של 1, 5 או 15 דקות')
  const parts = c.map((x) => nyParts(x.t))
  const today = parts[n - 1].date
  let prevDate = ''
  for (let i = n - 1; i >= 0; i--) {
    if (parts[i].date !== today) {
      prevDate = parts[i].date
      break
    }
  }
  let level = -Infinity
  let levelI = -1
  let first = -1
  for (let i = 0; i < n; i++) {
    const rth = parts[i].minutes >= RTH_OPEN && parts[i].minutes < RTH_CLOSE
    if (parts[i].date === prevDate && rth && c[i].h > level) {
      level = c[i].h
      levelI = i
    }
    if (parts[i].date === today && rth && first < 0) first = i
  }
  const known = levelI >= 0 && first >= 0
  const label = v.w('השיא של אתמול', 'השפל של אתמול')
  const conditions = [cond(`${label} ידוע והמסחר של היום התחיל`, known)]
  if (!known) {
    conditions.push(cond(v.w('סגירה מעל השיא של אתמול', 'סגירה מתחת לשפל של אתמול'), false))
    return { conditions, plan: null, ann, recency: 0 }
  }
  ann.push({ type: 'hline', i1: levelI, price: level, color: COLORS.violet, label, dashed: true })
  let b = -1
  for (let i = first; i < n; i++) {
    if (c[i].c > level) {
      b = i
      break
    }
  }
  conditions.push(cond(v.w('סגירה מעל השיא של אתמול במסחר של היום', 'סגירה מתחת לשפל של אתמול במסחר של היום'), b >= 0))
  if (b < 0) return { conditions, plan: null, ann, recency: levelI }
  ann.push({ type: 'marker', i: b, price: c[b].h, color: v.col, label: 'פריצה', above: true })
  let holds = true
  let retest = false
  for (let i = b + 1; i < n; i++) {
    if (c[i].c < level - a * 0.2) holds = false
    if (c[i].l <= level + a * 0.25 && c[i].c > level) retest = true
  }
  const last = c[n - 1]
  conditions.push(cond('הפריצה מחזיקה (אין סגירה חזרה מעבר לרמה)', holds && last.c > level))
  conditions.push(cond('המחיר עדיין קרוב לרמה (עד 1.5 ATR)', last.c - level <= a * 1.5))
  conditions.push(cond(v.w('הנר האחרון ירוק', 'הנר האחרון אדום'), last.c > last.o))
  const entry = last.c
  const stop = level - a * 0.5
  const targets = pickTargets(entry, stop, levelsAbove(v, entry))
  conditions.push(cond('המחיר חזר לבדוק את הרמה והחזיק (retest)', retest, false))
  if (v.ctx.hasVolume) conditions.push(cond('נפח מעל הממוצע בנר הפריצה', (c[b].v ?? 0) > avgVol(c, b - 20, b - 1) * 1.2, false))
  conditions.push(...htfCond(v))
  return { conditions, plan: { entry, stop, targets }, ann, recency: b }
}

export const turtleSoup: Strategy = {
  id: 'turtle',
  name: 'Liquidity Sweep (Turtle Soup)',
  group: 'Smart Money',
  needsTime: false,
  needsVolume: false,
  explain: [
    'מתחת לכל שפל ברור יושבים סטופים של קונים. שחקנים גדולים דוחפים את המחיר לשם כדי לקנות מהם בזול.',
    'מחפשים שפל של 20 נרות שנשבר — ואז המחיר נסגר מיד חזרה מעליו. זו שבירת שווא.',
    'נכנסים על נר האישור הירוק. הסטופ מתחת לנקודה הנמוכה של השבירה.',
    'אם המחיר נסגר מתחת לשפל ולא חוזר — זו שבירה אמיתית, ואין עסקה.',
  ],
  analyze: (ctx) => both('turtle', ctx, turtleCore),
}

export const flag: Strategy = {
  id: 'flag',
  name: 'Bull / Bear Flag',
  group: 'פריצות',
  needsTime: false,
  needsVolume: false,
  explain: [
    'אחרי תנועה חדה (המוט) המחיר נח כמה נרות בתעלה קטנה (הדגל). הקונים לא מוכרים — הם רק נושמים.',
    'דגל טוב מחזיר פחות מחצי מהמוט, ורצוי פחות משליש.',
    'נכנסים כשנר נסגר מעל גג הדגל. הסטופ מתחת לרצפת הדגל.',
    'היעד הקלאסי: גובה המוט, מנקודת הפריצה.',
  ],
  analyze: (ctx) => both('flag', ctx, flagCore),
}

export const squeeze: Strategy = {
  id: 'squeeze',
  name: 'Volatility Squeeze',
  group: 'פריצות',
  needsTime: false,
  needsVolume: false,
  explain: [
    'שוק שקט מדי לא נשאר שקט. כשרצועות בולינגר מתכווצות לתוך תעלת קלטנר — הקפיץ נדרך.',
    'לא מנחשים כיוון. מחכים לנר שנסגר מחוץ לרצועה, והוא קובע לאן.',
    'הסטופ מאחורי הממוצע (EMA 20). אם המחיר חוזר לשם, הפריצה נכשלה.',
    'פריצה בלי נפח ובלי נר גדול נוטה להיות פריצת שווא.',
  ],
  analyze: (ctx) => both('squeeze', ctx, squeezeCore),
}

export const donchian: Strategy = {
  id: 'donchian',
  name: 'Donchian Breakout (צבים)',
  group: 'פריצות',
  needsTime: false,
  needsVolume: false,
  explain: [
    'השיטה של ״סוחרי הצבים״: קונים כשהמחיר נסגר מעל השיא של 20 הנרות האחרונים.',
    'פורצים רק עם המגמה: המחיר צריך להיות מעל EMA 50.',
    'הסטופ מתחת לשפל של 10 הנרות האחרונים.',
    'רוב הפריצות נכשלות וההפסדים קטנים; מעטות הופכות למגמה ארוכה ומכסות על כולן.',
  ],
  analyze: (ctx) => both('donchian', ctx, donchianCore),
}

export const superTrendStrategy: Strategy = {
  id: 'supertrend',
  name: 'SuperTrend',
  group: 'מגמה',
  needsTime: false,
  needsVolume: false,
  explain: [
    'קו שעוקב אחרי המחיר במרחק של 3 ATR. כל עוד המחיר מעליו — המגמה עולה.',
    'איתות: המחיר נסגר מעל הקו והקו ״מתהפך״ מתחת למחיר.',
    'הקו עצמו הוא הסטופ, והוא עולה יחד עם המחיר.',
    'בשוק צדדי הקו מתהפך שוב ושוב ונותן איתותי שווא.',
  ],
  analyze: (ctx) => both('supertrend', ctx, superCore),
}

export const rsi2: Strategy = {
  id: 'rsi2',
  name: 'RSI(2) Pullback',
  group: 'היפוך',
  needsTime: false,
  needsVolume: false,
  explain: [
    'שיטה של לארי קונורס: במגמה עולה ארוכה, קונים ירידות חדות וקצרות.',
    'מגמה: המחיר מעל הממוצע של 200 נרות.',
    'ירידה: RSI של 2 נרות בלבד יורד מתחת ל-10 — פאניקה קצרה.',
    'נכנסים על נר ירוק ראשון ויוצאים מהר, כשהמחיר חוזר לממוצע הקצר.',
  ],
  analyze: (ctx) => both('rsi2', ctx, rsi2Core),
}

export const ichimoku: Strategy = {
  id: 'ichimoku',
  name: 'Ichimoku Cloud',
  group: 'מגמה',
  needsTime: false,
  needsVolume: false,
  explain: [
    'מערכת יפנית שלמה: ״ענן״ שמראה מגמה, ושני קווים — Tenkan (מהיר) ו-Kijun (איטי).',
    'מעל הענן קונים בלבד, מתחתיו מוכרים בלבד. בתוך הענן לא נוגעים.',
    'איתות: ה-Tenkan חוצה מעל ה-Kijun כשהמחיר מעל הענן.',
    'ה-Kijun הוא קו ההגנה: הסטופ מעט מתחתיו.',
  ],
  analyze: (ctx) => both('ichimoku', ctx, ichimokuCore),
}

export const prevDay: Strategy = {
  id: 'pdh',
  name: 'שיא / שפל של אתמול',
  group: 'פריצות',
  needsTime: true,
  needsVolume: false,
  explain: [
    'השיא והשפל של יום המסחר הקודם הם הרמות שהכי הרבה סוחרים מסתכלים עליהן.',
    'מחכים לסגירה ברורה מעבר לרמה במסחר של היום — לא רק פתיל.',
    'הכי טוב כשהמחיר חוזר לבדוק את הרמה מהצד השני והיא מחזיקה.',
    'הסטופ חצי ATR בצד השני של הרמה. אם המחיר חוזר לשם, הפריצה נכשלה.',
  ],
  analyze: (ctx) => both('pdh', ctx, pdhCore),
}
