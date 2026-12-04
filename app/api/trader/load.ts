import { clampExtendedWicks, closedOnly, formingCandle, parseYahooChart, parseYahooLive, yahooParams } from '@/lib/trader/yahoo'
import type { Live } from '@/lib/trader/yahoo'
import { isRth } from '@/lib/trader/time'
import type { Candle, Timeframe } from '@/lib/trader/types'

export const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36', Accept: 'application/json' }

// short cache: the page polls every few seconds, and many viewers share one upstream request
const CACHE_MS = 8_000
export type Loaded = { candles: Candle[]; live: Live | null; forming: Candle | null; name: string | null }
const cache = new Map<string, { at: number; data: Loaded }>()

export async function load(yahoo: string, tf: Timeframe, prePost: boolean): Promise<Loaded> {
  const key = `${yahoo}|${tf}|${prePost}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data
  const { interval, range } = yahooParams(tf)
  const url =
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahoo)}` +
    `?interval=${interval}&range=${range}&includePrePost=${prePost && tf !== '1d' ? 'true' : 'false'}`
  const res = await fetch(url, {
    headers: UA,
    cache: 'no-store',
  })
  let json: unknown
  try {
    json = await res.json()
  } catch {
    throw new Error(`מקור הנתונים לא זמין כרגע (קוד ${res.status}).`)
  }
  const now = Date.now() / 1000
  const parsed = parseYahooChart(json)
  const raw = closedOnly(parsed, tf, now)
  const live = parseYahooLive(json)
  const candles = prePost && tf !== '1d' ? clampExtendedWicks(raw, isRth) : raw
  if (cache.size > 200) cache.clear()
  const meta = (json as { chart?: { result?: { meta?: { longName?: unknown; shortName?: unknown } }[] } } | null)?.chart?.result?.[0]?.meta
  const name = typeof meta?.longName === 'string' ? meta.longName : typeof meta?.shortName === 'string' ? meta.shortName : null
  const data = { candles, live, forming: formingCandle(parsed, raw.length, tf, now, live), name }
  cache.set(key, { at: Date.now(), data })
  return data
}
