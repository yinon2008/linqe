import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseYahooChart, yahooParams, htfOf, clampExtendedWicks, closedOnly } from './yahoo.ts'
import { findInstrument, searchInstruments, resolveInstrument, parseYahooSearch, INSTRUMENTS } from './symbols.ts'

test('parseYahooChart drops rows with nulls and keeps order', () => {
  const json = {
    chart: {
      error: null,
      result: [
        {
          timestamp: [10, 20, 30],
          indicators: { quote: [{ open: [1, null, 3], high: [2, 5, 4], low: [0.5, 1, 2.5], close: [1.5, 2, 3.5], volume: [100, 200, null] }] },
        },
      ],
    },
  }
  const c = parseYahooChart(json)
  assert.deepEqual(c.map((x) => x.t), [10, 30])
  assert.deepEqual(c[0], { t: 10, o: 1, h: 2, l: 0.5, c: 1.5, v: 100 })
  assert.equal(c[1].v, 0)
})

test('parseYahooChart surfaces errors and tolerates empty results', () => {
  assert.throws(() => parseYahooChart({ chart: { error: { description: 'No data found' }, result: null } }), /No data found/)
  assert.throws(() => parseYahooChart({}))
  assert.deepEqual(parseYahooChart({ chart: { error: null, result: [{}] } }), [])
})

test('clampExtendedWicks caps bad prints outside the regular session only', () => {
  const base = Array.from({ length: 20 }, (_, i) => ({ t: i, o: 100, h: 100.5, l: 99.5, c: 100.2, v: 1 }))
  base[5] = { t: 5, o: 100, h: 112, l: 80, c: 100.2, v: 1 } // pre-market bad print
  base[15] = { t: 15, o: 100, h: 112, l: 99.5, c: 100.2, v: 1 } // regular session: left alone
  const out = clampExtendedWicks(base, (t) => t >= 10)
  assert.equal(out[5].h, 100.2 + 3)
  assert.equal(out[5].l, 100 - 3)
  assert.equal(out[15].h, 112)
  assert.equal(out[4], base[4])
})

test('closedOnly drops the forming bar and the trailing live row', () => {
  const bar = (t: number) => ({ t, o: 1, h: 2, l: 0.5, c: 1.5, v: 10 })
  const c = [bar(1000), bar(1300), bar(1600), { t: 1675, o: 1.5, h: 1.5, l: 1.5, c: 1.5, v: 0 }]
  // now = 1680: bar 1600 is still forming, 1675 is the live row
  assert.deepEqual(closedOnly(c, '5m', 1680).map((x) => x.t), [1000, 1300])
  // long after the close: the live row still trails a finished bar
  assert.deepEqual(closedOnly(c, '5m', 99999).map((x) => x.t), [1000, 1300, 1600])
  // nothing to drop returns the same array
  const done = [bar(1000), bar(1300)]
  assert.equal(closedOnly(done, '5m', 99999), done)
  assert.deepEqual(closedOnly([], '5m', 1), [])
  // daily: today's bar is dropped until 6.5 hours after the open
  assert.equal(closedOnly([bar(0), bar(86400)], '1d', 86400 + 3600).length, 1)
  assert.equal(closedOnly([bar(0), bar(86400)], '1d', 86400 + 23400).length, 2)
})

test('timeframe mapping', () => {
  assert.deepEqual(yahooParams('5m'), { interval: '5m', range: '1mo' })
  assert.deepEqual(yahooParams('1h'), { interval: '60m', range: '3mo' })
  assert.equal(htfOf('5m'), '1h')
  assert.equal(htfOf('1d'), null)
})

test('instrument lookup', () => {
  assert.equal(findInstrument('aapl')?.symbol, 'AAPL')
  assert.equal(findInstrument('TSLAX'), undefined)
  assert.equal(findInstrument('brk.b')?.yahoo, 'BRK-B')
  const nq = findInstrument('NQ')
  assert.equal(nq?.yahoo, 'NQ=F')
  assert.equal(nq?.pointValue, 20)
  assert.equal(nq?.micro?.pointValue, 2)
  assert.equal(findInstrument('^NDX')?.kind, 'index')
  assert.equal(searchInstruments('NV')[0].symbol, 'NVDA')
  assert.equal(new Set(INSTRUMENTS.map((i) => i.symbol)).size, INSTRUMENTS.length)
  assert.ok(INSTRUMENTS.length > 500)
})

test('resolveInstrument: any US-shaped ticker, built-in list first', () => {
  assert.equal(resolveInstrument('nq')?.kind, 'future')
  const ant = resolveInstrument('ant', 'Anthropic, PBC')
  assert.deepEqual(ant, { symbol: 'ANT', name: 'Anthropic, PBC', kind: 'stock', yahoo: 'ANT' })
  assert.equal(resolveInstrument('BF.B')?.yahoo, 'BF-B')
  assert.equal(resolveInstrument('ANUU', undefined, 'etf')?.kind, 'etf')
  for (const bad of ['', 'TEVA.TA', 'TOOLONGX', 'BTC-USD', 'A B', '../x', '^GSPC1']) assert.equal(resolveInstrument(bad), undefined, bad)
})

test('parseYahooSearch: US stocks and ETFs only', () => {
  const json = {
    quotes: [
      { symbol: 'ANT', exchange: 'NMS', quoteType: 'EQUITY', longname: 'Anthropic, PBC' },
      { symbol: 'ANUU', exchange: 'BTS', quoteType: 'ETF', longname: 'Leverage Shares 2X Long Anthropic Daily ETF' },
      { symbol: 'ANTO', exchange: 'NGM', quoteType: 'EQUITY', longname: 'Direxion Daily Anthropic Bull 2X ETF' },
      { symbol: 'ANT.L', exchange: 'LSE', quoteType: 'EQUITY', longname: 'London listing' },
      { symbol: 'ANT-USD', exchange: 'CCC', quoteType: 'CRYPTOCURRENCY' },
      { symbol: 'ANT', exchange: 'NMS', quoteType: 'EQUITY', longname: 'duplicate' },
      null,
    ],
  }
  const r = parseYahooSearch(json)
  assert.deepEqual(r.map((i) => `${i.symbol}:${i.kind}`), ['ANT:stock', 'ANUU:etf', 'ANTO:etf'])
  assert.equal(r[0].name, 'Anthropic, PBC')
  assert.deepEqual(parseYahooSearch(null), [])
  assert.deepEqual(parseYahooSearch({ quotes: 'x' }), [])
})
