'use client'

import { useEffect, useState } from 'react'
import { alignment, marketRead, relStrength, vixMood } from '@/lib/trader/context'
import type { FrameTrend, MarketLeg, Trend } from '@/lib/trader/context'
import type { Timeframe } from '@/lib/trader/types'

type Body = {
  symbol: string
  frames: FrameTrend[]
  change: number | null
  rvol: { ratio: number; days: number } | null
  market: { spy: MarketLeg | null; qqq: MarketLeg | null; vix: { level: number; change: number | null } | null }
}

const TF: Record<Timeframe, string> = { '1m': '1 דק׳', '5m': '5 דק׳', '15m': '15 דק׳', '1h': 'שעה', '1d': 'יומי' }
const TONE: Record<Trend, string> = { up: 'var(--up)', down: 'var(--down)', flat: 'var(--dim)' }
const ARROW: Record<Trend, string> = { up: '▲', down: '▼', flat: '—' }
const pct = (x: number, d = 2) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(d)}%`

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-t border-[var(--line)] py-2.5 first:border-t-0 first:pt-0">
      <span className="shrink-0 text-[12px] text-[var(--mute)]">{label}</span>
      <div className="min-w-0 text-left text-[12.5px]">{children}</div>
    </div>
  )
}

/**
 * The bigger picture around the instrument on screen: trend on every timeframe, the broad market,
 * strength against the market and relative volume. Refreshed once a minute.
 */
export function ContextCard({ symbol }: { symbol: string }) {
  const [body, setBody] = useState<Body | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    setBody(null)
    setFailed(false)
    const pull = async () => {
      if (document.hidden) return
      try {
        const res = await fetch(`/api/trader/context?symbol=${encodeURIComponent(symbol)}`)
        const j = (await res.json()) as Body
        if (!alive) return
        if (res.ok && Array.isArray(j.frames)) {
          setBody(j)
          setFailed(false)
        } else setFailed(true)
      } catch {
        if (alive) setFailed(true)
      }
    }
    pull()
    const timer = setInterval(pull, 60_000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [symbol])

  if (failed && !body) return null
  if (!body) return <div className="shimmer mb-3 h-[150px] rounded-md" />

  const al = alignment(body.frames)
  const mkt = marketRead(body.market.spy, body.market.qqq)
  const rs = relStrength(body.change, body.market.spy?.change ?? null)
  const vix = body.market.vix
  const mood = vix ? vixMood(vix.level) : null
  const isMarket = body.symbol === 'SPY'
  const leg = (name: string, l: MarketLeg | null) =>
    l && l.change != null ? (
      <span className="whitespace-nowrap" dir="ltr">
        <span className="text-[var(--dim)]">{name}</span>{' '}
        <span className="mono" style={{ color: l.change >= 0 ? 'var(--up)' : 'var(--down)' }}>
          {pct(l.change)}
        </span>
      </span>
    ) : null

  return (
    <section className="card rise mb-3 p-4" aria-label="תמונת מצב">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-[14px] font-semibold">תמונת מצב</h2>
        <span className="text-[11px] text-[var(--mute)]">מתעדכן כל דקה</span>
      </div>

      <Row label="כיוון בכל טווח זמן">
        <div className="flex flex-wrap justify-end gap-1.5" dir="rtl">
          {body.frames.map((f) => (
            <span key={f.tf} className="card-2 flex items-center gap-1 rounded-[3px] px-2 py-0.5 text-[11.5px]" title={f.trend === 'up' ? 'מגמת עלייה' : f.trend === 'down' ? 'מגמת ירידה' : 'בלי מגמה'}>
              <span className="text-[var(--dim)]">{TF[f.tf]}</span>
              <span style={{ color: TONE[f.trend] }}>{ARROW[f.trend]}</span>
            </span>
          ))}
        </div>
        <div className="mt-1.5 text-right text-[12px] font-medium" style={{ color: al.tone === 'flat' ? 'var(--amber)' : TONE[al.tone] }}>
          {al.label}
        </div>
      </Row>

      <Row label="השוק הכללי">
        <div className="text-right font-medium" style={{ color: mkt.tone === 'flat' ? 'var(--text)' : TONE[mkt.tone] }}>
          {mkt.label}
        </div>
        <div className="mt-1 flex flex-wrap justify-end gap-x-3 gap-y-0.5 text-[12px]">
          {leg('S&P 500', body.market.spy)}
          {leg('NASDAQ', body.market.qqq)}
        </div>
      </Row>

      {vix && mood && (
        <Row label="מדד הפחד (VIX)">
          <div className="text-right">
            <span className="mono font-medium" dir="ltr">
              {vix.level.toFixed(1)}
            </span>{' '}
            <span style={{ color: mood.tone === 'calm' || mood.tone === 'normal' ? 'var(--dim)' : mood.tone === 'tense' ? 'var(--amber)' : 'var(--down)' }}>· {mood.label}</span>
          </div>
        </Row>
      )}

      {rs != null && !isMarket && (
        <Row label="מול השוק היום">
          <div className="text-right">
            <span className="mono font-medium" dir="ltr" style={{ color: rs >= 0 ? 'var(--up)' : 'var(--down)' }}>
              {pct(rs)}
            </span>{' '}
            <span className="text-[var(--dim)]">{Math.abs(rs) < 0.002 ? 'כמו השוק' : rs > 0 ? 'חזקה מהשוק' : 'חלשה מהשוק'}</span>
          </div>
        </Row>
      )}

      {body.rvol && (
        <Row label="נפח יחסי">
          <div className="text-right">
            <span className="mono font-medium" dir="ltr" style={{ color: body.rvol.ratio >= 1.5 ? 'var(--up)' : 'var(--text)' }}>
              ×{body.rvol.ratio.toFixed(1)}
            </span>{' '}
            <span className="text-[var(--dim)]">{body.rvol.ratio >= 1.5 ? 'נפח גבוה מהרגיל לשעה הזו' : body.rvol.ratio < 0.7 ? 'נפח נמוך מהרגיל — תנועות פחות אמינות' : 'נפח רגיל לשעה הזו'}</span>
          </div>
        </Row>
      )}

      <p className="mt-2 border-t border-[var(--line)] pt-2 text-[11px] leading-snug text-[var(--mute)]">מידע משלים בלבד. קנייה נגד כיוון השוק או נגד טווחי הזמן הגבוהים מסוכנת יותר, אבל ההחלטה למעלה נקבעת רק לפי חוקי השיטה ובדיקת העבר.</p>
    </section>
  )
}
