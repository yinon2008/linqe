import { NextResponse } from 'next/server'
import { parseYahooSearch } from '@/lib/trader/symbols'
import type { Instrument } from '@/lib/trader/types'

export const dynamic = 'force-dynamic'

// names and tickers change rarely: one upstream request per query per minute
const CACHE_MS = 60_000
const cache = new Map<string, { at: number; results: Instrument[] }>()

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 40)
  if (!q) return NextResponse.json({ results: [] })
  const key = q.toUpperCase()
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_MS) return NextResponse.json({ results: hit.results })
  try {
    const res = await fetch(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=12&newsCount=0&listsCount=0`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36', Accept: 'application/json' },
      cache: 'no-store',
    })
    const results = parseYahooSearch(await res.json())
    if (cache.size > 500) cache.clear()
    cache.set(key, { at: Date.now(), results })
    return NextResponse.json({ results })
  } catch {
    return NextResponse.json({ error: 'החיפוש לא זמין כרגע.' }, { status: 502 })
  }
}
