import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runStrategy } from './index.ts'
import type { Analysis, Candle, Dir } from '../types.ts'
import { BASE_T, ctxOf, mk, ramp } from '../testdata.ts'

const rows = (r: number[][], startT: number): Candle[] =>
  r.map((x, i) => ({ t: startT + i * 300, o: x[0], h: x[1], l: x[2], c: x[3], v: x[4] ?? 1000 }))

/** Reflect prices around 220 so a long pattern becomes the equivalent short one. */
const reflect = (c: Candle[]): Candle[] => c.map((x) => ({ ...x, o: 220 - x.o, h: 220 - x.l, l: 220 - x.h, c: 220 - x.c }))

function expectSetup(r: Analysis, dir: Dir) {
  assert.equal(r.status, 'setup', `${r.strategyId}: ${r.summary}`)
  assert.ok(r.setup)
  assert.equal(r.setup.dir, dir)
  const { entry, stop, targets } = r.setup
  if (dir === 'long') assert.ok(stop < entry && targets.every((t) => t > entry))
  else assert.ok(stop > entry && targets.every((t) => t < entry))
}

// previous regular session, used by the time-based strategies
const prev = mk([...ramp(100, 102, 39), ...ramp(102, 101, 39)], 0.2, BASE_T - 86400)

const tjrPre = mk([...ramp(112, 106, 12), ...ramp(106, 100.5, 6), ...ramp(100.5, 105, 6), ...ramp(105, 100.5, 6), ...ramp(100.5, 104, 6)], 0.5)
const tjrTail = rows(
  [
    [104, 104.2, 99, 101], // sweep of the equal lows at 100
    [101, 103, 100.9, 102.9],
    [102.9, 106.5, 102.8, 106.3], // closes above the swing high: structure shift, leaves an FVG 103–105.5
    [106.3, 108, 105.5, 107.8],
    [107.8, 108, 104.8, 105.2], // pullback into the FVG
  ],
  tjrPre[tjrPre.length - 1].t + 300,
)

test('tjr: sweep → structure shift → FVG gives a long setup', () => {
  const r = runStrategy('tjr', ctxOf([...tjrPre, ...tjrTail]))
  expectSetup(r, 'long')
  assert.ok(r.setup!.stop < 99, 'stop sits below the sweep low')
  assert.ok(r.setup!.entry > 103 && r.setup!.entry < 105.5, 'entry sits inside the FVG')
  assert.ok(r.annotations.some((a) => a.type === 'zone'))
})

test('tjr: without the structure shift there is no setup and the missing step is named', () => {
  const r = runStrategy('tjr', ctxOf([...tjrPre, ...tjrTail.slice(0, 2)]))
  assert.equal(r.status, 'no-setup')
  assert.equal(r.setup, null)
  assert.equal(r.conditions[0].met, true)
  assert.equal(r.conditions[1].met, false)
  assert.ok(r.summary.includes('חסר'))
})

test('tjr: the mirrored pattern gives a short setup with mirrored levels', () => {
  const r = runStrategy('tjr', ctxOf(reflect([...tjrPre, ...tjrTail])))
  expectSetup(r, 'short')
  assert.ok(r.setup!.stop > 121)
  assert.ok(r.setup!.entry > 114.5 && r.setup!.entry < 117)
})

test('obfvg', () => {
  expectSetup(runStrategy('obfvg', ctxOf([...tjrPre, ...tjrTail])), 'long')
})

test('silverbullet: sweep and FVG inside 10:00–11:00 NY', () => {
  const open = mk([101, 100.8, 100.6, 100.5, 100.4, 100.3], 0.1)
  const tail = rows(
    [
      [100.3, 100.4, 99.5, 100.35], // 10:00 — sweeps the previous day's low
      [100.35, 100.9, 100.3, 100.85],
      [100.85, 102, 100.8, 101.9],
      [101.9, 102.5, 101.5, 102.4],
      [102.4, 102.6, 102.1, 102.3],
    ],
    BASE_T + 6 * 300,
  )
  expectSetup(runStrategy('silverbullet', ctxOf([...prev, ...open, ...tail])), 'long')
  // same pattern one day of data only, shifted out of the window → no setup
  const early = runStrategy('silverbullet', ctxOf([...prev, ...open.slice(0, 2), ...tail.map((x, i) => ({ ...x, t: BASE_T + (2 + i) * 300 }))]))
  assert.equal(early.status, 'no-setup')
})

test('po3: accumulation, false break down, distribution up', () => {
  const acc = [101, 101.2, 100.9, 101.1, 100.8, 101.2, 101, 100.9, 101.1, 101.2, 101, 101.1]
  expectSetup(runStrategy('po3', ctxOf([...prev, ...mk([...acc, 100.2, 100.4, 101.3, 101.5], 0.1)])), 'long')
})

test('ote: retracement into 62–79% of an up-leg', () => {
  expectSetup(runStrategy('ote', ctxOf(mk([...ramp(110, 100, 15), ...ramp(100, 120, 15), ...ramp(120, 107, 8), 107.6], 0.3))), 'long')
})

test('orb: close above the opening range', () => {
  const r = runStrategy('orb', ctxOf([...prev, ...mk([101.5, 101.2, 101.8, 102.3, 102.2, 102.35], 0.15)]))
  expectSetup(r, 'long')
  assert.ok(Math.abs(r.setup!.entry - 101.95) < 1e-9)
})

test('gap: gap up that holds above the first 15 minutes', () => {
  const g = mk([103, 103.3, 103.1, 103.7, 103.6], 0.15)
  g[0].o = 102.8
  expectSetup(runStrategy('gap', ctxOf([...prev, ...g])), 'long')
})

test('breakretest: level broken, retested and held', () => {
  const c = mk([...ramp(95, 100, 10), ...ramp(100, 96, 6), ...ramp(96, 100, 6), ...ramp(100, 96.5, 6), ...ramp(96.5, 101.5, 6), 101.8, 101.2, 100.5], 0.2)
  expectSetup(runStrategy('breakretest', ctxOf(c)), 'long')
})

test('ema pullback', () => {
  expectSetup(runStrategy('ema', ctxOf(mk([...ramp(100, 120, 40), 119.3, 118.6, 118.2, 119.4], 0.3))), 'long')
  expectSetup(runStrategy('ema', ctxOf(reflect(mk([...ramp(100, 120, 40), 119.3, 118.6, 118.2, 119.4], 0.3)))), 'short')
})

test('vwap bounce', () => {
  expectSetup(runStrategy('vwap', ctxOf([...prev, ...mk([...ramp(101, 104, 20), 103.6, 103.1, 102.75, 103.3], 0.1)])), 'long')
})

test('macd cross', () => {
  const c = mk([...Array.from({ length: 40 }, (_, i) => 120 - i * 0.5 + Math.sin(i) * 0.8), 101.5, 102.6, 103.8], 0.3)
  expectSetup(runStrategy('macd', ctxOf(c)), 'long')
})

test('rsi divergence', () => {
  expectSetup(runStrategy('rsidiv', ctxOf(mk([...ramp(120, 100, 25), ...ramp(100, 104, 6), ...ramp(104, 99.5, 10), ...ramp(99.5, 102, 4)], 0.2))), 'long')
})

test('bollinger mean reversion', () => {
  const c = mk([...Array.from({ length: 40 }, (_, i) => 100 + Math.sin(i) * 0.5), 97, 96.5, 98.2], 0.2)
  expectSetup(runStrategy('bollinger', ctxOf(c)), 'long')
})

test('supply & demand: first return to a fresh demand zone', () => {
  const c = mk([...ramp(110, 100, 30), 100.1, 99.9, 100.05, 103, 106, 108, ...ramp(108, 111, 6), ...ramp(111, 100.6, 8)], 0.2)
  expectSetup(runStrategy('supplydemand', ctxOf(c)), 'long')
})

test('candle pattern at a prior swing low', () => {
  const c = mk([...ramp(100, 110, 20), ...ramp(110, 104, 6), ...ramp(104, 112, 8), ...ramp(112, 105, 5)], 0.2)
  c.push({ t: c[c.length - 1].t + 300, o: 104.8, h: 106.8, l: 103.9, c: 106.7, v: 3000 })
  const r = runStrategy('candles', ctxOf(c))
  expectSetup(r, 'long')
  assert.ok(r.conditions[0].detail?.includes('Engulfing'))
})

test('double bottom and double top', () => {
  const c = mk([...ramp(120, 100, 20), ...ramp(100, 108, 8), ...ramp(108, 100.1, 8), ...ramp(100.1, 110, 8)], 0.3)
  expectSetup(runStrategy('doubletop', ctxOf(c)), 'long')
  expectSetup(runStrategy('doubletop', ctxOf(reflect(c))), 'short')
})

test('head and shoulders top', () => {
  const c = mk([...ramp(100, 110, 10), ...ramp(110, 105, 5), ...ramp(105, 116, 8), ...ramp(116, 105, 8), ...ramp(105, 110.2, 5), ...ramp(110.2, 103, 6)], 0.3)
  expectSetup(runStrategy('hns', ctxOf(c)), 'short')
})

test('silverbullet expires: the same setup hours later is no longer offered', () => {
  const open = mk([101, 100.8, 100.6, 100.5, 100.4, 100.3], 0.1)
  const tail = rows(
    [
      [100.3, 100.4, 99.5, 100.35],
      [100.35, 100.9, 100.3, 100.85],
      [100.85, 102, 100.8, 101.9],
      [101.9, 102.5, 101.5, 102.4],
      [102.4, 102.6, 102.1, 102.3],
    ],
    BASE_T + 6 * 300,
  )
  // drift sideways above the gap until 13:30 NY
  const late = mk(Array.from({ length: 37 }, (_, i) => 102.3 + (i % 2) * 0.1), 0.1, BASE_T + 11 * 300)
  const r = runStrategy('silverbullet', ctxOf([...prev, ...open, ...tail, ...late]))
  assert.equal(r.status, 'no-setup')
  assert.equal(r.setup, null)
})

test('obfvg: no setup once price has run far away from the block', () => {
  const far = mk(ramp(105.2, 140, 30), 0.3, tjrTail[tjrTail.length - 1].t + 300)
  const r = runStrategy('obfvg', ctxOf([...tjrPre, ...tjrTail, ...far]))
  assert.notEqual(r.status, 'setup')
})
