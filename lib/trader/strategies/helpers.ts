// Shared plumbing for strategies.
//
// Every strategy is written once, for the long side, against a "View". For the short side the
// candles are mirrored (prices negated), the same logic runs, and the result is mirrored back.
import type { Analysis, Annotation, Candle, Condition, Ctx, Dir } from '../types.ts'
import { COLORS } from '../types.ts'
import { lastAtr } from '../indicators.ts'
import { swings, structureEvents, fvgs, orderBlocks, liquidityLevels, sweeps, trendOf } from '../structure.ts'
import type { Swing, StructEvent, Fvg, OrderBlock, Level, Sweep } from '../structure.ts'
import { commonRisks, gradeOf } from '../risk.ts'

export type Plan = { entry: number; stop: number; targets: number[] }

export type Draft = {
  conditions: Condition[]
  plan: Plan | null
  ann: Annotation[]
  /** Index of the candle the signal is anchored to; later is preferred when both sides qualify. */
  recency: number
  extraRisks?: string[]
}

export type View = {
  ctx: Ctx
  dir: Dir
  /** Candles in view space (mirrored for shorts). In view space the setup is always a long. */
  c: Candle[]
  a: number
  sw: Swing[]
  ev: StructEvent[]
  fv: Fvg[]
  ob: OrderBlock[]
  lv: Level[]
  swp: Sweep[]
  /** true / false when the higher timeframe trend agrees / disagrees, null when unknown. */
  htfAgrees: boolean | null
  /** Colour for things that favour this direction. */
  col: string
  /** Pick wording by real direction. */
  w: (long: string, short: string) => string
}

export function cond(label: string, met: boolean, required = true, detail?: string): Condition {
  return detail ? { label, met, required, detail } : { label, met, required }
}

export function mirror(c: Candle[]): Candle[] {
  return c.map((x) => ({ t: x.t, o: -x.o, h: -x.l, l: -x.h, c: -x.c, v: x.v }))
}

function mirrorAnn(a: Annotation): Annotation {
  switch (a.type) {
    case 'zone':
      return { ...a, top: -a.bottom, bottom: -a.top }
    case 'hline':
      return { ...a, price: -a.price }
    case 'marker':
      return { ...a, price: -a.price, above: !a.above }
    case 'line':
      return { ...a, p1: -a.p1, p2: -a.p2 }
    case 'series':
      return { ...a, values: a.values.map((v) => (v == null ? null : -v)) }
  }
}

const viewCache = new WeakMap<Candle[], { long: View; short: View }>()

export function views(ctx: Ctx): { long: View; short: View } {
  const hit = viewCache.get(ctx.candles)
  if (hit && hit.long.ctx === ctx) return hit
  const htf = ctx.htf && ctx.htf.length >= 20 ? trendOf(ctx.htf) : 'neutral'
  const realLevels = liquidityLevels(ctx)
  const build = (dir: Dir): View => {
    const c = dir === 'long' ? ctx.candles : mirror(ctx.candles)
    const sw = swings(c, 3)
    const ev = structureEvents(c, sw, 3)
    const lv: Level[] =
      dir === 'long'
        ? realLevels
        : realLevels.map((l) => ({ ...l, price: -l.price, kind: l.kind === 'high' ? 'low' : 'high' }))
    return {
      ctx,
      dir,
      c,
      a: lastAtr(c),
      sw,
      ev,
      fv: fvgs(c),
      ob: orderBlocks(c, ev),
      lv,
      swp: sweeps(c, lv),
      htfAgrees: htf === 'neutral' ? null : htf === dir,
      col: dir === 'long' ? COLORS.up : COLORS.down,
      w: (l, s) => (dir === 'long' ? l : s),
    }
  }
  const out = { long: build('long'), short: build('short') }
  viewCache.set(ctx.candles, out)
  return out
}

/** Optional condition for higher-timeframe agreement; omitted when there is no higher timeframe. */
export function htfCond(v: View): Condition[] {
  if (v.htfAgrees == null) return []
  return [cond('המגמה בטיימפריים הגבוה באותו כיוון', v.htfAgrees, false)]
}

/** Unbroken resistance-side liquidity above `from` in view space, nearest first. */
export function levelsAbove(v: View, from: number): number[] {
  const out: number[] = []
  for (const l of v.lv) {
    if (l.kind !== 'high' || l.price <= from) continue
    let broken = false
    for (let i = l.i + 1; i < v.c.length; i++) {
      if (v.c[i].c > l.price) {
        broken = true
        break
      }
    }
    if (!broken) out.push(l.price)
  }
  return out.sort((x, y) => x - y)
}

/** Up to two targets: natural levels at least 1R away, padded with 2R / 3R. */
export function pickTargets(entry: number, stop: number, candidates: number[]): number[] {
  const r = entry - stop
  if (!(r > 0)) return []
  const out: number[] = []
  for (const p of [...candidates].sort((x, y) => x - y)) {
    if (p >= entry + r && (out.length === 0 || p - out[out.length - 1] > r * 0.5)) out.push(p)
    if (out.length === 2) break
  }
  if (out.length === 0) out.push(entry + 2 * r, entry + 3 * r)
  else if (out.length === 1) out.push(Math.max(out[0] + r, entry + 3 * r))
  return out
}

export function maxHigh(c: Candle[], from: number, to: number): number {
  let m = -Infinity
  for (let i = Math.max(0, from); i <= Math.min(c.length - 1, to); i++) m = Math.max(m, c[i].h)
  return m
}

export function minLow(c: Candle[], from: number, to: number): number {
  let m = Infinity
  for (let i = Math.max(0, from); i <= Math.min(c.length - 1, to); i++) m = Math.min(m, c[i].l)
  return m
}

const allRequired = (d: Draft) => d.conditions.filter((x) => x.required).every((x) => x.met)

function validPlan(p: Plan | null): p is Plan {
  if (!p) return false
  if (![p.entry, p.stop, ...p.targets].every(Number.isFinite)) return false
  return p.stop < p.entry && p.targets.length > 0 && p.targets.every((t) => t > p.entry)
}

const DIR_HE: Record<Dir, string> = { long: 'לונג (עלייה)', short: 'שורט (ירידה)' }

/** Run the long-side logic on both sides, keep the better draft and turn it into an Analysis. */
export function both(id: string, ctx: Ctx, core: (v: View) => Draft): Analysis {
  const vs = views(ctx)
  const dl = core(vs.long)
  const ds = core(vs.short)
  const score = (d: Draft) =>
    (allRequired(d) && validPlan(d.plan) ? 1e6 : 0) + d.conditions.filter((x) => x.required && x.met).length * 1e4 + d.recency
  const useLong = score(dl) >= score(ds)
  const d = useLong ? dl : ds
  const dir: Dir = useLong ? 'long' : 'short'
  const ann = useLong ? d.ann : d.ann.map(mirrorAnn)
  const anyMet = d.conditions.some((x) => x.required && x.met)

  if (allRequired(d) && validPlan(d.plan)) {
    const p = d.plan
    const real = useLong
      ? { dir, entry: p.entry, stop: p.stop, targets: p.targets }
      : { dir, entry: -p.entry, stop: -p.stop, targets: p.targets.map((t) => -t) }
    const grade = gradeOf(d.conditions)
    return {
      strategyId: id,
      status: 'setup',
      bias: dir,
      summary: `לפי חוקי השיטה, כל תנאי החובה ל${DIR_HE[dir]} מתקיימים. דירוג ${grade}.`,
      conditions: d.conditions,
      setup: { ...real, grade },
      annotations: ann,
      risks: [...(d.extraRisks ?? []), ...commonRisks(ctx, real)],
    }
  }
  const missing = d.conditions.filter((x) => x.required && !x.met).map((x) => x.label)
  return {
    strategyId: id,
    status: 'no-setup',
    bias: anyMet ? dir : 'neutral',
    summary: missing.length ? `אין סטאפ כרגע. חסר: ${missing.join(' · ')}.` : 'אין סטאפ כרגע — הרמות שהתקבלו לא תקינות.',
    conditions: d.conditions,
    setup: null,
    annotations: ann,
    risks: d.extraRisks ?? [],
  }
}

export function notEnough(id: string): Analysis {
  return {
    strategyId: id,
    status: 'no-data',
    bias: 'neutral',
    summary: 'אין מספיק נרות לניתוח (צריך לפחות 30).',
    conditions: [],
    setup: null,
    annotations: [],
    risks: [],
  }
}

export function disabled(id: string, reason: string): Analysis {
  return { strategyId: id, status: 'disabled', bias: 'neutral', summary: reason, conditions: [], setup: null, annotations: [], risks: [] }
}

/** Indices of today's candles (NY date of the last candle) with minutes in [from, to). */
export function todayWindow(c: Candle[], parts: { date: string; minutes: number }[], from: number, to: number): number[] {
  const today = parts[parts.length - 1].date
  const out: number[] = []
  for (let i = 0; i < c.length; i++) if (parts[i].date === today && parts[i].minutes >= from && parts[i].minutes < to) out.push(i)
  return out
}
