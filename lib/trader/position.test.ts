import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validPosition, viewPosition } from './position.ts'
import type { Position } from './position.ts'

const long: Position = { dir: 'long', entry: 100, amount: 200, stop: 98, target: 104, t: 0 }
const short: Position = { dir: 'short', entry: 113, amount: 226, stop: 115, target: 109, t: 0 }

test('viewPosition: profit and loss for longs and shorts', () => {
  const a = viewPosition(long, 101, null)
  assert.equal(a.units, 2)
  assert.ok(Math.abs(a.pnl - 2) < 1e-9 && Math.abs(a.ret - 0.01) < 1e-12)
  assert.equal(a.atStop, -4)
  assert.equal(a.atTarget, 8)
  const b = viewPosition(short, 111, null)
  assert.equal(b.units, 2)
  assert.ok(Math.abs(b.pnl - 4) < 1e-9)
  assert.equal(b.atStop, -4)
  assert.equal(b.atTarget, 8)
  assert.ok(viewPosition(short, 114, null).pnl < 0)
})

test('viewPosition: states in order of urgency', () => {
  assert.equal(viewPosition(long, 97.9, 'long').state, 'stop-hit')
  assert.equal(viewPosition(long, 98, null).state, 'stop-hit')
  assert.equal(viewPosition(long, 104.2, 'short').state, 'target-hit')
  assert.equal(viewPosition(long, 101, 'short').state, 'against')
  assert.equal(viewPosition(long, 101, 'long').state, 'hold')
  assert.equal(viewPosition(long, 101, null).state, 'hold')
  assert.equal(viewPosition({ ...long, stop: null }, 101, null).state, 'no-stop')
  assert.equal(viewPosition(short, 115.5, null).state, 'stop-hit')
  assert.equal(viewPosition(short, 108.9, null).state, 'target-hit')
  assert.equal(viewPosition(short, 112, 'long').state, 'against')
  assert.equal(viewPosition(short, 112, 'short').state, 'hold')
})

test('validPosition: levels must be on the right side', () => {
  assert.equal(validPosition(long), null)
  assert.equal(validPosition(short), null)
  assert.ok(validPosition({ ...long, entry: 0 }))
  assert.ok(validPosition({ ...long, amount: -5 }))
  assert.ok(validPosition({ ...long, stop: 101 }))
  assert.ok(validPosition({ ...long, target: 99 }))
  assert.ok(validPosition({ ...short, stop: 112 }))
  assert.ok(validPosition({ ...short, target: 114 }))
  assert.equal(validPosition({ ...long, stop: null, target: null }), null)
})
