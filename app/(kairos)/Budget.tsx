'use client'

import { useEffect, useRef, useState } from 'react'
import type { Candle, Ctx, Instrument, Timeframe } from '@/lib/trader/types'
import { getStrategy } from '@/lib/trader/strategies/index'
import { findInstrument } from '@/lib/trader/symbols'
import { BUDGET_UNIVERSE, HORIZONS, MIN_SAMPLE, planSymbol, rankPick } from '@/lib/trader/budget'
import type { Horizon, Pick } from '@/lib/trader/budget'
import { Modal } from './Overlays'

type Payload = { instrument: Instrument; tf: Timeframe; candles: Candle[]; htf: Candle[] | null }
type Saved = { budget: number; horizon: string; fractional: boolean }

const STORE = 'trader.budget'
const SPAN: Record<Timeframe, number> = { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '1d': 86400 }
const PERIOD: Record<Timeframe, string> = {
  '1m': 'בשבוע המסחר האחרון',
  '5m': 'בחודש האחרון',
  '15m': 'בחודש האחרון',
  '1h': 'בשלושת החודשים האחרונים',
  '1d': 'בשנתיים האחרונות',
}

const usd = (x: number) => `$${Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const signed = (x: number) => `${x >= 0 ? '+' : '−'}${usd(x)}`
const pct = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(2)}%`

function duration(bars: number, tf: Timeframe): string {
  if (tf === '1d') return bars <= 1 ? 'יום מסחר אחד' : `כ-${bars} ימי מסחר`
  const m = Math.max(1, bars) * (SPAN[tf] / 60)
  if (m < 60) return `כ-${Math.round(m)} דקות`
  const h = m / 60
  return h < 6.5 ? `כ-${h.toFixed(h < 3 ? 1 : 0).replace('.0', '')} שעות` : `כ-${Math.round(h / 6.5)} ימי מסחר`
}

const TIER = {
  proven: { label: 'עבד בעבר', color: 'var(--up)' },
  thin: { label: 'מעט מדי מקרים', color: 'var(--amber)' },
  weak: { label: 'הפסיד בעבר', color: 'var(--down)' },
}

function PickCard({ p, horizon, onOpen }: { p: Pick; horizon: Horizon; onOpen: () => void }) {
  const s = p.stats
  const t = TIER[p.tier]
  const name = getStrategy(p.strategyId)?.name ?? p.strategyId
  const enough = s.n >= MIN_SAMPLE
  return (
    <li className="card p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="mono text-[19px] font-semibold" dir="ltr">
          {p.inst.symbol}
        </span>
        <span className="truncate text-[12.5px] text-[var(--mute)]" dir="auto">
          {p.inst.name !== p.inst.symbol ? p.inst.name : ''}
        </span>
        <span className="mr-auto rounded-[3px] px-2.5 py-1 text-[11.5px] font-semibold" style={{ color: t.color, border: `1px solid ${t.color}` }}>
          {t.label}
        </span>
      </div>
      <p className="mt-1.5 text-[12.5px] text-[var(--dim)]" dir="auto">
        שיטה: {name} · דירוג {p.grade}
        {p.agree > 1 ? ` · ${p.agree} שיטות מסכימות` : ''}
      </p>
      <p className="mt-2 text-[13.5px]">
        קנייה של{' '}
        <span className="mono font-semibold" dir="ltr">
          {p.shares.toLocaleString('en-US', { maximumFractionDigits: 4 })}
        </span>{' '}
        מניות במחיר{' '}
        <span className="mono font-semibold" dir="ltr">
          {usd(p.entry)}
        </span>{' '}
        — סך הכול{' '}
        <span className="mono font-semibold" dir="ltr">
          {usd(p.cost)}
        </span>
      </p>

      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="card-2 px-2 py-2.5">
          <div className="text-[11px] text-[var(--mute)]">אם המחיר מגיע ליעד</div>
          <div className="mono mt-1 text-[16px] font-semibold text-[var(--up)]" dir="ltr">
            {signed(p.profitIfTarget)}
          </div>
          <div className="mono text-[11px] text-[var(--mute)]" dir="ltr">
            {usd(p.target)} · {pct(p.target / p.entry - 1)}
          </div>
        </div>
        <div className="card-2 px-2 py-2.5">
          <div className="text-[11px] text-[var(--mute)]">אם נעצר בסטופ</div>
          <div className="mono mt-1 text-[16px] font-semibold text-[var(--down)]" dir="ltr">
            {signed(-p.lossIfStop)}
          </div>
          <div className="mono text-[11px] text-[var(--mute)]" dir="ltr">
            {usd(p.stop)} · {pct(p.stop / p.entry - 1)}
          </div>
        </div>
        <div className="card-2 px-2 py-2.5">
          <div className="text-[11px] text-[var(--mute)]">ממוצע בעבר לעסקה</div>
          <div className="mono mt-1 text-[16px] font-semibold" dir="ltr" style={{ color: !enough ? 'var(--mute)' : p.expected > 0 ? 'var(--up)' : 'var(--down)' }}>
            {enough ? signed(p.expected) : '—'}
          </div>
          <div className="mono text-[11px] text-[var(--mute)]" dir="ltr">
            {enough ? pct(s.avgRet) : 'אין מספיק נתונים'}
          </div>
        </div>
      </div>

      <p className="mt-3 text-[12.5px] leading-relaxed text-[var(--dim)]">
        {s.n === 0 ? (
          <>השיטה הזו לא נתנה אף איתות דומה במניה הזו {PERIOD[horizon.tf]}, אז אין על מה להתבסס.</>
        ) : (
          <>
            {PERIOD[horizon.tf]} השיטה נתנה כאן {s.n === 1 ? 'איתות דומה אחד' : `${s.n} איתותים דומים`}: {s.targets} הגיעו ליעד, {s.stops} נעצרו בסטופ
            {s.timeouts > 0 ? ` ו-${s.timeouts} נסגרו כשנגמר הזמן (${horizon.label})` : ''}. בסך הכול {Math.round(s.winRate * 100)}% הסתיימו ברווח. משך עסקה טיפוסי: {duration(s.medBars, horizon.tf)}.
            {enough && (
              <>
                {' '}
                הטובה ביותר: <span className="mono" dir="ltr">{signed(p.cost * s.bestRet)}</span>, הגרועה ביותר: <span className="mono" dir="ltr">{signed(p.cost * s.worstRet)}</span>.
              </>
            )}
          </>
        )}
      </p>
      <button onClick={onOpen} className="btn mt-3 px-4 py-2 text-[12.5px] font-medium">
        פתח בגרף עם התוכנית המלאה
      </button>
    </li>
  )
}

export function Budget({ onOpen, onClose }: { onOpen: (inst: Instrument, tf: Timeframe, strategyId: string) => void; onClose: () => void }) {
  const [budget, setBudget] = useState('100')
  const [horizonId, setHorizonId] = useState('h2')
  const [fractional, setFractional] = useState(true)
  const [picks, setPicks] = useState<Pick[] | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [info, setInfo] = useState<{ noSetup: number; tooExpensive: number; failed: number; stale: boolean; horizon: Horizon } | null>(null)
  const run = useRef(0)

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Partial<Saved> | null
      if (s) {
        if (typeof s.budget === 'number' && s.budget > 0) setBudget(String(s.budget))
        if (typeof s.horizon === 'string' && HORIZONS.some((h) => h.id === s.horizon)) setHorizonId(s.horizon)
        if (typeof s.fractional === 'boolean') setFractional(s.fractional)
      }
    } catch {
      /* ignore corrupt settings */
    }
    return () => {
      run.current++
    }
  }, [])

  const amount = Number(budget)
  const valid = Number.isFinite(amount) && amount >= 1 && amount <= 10_000_000
  const horizon = HORIZONS.find((h) => h.id === horizonId) ?? HORIZONS[1]
  const scanning = progress != null && progress.done < progress.total

  const scan = async () => {
    if (!valid) return
    const id = ++run.current
    try {
      localStorage.setItem(STORE, JSON.stringify({ budget: amount, horizon: horizon.id, fractional } satisfies Saved))
    } catch {
      /* storage unavailable */
    }
    const queue = BUDGET_UNIVERSE.map((s) => findInstrument(s)).filter((i): i is Instrument => !!i)
    const total = queue.length
    const found: Pick[] = []
    const counts = { noSetup: 0, tooExpensive: 0, failed: 0 }
    let newest = 0
    let done = 0
    setPicks([])
    setInfo(null)
    setProgress({ done: 0, total })
    const worker = async () => {
      for (;;) {
        const inst = queue.shift()
        if (!inst || id !== run.current) return
        try {
          const res = await fetch(`/api/trader/candles?symbol=${encodeURIComponent(inst.symbol)}&tf=${horizon.tf}`)
          if (!res.ok) throw new Error('fetch')
          const d = (await res.json()) as Payload
          if (id !== run.current) return
          const ctx: Ctx = { candles: d.candles, htf: d.htf, tf: d.tf, kind: d.instrument.kind, hasTime: true, hasVolume: d.candles.some((c) => (c.v ?? 0) > 0) }
          newest = Math.max(newest, d.candles[d.candles.length - 1]?.t ?? 0)
          const r = planSymbol(d.instrument, ctx, amount, horizon, fractional)
          if (r.pick) {
            found.push(r.pick)
            setPicks([...found].sort((a, b) => rankPick(b) - rankPick(a)))
          } else if (r.reason === 'too-expensive') counts.tooExpensive++
          else counts.noSetup++
        } catch {
          counts.failed++
        }
        if (id !== run.current) return
        done++
        setProgress({ done, total })
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()])
    if (id !== run.current) return
    // the newest closed candle is old: the market is closed and the setups describe the last session
    const stale = newest > 0 && Date.now() / 1000 - newest > SPAN[horizon.tf] * 3 + 600 && horizon.tf !== '1d'
    setInfo({ ...counts, stale, horizon })
  }

  const shownHorizon = info?.horizon ?? horizon
  const proven = picks?.filter((p) => p.tier === 'proven') ?? []
  const thin = picks?.filter((p) => p.tier === 'thin') ?? []
  const weak = picks?.filter((p) => p.tier === 'weak') ?? []
  const open = (p: Pick) => {
    onOpen(p.inst, shownHorizon.tf, p.strategyId)
    onClose()
  }

  return (
    <Modal title="תכנון לפי תקציב" subtitle="כמה כסף, לכמה זמן — ומה קרה בעבר כשאותו מצב הופיע באותה מניה." onClose={onClose} wide>
      <div className="card p-4">
        <div className="flex flex-wrap items-end gap-4">
          <label className="block">
            <span className="eyebrow mb-1.5 block">תקציב לעסקה (דולר)</span>
            <span className="relative block" dir="ltr">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[15px] text-[var(--mute)]">$</span>
              <input
                value={budget}
                onChange={(e) => setBudget(e.target.value.replace(/[^\d.]/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && scan()}
                inputMode="decimal"
                aria-label="תקציב בדולרים"
                className="field mono w-[150px] py-2.5 pl-8 pr-3 text-[17px] font-semibold"
              />
            </span>
          </label>
          <div>
            <span className="eyebrow mb-1.5 block">כמה זמן אתה מוכן להישאר בעסקה</span>
            <div className="seg flex-wrap" role="group" aria-label="זמן החזקה">
              {HORIZONS.map((h) => (
                <button key={h.id} onClick={() => setHorizonId(h.id)} aria-pressed={h.id === horizonId}>
                  {h.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[var(--dim)]">
            <input type="checkbox" checked={fractional} onChange={(e) => setFractional(e.target.checked)} className="h-4 w-4 accent-[#3d7fff]" />
            הברוקר שלי מאפשר לקנות חלקי מניה
          </label>
          <button onClick={scan} disabled={!valid || scanning} className="btn btn-primary px-6 py-2.5 text-[14px] disabled:opacity-50">
            {scanning ? `סורק… ${progress?.done}/${progress?.total}` : picks ? 'סרוק שוב' : 'מצא מניות מתאימות'}
          </button>
        </div>
        {!valid && budget !== '' && <p className="mt-2 text-[12.5px] text-[var(--down)]">הכנס סכום של דולר אחד לפחות.</p>}
      </div>

      {picks === null && (
        <div className="mt-4 space-y-2 text-[13px] leading-relaxed text-[var(--dim)]">
          <p>
            המערכת סורקת {BUDGET_UNIVERSE.length} מניות ותעודות סל נזילות, ומחפשת את אלה שיש בהן <b className="text-[var(--text)]">עכשיו</b> סטאפ מלא לעלייה לפי אחת מהשיטות.
          </p>
          <p>לכל מניה כזו היא בודקת לאחור מה קרה בכל הפעמים הקודמות שאותה שיטה נתנה איתות באותה מניה, ומציגה את התוצאה האמיתית בדולרים לפי התקציב שלך.</p>
          <p>רק עסקאות קנייה: עם תקציב במזומן אי אפשר למכור בחסר.</p>
        </div>
      )}

      {info?.stale && (
        <p className="card mt-3 px-4 py-3 text-[13px] leading-relaxed" style={{ borderColor: 'var(--amber)', color: 'var(--amber)' }}>
          השוק סגור כרגע. הסטאפים מבוססים על הנר האחרון של יום המסחר, והמחיר בפתיחה הבאה יכול להיות שונה. בדוק שוב כשהמסחר פתוח (16:30–23:00 שעון ישראל).
        </p>
      )}

      {picks !== null && !scanning && info && (
        <p className="mt-3 text-[12.5px] text-[var(--mute)]">
          נסרקו {BUDGET_UNIVERSE.length} נכסים: ב-{picks.length} יש סטאפ לעלייה, ב-{info.noSetup} אין סטאפ כרגע
          {info.tooExpensive > 0 ? `, ${info.tooExpensive} יקרים מדי לתקציב בלי חלקי מניה` : ''}
          {info.failed > 0 ? `, ${info.failed} לא נטענו` : ''}.
        </p>
      )}

      {picks !== null && !scanning && proven.length === 0 && (
        <div className="card mt-3 p-4">
          <p className="text-[15px] font-semibold">כרגע אין עסקה שהמערכת יכולה לעמוד מאחוריה.</p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--dim)]">
            אין אף מניה שיש בה גם סטאפ מלא עכשיו וגם היסטוריה חיובית מספיק ארוכה של אותה שיטה. לא להיכנס לעסקה זו גם החלטה, ולרוב הנכונה. נסה שוב מאוחר יותר או בזמן החזקה אחר.
          </p>
        </div>
      )}

      {proven.length > 0 && (
        <>
          <h3 className="mb-2 mt-5 text-[14px] font-semibold">סטאפ עכשיו + היסטוריה חיובית</h3>
          <ul className="space-y-2.5">
            {proven.map((p) => (
              <PickCard key={p.inst.symbol} p={p} horizon={shownHorizon} onOpen={() => open(p)} />
            ))}
          </ul>
        </>
      )}
      {thin.length > 0 && (
        <>
          <h3 className="mb-1 mt-5 text-[14px] font-semibold">סטאפ עכשיו, אבל מעט מדי מקרים בעבר</h3>
          <p className="mb-2 text-[12.5px] text-[var(--mute)]">פחות מ-{MIN_SAMPLE} איתותים דומים — אי אפשר להסיק מהם כלום. לא המלצה.</p>
          <ul className="space-y-2.5">
            {thin.map((p) => (
              <PickCard key={p.inst.symbol} p={p} horizon={shownHorizon} onOpen={() => open(p)} />
            ))}
          </ul>
        </>
      )}
      {weak.length > 0 && (
        <>
          <h3 className="mb-1 mt-5 text-[14px] font-semibold">סטאפ עכשיו, אבל השיטה הפסידה כאן בעבר</h3>
          <p className="mb-2 text-[12.5px] text-[var(--mute)]">מוצג לשקיפות. בממוצע, מי שנכנס לאיתותים האלה הפסיד כסף.</p>
          <ul className="space-y-2.5 opacity-75">
            {weak.map((p) => (
              <PickCard key={p.inst.symbol} p={p} horizon={shownHorizon} onOpen={() => open(p)} />
            ))}
          </ul>
        </>
      )}

      <p className="mt-5 border-t border-[var(--line)] pt-3 text-[11.5px] leading-relaxed text-[var(--mute)]">
        המספרים הם תוצאות עבר של חוקים קבועים, לא תחזית ולא ייעוץ השקעות. העבר לא מבטיח את העתיד, ומדגם של חודש הוא קטן. החישוב לא כולל עמלות, מרווח קנייה-מכירה והחלקה במחיר — בחשבון קטן הם יכולים למחוק רווח קטן; לכן ״עבד בעבר״ דורש ממוצע של יותר מ-0.05% לעסקה. כשבוחרים את השיטה הטובה מבין כמה, התוצאה בעבר נוטה להיראות טוב יותר ממה שיקרה בפועל. סחור רק בכסף שאתה יכול להרשות לעצמך להפסיד.
      </p>
    </Modal>
  )
}
