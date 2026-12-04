// Breakout group: Opening Range Breakout, break & retest, gaps.
import type { Annotation, Strategy } from '../types.ts'
import { COLORS } from '../types.ts'
import { nyParts, RTH_OPEN, RTH_CLOSE } from '../time.ts'
import { srLevels } from '../structure.ts'
import { both, cond, htfCond, levelsAbove, maxHigh, minLow, pickTargets, todayWindow } from './helpers.ts'
import type { Draft, View } from './helpers.ts'

const INTRADAY = ['1m', '5m', '15m']

function orbCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const ann: Annotation[] = []
  if (!INTRADAY.includes(v.ctx.tf)) {
    return { conditions: [cond('טיימפריים של 1, 5 או 15 דקות', false)], plan: null, ann, recency: 0 }
  }
  const parts = c.map((x) => nyParts(x.t))
  const or = todayWindow(c, parts, RTH_OPEN, RTH_OPEN + 15)
  const after = todayWindow(c, parts, RTH_OPEN + 15, RTH_CLOSE)
  const ok = or.length > 0 && after.length > 0
  const conditions = [cond('טווח הפתיחה (9:30–9:45 ניו יורק) של היום הסתיים', ok)]
  if (!ok) {
    conditions.push(cond(v.w('סגירה מעל טווח הפתיחה', 'סגירה מתחת לטווח הפתיחה'), false))
    return { conditions, plan: null, ann, recency: 0 }
  }
  const hi = maxHigh(c, or[0], or[or.length - 1])
  const lo = minLow(c, or[0], or[or.length - 1])
  const mid = (hi + lo) / 2
  const height = hi - lo
  ann.push({ type: 'zone', i1: or[0], i2: null, top: hi, bottom: lo, color: COLORS.gray, label: 'טווח פתיחה' })

  // the first close outside the range decides the direction
  const firstOut = after.find((i) => c[i].c > hi || c[i].c < lo)
  const b = firstOut != null && c[firstOut].c > hi ? firstOut : undefined
  conditions.push(cond(v.w('סגירה מעל טווח הפתיחה', 'סגירה מתחת לטווח הפתיחה'), b != null))
  if (b == null) return { conditions, plan: null, ann, recency: or[0] }
  ann.push({ type: 'marker', i: b, price: c[b].h, color: v.col, label: 'פריצה', above: true })

  const entry = hi
  const stop = mid
  const targets = [hi + height, hi + 2 * height]
  let holds = true
  let reached = false
  for (let i = b + 1; i < n; i++) {
    if (c[i].c < mid) holds = false
    if (c[i].h >= targets[0]) reached = true
  }
  conditions.push(cond('הפריצה מחזיקה (אין סגירה חזרה מעבר לאמצע הטווח)', holds))
  conditions.push(cond('היעד הראשון עוד לא הושג', !reached))
  if (v.ctx.hasVolume) {
    const avg = or.reduce((s, i) => s + (c[i].v ?? 0), 0) / or.length
    conditions.push(cond('נפח גבוה בנר הפריצה', (c[b].v ?? 0) > avg * 0.8 && (c[b].v ?? 0) > (c[b - 1].v ?? 0), false))
  }
  let retest = false
  for (let i = b + 1; i < n; i++) if (c[i].l <= hi + a * 0.2 && c[i].c > hi) retest = true
  conditions.push(cond('המחיר חזר לבדוק את הטווח והחזיק (retest)', retest, false))
  conditions.push(...htfCond(v))
  return { conditions, plan: { entry, stop, targets }, ann, recency: b }
}

function breakRetestCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const ann: Annotation[] = []
  const levels = srLevels(c, 2)
  type Hit = { price: number; touches: number; b: number; r: number | undefined; lastI: number }
  let best: Hit | null = null
  for (const l of levels) {
    for (let b = Math.max(l.lastI + 3, n - 40, 1); b < n; b++) {
      if (!(c[b - 1].c <= l.price + a * 0.1 && c[b].c > l.price + a * 0.1)) continue
      // must be the first close through the level since it was last tested
      let first = true
      for (let i = l.lastI + 1; i < b; i++) if (c[i].c > l.price + a * 0.1) first = false
      if (!first) break
      let failed = false
      let r: number | undefined
      for (let i = b + 1; i < n; i++) {
        if (c[i].c < l.price - a * 0.25) failed = true
        // a retest needs the price to have left the level first (at least one candle in between)
        if (r == null && i >= b + 2 && c[i].l <= l.price + a * 0.25 && c[i].c > l.price) r = i
      }
      if (failed) break
      const hit: Hit = { price: l.price, touches: l.touches, b, r, lastI: l.lastI }
      if (!best || (hit.r != null && best.r == null) || ((hit.r != null) === (best.r != null) && hit.b > best.b)) best = hit
      break
    }
  }
  const conditions = [
    cond(v.w('רמת התנגדות שנבדקה לפחות פעמיים', 'רמת תמיכה שנבדקה לפחות פעמיים'), levels.length > 0),
    cond(v.w('נר נסגר מעל הרמה (פריצה)', 'נר נסגר מתחת לרמה (שבירה)'), !!best),
    cond('המחיר חזר לבדוק את הרמה והיא החזיקה (retest)', best?.r != null),
  ]
  if (!best) return { conditions, plan: null, ann, recency: 0 }
  ann.push({ type: 'hline', i1: Math.max(0, best.lastI - 30), price: best.price, color: COLORS.blue, label: `רמה (${best.touches} נגיעות)` })
  ann.push({ type: 'marker', i: best.b, price: c[best.b].h, color: v.col, label: 'פריצה', above: true })
  if (best.r == null) return { conditions, plan: null, ann, recency: best.b }
  ann.push({ type: 'marker', i: best.r, price: c[best.r].l, color: COLORS.amber, label: 'retest', above: false })

  const entry = best.price + a * 0.1
  const stop = Math.min(minLow(c, best.r, n - 1), best.price - a * 0.3) - a * 0.1
  const others = levels.map((l) => l.price)
  const targets = pickTargets(entry, stop, [...others, ...levelsAbove(v, entry)])
  const bc = c[best.b]
  conditions.push(cond('ה-retest טרי (ב-10 הנרות האחרונים) והיעד עוד לא הושג', best.r >= n - 10 && maxHigh(c, best.r + 1, n - 1) < targets[0]))
  conditions.push(cond('נר פריצה חזק (גוף גדול)', Math.abs(bc.c - bc.o) >= (bc.h - bc.l) * 0.6, false))
  if (v.ctx.hasVolume && best.b >= 20) {
    const avg = c.slice(best.b - 20, best.b).reduce((s, x) => s + (x.v ?? 0), 0) / 20
    conditions.push(cond('נפח מעל הממוצע בפריצה', (bc.v ?? 0) > avg * 1.2, false))
  }
  conditions.push(...htfCond(v))
  return { conditions, plan: { entry, stop, targets }, ann, recency: best.r }
}

function gapCore(v: View): Draft {
  const { c } = v
  const n = c.length
  const ann: Annotation[] = []
  if (!INTRADAY.includes(v.ctx.tf)) {
    return { conditions: [cond('טיימפריים של 1, 5 או 15 דקות', false)], plan: null, ann, recency: 0 }
  }
  const parts = c.map((x) => nyParts(x.t))
  const today = parts[n - 1].date
  const sess = todayWindow(c, parts, RTH_OPEN, RTH_CLOSE)
  let prevClose: number | null = null
  for (let i = n - 1; i >= 0; i--) {
    if (parts[i].date < today && parts[i].minutes >= RTH_OPEN && parts[i].minutes < RTH_CLOSE) {
      prevClose = c[i].c
      break
    }
  }
  const open = sess.length ? c[sess[0]].o : null
  const gapPct = prevClose != null && open != null && prevClose !== 0 ? ((open - prevClose) / Math.abs(prevClose)) * 100 : 0
  // view space is long: "gap & go" on a gap up, or "gap fill" upward after a gap down fails
  const first = todayWindow(c, parts, RTH_OPEN, RTH_OPEN + 15)
  const after = todayWindow(c, parts, RTH_OPEN + 15, RTH_CLOSE)
  const hasGap = Math.abs(gapPct) >= 0.5
  const conditions = [
    cond('גאפ פתיחה של 0.5% לפחות', hasGap, true, hasGap ? `${Math.abs(gapPct).toFixed(2)}%` : undefined),
    cond('רבע השעה הראשונה הסתיימה', first.length > 0 && after.length > 0),
  ]
  if (!hasGap || prevClose == null || open == null || !first.length || !after.length) {
    conditions.push(cond('הכיוון הוכרע (המשך הגאפ או סגירה שלו)', false))
    return { conditions, plan: null, ann, recency: 0 }
  }
  ann.push({ type: 'hline', i1: Math.max(0, sess[0] - 10), price: prevClose, color: COLORS.gray, label: 'סגירה קודמת', dashed: true })
  const hi = maxHigh(c, first[0], first[first.length - 1])
  const lo = minLow(c, first[0], first[first.length - 1])
  ann.push({ type: 'zone', i1: first[0], i2: first[first.length - 1], top: hi, bottom: lo, color: COLORS.gray, label: '15 דק׳ ראשונות' })

  const b = after.find((i) => c[i].c > hi)
  const go = gapPct > 0 // gap in the trade direction: Gap & Go; otherwise a fill of the gap
  conditions.push(
    cond(
      go ? v.w('Gap & Go: סגירה מעל הגבוה של רבע השעה הראשונה', 'Gap & Go: סגירה מתחת לנמוך של רבע השעה הראשונה') : 'סגירת גאפ: המחיר נכשל בכיוון הגאפ וחזר דרך רבע השעה הראשונה',
      b != null,
    ),
  )
  if (b == null) return { conditions, plan: null, ann, recency: sess[0] }
  ann.push({ type: 'marker', i: b, price: c[b].h, color: v.col, label: go ? 'Gap & Go' : 'סגירת גאפ', above: true })
  const entry = hi
  const stop = go ? (hi + lo) / 2 : lo
  const targets = go ? [hi + (hi - lo), hi + 2 * (hi - lo)] : pickTargets(entry, stop, [prevClose])
  let alive = true
  for (let i = b + 1; i < n; i++) if (c[i].c < stop || c[i].h >= targets[0]) alive = false
  conditions.push(cond('המהלך עדיין בתוקף (לא נשבר ולא הגיע ליעד)', alive))
  conditions.push(...htfCond(v))
  return { conditions, plan: { entry, stop, targets }, ann, recency: b }
}

export const orb: Strategy = {
  id: 'orb',
  name: 'Opening Range Breakout',
  group: 'פריצות',
  needsTime: true,
  needsVolume: false,
  explain: [
    'מסמנים את הגבוה והנמוך של 15 הדקות הראשונות של המסחר (9:30–9:45 ניו יורק).',
    'כשנר נסגר מחוץ לטווח — זו הפריצה, ונכנסים בכיוון שלה.',
    'סטופ באמצע הטווח. יעדים: גובה הטווח פעם אחת ופעמיים.',
    'פריצה עם נפח גבוה, או שחוזרת לבדוק את הטווח ומחזיקה, נחשבת אמינה יותר.',
  ],
  analyze: (ctx) => both('orb', ctx, orbCore),
}

export const breakRetest: Strategy = {
  id: 'breakretest',
  name: 'פריצה ו-Retest',
  group: 'פריצות',
  needsTime: false,
  needsVolume: false,
  explain: [
    'רמה שהמחיר נעצר בה כמה פעמים היא תמיכה או התנגדות.',
    'כשנר נסגר מעבר לרמה — היא נפרצה. התנגדות שנפרצה הופכת לתמיכה, ולהפך.',
    'לא נכנסים על הפריצה עצמה. מחכים שהמחיר יחזור לבדוק את הרמה (retest) ויחזיק מעליה.',
    'סטופ מעבר לרמה. יעד: הרמה המשמעותית הבאה.',
  ],
  analyze: (ctx) => both('breakretest', ctx, breakRetestCore),
}

export const gap: Strategy = {
  id: 'gap',
  name: 'גאפים (Gap & Go / סגירת גאפ)',
  group: 'פריצות',
  needsTime: true,
  needsVolume: false,
  explain: [
    'גאפ: המניה נפתחת רחוק מהסגירה של אתמול, בדרך כלל בגלל חדשות.',
    'Gap & Go: אם אחרי רבע שעה המחיר שובר את הקצה בכיוון הגאפ — ממשיכים איתו.',
    'סגירת גאפ: אם המחיר נכשל ושובר את הצד השני — הוא נוטה לחזור עד הסגירה של אתמול.',
    'הסגירה של אתמול היא היעד בסגירת גאפ, והסטופ הוא הקצה השני של רבע השעה הראשונה.',
  ],
  analyze: (ctx) => both('gap', ctx, gapCore),
}
