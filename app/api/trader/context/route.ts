import { NextResponse } from 'next/server'
import { resolveInstrument } from '@/lib/trader/symbols'
import { sessionChange, trendState } from '@/lib/trader/context'
import type { FrameTrend, MarketLeg } from '@/lib/trader/context'
import { relVolume } from '@/lib/trader/overlays'
import type { Timeframe } from '@/lib/trader/types'
import { load } from '../load'

export const dynamic = 'force-dynamic'

// the bigger picture moves slowly: one refresh per symbol every 30 s is plenty
const CACHE_MS = 30_000
const cache = new Map<string, { at: number; body: unknown }>()
let market: { at: number; body: { spy: MarketLeg | null; qqq: MarketLeg | null; vix: { level: number; change: number | null } | null } } | null = null

async function leg(yahoo: string): Promise<MarketLeg | null> {
  try {
    const [intra, daily] = await Promise.all([load(yahoo, '5m', false), load(yahoo, '1d', false)])
    return { trend: trendState(intra.candles.slice(-120)), change: sessionChange(daily.candles, daily.live ?? intra.live) }
  } catch {
    return null
  }
}

async function loadMarket() {
  if (market && Date.now() - market.at < CACHE_MS) return market.body
  const [spy, qqq, vixData] = await Promise.all([leg('SPY'), leg('QQQ'), load('^VIX', '1d', false).catch(() => null)])
  const level = vixData?.live?.price ?? vixData?.candles[vixData.candles.length - 1]?.c
  const vix = vixData && typeof level === 'number' ? { level, change: sessionChange(vixData.candles, vixData.live) } : null
  market = { at: Date.now(), body: { spy, qqq, vix } }
  return market.body
}

const FRAMES: Timeframe[] = ['5m', '15m', '1h', '1d']

export async function GET(req: Request) {
  const inst = resolveInstrument(new URL(req.url).searchParams.get('symbol') ?? '')
  if (!inst) return NextResponse.json({ error: 'הסימול לא תקין.' }, { status: 400 })
  const hit = cache.get(inst.yahoo)
  if (hit && Date.now() - hit.at < CACHE_MS) return NextResponse.json(hit.body)
  try {
    const prePost = inst.kind === 'stock' || inst.kind === 'etf'
    const [mkt, ...loaded] = await Promise.all([loadMarket(), ...FRAMES.map((tf) => load(inst.yahoo, tf, tf === '5m' && prePost).catch(() => null))])
    const frames: FrameTrend[] = []
    FRAMES.forEach((tf, i) => {
      const d = loaded[i]
      if (d && d.candles.length >= 30) frames.push({ tf, trend: trendState(d.candles.slice(-250)) })
    })
    const five = loaded[0]
    const daily = loaded[3]
    const body = {
      symbol: inst.symbol,
      frames,
      change: daily ? sessionChange(daily.candles, daily.live ?? five?.live ?? null) : null,
      rvol: five && prePost ? relVolume(five.candles) : null,
      market: mkt,
      at: Date.now(),
    }
    if (cache.size > 300) cache.clear()
    cache.set(inst.yahoo, { at: Date.now(), body })
    return NextResponse.json(body)
  } catch {
    return NextResponse.json({ error: 'תמונת השוק לא זמינה כרגע.' }, { status: 502 })
  }
}
