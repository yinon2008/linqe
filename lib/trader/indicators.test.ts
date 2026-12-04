import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sma, ema, rsi, atr, macd, bollinger, vwap, lastAtr } from './indicators.ts'
import { nyParts } from './time.ts'
import { fromOHLC, mk } from './testdata.ts'

test('sma', () => {
  assert.deepEqual(sma([1, 2, 3, 4], 2), [null, 1.5, 2.5, 3.5])
})

test('ema of a constant series is that constant', () => {
  const e = ema(new Array(30).fill(7), 9)
  assert.ok(Math.abs((e[8] as number) - 7) < 1e-9)
  assert.ok(Math.abs((e[29] as number) - 7) < 1e-9)
  assert.equal(e[7], null)
})

test('rsi of a strictly rising series is 100', () => {
  const r = rsi(Array.from({ length: 30 }, (_, i) => i + 1))
  assert.equal(r[29], 100)
})

test('atr of constant-range candles without gaps is 1', () => {
  const c = fromOHLC(Array.from({ length: 30 }, () => [10, 10.5, 9.5, 10]))
  assert.ok(Math.abs((atr(c)[29] as number) - 1) < 1e-9)
  assert.ok(Math.abs(lastAtr(c) - 1) < 1e-9)
})

test('nyParts converts to New York time', () => {
  const p = nyParts(1764945000)
  assert.equal(p.date, '2025-12-05')
  assert.equal(p.minutes, 570)
  assert.equal(p.dow, 5)
})

test('all indicators keep input length on tiny input', () => {
  for (const n of [0, 1]) {
    const closes = new Array(n).fill(5)
    const c = mk(closes)
    assert.equal(sma(closes, 5).length, n)
    assert.equal(ema(closes, 5).length, n)
    assert.equal(rsi(closes).length, n)
    assert.equal(atr(c).length, n)
    assert.equal(macd(closes).hist.length, n)
    assert.equal(bollinger(closes).upper.length, n)
    assert.equal(vwap(c).length, n)
  }
  assert.ok(lastAtr([]) > 0)
})

test('vwap of equal-volume flat candles equals typical price', () => {
  const c = fromOHLC(Array.from({ length: 5 }, () => [10, 11, 9, 10]))
  assert.equal(vwap(c)[4], 10)
})
