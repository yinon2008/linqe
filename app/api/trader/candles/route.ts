import { NextResponse } from 'next/server'
import { resolveInstrument } from '@/lib/trader/symbols'
import { htfOf, isTimeframe } from '@/lib/trader/yahoo'
import { load } from '../load'

export const dynamic = 'force-dynamic'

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
