import { test } from 'node:test'
import assert from 'node:assert/strict'
import { swings, structureEvents, trendOf, fvgs, orderBlocks, liquidityLevels, sweeps } from './structure.ts'
import { mk, fromOHLC, ramp, ctxOf, BASE_T } from './testdata.ts'

test('V-shape yields one swing low at the bottom', () => {
  const c = mk([...ramp(110, 100, 10), ...ramp(100, 110, 10)], 0.2)
  const lows = swings(c).filter((s) => s.kind === 'low')
  assert.equal(lows.length, 1)
  assert.equal(lows[0].i, 9)
})

test('rising staircase gives bullish BOS and long trend; a breakdown gives bearish CHoCH', () => {
  const up = [
    ...ramp(100, 110, 8), ...ramp(110, 105, 5),
    ...ramp(105, 118, 8), ...ramp(118, 112, 5),
    ...ramp(112, 126, 8), ...ramp(126, 121, 5),
    ...ramp(121, 130, 6),
  ]
  const c = mk(up, 0.2)
  const ev = structureEvents(c, swings(c))
  assert.ok(ev.length >= 2)
  assert.ok(ev.every((e) => e.dir === 'long' && e.kind === 'BOS'))
  assert.equal(trendOf(c), 'long')

  const c2 = mk([...up, ...ramp(130, 108, 10)], 0.2)
  const ev2 = structureEvents(c2, swings(c2))
  const last = ev2[ev2.length - 1]
  assert.equal(last.dir, 'short')
  assert.equal(last.kind, 'CHoCH')
  assert.equal(trendOf(c2), 'short')
  const obs = orderBlocks(c2, ev2)
  assert.ok(obs.some((o) => o.dir === 'short'))
})

test('3-candle up-gap is an unfilled bullish FVG, filled when price returns', () => {
  const rows = [
    [100, 101, 99, 100.5],
    [100.5, 104, 100.4, 103.8],
    [103.8, 105, 102.5, 104.5],
    [104.5, 105.5, 104, 105],
  ]
  const g = fvgs(fromOHLC(rows))
  assert.equal(g.length, 1)
  assert.deepEqual({ dir: g[0].dir, top: g[0].top, bottom: g[0].bottom, filled: g[0].filled }, { dir: 'long', top: 102.5, bottom: 101, filled: false })
  const g2 = fvgs(fromOHLC([...rows, [105, 105.2, 100.8, 101.5]]))
  assert.equal(g2[0].filled, true)
})

test('wick below equal lows that closes back above is a low-side sweep', () => {
  // two equal swing lows at 100, then a wick to 99 closing at 101
  const closes = [...ramp(106, 100.5, 6), ...ramp(100.5, 105, 6), ...ramp(105, 100.5, 6), ...ramp(100.5, 104, 6)]
  const c = mk(closes, 0.5)
  const n = c.length
  c.push({ t: c[n - 1].t + 300, o: 104, h: 104.2, l: 99, c: 101, v: 1000 })
  c.push({ t: c[n - 1].t + 600, o: 101, h: 103, l: 100.8, c: 102.8, v: 1000 })
  const lv = liquidityLevels(ctxOf(c, { hasTime: false }))
  assert.ok(lv.some((l) => l.kind === 'low' && Math.abs(l.price - 100) < 0.01))
  const sw = sweeps(c, lv)
  assert.ok(sw.some((s) => s.side === 'low' && s.i === n && s.extreme === 99))
})

test('too few candles gives empty results', () => {
  const c = mk([1, 2, 3, 4])
  assert.deepEqual(swings(c), [])
  assert.deepEqual(structureEvents(c, []), [])
  assert.deepEqual(liquidityLevels(ctxOf(c)), [])
  assert.equal(trendOf(c), 'neutral')
})

test('futures: the previous day on a Monday is Friday, not Sunday evening', () => {
  const day = 86400
  const fri = mk(ramp(7000, 7040, 30), 3, BASE_T, 900) // Friday 9:30–17:00, low about 6997
  const sun = mk(ramp(7050, 7053, 12), 0.5, BASE_T + 2 * day + 8.5 * 3600, 900) // Sunday 18:00 NY
  const mon = mk(ramp(7053, 7060, 20), 1, BASE_T + 3 * day - 5 * 3600, 900) // Monday 04:30 NY onward
  const lv = liquidityLevels(ctxOf([...fri, ...sun, ...mon], { kind: 'future', tf: '15m' }))
  const prevLow = lv.find((l) => l.label === 'נמוך יום קודם')
  assert.ok(prevLow, 'previous-day low exists')
  assert.ok(prevLow.price < 7005, `previous-day low ${prevLow.price} should come from Friday`)
  assert.ok(lv.some((l) => l.label === 'נמוך אסיה' && l.price > 7045))
})
