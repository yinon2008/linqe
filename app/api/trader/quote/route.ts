import { NextResponse } from 'next/server'
import { resolveInstrument } from '@/lib/trader/symbols'
import { parseYahooLast } from '@/lib/trader/yahoo'
import type { Live } from '@/lib/trader/yahoo'

export const dynamic = 'force-dynamic'

// one upstream request per symbol every 1.5 s, however many viewers poll
const CACHE_MS = 1_500
const cache = new Map<string, { at: number; live: Live | null }>()

export async function GET(req: Request) {
  const inst = resolveInstrument(new URL(req.url).searchParams.get('symbol') ?? '')
  if (!inst) return NextResponse.json({ error: 'הסימול לא תקין.' }, { status: 400 })
  const hit = cache.get(inst.yahoo)
  if (hit && Date.now() - hit.at < CACHE_MS) return NextResponse.json({ live: hit.live, fetchedAt: hit.at })
  try {
    const prePost = inst.kind === 'stock' || inst.kind === 'etf'
    const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(inst.yahoo)}?interval=1m&range=1d&includePrePost=${prePost}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36', Accept: 'application/json' },
      cache: 'no-store',
    })
    const live = parseYahooLast(await res.json())
    if (cache.size > 300) cache.clear()
    cache.set(inst.yahoo, { at: Date.now(), live })
    return NextResponse.json({ live, fetchedAt: Date.now() })
  } catch {
    return NextResponse.json({ error: 'מקור המחירים לא זמין כרגע.' }, { status: 502 })
  }
}
