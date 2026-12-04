import { test } from 'node:test'
import assert from 'node:assert/strict'
import { positionSize, rr, gradeOf, commonRisks } from './risk.ts'
import type { Instrument } from './types.ts'
import { mk, ramp, ctxOf } from './testdata.ts'

const stock: Instrument = { symbol: 'X', name: 'X', kind: 'stock', yahoo: 'X' }
const nq: Instrument = { symbol: 'NQ', name: 'Nasdaq futures', kind: 'future', yahoo: 'NQ=F', pointValue: 20, micro: { symbol: 'MNQ', pointValue: 2 } }
const idx: Instrument = { symbol: '^NDX', name: 'Nasdaq 100', kind: 'index', yahoo: '^NDX' }

test('stock sizing', () => {
  const s = positionSize(stock, 100, 99, 10000, 1)
  assert.equal(s.units, 100)
  assert.equal(s.riskUsd, 100)
})

test('stock sizing is capped by 4x buying power', () => {
  const s = positionSize(stock, 600, 599, 10000, 1)
  assert.equal(s.units, 66)
  assert.ok(s.note)
})

test('futures sizing with micros', () => {
  const s = positionSize(nq, 20000, 19990, 50000, 1)
  assert.equal(s.units, 2)
  assert.equal(s.microUnits, 25)
})

test('degenerate inputs', () => {
  assert.equal(positionSize(stock, 100, 100, 10000, 1).units, 0)
  assert.ok(positionSize(stock, 100, 100, 10000, 1).note)
  assert.equal(positionSize(idx, 100, 99, 10000, 1).units, 0)
  assert.equal(rr(100, 100, 105), 0)
})

test('rr and grade', () => {
  assert.equal(rr(100, 99, 103), 3)
  assert.equal(gradeOf([{ label: 'a', met: true, required: true }]), 'B')
  const opt = (met: boolean) => ({ label: 'x', met, required: false })
  assert.equal(gradeOf([opt(true), opt(true), opt(false)]), 'A')
  assert.equal(gradeOf([opt(true), opt(false), opt(false)]), 'B')
  assert.equal(gradeOf([opt(false), opt(false), opt(false)]), 'C')
})

test('low R:R produces a warning; no htf and no time does not throw', () => {
  const c = mk(ramp(100, 110, 40))
  const risks = commonRisks(ctxOf(c, { hasTime: false, hasVolume: false }), { dir: 'long', entry: 110, stop: 109, targets: [111] })
  assert.ok(risks.some((r) => r.includes('1.5')))
  assert.deepEqual(commonRisks(ctxOf([]), { dir: 'long', entry: 1, stop: 0, targets: [] }), [])
})

test('against higher-timeframe trend warns', () => {
  const c = mk(ramp(100, 110, 40))
  const htf = mk([...ramp(130, 120, 10), ...ramp(120, 124, 5), ...ramp(124, 110, 10), ...ramp(110, 113, 5), ...ramp(113, 100, 10)], 0.2)
  const risks = commonRisks(ctxOf(c, { htf, hasTime: false }), { dir: 'long', entry: 110, stop: 108, targets: [116] })
  assert.ok(risks.some((r) => r.includes('נגד המגמה')))
})
