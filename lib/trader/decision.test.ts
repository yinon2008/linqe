import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decide } from './decision.ts'
import { follow } from './backtest.ts'
import { formingCandle } from './yahoo.ts'
import { fromOHLC, BASE_T } from './testdata.ts'
import type { Analysis } from './types.ts'
import type { Stats } from './backtest.ts'

const setup = (dir: 'long' | 'short'): Analysis => ({
  strategyId: 'ema', status: 'setup', bias: dir, summary: '', conditions: [], annotations: [], risks: [],
  setup: dir === 'long' ? { dir, entry: 100, stop: 99, targets: [102, 103], grade: 'A' } : { dir, entry: 100, stop: 101, targets: [98, 97], grade: 'A' },
})
const good: Stats = { n: 20, targets: 8, stops: 8, timeouts: 4, winRate: 0.55, targetRate: 0.4, avgRet: 0.002, bestRet: 0.02, worstRet: -0.01, medBars: 5 }
const base = { shown: setup('long'), kind: 'stock' as const, live: 100.2, stats: good, marketOpen: true, shortCount: 0 }

test('decide: buy only when every check passes', () => {
  assert.equal(decide(base).buy, true)
  assert.ok(decide(base).checks.every((c) => c.ok))
  assert.equal(decide({ ...base, shown: null }).buy, false)
  assert.equal(decide({ ...base, shown: setup('short') }).buy, false)
  assert.equal(decide({ ...base, shown: { ...setup('long'), status: 'no-setup', setup: null } }).buy, false)
  assert.equal(decide({ ...base, stats: null }).buy, false)
  assert.equal(decide({ ...base, stats: { ...good, n: 7 } }).buy, false)
  assert.equal(decide({ ...base, stats: { ...good, avgRet: 0.0004 } }).buy, false)
  assert.equal(decide({ ...base, stats: { ...good, avgRet: -0.001 } }).buy, false)
  assert.equal(decide({ ...base, live: null }).buy, false)
  assert.equal(decide({ ...base, live: 99 }).buy, false)
  assert.equal(decide({ ...base, live: 102 }).buy, false)
  assert.equal(decide({ ...base, live: 100.6 }).buy, false)
  assert.equal(decide({ ...base, marketOpen: false }).buy, false)
  assert.equal(decide({ ...base, shortCount: 1 }).buy, false)
  assert.equal(decide({ ...base, kind: 'index' }).buy, false)
  const poorRr = setup('long')
  poorRr.setup!.targets = [101.2]
  assert.equal(decide({ ...base, shown: poorRr }).buy, false)
})

test('follow: waiting, open, target, stop and missed', () => {
  const sig = { dir: 'long' as const, entry: 100, stop: 99, target: 102, t: BASE_T }
  const at = (rows: number[][]) => fromOHLC([[100, 100, 100, 100], ...rows])
  assert.equal(follow(sig, at([])).state, 'waiting')
  assert.equal(follow(sig, at([[100, 100.5, 99.8, 100.3]])).state, 'open')
  const win = follow(sig, at([[100, 100.5, 99.8, 100.3], [100.3, 102.5, 100.2, 102.2]]))
  assert.equal(win.state, 'target')
  assert.ok(Math.abs((win.ret ?? 0) - 0.02) < 1e-12)
  const loss = follow(sig, at([[100, 100.5, 99.8, 100.3], [100.3, 100.4, 98.5, 98.7]]))
  assert.equal(loss.state, 'stop')
  assert.ok((loss.ret ?? 0) < 0)
  // one candle through both levels counts as a stop
  assert.equal(follow(sig, at([[100, 100.5, 99.8, 100.3], [100.3, 102.5, 98.9, 101]])).state, 'stop')
  // price ran away without touching the entry
  assert.equal(follow(sig, at([[100.5, 102.5, 100.4, 102.2]])).state, 'missed')
  assert.equal(follow(sig, at([[100.5, 101, 100.4, 100.9], [100.9, 101.2, 100.6, 101], [101, 101.5, 100.8, 101.3]])).state, 'missed')
  const short = follow({ dir: 'short', entry: 100, stop: 101, target: 98, t: BASE_T }, at([[100, 100.2, 99.5, 99.7], [99.7, 99.8, 97.5, 97.9]]))
  assert.equal(short.state, 'target')
  assert.ok(Math.abs((short.ret ?? 0) - 0.02) < 1e-12)
})

test('formingCandle: merges dropped rows with the live trade, ignores leftovers after the close', () => {
  const all = fromOHLC([[10, 11, 9, 10.5], [10.5, 11, 10, 10.8], [10.8, 11.2, 10.7, 11], [11, 11, 11, 11]])
  all[3].t = all[2].t + 120
  const now = all[2].t + 130
  const f = formingCandle(all, 2, '5m', now, { price: 11.4, t: now - 2 })
  assert.deepEqual(f && { t: f.t, o: f.o, h: f.h, l: f.l, c: f.c }, { t: all[2].t, o: 10.8, h: 11.4, l: 10.7, c: 11.4 })
  assert.equal(formingCandle(all, 4, '5m', now, null), null)
  // the leftover row is older than one interval: the market is closed
  assert.equal(formingCandle(all, 3, '5m', all[3].t + 4000, null), null)
})

test('tickCandle: moves the forming candle and rolls into the next one', async () => {
  const { tickCandle, parseYahooLast } = await import('./yahoo.ts')
  const f = { t: 1000, o: 10, h: 10.5, l: 9.8, c: 10.2, v: 5 }
  assert.deepEqual(tickCandle(f, 700, '5m', { price: 10.9, t: 1100 }), { ...f, h: 10.9, c: 10.9 })
  assert.deepEqual(tickCandle(f, 700, '5m', { price: 9.5, t: 1299 }), { ...f, l: 9.5, c: 9.5 })
  assert.equal(tickCandle(f, 700, '5m', { price: 10.2, t: 1100 }), f)
  // the candle closed: a new one starts at the next boundary
  assert.deepEqual(tickCandle(f, 700, '5m', { price: 11, t: 1301 }), { t: 1300, o: 11, h: 11, l: 11, c: 11, v: 0 })
  // no forming candle yet: start the one after the last closed candle
  assert.deepEqual(tickCandle(null, 700, '5m', { price: 11, t: 1010 }), { t: 1000, o: 11, h: 11, l: 11, c: 11, v: 0 })
  // an old trade or a gap changes nothing
  assert.equal(tickCandle(null, 700, '5m', { price: 11, t: 650 }), null)
  assert.equal(tickCandle(null, 700, '5m', { price: 11, t: 5000 }), null)
  assert.equal(tickCandle(f, 700, '5m', { price: 11, t: 900 }), f)
  const json = { chart: { result: [{ meta: { regularMarketPrice: 5, regularMarketTime: 100 }, timestamp: [60, 130], indicators: { quote: [{ open: [4, 6], high: [4, 6], low: [4, 6], close: [4, 6], volume: [1, 0] }] } }] } }
  assert.deepEqual(parseYahooLast(json), { price: 6, t: 130 })
  json.chart.result[0].meta.regularMarketTime = 200
  assert.deepEqual(parseYahooLast(json), { price: 5, t: 200 })
})
