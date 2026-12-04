import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Candle } from './types.ts'
import { alignment, marketRead, relStrength, sessionChange, vixMood } from './context.ts'
import { keyLevels, overlayAnnotations, relVolume, validOverlays, DEFAULT_OVERLAYS } from './overlays.ts'
import { dailyLossLimit, dayPnl, tradeStats } from './position.ts'
import { nyParts } from './time.ts'

// 2026-11-02 is a Monday in winter time: 09:30 New York = 14:30 UTC
const OPEN = Date.UTC(2026, 10, 2, 14, 30) / 1000
const DAY = 86400
const bar = (t: number, o: number, h: number, l: number, c: number, v = 100): Candle => ({ t, o, h, l, c, v })

/** `days` sessions of 5-minute candles: 6 pre-market bars from 09:00 and `rth` regular bars from 09:30. */
function sessions(days: number, rth: number, volOf: (day: number, i: number) => number = () => 100): Candle[] {
  const out: Candle[] = []
  for (let d = 0; d < days; d++) {
    const base = 100 + d * 10
    for (let i = 0; i < 6; i++) out.push(bar(OPEN + d * DAY - 1800 + i * 300, base - 1, base - 0.5, base - 2, base - 1, 10))
    for (let i = 0; i < rth; i++) out.push(bar(OPEN + d * DAY + i * 300, base + i * 0.1, base + 3, base - 3 + i * 0.01, base + 1 + i * 0.1, volOf(d, i)))
  }
  return out
}

test('keyLevels: yesterday from regular hours only, today open and pre-market', () => {
  const c = sessions(3, 10)
  const k = keyLevels(c)
  assert.ok(k)
  assert.equal(nyParts(c[k.from].t).date, '2026-11-04')
  assert.equal(k.from, 32)
  assert.equal(k.prevHigh, 113) // day 2 regular bars; the pre-market bars (max 109.5) are ignored
  assert.equal(k.prevLow, 107)
  assert.ok(Math.abs(k.prevClose - (110 + 1 + 0.9)) < 1e-9)
  assert.equal(k.open, 120)
  assert.equal(k.preHigh, 119.5)
  assert.equal(k.preLow, 118)
  // before the open: no open price yet, pre-market range only
  const pre = keyLevels(c.slice(0, 35))
  assert.ok(pre)
  assert.equal(pre.open, null)
  assert.equal(pre.preHigh, 119.5)
  assert.equal(keyLevels(sessions(1, 10)), null)
  assert.equal(keyLevels([]), null)
})

test('relVolume: today so far against the same time on earlier days', () => {
  const c = sessions(5, 10, (d) => (d === 4 ? 300 : 100))
  const r = relVolume(c)
  assert.ok(r)
  assert.equal(r.days, 4)
  assert.ok(Math.abs(r.ratio - 3) < 1e-9)
  // half-way through today the earlier days are cut at the same minute
  const half = relVolume(c.slice(0, c.length - 5))
  assert.ok(half && Math.abs(half.ratio - 3) < 1e-9)
  assert.equal(relVolume(sessions(3, 10)), null) // fewer than 3 earlier days
  assert.equal(relVolume(sessions(5, 10).map((k) => ({ ...k, v: null }))), null)
})

test('overlayAnnotations: only what is switched on, and nothing time-based on daily candles', () => {
  const c = sessions(3, 30)
  const off = { volume: false, ema9: false, ema21: false, ema200: false, vwap: false, bb: false, levels: false }
  assert.deepEqual(overlayAnnotations(c, '5m', true, true, off), [])
  const all = overlayAnnotations(c, '5m', true, true, { ...off, ema9: true, vwap: true, bb: true, levels: true })
  assert.equal(all.filter((a) => a.type === 'series').length, 4)
  assert.equal(all.filter((a) => a.type === 'hline').length, 6)
  for (const a of all) if (a.type === 'series') assert.equal(a.values.length, c.length)
  const daily = overlayAnnotations(c, '1d', true, true, { ...off, vwap: true, levels: true, ema21: true })
  assert.deepEqual(daily.map((a) => a.type), ['series'])
  assert.equal(overlayAnnotations(c, '5m', false, false, { ...off, vwap: true, levels: true }).length, 0)
  assert.ok(validOverlays(DEFAULT_OVERLAYS))
  assert.ok(!validOverlays({ ...DEFAULT_OVERLAYS, vwap: 'yes' }))
  assert.ok(!validOverlays(null))
})

test('sessionChange: reference is the previous session close, also after the close', () => {
  const daily = [bar(OPEN, 100, 101, 99, 100), bar(OPEN + DAY, 100, 103, 99, 102)]
  // next morning: live trade on a new date, measured against the newest closed day
  assert.ok(Math.abs((sessionChange(daily, { price: 104.04, t: OPEN + 2 * DAY + 600 }) as number) - 0.02) < 1e-9)
  // same evening: the newest daily candle is today, so the reference is the day before
  assert.ok(Math.abs((sessionChange(daily, { price: 102, t: OPEN + DAY + 23400 }) as number) - 0.02) < 1e-9)
  assert.ok(Math.abs((sessionChange(daily, null) as number) - 0.02) < 1e-9)
  assert.equal(sessionChange(daily.slice(0, 1), null), null)
})

test('alignment, market read, VIX mood and relative strength', () => {
  const f = (...t: ('up' | 'down' | 'flat')[]) => t.map((trend) => ({ tf: '5m' as const, trend }))
  assert.equal(alignment(f('up', 'up', 'up', 'up')).tone, 'up')
  assert.equal(alignment(f('up', 'up', 'flat', 'up')).tone, 'up')
  assert.equal(alignment(f('up', 'up', 'down', 'up')).tone, 'flat')
  assert.equal(alignment(f('down', 'down', 'down', 'flat')).tone, 'down')
  assert.equal(alignment([]).label, 'אין נתונים')
  assert.equal(marketRead({ trend: 'up', change: 0.004 }, { trend: 'flat', change: 0.006 }).tone, 'up')
  assert.equal(marketRead({ trend: 'up', change: 0.004 }, { trend: 'down', change: -0.006 }).tone, 'flat')
  assert.equal(marketRead({ trend: 'down', change: -0.01 }, { trend: 'down', change: -0.02 }).tone, 'down')
  assert.equal(marketRead({ trend: 'down', change: 0.004 }, null).tone, 'flat')
  assert.equal(marketRead(null, null).label, 'אין נתוני שוק')
  assert.deepEqual([12, 17, 25, 40].map((v) => vixMood(v).tone), ['calm', 'normal', 'tense', 'fear'])
  assert.ok(Math.abs((relStrength(0.03, 0.01) as number) - 0.02) < 1e-12)
  assert.equal(relStrength(null, 0.01), null)
})

test('tradeStats, dayPnl and the daily loss limit', () => {
  assert.equal(tradeStats([]), null)
  const closed = [
    { pnl: 30, t: OPEN + 100 },
    { pnl: -10, t: OPEN + 200 },
    { pnl: -20, t: OPEN + DAY + 100 },
    { pnl: 0, t: OPEN + DAY + 200 },
  ]
  const s = tradeStats(closed)
  assert.ok(s)
  assert.deepEqual([s.n, s.wins, s.losses, s.winRate, s.avgWin, s.avgLoss, s.expectancy, s.profitFactor, s.total], [4, 1, 2, 0.25, 30, -15, 0, 1, 0])
  assert.equal(tradeStats([{ pnl: 5, t: 1 }])?.profitFactor, null)
  const dateOf = (t: number) => nyParts(t).date
  assert.equal(dayPnl(closed, '2026-11-02', dateOf), 20)
  assert.equal(dayPnl(closed, '2026-11-03', dateOf), -20)
  assert.equal(dayPnl(closed, '2026-11-09', dateOf), 0)
  assert.equal(dailyLossLimit(1000, 1), 30)
  assert.equal(dailyLossLimit(0, 1), 0)
})
