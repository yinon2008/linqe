import { test } from 'node:test'
import assert from 'node:assert/strict'
import { backtest, summarize } from './backtest.ts'
import { planSymbol, HORIZONS, MIN_SAMPLE, FRICTION, rankPick } from './budget.ts'
import type { Pick } from './budget.ts'
import { runStrategy, STRATEGIES } from './strategies/index.ts'
import { ctxOf, randomWalk } from './testdata.ts'
import type { Instrument } from './types.ts'

const STOCK: Instrument = { symbol: 'TEST', name: 'Test', kind: 'stock', yahoo: 'TEST' }

test('backtest: trades are consistent with their own levels', () => {
  for (const seed of [1, 7, 42]) {
    const candles = randomWalk(seed, 500)
    for (const s of STRATEGIES) {
      for (const t of backtest(s.id, ctxOf(candles), { maxBars: 20 })) {
        const sign = t.dir === 'long' ? 1 : -1
        assert.ok(sign * (t.target - t.entry) > 0, `${s.id}: target on the profit side`)
        assert.ok(sign * (t.entry - t.stop) > 0, `${s.id}: stop on the loss side`)
        assert.ok(t.bars >= 0 && t.bars <= 20, `${s.id}: bars within the limit`)
        if (t.outcome === 'target') assert.ok(t.ret > 0 && t.exit === t.target)
        if (t.outcome === 'stop') assert.ok(t.ret < 0, `${s.id}: a stop is a loss`)
        // a stop can only be worse than planned (gap), never better
        if (t.outcome === 'stop') assert.ok(sign * (t.exit - t.stop) <= 1e-9)
      }
    }
  }
})

test('backtest: no look-ahead — the future does not change past signals', () => {
  const candles = randomWalk(11, 420)
  const cut = 300
  for (const id of ['ema', 'candles', 'bollinger', 'ote']) {
    const full = backtest(id, ctxOf(candles), { maxBars: 10 })
    const part = backtest(id, ctxOf(candles.slice(0, cut)), { maxBars: 10 })
    // every trade that was fully resolved inside the shorter series must appear unchanged in the longer one
    const settled = part.filter((t) => t.i + 3 + 10 < cut - 1)
    for (const t of settled) {
      const same = full.find((x) => x.i === t.i)
      assert.ok(same, `${id}: trade at ${t.i} exists in the longer run`)
      assert.deepEqual(same, t)
    }
  }
})

test('backtest: the signal candle matches what the live analysis shows at that moment', () => {
  const candles = randomWalk(5, 400)
  const trades = backtest('ema', ctxOf(candles), { maxBars: 12, window: 250 })
  assert.ok(trades.length > 0)
  for (const t of trades.slice(0, 5)) {
    const a = runStrategy('ema', ctxOf(candles.slice(Math.max(0, t.i + 1 - 250), t.i + 1)))
    assert.equal(a.status, 'setup')
    assert.equal(a.setup?.entry, t.entry)
    assert.equal(a.setup?.stop, t.stop)
  }
})

test('backtest: positions never overlap and direction filter holds', () => {
  const candles = randomWalk(3, 500)
  const trades = backtest('candles', ctxOf(candles), { maxBars: 15, dir: 'long' })
  for (let k = 1; k < trades.length; k++) assert.ok(trades[k].i > trades[k - 1].i)
  assert.ok(trades.every((t) => t.dir === 'long'))
})

test('summarize: counts and averages', () => {
  assert.equal(summarize([]).n, 0)
  const base = { i: 0, dir: 'long' as const, entry: 100, stop: 99, target: 102, exit: 0, bars: 0 }
  const s = summarize([
    { ...base, exit: 102, bars: 4, outcome: 'target', ret: 0.02 },
    { ...base, exit: 99, bars: 2, outcome: 'stop', ret: -0.01 },
    { ...base, exit: 99, bars: 6, outcome: 'stop', ret: -0.01 },
    { ...base, exit: 100.5, bars: 10, outcome: 'time', ret: 0.005 },
  ])
  assert.equal(s.n, 4)
  assert.equal(s.targets, 1)
  assert.equal(s.stops, 2)
  assert.equal(s.timeouts, 1)
  assert.equal(s.winRate, 0.5)
  assert.ok(Math.abs(s.avgRet - 0.00125) < 1e-12)
  assert.equal(s.worstRet, -0.01)
  assert.equal(s.bestRet, 0.02)
})

test('planSymbol: money maths, whole shares and non-tradable instruments', () => {
  const h = HORIZONS[1]
  // find a series whose last candle has a long setup
  let found = false
  for (let seed = 1; seed < 400 && !found; seed++) {
    const ctx = ctxOf(randomWalk(seed, 300))
    const r = planSymbol(STOCK, ctx, 100, h, true)
    if (!r.pick) continue
    found = true
    const p = r.pick
    assert.ok(p.cost <= 100 + 1e-9 && p.cost > 99, 'fractional shares use the whole budget')
    assert.ok(Math.abs(p.profitIfTarget - p.shares * (p.target - p.entry)) < 1e-9)
    assert.ok(Math.abs(p.lossIfStop - p.shares * (p.entry - p.stop)) < 1e-9)
    assert.ok(p.lossIfStop > 0 && p.profitIfTarget > 0)
    assert.ok(Math.abs(p.expected - p.cost * p.stats.avgRet) < 1e-9)
    assert.equal(p.tier, p.stats.n < MIN_SAMPLE ? 'thin' : p.stats.avgRet > FRICTION ? 'proven' : 'weak')
    // price is ~100, so 50 dollars buys no whole share
    assert.equal(planSymbol(STOCK, ctx, 50, h, false).reason, 'too-expensive')
    const whole = planSymbol(STOCK, ctx, 1000, h, false).pick
    assert.ok(whole && Number.isInteger(whole.shares))
    assert.equal(planSymbol({ ...STOCK, kind: 'future' }, ctx, 100, h, true).reason, 'not-tradable')
  }
  assert.ok(found, 'at least one random series ends on a long setup')
})

test('rankPick: proven history beats thin, thin beats weak', () => {
  const mk = (tier: Pick['tier'], avgRet: number) => ({ tier, agree: 1, stats: { avgRet } }) as Pick
  assert.ok(rankPick(mk('proven', 0.001)) > rankPick(mk('thin', 0.05)))
  assert.ok(rankPick(mk('thin', 0)) > rankPick(mk('weak', -0.001)))
  assert.ok(rankPick(mk('proven', 0.01)) > rankPick(mk('proven', 0.002)))
})

test('backtest: the allow filter drops signals on rejected candles', () => {
  const candles = randomWalk(9, 400)
  const all = backtest('candles', ctxOf(candles), { maxBars: 5 })
  const even = backtest('candles', ctxOf(candles), { maxBars: 5, allow: (x) => ((x.t / 300) | 0) % 2 === 0 })
  assert.ok(all.length > 0 && even.length > 0)
  assert.ok(even.every((t) => ((candles[t.i].t / 300) | 0) % 2 === 0))
  assert.equal(backtest('candles', ctxOf(candles), { maxBars: 5, allow: () => false }).length, 0)
})

test('ctxAt: rebuilds the moment of each replayed signal', async () => {
  const { ctxAt } = await import('./backtest.ts')
  const candles = randomWalk(21, 400)
  const ctx = ctxOf(candles)
  for (const id of ['turtle', 'donchian', 'squeeze', 'ema']) {
    for (const t of backtest(id, ctx, { maxBars: 12 }).slice(0, 4)) {
      const a = runStrategy(id, ctxAt(ctx, t.i))
      assert.equal(a.status, 'setup', id)
      assert.equal(a.setup?.entry, t.entry)
      assert.equal(a.setup?.targets[0], t.target)
    }
  }
})
