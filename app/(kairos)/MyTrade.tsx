'use client'

import { useState } from 'react'
import type { Dir, Setup } from '@/lib/trader/types'
import { validPosition, viewPosition } from '@/lib/trader/position'
import type { Position } from '@/lib/trader/position'

export type ClosedTrade = { symbol: string; dir: Dir; entry: number; exit: number; amount: number; pnl: number; t: number }

const usd = (x: number) => `${x >= 0 ? '+' : '−'}$${Math.abs(x).toFixed(2)}`
const num = (s: string) => (s.trim() === '' ? null : Number(s))
const STATE_COLOR = { 'stop-hit': 'var(--down)', 'target-hit': 'var(--up)', against: 'var(--amber)', 'no-stop': 'var(--amber)', hold: 'var(--dim)' }

function Field({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className="block">
      <span className="eyebrow mb-1 block">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" placeholder={placeholder} dir="ltr" className="field mono w-full px-3 py-2 text-[14px]" />
    </label>
  )
}

/**
 * The user's own trade on the instrument on screen: they record what they did, and the card follows it
 * against the live price and against the plan (stop and target) fixed at entry.
 */
export function MyTrade({
  symbol,
  price,
  position,
  setup,
  systemDir,
  closed,
  onSave,
  onClose,
}: {
  symbol: string
  /** Live price, or null when there is none (screenshots, no data). */
  price: number | null
  position: Position | null
  /** The setup on screen, used to prefill stop and target. */
  setup: Setup | null
  systemDir: Dir | null
  closed: ClosedTrade[]
  onSave: (p: Position) => void
  onClose: (exit: number) => void
}) {
  const [open, setOpen] = useState(false)
  const [dir, setDir] = useState<Dir>('long')
  const [entry, setEntry] = useState('')
  const [amount, setAmount] = useState('')
  const [stop, setStop] = useState('')
  const [target, setTarget] = useState('')
  const [error, setError] = useState('')

  const start = (d: Dir, from?: Position) => {
    setDir(d)
    setEntry(from ? String(from.entry) : price != null ? price.toFixed(2) : '')
    setAmount(from ? String(from.amount) : '')
    const s = setup && setup.dir === d ? setup : null
    setStop(from ? (from.stop != null ? String(from.stop) : '') : s ? s.stop.toFixed(2) : '')
    setTarget(from ? (from.target != null ? String(from.target) : '') : s ? s.targets[0].toFixed(2) : '')
    setError('')
    setOpen(true)
  }
  const pickDir = (d: Dir) => {
    setDir(d)
    const s = setup && setup.dir === d ? setup : null
    setStop(s ? s.stop.toFixed(2) : '')
    setTarget(s ? s.targets[0].toFixed(2) : '')
  }
  const save = () => {
    const p: Position = { dir, entry: Number(entry), amount: Number(amount), stop: num(stop), target: num(target), t: position?.t ?? Math.floor(Date.now() / 1000) }
    const bad = validPosition(p)
    if (bad) return setError(bad)
    onSave(p)
    setOpen(false)
  }

  const total = closed.reduce((s, c) => s + c.pnl, 0)
  const history = closed.length > 0 && (
    <div className="mt-3 border-t border-[var(--line)] pt-2.5">
      <div className="flex items-baseline justify-between text-[12px]">
        <span className="text-[var(--mute)]">עסקאות שסגרת ({closed.length})</span>
        <span className="mono font-semibold" dir="ltr" style={{ color: total >= 0 ? 'var(--up)' : 'var(--down)' }}>
          {usd(total)}
        </span>
      </div>
      <ul className="mt-1.5 space-y-1">
        {closed.slice(0, 5).map((c, i) => (
          <li key={i} className="flex items-center justify-between gap-2 text-[11.5px] text-[var(--dim)]">
            <span dir="ltr" className="mono">
              {c.symbol} {c.dir === 'long' ? '▲' : '▼'} {c.entry.toFixed(2)} → {c.exit.toFixed(2)}
            </span>
            <span className="mono" dir="ltr" style={{ color: c.pnl >= 0 ? 'var(--up)' : 'var(--down)' }}>
              {usd(c.pnl)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )

  if (open) {
    return (
      <section className="card rise mb-3 p-4" aria-label="העסקה שלי">
        <h2 className="text-[15px] font-semibold">
          העסקה שלי ב-<span dir="ltr">{symbol}</span>
        </h2>
        <div className="seg mt-3 w-full" role="group" aria-label="כיוון העסקה">
          <button className="flex-1" onClick={() => pickDir('long')} aria-pressed={dir === 'long'}>
            קניתי (לונג)
          </button>
          <button className="flex-1" onClick={() => pickDir('short')} aria-pressed={dir === 'short'}>
            מכרתי בחסר (שורט)
          </button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <Field label="מחיר הכניסה שלי" value={entry} onChange={setEntry} placeholder="113.00" />
          <Field label="כמה כסף שמתי ($)" value={amount} onChange={setAmount} placeholder="100" />
          <Field label="סטופ (יציאה בהפסד)" value={stop} onChange={setStop} placeholder="לא חובה" />
          <Field label="יעד (לקיחת רווח)" value={target} onChange={setTarget} placeholder="לא חובה" />
        </div>
        {setup && setup.dir === dir && <p className="mt-2 text-[11.5px] text-[var(--mute)]">הסטופ והיעד מולאו לפי הסטאפ שעל המסך. אפשר לשנות.</p>}
        {error && <p className="mt-2 text-[12.5px] text-[var(--down)]">{error}</p>}
        <div className="mt-3 flex gap-2">
          <button onClick={save} className="btn btn-primary flex-1 px-4 py-2.5 text-[13.5px]">
            שמור ועקוב
          </button>
          <button onClick={() => setOpen(false)} className="btn px-4 py-2.5 text-[13px]">
            ביטול
          </button>
        </div>
      </section>
    )
  }

  if (!position) {
    return (
      <section className="card rise mb-3 p-4" aria-label="העסקה שלי">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[14px] font-semibold">נכנסת לעסקה?</h2>
            <p className="mt-0.5 text-[12px] leading-snug text-[var(--dim)]">רשום את המחיר והסכום, והמערכת תעקוב אחרי הרווח וההפסד שלך בזמן אמת.</p>
          </div>
          <button onClick={() => start(systemDir ?? 'long')} disabled={price == null} className="btn shrink-0 px-4 py-2 text-[13px] font-medium disabled:opacity-40">
            רשום עסקה
          </button>
        </div>
        {price == null && <p className="mt-2 text-[11.5px] text-[var(--amber)]">מעקב אחרי עסקה דורש גרף חי — הקלד שם של מניה במקום צילום מסך.</p>}
        {history}
      </section>
    )
  }

  const v = price != null ? viewPosition(position, price, systemDir) : null
  const up = (v?.pnl ?? 0) >= 0
  return (
    <section className="card rise mb-3 p-4" aria-label="העסקה שלי" style={v && (v.state === 'stop-hit' || v.state === 'target-hit') ? { borderColor: STATE_COLOR[v.state] } : undefined}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[14px] font-semibold">
          העסקה שלי · {position.dir === 'long' ? 'קנייה' : 'שורט'} ב-
          <span className="mono" dir="ltr">
            {position.entry.toFixed(2)}
          </span>
        </h2>
        <button onClick={() => start(position.dir, position)} className="text-[11.5px] text-[var(--mute)] underline-offset-2 hover:underline">
          עריכה
        </button>
      </div>
      {v && price != null ? (
        <>
          <div className="mt-2 flex items-baseline gap-3" dir="ltr" style={{ justifyContent: 'flex-end' }}>
            <span className="mono text-[30px] font-semibold leading-none" style={{ color: up ? 'var(--up)' : 'var(--down)' }}>
              {usd(v.pnl)}
            </span>
            <span className="mono text-[13px]" style={{ color: up ? 'var(--up)' : 'var(--down)' }}>
              {v.ret >= 0 ? '+' : '−'}
              {Math.abs(v.ret * 100).toFixed(2)}%
            </span>
          </div>
          <p className="mt-1 text-[11.5px] text-[var(--mute)]">
            <span className="mono" dir="ltr">
              {v.units.toLocaleString('en-US', { maximumFractionDigits: 4 })}
            </span>{' '}
            יחידות · השקעה{' '}
            <span className="mono" dir="ltr">
              ${position.amount.toFixed(2)}
            </span>{' '}
            · מחיר עכשיו{' '}
            <span className="mono" dir="ltr">
              {price.toFixed(2)}
            </span>
          </p>
          <div className="card-2 mt-3 px-3 py-2.5">
            <div className="text-[13px] font-semibold" style={{ color: STATE_COLOR[v.state] === 'var(--dim)' ? 'var(--text)' : STATE_COLOR[v.state] }}>
              {v.title}
            </div>
            <p className="mt-0.5 text-[12px] leading-relaxed text-[var(--dim)]">{v.text}</p>
          </div>
          <button onClick={() => onClose(price)} className="btn mt-3 w-full px-4 py-2 text-[13px] font-medium">
            סגרתי את העסקה במחיר הנוכחי
          </button>
        </>
      ) : (
        <p className="mt-2 text-[12.5px] text-[var(--amber)]">אין כרגע מחיר חי, אז אי אפשר לחשב רווח והפסד.</p>
      )}
      {history}
    </section>
  )
}
