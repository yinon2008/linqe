import { NextResponse } from 'next/server'
import { resolveInstrument } from '@/lib/trader/symbols'
import { UA } from '../load'

export const dynamic = 'force-dynamic'

export type NewsItem = { title: string; publisher: string; link: string; t: number }

const CACHE_MS = 5 * 60_000
const cache = new Map<string, { at: number; items: NewsItem[] }>()

/** Headlines only, as the source lists them for this ticker. Links must be plain https. */
function parse(json: unknown, symbol: string): NewsItem[] {
  const news = (json as { news?: unknown } | null)?.news
  if (!Array.isArray(news)) return []
  const out: NewsItem[] = []
  for (const raw of news) {
    const n = raw as { title?: unknown; publisher?: unknown; link?: unknown; providerPublishTime?: unknown; relatedTickers?: unknown } | null
    if (!n || typeof n.title !== 'string' || typeof n.link !== 'string' || typeof n.providerPublishTime !== 'number') continue
    if (!/^https:\/\/[^\s"'<>]+$/.test(n.link)) continue
    // keep items the source ties to this ticker; a name search also returns unrelated stories
    if (Array.isArray(n.relatedTickers) && n.relatedTickers.length > 0 && n.relatedTickers.indexOf(symbol) < 0) continue
    out.push({ title: n.title.slice(0, 200), publisher: typeof n.publisher === 'string' ? n.publisher.slice(0, 60) : '', link: n.link, t: n.providerPublishTime })
  }
  return out.sort((a, b) => b.t - a.t).slice(0, 6)
}

export async function GET(req: Request) {
  const inst = resolveInstrument(new URL(req.url).searchParams.get('symbol') ?? '')
  if (!inst || inst.kind === 'future' || inst.kind === 'index') return NextResponse.json({ items: [] })
  const hit = cache.get(inst.yahoo)
  if (hit && Date.now() - hit.at < CACHE_MS) return NextResponse.json({ items: hit.items })
  try {
    const res = await fetch(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(inst.yahoo)}&quotesCount=0&newsCount=10&listsCount=0`, { headers: UA, cache: 'no-store' })
    const items = parse(await res.json(), inst.yahoo)
    if (cache.size > 300) cache.clear()
    cache.set(inst.yahoo, { at: Date.now(), items })
    return NextResponse.json({ items })
  } catch {
    return NextResponse.json({ items: [] })
  }
}
