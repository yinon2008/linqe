import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanDrawings, fibPrices, hitTest, measure, setEnd, shift, snapPrice, timeOfX, xOfTime } from './drawings.ts'
import type { Drawing } from './drawings.ts'

// two sessions of 5-minute candles with an overnight gap between index 2 and 3
const times = [1000, 1300, 1600, 50000, 50300, 50600]
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9

test('xOfTime and timeOfX: exact candles, between candles, across a gap and past both ends', () => {
  times.forEach((t, i) => assert.ok(near(xOfTime(times, t, 300), i)))
  assert.ok(near(xOfTime(times, 1150, 300), 0.5))
  // the overnight gap is one step wide on the chart, whatever its length in seconds
  assert.ok(near(xOfTime(times, (1600 + 50000) / 2, 300), 2.5))
  assert.ok(near(xOfTime(times, 50600 + 600, 300), 7))
  assert.ok(near(xOfTime(times, 1000 - 300, 300), -1))
  for (const x of [-2, 0, 0.25, 2.5, 3, 4.75, 5, 9]) assert.ok(near(xOfTime(times, timeOfX(times, x, 300), 300), x), String(x))
  assert.equal(xOfTime([], 5, 300), 0)
  assert.equal(timeOfX([], 5, 300), 0)
})

// one pixel per second and per price unit, so pixel positions are easy to read
const toX = (t: number) => t
const toY = (p: number) => p

test('hitTest: handles first, then the body of each kind of drawing', () => {
  const trend: Drawing = { id: '1', type: 'trend', a: { t: 0, p: 0 }, b: { t: 100, p: 100 } }
  assert.equal(hitTest(trend, 1, 1, toX, toY, 500), 'a')
  assert.equal(hitTest(trend, 99, 101, toX, toY, 500), 'b')
  assert.equal(hitTest(trend, 50, 52, toX, toY, 500), 'body')
  assert.equal(hitTest(trend, 50, 80, toX, toY, 500), null)
  assert.equal(hitTest(trend, 200, 200, toX, toY, 500), null) // a segment stops at its end
  const ray: Drawing = { ...trend, type: 'ray' }
  assert.equal(hitTest(ray, 200, 201, toX, toY, 500), 'body') // a ray keeps going
  assert.equal(hitTest(ray, -50, -50, toX, toY, 500), null) // but not backwards
  const h: Drawing = { id: '2', type: 'hline', p: 40 }
  assert.equal(hitTest(h, 300, 43, toX, toY, 500), 'body')
  assert.equal(hitTest(h, 300, 60, toX, toY, 500), null)
  const v: Drawing = { id: '3', type: 'vline', t: 70 }
  assert.equal(hitTest(v, 72, 999, toX, toY, 500), 'body')
  const rect: Drawing = { id: '4', type: 'rect', a: { t: 10, p: 10 }, b: { t: 60, p: 40 } }
  assert.equal(hitTest(rect, 30, 20, toX, toY, 500), 'body')
  assert.equal(hitTest(rect, 80, 20, toX, toY, 500), null)
  const fib: Drawing = { id: '5', type: 'fib', a: { t: 10, p: 100 }, b: { t: 60, p: 0 } }
  assert.equal(hitTest(fib, 300, 50, toX, toY, 500), 'body') // the 0.5 level, right of both anchors
  assert.equal(hitTest(fib, 300, 30, toX, toY, 500), null) // between levels
  assert.equal(hitTest(fib, 0, 50, toX, toY, 500), null) // left of the drawing
})

test('shift, setEnd, fibPrices, measure and the magnet', () => {
  const d: Drawing = { id: '1', type: 'trend', a: { t: 10, p: 5 }, b: { t: 20, p: 8 } }
  assert.deepEqual(shift(d, 5, -1), { id: '1', type: 'trend', a: { t: 15, p: 4 }, b: { t: 25, p: 7 } })
  assert.deepEqual(shift({ id: '2', type: 'hline', p: 3 }, 99, 2), { id: '2', type: 'hline', p: 5 })
  assert.deepEqual(shift({ id: '3', type: 'vline', t: 3 }, 4, 99), { id: '3', type: 'vline', t: 7 })
  assert.deepEqual(setEnd(d, 'b', { t: 1, p: 1 }), { ...d, b: { t: 1, p: 1 } })
  const f = fibPrices(100, 200)
  assert.equal(f[0].price, 200)
  assert.equal(f[f.length - 1].price, 100)
  assert.ok(near(f.find((x) => x.level === 0.5)!.price, 150))
  assert.ok(near(f.find((x) => x.level === 0.618)!.price, 138.2))
  const m = measure({ t: 1000, p: 100 }, { t: 50300, p: 110 }, times, 300)
  assert.deepEqual([m.dp, m.bars], [10, 4])
  assert.ok(near(m.pct, 0.1))
  const k = { o: 10, h: 12, l: 9, c: 11 }
  assert.equal(snapPrice(k, 11.9, 0.3), 12)
  assert.equal(snapPrice(k, 10.5, 0.3), 10.5)
  assert.equal(snapPrice(undefined, 7, 1), 7)
})

test('cleanDrawings: drops anything malformed', () => {
  const ok = [
    { id: 'a', type: 'hline', p: 5 },
    { id: 'b', type: 'vline', t: 7 },
    { id: 'c', type: 'fib', a: { t: 1, p: 2 }, b: { t: 3, p: 4 } },
  ]
  const bad = [null, { id: 'x', type: 'hline', p: 'no' }, { id: 1, type: 'hline', p: 5 }, { id: 'y', type: 'trend', a: { t: 1, p: 2 } }, { id: 'z', type: 'circle' }, { id: 'w', type: 'vline', t: Infinity }]
  assert.deepEqual(cleanDrawings([...ok, ...bad]), ok)
  assert.deepEqual(cleanDrawings('nope'), [])
  assert.equal(cleanDrawings(Array.from({ length: 100 }, (_, i) => ({ id: String(i), type: 'hline', p: i }))).length, 60)
})
