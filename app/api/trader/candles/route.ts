import { NextResponse } from 'next/server'
import { findInstrument } from '@/lib/trader/symbols'
import { clampExtendedWicks, closedOnly, htfOf, isTimeframe, parseYahooChart, yahooParams } from '@/lib/trader/yahoo'
import { isRth } from '@/lib/trader/time'
import type { Candle, Timeframe } from '@/lib/trader/types'

export const dynamic = 'force-dynamic'

const CACHE_MS = 30_000
const cache = new Map<string, { at: number; candles: Candle[] }>()

async function load(yahoo: string, tf: Timeframe, prePost: boolean): Promise<Candle[]> {
  const key = `${yahoo}|${tf}|${prePost}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.candles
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
  const raw = closedOnly(parseYahooChart(json), tf, Date.now() / 1000)
  const candles = prePost && tf !== '1d' ? clampExtendedWicks(raw, isRth) : raw
  if (cache.size > 200) cache.clear()
  cache.set(key, { at: Date.now(), candles })
  return candles
}

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams
  const inst = findInstrument(sp.get('symbol') ?? '')
  const tf = sp.get('tf') ?? ''
  if (!inst) return NextResponse.json({ error: 'הסימול לא ברשימה. נתמכים: מניות S&P 500 ו-NASDAQ-100, SPY, QQQ, ES, NQ.' }, { status: 400 })
  if (!isTimeframe(tf)) return NextResponse.json({ error: 'טיימפריים לא נתמך.' }, { status: 400 })
  try {
    const prePost = inst.kind === 'stock' || inst.kind === 'etf'
    const higher = htfOf(tf)
    const [candles, htf] = await Promise.all([load(inst.yahoo, tf, prePost), higher ? load(inst.yahoo, higher, false).catch(() => null) : Promise.resolve(null)])
    if (candles.length === 0) return NextResponse.json({ error: 'לא התקבלו נתונים לסימול הזה.' }, { status: 502 })
    return NextResponse.json({ instrument: inst, tf, candles, htf, fetchedAt: Date.now() })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'שגיאה במשיכת הנתונים.' }, { status: 502 })
  }
}
