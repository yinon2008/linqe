import { NextResponse } from 'next/server'
import { resolveInstrument } from '@/lib/trader/symbols'
import { clampExtendedWicks, closedOnly, formingCandle, htfOf, isTimeframe, parseYahooChart, parseYahooLive, yahooParams } from '@/lib/trader/yahoo'
import type { Live } from '@/lib/trader/yahoo'
import { isRth } from '@/lib/trader/time'
import type { Candle, Timeframe } from '@/lib/trader/types'

export const dynamic = 'force-dynamic'

// short cache: the page polls every few seconds, and many viewers share one upstream request
const CACHE_MS = 8_000
type Loaded = { candles: Candle[]; live: Live | null; forming: Candle | null; name: string | null }
const cache = new Map<string, { at: number; data: Loaded }>()

async function load(yahoo: string, tf: Timeframe, prePost: boolean): Promise<Loaded> {
  const key = `${yahoo}|${tf}|${prePost}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data
  const { interval, range } = yahooParams(tf)
  const url =
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahoo)}` +
    `?interval=${interval}&range=${range}&includePrePost=${prePost && tf !== '1d' ? 'true' : 'false'}`
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36', Accept: 'application/json' },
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

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams
  const found = resolveInstrument(sp.get('symbol') ?? '', undefined, sp.get('kind') ?? undefined)
  const tf = sp.get('tf') ?? ''
  if (!found) return NextResponse.json({ error: 'הסימול לא תקין. הקלד סימול של מניה או ETF שנסחרים בארה״ב.' }, { status: 400 })
  let inst = found
  if (!isTimeframe(tf)) return NextResponse.json({ error: 'טיימפריים לא נתמך.' }, { status: 400 })
  try {
    const prePost = inst.kind === 'stock' || inst.kind === 'etf'
    const higher = htfOf(tf)
    const [main, htf] = await Promise.all([
      load(inst.yahoo, tf, prePost),
      higher ? load(inst.yahoo, higher, false).then((x) => x.candles).catch(() => null) : Promise.resolve(null),
    ])
    const { candles, live, forming } = main
    if (candles.length === 0) return NextResponse.json({ error: 'לא התקבלו נתונים לסימול הזה. ודא שזו מניה שנסחרת בארה״ב.' }, { status: 502 })
    if (inst.name === inst.symbol && main.name) inst = { ...inst, name: main.name }
    return NextResponse.json({ instrument: inst, tf, candles, htf, live, forming, fetchedAt: Date.now() })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'שגיאה במשיכת הנתונים.' }, { status: 502 })
  }
}
