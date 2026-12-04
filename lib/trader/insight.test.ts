import { test } from 'node:test'
import assert from 'node:assert/strict'
import { marketPulse, overall, readiness } from './insight.ts'
import type { Analysis, Condition, Dir, Grade } from './types.ts'
import { ctxOf, mk, ramp } from './testdata.ts'

const cond = (met: boolean, required: boolean): Condition => ({ label: required ? 'חובה' : 'חיזוק', met, required })

function an(id: string, conditions: Condition[], setup?: { dir: Dir; grade: Grade }): Analysis {
  return {
    strategyId: id,
    status: setup ? 'setup' : 'no-setup',
    bias: setup ? setup.dir : 'neutral',
    summary: '',
    conditions,
    setup: setup ? { dir: setup.dir, entry: 100, stop: setup.dir === 'long' ? 99 : 101, targets: [setup.dir === 'long' ? 102 : 98], grade: setup.grade } : null,
    annotations: [],
    risks: [],
  }
}

test('pulse: a steady climb reads as rising, a steady fall as falling, too little data as unknown', () => {
  const up = marketPulse(ctxOf(mk(ramp(100, 130, 80), 0.2)))
  assert.ok(up.score >= 60, `score ${up.score}`)
  assert.equal(up.label, 'עולה חזק')
  const down = marketPulse(ctxOf(mk(ramp(130, 100, 80), 0.2)))
  assert.ok(down.score <= -60, `score ${down.score}`)
  const few = marketPulse(ctxOf(mk([1, 2, 3])))
  assert.equal(few.score, 0)
  assert.deepEqual(few.factors, [])
})

test('pulse: screenshots (no time, no volume) skip the VWAP factor', () => {
  const p = marketPulse(ctxOf(mk(ramp(100, 130, 80), 0.2), { hasTime: false, hasVolume: false }))
  assert.ok(!p.factors.some((f) => f.label.includes('VWAP')))
})

test('readiness: never reaches 70 without a setup, and a full setup scores 100', () => {
  assert.equal(readiness(an('a', [cond(true, true), cond(true, true), cond(true, false)])), 69)
  assert.equal(readiness(an('a', [cond(true, true), cond(false, true)])), 35)
  assert.equal(readiness(an('a', [cond(true, true), cond(true, false), cond(true, false)], { dir: 'long', grade: 'A' })), 100)
  assert.equal(readiness(an('a', [cond(true, true), cond(false, false)], { dir: 'long', grade: 'C' })), 70)
  assert.equal(readiness({ ...an('a', []), status: 'disabled' }), 0)
})

test('overall: picks the best-graded setup of the majority side', () => {
  const v = overall([
    an('x', [cond(true, true)], { dir: 'long', grade: 'C' }),
    an('y', [cond(true, true)], { dir: 'long', grade: 'A' }),
    an('z', [cond(false, true)]),
  ])
  assert.equal(v.kind, 'long')
  assert.equal(v.longCount, 2)
  assert.equal(v.best?.strategyId, 'y')
})

test('overall: opposite setups are reported as mixed', () => {
  const v = overall([an('x', [cond(true, true)], { dir: 'long', grade: 'B' }), an('y', [cond(true, true)], { dir: 'short', grade: 'B' })])
  assert.equal(v.kind, 'mixed')
})

test('overall: with no setup it names the closest strategy and its missing step', () => {
  const far = an('far', [cond(false, true), cond(false, true)])
  const near = an('near', [cond(true, true), { label: 'אישור נר', met: false, required: true }])
  const v = overall([far, near, { ...an('off', []), status: 'disabled' }])
  assert.equal(v.kind, 'wait')
  assert.equal(v.best, null)
  assert.equal(v.closest?.strategyId, 'near')
  assert.equal(v.missing, 'אישור נר')
  assert.equal(overall([]).closest, null)
})
