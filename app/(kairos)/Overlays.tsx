'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Candle, Ctx, Instrument, Timeframe } from '@/lib/trader/types'
import { confluence } from '@/lib/trader/strategies/index'
import { STRATEGIES } from '@/lib/trader/strategies/index'
import { marketPulse, overall, readiness } from '@/lib/trader/insight'
import { findInstrument } from '@/lib/trader/symbols'
import { GLOSSARY } from './copy'

export function Modal({ title, subtitle, onClose, children, wide }: { title: string; subtitle?: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/65 p-0 backdrop-blur-sm sm:items-center sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`glass pop flex max-h-[88vh] w-full flex-col rounded-t-3xl sm:rounded-3xl ${wide ? 'sm:max-w-[760px]' : 'sm:max-w-[560px]'}`} style={{ background: 'rgba(9,13,23,0.94)' }}>
        <div className="flex items-start justify-between gap-4 border-b border-[var(--line)] px-5 py-4">
          <div>
            <h2 className="text-[18px] font-extrabold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[12.5px] text-[var(--dim)]">{subtitle}</p>}
          </div>
          <button onClick={onClose} aria-label="סגירה" className="btn h-9 w-9 shrink-0 text-[15px]">
            ✕
          </button>
        </div>
        <div className="scroll min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  )
}

export function Glossary({ focus, onClose }: { focus: string | null; onClose: () => void }) {
  const [q, setQ] = useState('')
  const target = useRef<HTMLLIElement>(null)
  useEffect(() => {
    target.current?.scrollIntoView({ block: 'center' })
  }, [])
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return s ? GLOSSARY.filter((t) => [t.term, ...(t.aka ?? []), t.short].some((x) => x.toLowerCase().includes(s))) : GLOSSARY
  }, [q])
  return (
    <Modal title="מילון מושגים" subtitle="כל מונח במערכת, בשפה פשוטה. מונחים עם קו מקווקו בטקסט פותחים את המילון." onClose={onClose}>
      <input autoFocus={!focus} value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש מושג…" aria-label="חיפוש מושג" className="field mb-4 w-full px-3.5 py-2.5 text-[14px]" />
      {list.length === 0 && <p className="text-[13px] text-[var(--dim)]">לא נמצא מושג כזה.</p>}
      <ul className="space-y-2.5">
        {list.map((t) => {
          const on = t.term === focus
          return (
            <li key={t.term} ref={on ? target : undefined} className="card p-3.5" style={on ? { borderColor: 'var(--cyan)', boxShadow: '0 0 24px -8px var(--cyan)' } : undefined}>
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-[15px] font-extrabold text-[var(--cyan)]" dir="auto">
                  {t.term}
                </span>
                {t.aka && (
                  <span className="text-[11.5px] text-[var(--mute)]" dir="auto">
                    {t.aka.join(' · ')}
                  </span>
                )}
              </div>
              <p className="mt-1 text-[13.5px] font-semibold text-[var(--text)]">{t.short}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">{t.long}</p>
            </li>
          )
        })}
      </ul>
    </Modal>
  )
}

const STEPS = [
  { icon: '⌕', title: 'בוחרים מה לנתח', text: 'מקלידים סימול (למשל AAPL או QQQ) או מעלים צילום מסך של גרף. המערכת מושכת את הנרות ומציירת אותם.' },
  { icon: '✺', title: 'המערכת סורקת לבד', text: `${STRATEGIES.length} שיטות מסחר נבדקות מול הגרף לפי חוקים קבועים — בלי AI ובלי ניחושים. מקבלים שורה תחתונה אחת: יש סטאפ, או אין.` },
  { icon: '◎', title: 'רואים את התוכנית והסיכון', text: 'אם יש סטאפ — מופיעים על הגרף כניסה, סטופ ויעדים, וכמה כסף מסכנים מול כמה אפשר להרוויח. כל מונח מודגש אפשר ללחוץ ולקבל הסבר.' },
]

export function Welcome({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="ברוך הבא ל-KAIROS" subtitle="שלושה דברים שכדאי לדעת לפני שמתחילים" onClose={onClose}>
      <ol className="space-y-3">
        {STEPS.map((s, i) => (
          <li key={i} className="card rise flex gap-3.5 p-4" style={{ animationDelay: `${i * 90}ms` }}>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[20px] font-black text-[#04060c]" style={{ background: 'linear-gradient(135deg, var(--cyan), var(--violet))' }}>
              {s.icon}
            </span>
            <div>
              <h3 className="text-[15px] font-extrabold">{s.title}</h3>
              <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 rounded-xl border border-[rgba(255,194,74,0.25)] bg-[rgba(255,194,74,0.07)] px-3.5 py-3 text-[12.5px] leading-relaxed text-[#ffdf9c]">
        זה כלי ניתוח, לא ייעוץ השקעות. סטאפ הוא לא הבטחה לרווח — רוב הסוחרים היומיים מפסידים כסף. ההחלטה והאחריות שלך.
      </p>
      <button onClick={onClose} className="btn btn-primary mt-4 w-full px-4 py-3 text-[15px]">
        הבנתי, בוא נתחיל
      </button>
    </Modal>
  )
}

const WATCH = ['QQQ', 'SPY', 'NQ', 'ES', 'NVDA', 'AAPL', 'TSLA', 'MSFT', 'AMZN', 'META', 'GOOGL', 'AMD']

type Row = {
  inst: Instrument
  state: 'wait' | 'done' | 'error'
  pulse?: number
  pulseLabel?: string
  kind?: 'long' | 'short' | 'mixed' | 'wait'
  count?: number
  best?: string
  grade?: string
  score?: number
}

type Payload = { instrument: Instrument; tf: Timeframe; candles: Candle[]; htf: Candle[] | null }

function analyze(d: Payload): Partial<Row> {
  const ctx: Ctx = { candles: d.candles, htf: d.htf, tf: d.tf, kind: d.instrument.kind, hasTime: true, hasVolume: d.candles.some((c) => (c.v ?? 0) > 0) }
  const v = overall(confluence(ctx).results)
  const p = marketPulse(ctx)
  const top = v.best ?? v.closest
  return {
    pulse: p.score,
    pulseLabel: p.label,
    kind: v.kind,
    count: v.longCount + v.shortCount,
    best: top ? STRATEGIES.find((s) => s.id === top.strategyId)?.name : undefined,
    grade: v.best?.setup?.grade,
    score: top ? readiness(top) : 0,
  }
}

/** Scans a watchlist with every strategy and ranks the symbols by how complete their setups are. */
export function Radar({ tf, tfLabel, onPick, onClose }: { tf: Timeframe; tfLabel: string; onPick: (i: Instrument) => void; onClose: () => void }) {
  const [rows, setRows] = useState<Row[]>(() => WATCH.map((s) => findInstrument(s)).filter((i): i is Instrument => !!i).map((inst) => ({ inst, state: 'wait' })))
  const [done, setDone] = useState(0)

  useEffect(() => {
    let alive = true
    const queue = rows.map((r) => r.inst)
    const worker = async () => {
      for (;;) {
        const inst = queue.shift()
        if (!inst || !alive) return
        let patch: Partial<Row>
        try {
          const res = await fetch(`/api/trader/candles?symbol=${encodeURIComponent(inst.symbol)}&tf=${tf}`)
          if (!res.ok) throw new Error('fetch')
          patch = { state: 'done', ...analyze((await res.json()) as Payload) }
        } catch {
          patch = { state: 'error' }
        }
        if (!alive) return
        setRows((rs) => rs.map((r) => (r.inst.symbol === inst.symbol ? { ...r, ...patch } : r)))
        setDone((n) => n + 1)
      }
    }
    worker()
    worker()
    worker()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tf])

  const rank = (r: Row) => (r.state !== 'done' ? -1 : (r.kind === 'long' || r.kind === 'short' ? 300 : r.kind === 'mixed' ? 150 : 0) + (r.score ?? 0))
  const sorted = [...rows].sort((a, b) => rank(b) - rank(a))
  const scanning = done < rows.length

  return (
    <Modal title="רדאר שוק" subtitle={`סריקה של ${rows.length} נכסים פופולריים בכל ${STRATEGIES.length} השיטות · נרות של ${tfLabel}`} onClose={onClose} wide>
      <div className={`card relative mb-3 overflow-hidden px-4 py-3 text-[13px] ${scanning ? 'scan' : ''}`}>
        {scanning ? (
          <span className="text-[var(--dim)]">
            סורק… <span className="mono text-[var(--cyan)]" dir="ltr">{done}/{rows.length}</span>
          </span>
        ) : (
          <span className="text-[var(--dim)]">הסריקה הסתיימה. לחץ על נכס כדי לפתוח אותו עם הניתוח המלא.</span>
        )}
      </div>
      <ul className="space-y-1.5">
        {sorted.map((r) => {
          const color = r.kind === 'long' ? 'var(--up)' : r.kind === 'short' ? 'var(--down)' : r.kind === 'mixed' ? 'var(--amber)' : 'var(--mute)'
          const pc = (r.pulse ?? 0) >= 20 ? 'var(--up)' : (r.pulse ?? 0) <= -20 ? 'var(--down)' : 'var(--amber)'
          return (
            <li key={r.inst.symbol}>
              <button
                onClick={() => {
                  onPick(r.inst)
                  onClose()
                }}
                className="card flex w-full items-center gap-3 px-3.5 py-3 text-right transition-colors hover:border-[var(--line-strong)]"
              >
                <span className="mono w-[58px] shrink-0 text-left text-[15px] font-bold" dir="ltr">
                  {r.inst.symbol}
                </span>
                {r.state === 'wait' ? (
                  <span className="shimmer h-4 flex-1 rounded" />
                ) : r.state === 'error' ? (
                  <span className="flex-1 text-[12.5px] text-[var(--mute)]">לא הצלחנו למשוך נתונים</span>
                ) : (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-bold" style={{ color }}>
                        {r.kind === 'long' ? `▲ סטאפ לעלייה${r.grade ? ` · דירוג ${r.grade}` : ''}` : r.kind === 'short' ? `▼ סטאפ לירידה${r.grade ? ` · דירוג ${r.grade}` : ''}` : r.kind === 'mixed' ? 'שיטות חלוקות' : 'אין סטאפ כרגע'}
                      </span>
                      <span className="block truncate text-[11.5px] text-[var(--dim)]" dir="auto">
                        {r.kind === 'wait' ? (r.best ? `הכי קרובה: ${r.best} (${r.score}%)` : '') : `${r.count === 1 ? 'שיטה אחת' : `${r.count} שיטות`} · החזקה: ${r.best ?? ''}`}
                      </span>
                    </span>
                    <span className="hidden shrink-0 text-left sm:block">
                      <span className="block text-[11.5px] font-semibold" style={{ color: pc }}>
                        {r.pulseLabel}
                      </span>
                      <span className="mono block text-[11px] text-[var(--mute)]" dir="ltr">
                        {(r.pulse ?? 0) > 0 ? '+' : ''}
                        {r.pulse}
                      </span>
                    </span>
                  </>
                )}
                <span className="shrink-0 text-[var(--mute)]">‹</span>
              </button>
            </li>
          )
        })}
      </ul>
    </Modal>
  )
}
