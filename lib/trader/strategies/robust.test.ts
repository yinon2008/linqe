import { test } from 'node:test'
import assert from 'node:assert/strict'
import { STRATEGIES, runStrategy, confluence } from './index.ts'
import type { Analysis, Ctx } from '../types.ts'
import { ctxOf, fromOHLC, mk, randomWalk } from '../testdata.ts'

function checkSane(r: Analysis, ctx: Ctx) {
  const nums: number[] = []
  if (r.setup) nums.push(r.setup.entry, r.setup.stop, ...r.setup.targets)
  for (const a of r.annotations) {
    if (a.type === 'zone') nums.push(a.top, a.bottom)
    if (a.type === 'hline' || a.type === 'marker') nums.push(a.price)
    if (a.type === 'line') nums.push(a.p1, a.p2)
    if (a.type === 'series') assert.equal(a.values.length, ctx.candles.length)
  }
  assert.ok(nums.every(Number.isFinite), `${r.strategyId}: non-finite number`)
  if (r.status === 'setup') {
    assert.ok(r.setup, `${r.strategyId}: setup status without setup`)
    assert.ok(r.conditions.filter((c) => c.required).every((c) => c.met), `${r.strategyId}: setup with unmet required condition`)
    const s = r.setup
    assert.equal(s.dir, r.bias)
    if (s.dir === 'long') assert.ok(s.stop < s.entry && s.targets.every((t) => t > s.entry), `${r.strategyId}: long ordering`)
    else assert.ok(s.stop > s.entry && s.targets.every((t) => t < s.entry), `${r.strategyId}: short ordering`)
  } else {
    assert.equal(r.setup, null, `${r.strategyId}: setup without setup status`)
  }
  if (r.status === 'no-setup') assert.ok(r.conditions.some((c) => c.required && !c.met) || r.summary.includes('לא תקינות'))
}

test('fewer than 30 candles gives no-data for every strategy', () => {
  const ctx = ctxOf(mk([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]))
  for (const s of STRATEGIES) assert.equal(runStrategy(s.id, ctx).status, 'no-data', s.id)
  assert.equal(runStrategy('tjr', ctxOf([])).status, 'no-data')
})

test('flat series never throws and never produces NaN', () => {
  const ctx = ctxOf(fromOHLC(Array.from({ length: 80 }, () => [50, 50, 50, 50])))
  for (const s of STRATEGIES) {
    const r = runStrategy(s.id, ctx)
    checkSane(r, ctx)
    assert.notEqual(r.status, 'setup', s.id)
  }
})

test('random walks: results are always internally consistent', () => {
  let setups = 0
  for (let seed = 1; seed <= 30; seed++) {
    const candles = randomWalk(seed, 260)
    const ctx = ctxOf(candles, { htf: randomWalk(seed + 100, 120) })
    for (const s of STRATEGIES) {
      const r = runStrategy(s.id, ctx)
      assert.notEqual(r.summary, 'הניתוח נכשל על הנתונים האלה.', `${s.id} threw on seed ${seed}`)
      checkSane(r, ctx)
      if (r.status === 'setup') setups++
    }
  }
  assert.ok(setups > 0, 'expected at least some setups across random walks')
})

test('screenshot-style data disables time and volume strategies only', () => {
  const candles = randomWalk(7, 120).map((c) => ({ ...c, t: 0, v: null }))
  const ctx = ctxOf(candles, { hasTime: false, hasVolume: false })
  const off = STRATEGIES.filter((s) => runStrategy(s.id, ctx).status === 'disabled').map((s) => s.id).sort()
  assert.deepEqual(off, ['gap', 'orb', 'pdh', 'po3', 'silverbullet', 'vwap'])
  for (const s of STRATEGIES) checkSane(runStrategy(s.id, ctx), ctx)
})

test('daily timeframe and futures do not break time strategies', () => {
  const daily = randomWalk(3, 200).map((c, i) => ({ ...c, t: 1700000000 + i * 86400 }))
  for (const ctx of [ctxOf(daily, { tf: '1d' }), ctxOf(randomWalk(4, 300), { kind: 'future' })]) {
    for (const s of STRATEGIES) checkSane(runStrategy(s.id, ctx), ctx)
  }
})

test('confluence lists only complete setups', () => {
  const ctx = ctxOf(randomWalk(11, 260))
  const cf = confluence(ctx)
  assert.equal(cf.results.length, STRATEGIES.length)
  for (const id of [...cf.long, ...cf.short]) assert.equal(cf.results.find((r) => r.strategyId === id)?.status, 'setup')
})

test('unknown strategy id is reported, not thrown', () => {
  assert.equal(runStrategy('nope', ctxOf(randomWalk(1))).status, 'disabled')
})
