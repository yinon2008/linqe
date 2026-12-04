// Smart Money Concepts group: TJR model, Order Block + FVG, ICT Silver Bullet, Power of 3, OTE.
// All logic is written for the long side in view space (see helpers.ts).
import type { Annotation, Strategy } from '../types.ts'
import { COLORS } from '../types.ts'
import { nyParts } from '../time.ts'
import { both, cond, htfCond, levelsAbove, maxHigh, minLow, pickTargets, todayWindow } from './helpers.ts'
import type { Draft, View } from './helpers.ts'

const INTRADAY = ['1m', '5m', '15m']

function tjrCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  type Zone = { top: number; bottom: number; i: number; label: string }
  let best: { s: (typeof v.swp)[number]; e: (typeof v.ev)[number] | undefined; zone: Zone | null; progress: number } | null = null

  const recent = v.swp.filter((s) => s.side === 'low' && s.i >= n - 40)
  for (let k = recent.length - 1; k >= 0; k--) {
    const s = recent[k]
    let failed = false
    for (let i = s.i + 1; i < n; i++) if (c[i].c < s.extreme) failed = true
    if (failed) continue
    const e = v.ev.find((x) => x.dir === 'long' && x.i >= s.i)
    let zone: Zone | null = null
    if (e) {
      const f = v.fv.filter((x) => x.dir === 'long' && !x.filled && x.i >= s.i && x.i <= e.i + 1).pop()
      const o = v.ob.filter((x) => x.dir === 'long' && !x.mitigated && x.eventI === e.i && x.i >= s.i - 3).pop()
      if (f) zone = { top: f.top, bottom: f.bottom, i: f.i - 1, label: 'FVG' }
      else if (o) zone = { top: o.top, bottom: o.bottom, i: o.i, label: 'Order Block' }
    }
    const progress = 1 + (e ? 1 : 0) + (zone ? 1 : 0)
    if (!best || progress > best.progress) best = { s, e, zone, progress }
  }

  const ann: Annotation[] = []
  const conditions = [
    cond(v.w('נלקחה נזילות מתחת לשפל (sweep)', 'נלקחה נזילות מעל לשיא (sweep)'), !!best, true, best ? best.s.label : undefined),
    cond(v.w('שינוי מבנה כלפי מעלה אחרי הלקיחה (CHoCH/BOS)', 'שינוי מבנה כלפי מטה אחרי הלקיחה (CHoCH/BOS)'), !!best?.e),
    cond('נשאר אזור כניסה פתוח (FVG או Order Block)', !!best?.zone, true, best?.zone?.label),
  ]
  if (!best) return { conditions, plan: null, ann, recency: 0 }

  const { s, e, zone } = best
  ann.push({ type: 'hline', i1: Math.max(0, s.i - 25), price: s.level, color: COLORS.gray, label: s.label, dashed: true })
  ann.push({ type: 'marker', i: s.i, price: s.extreme, color: COLORS.amber, label: 'לקיחת נזילות', above: false })
  if (e) {
    ann.push({ type: 'hline', i1: e.swingI, price: e.level, color: v.col, label: e.kind, dashed: true })
    ann.push({ type: 'marker', i: e.i, price: c[e.i].h, color: v.col, label: 'שבירת מבנה', above: true })
  }
  if (!e || !zone) return { conditions, plan: null, ann, recency: s.i }

  ann.push({ type: 'zone', i1: zone.i, i2: null, top: zone.top, bottom: zone.bottom, color: v.col, label: zone.label })
  const entry = (zone.top + zone.bottom) / 2
  const stop = s.extreme - a * 0.1
  const targets = pickTargets(entry, stop, levelsAbove(v, entry))
  const done = targets.length > 0 && maxHigh(c, e.i + 1, n - 1) >= targets[0] && minLow(c, e.i + 1, n - 1) <= zone.top
  conditions.push(cond('המהלך עוד לא מוצה (היעד הראשון לא הושג)', !done))
  const rangeHi = maxHigh(c, n - 60, n - 1)
  conditions.push(...htfCond(v))
  conditions.push(cond(v.w('הכניסה בחצי הזול של הטווח (discount)', 'הכניסה בחצי היקר של הטווח (premium)'), entry < (s.extreme + rangeHi) / 2, false))
  const last = c[n - 1]
  conditions.push(cond('המחיר חזר עכשיו לאזור הכניסה', last.l <= zone.top && last.c >= zone.bottom, false))
  return { conditions, plan: { entry, stop, targets }, ann, recency: s.i }
}

function obFvgCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const lastEv = v.ev[v.ev.length - 1]
  const trend = !!lastEv && lastEv.dir === 'long'
  const obs = v.ob.filter((o) => o.dir === 'long' && !o.mitigated && o.eventI >= n - 50)
  const withFvg = (o: (typeof obs)[number]) => v.fv.filter((f) => f.dir === 'long' && !f.filled && f.i >= o.i && f.i <= o.eventI + 1).pop()
  let ob = [...obs].reverse().find((o) => withFvg(o))
  const fvg = ob ? withFvg(ob) : undefined
  if (!ob) ob = obs[obs.length - 1]

  const conditions = [
    cond(v.w('מבנה השוק עולה (שבירה אחרונה כלפי מעלה)', 'מבנה השוק יורד (שבירה אחרונה כלפי מטה)'), trend),
    cond('Order Block שעוד לא נשבר', !!ob),
    cond('FVG פתוח צמוד ל-Order Block', !!fvg),
  ]
  const ann: Annotation[] = []
  if (!ob) return { conditions, plan: null, ann, recency: 0 }
  ann.push({ type: 'zone', i1: ob.i, i2: null, top: ob.top, bottom: ob.bottom, color: v.col, label: 'Order Block' })
  if (fvg) ann.push({ type: 'zone', i1: fvg.i - 1, i2: null, top: fvg.top, bottom: fvg.bottom, color: COLORS.violet, label: 'FVG' })

  const entry = ob.top
  const stop = ob.bottom - a * 0.1
  const targets = pickTargets(entry, stop, [maxHigh(c, ob.eventI, n - 1), ...levelsAbove(v, entry)])
  conditions.push(...htfCond(v))
  conditions.push(cond('ה-Order Block טרי (המחיר עוד לא חזר אליו)', !ob.touched, false))
  // a block that price has left far behind is history, not a setup
  conditions.splice(3, 0, cond('המחיר עדיין בטווח האזור (עד 3 ATR ממנו)', c[n - 1].c - ob.top <= a * 3))
  conditions.push(cond('המחיר קרוב לאזור (עד 1.5 ATR)', c[n - 1].l - ob.top <= a * 1.5, false))
  return { conditions, plan: { entry, stop, targets }, ann, recency: ob.i }
}

function silverBulletCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const ann: Annotation[] = []
  if (!INTRADAY.includes(v.ctx.tf)) {
    return { conditions: [cond('טיימפריים של 1, 5 או 15 דקות', false)], plan: null, ann, recency: 0 }
  }
  const parts = c.map((x) => nyParts(x.t))
  const today = parts[n - 1].date
  const win = todayWindow(c, parts, 600, 660)
  const inWin = new Set(win)
  const gaps = v.fv.filter((f) => f.dir === 'long' && inWin.has(f.i))
  const sweepBefore = (i: number) => v.swp.filter((s) => s.side === 'low' && s.i <= i && parts[s.i].date === today).pop()
  const f = [...gaps].reverse().find((g) => !g.filled && sweepBefore(g.i)) ?? gaps[gaps.length - 1]
  const s = f ? sweepBefore(f.i) : undefined

  const conditions = [
    cond('יש נרות מחלון 10:00–11:00 (ניו יורק) של היום', win.length > 0),
    cond(v.w('נוצר FVG עולה בתוך החלון', 'נוצר FVG יורד בתוך החלון'), !!f),
    cond(v.w('נלקחה נזילות מתחת לשפל לפני ה-FVG', 'נלקחה נזילות מעל לשיא לפני ה-FVG'), !!s, true, s?.label),
    cond('ה-FVG עדיין פתוח', !!f && !f.filled),
    // the method belongs to its window: an hour after it closes the setup is stale
    cond('עדיין בזמן הרלוונטי (עד 12:00 ניו יורק)', parts[n - 1].date === today && parts[n - 1].minutes < 12 * 60),
  ]
  if (!f) return { conditions, plan: null, ann, recency: 0 }
  ann.push({ type: 'zone', i1: f.i - 1, i2: null, top: f.top, bottom: f.bottom, color: v.col, label: 'Silver Bullet FVG' })
  if (s) ann.push({ type: 'marker', i: s.i, price: s.extreme, color: COLORS.amber, label: 'לקיחת נזילות', above: false })
  const entry = f.top
  const stop = c[f.i - 1].l - a * 0.05
  const targets = pickTargets(entry, stop, levelsAbove(v, entry))
  conditions.push(...htfCond(v))
  conditions.splice(5, 0, cond('היעד הראשון עוד לא הושג', maxHigh(c, f.i + 2, n - 1) < targets[0]))
  conditions.push(cond('המחיר חזר ל-FVG', f.touched, false))
  return { conditions, plan: { entry, stop, targets }, ann, recency: f.i }
}

function po3Core(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const ann: Annotation[] = []
  if (!INTRADAY.includes(v.ctx.tf)) {
    return { conditions: [cond('טיימפריים של 1, 5 או 15 דקות', false)], plan: null, ann, recency: 0 }
  }
  const parts = c.map((x) => nyParts(x.t))
  const acc = todayWindow(c, parts, 570, 630)
  const after = todayWindow(c, parts, 630, 24 * 60)
  const ok = acc.length > 0 && after.length > 0
  const conditions = [cond('שלב הצבירה: השעה הראשונה של המסחר (9:30–10:30) הסתיימה', ok)]
  if (!ok) {
    conditions.push(cond(v.w('מניפולציה: שבירת שווא מתחת לטווח', 'מניפולציה: שבירת שווא מעל לטווח'), false))
    conditions.push(cond('הפצה: סגירה חזרה מעבר לאמצע הטווח', false))
    return { conditions, plan: null, ann, recency: 0 }
  }
  const first = acc[0]
  const lastAcc = acc[acc.length - 1]
  const hi = maxHigh(c, first, lastAcc)
  const lo = minLow(c, first, lastAcc)
  const mid = (hi + lo) / 2
  ann.push({ type: 'zone', i1: first, i2: lastAcc, top: hi, bottom: lo, color: COLORS.gray, label: 'צבירה' })
  ann.push({ type: 'hline', i1: lastAcc, price: hi, color: COLORS.gray, dashed: true })
  ann.push({ type: 'hline', i1: lastAcc, price: lo, color: COLORS.gray, dashed: true })

  const m = after.find((i) => c[i].l < lo)
  const d = m != null ? after.find((i) => i >= m && c[i].c > mid) : undefined
  conditions.push(cond(v.w('מניפולציה: שבירת שווא מתחת לטווח', 'מניפולציה: שבירת שווא מעל לטווח'), m != null))
  conditions.push(cond('הפצה: סגירה חזרה מעבר לאמצע הטווח', d != null))
  if (m == null) return { conditions, plan: null, ann, recency: lastAcc }
  const extreme = minLow(c, m, d ?? n - 1)
  ann.push({ type: 'marker', i: m, price: c[m].l, color: COLORS.amber, label: 'מניפולציה', above: false })
  if (d == null) return { conditions, plan: null, ann, recency: m }
  ann.push({ type: 'marker', i: d, price: c[d].h, color: v.col, label: 'הפצה', above: true })

  const entry = mid
  const stop = extreme - a * 0.1
  const targets = pickTargets(entry, stop, [hi, hi + (hi - lo)])
  let alive = true
  for (let i = d + 1; i < n; i++) if (c[i].c < extreme || c[i].h >= targets[0]) alive = false
  conditions.push(cond('המהלך עדיין בתוקף (לא נשבר ולא הגיע ליעד)', alive))
  conditions.push(...htfCond(v))
  conditions.push(cond('טווח הצבירה צר', hi - lo <= a * 1.5 * Math.sqrt(acc.length), false))
  return { conditions, plan: { entry, stop, targets }, ann, recency: d }
}

function oteCore(v: View): Draft {
  const { c, a } = v
  const n = c.length
  const ann: Annotation[] = []
  const H = v.sw.filter((s) => s.kind === 'high').pop()
  const L = H ? v.sw.filter((s) => s.kind === 'low' && s.i < H.i).pop() : undefined
  const leg = H && L ? H.price - L.price : 0
  const big = leg >= a * 2
  const conditions = [cond(v.w('מהלך עולה ברור (לפחות 2 ATR)', 'מהלך יורד ברור (לפחות 2 ATR)'), big)]
  if (!H || !L || !big) {
    conditions.push(cond('המחיר תיקן לאזור 62%–79% של המהלך', false))
    return { conditions, plan: null, ann, recency: 0 }
  }
  const z62 = H.price - leg * 0.62
  const z79 = H.price - leg * 0.79
  const low = minLow(c, H.i + 1, n - 1)
  const last = c[n - 1]
  const inZone = low <= z62 && low > L.price && last.c >= z79 && last.c <= H.price - leg * 0.45
  conditions.push(cond('המחיר תיקן לאזור 62%–79% של המהלך', inZone))
  ann.push({ type: 'line', i1: L.i, p1: L.price, i2: H.i, p2: H.price, color: COLORS.gray })
  ann.push({ type: 'zone', i1: H.i, i2: null, top: z62, bottom: z79, color: v.col, label: 'OTE 62%–79%' })
  ann.push({ type: 'hline', i1: H.i, price: H.price - leg * 0.5, color: COLORS.gray, label: '50%', dashed: true })

  const entry = H.price - leg * 0.705
  const stop = L.price - a * 0.1
  const targets = pickTargets(entry, stop, [H.price, H.price + leg * 0.27])
  const lastEv = v.ev[v.ev.length - 1]
  conditions.push(cond('המהלך בכיוון מבנה השוק', !!lastEv && lastEv.dir === 'long', false))
  conditions.push(...htfCond(v))
  conditions.push(cond(v.w('נר תגובה ירוק מהאזור', 'נר תגובה אדום מהאזור'), last.c > last.o, false))
  return { conditions, plan: { entry, stop, targets }, ann, recency: H.i }
}

export const tjr: Strategy = {
  id: 'tjr',
  name: 'מודל TJR',
  group: 'Smart Money',
  needsTime: false,
  needsVolume: false,
  explain: [
    'הרעיון: השוק נמשך לאזורים שבהם יושבים הרבה סטופים — מעל שיאים ומתחת לשפלים ברורים. זו ה"נזילות".',
    'שלב 1 — לקיחת נזילות: המחיר שובר שפל (או שיא) עם פתיל וסוגר חזרה. הסטופים נלקחו.',
    'שלב 2 — שינוי מבנה: מיד אחרי זה המחיר שובר שיא קודם בכיוון ההפוך. זה סימן שהכיוון התהפך.',
    'שלב 3 — כניסה: מחכים שהמחיר יחזור לפער (FVG) או ל-Order Block שהמהלך השאיר, ונכנסים שם.',
    'סטופ מאחורי נקודת הלקיחה. יעד: הנזילות בצד השני.',
  ],
  analyze: (ctx) => both('tjr', ctx, tjrCore),
}

export const obFvg: Strategy = {
  id: 'obfvg',
  name: 'Order Block + FVG',
  group: 'Smart Money',
  needsTime: false,
  needsVolume: false,
  explain: [
    'Order Block: הנר האחרון בצבע ההפוך לפני מהלך חזק ששבר מבנה. שם נכנסו השחקנים הגדולים.',
    'FVG (פער הוגן): שלושה נרות שבהם הראשון והשלישי לא נוגעים — סימן לתנועה חזקה ולא מאוזנת.',
    'כשהשניים צמודים זה לזה, זה אזור כניסה חזק: מחכים שהמחיר יחזור אליו בכיוון המגמה.',
    'סטופ מאחורי ה-Order Block. אם נר נסגר מעבר לו — האזור נכשל.',
  ],
  analyze: (ctx) => both('obfvg', ctx, obFvgCore),
}

export const silverBullet: Strategy = {
  id: 'silverbullet',
  name: 'ICT Silver Bullet',
  group: 'Smart Money',
  needsTime: true,
  needsVolume: false,
  explain: [
    'חלון זמן קבוע: 10:00–11:00 בבוקר שעון ניו יורק.',
    'מחפשים לקיחת נזילות, ואחריה FVG שנוצר בתוך החלון.',
    'הכניסה בחזרה של המחיר ל-FVG, סטופ מאחורי הנר שיצר אותו, יעד בנזילות הקרובה בצד השני.',
    'מחוץ לחלון הזה — השיטה לא רלוונטית.',
  ],
  analyze: (ctx) => both('silverbullet', ctx, silverBulletCore),
}

export const po3: Strategy = {
  id: 'po3',
  name: 'Power of 3 (AMD)',
  group: 'Smart Money',
  needsTime: true,
  needsVolume: false,
  explain: [
    'שלושה שלבים ביום מסחר: צבירה, מניפולציה, הפצה.',
    'צבירה: המחיר זז בטווח צר בשעה הראשונה.',
    'מניפולציה: שבירת שווא של צד אחד של הטווח — מלכודת למי שנכנס עם הפריצה.',
    'הפצה: המחיר חוזר, חוצה את אמצע הטווח ויוצא למהלך האמיתי בכיוון ההפוך.',
    'כניסה באמצע הטווח, סטופ מאחורי קצה המניפולציה.',
  ],
  analyze: (ctx) => both('po3', ctx, po3Core),
}

export const ote: Strategy = {
  id: 'ote',
  name: 'OTE / פיבונאצ׳י',
  group: 'Smart Money',
  needsTime: false,
  needsVolume: false,
  explain: [
    'אחרי מהלך חזק המחיר בדרך כלל מתקן חלק ממנו לפני שהוא ממשיך.',
    'אזור הכניסה האופטימלי (OTE) הוא תיקון של 62% עד 79% מהמהלך.',
    'כניסה באמצע האזור (70.5%), סטופ מאחורי תחילת המהלך.',
    'יעד ראשון: קצה המהלך. יעד שני: הרחבה של 27% מעבר לו.',
  ],
  analyze: (ctx) => both('ote', ctx, oteCore),
}
