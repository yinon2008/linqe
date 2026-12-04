'use client'

import { useState } from 'react'
import type { Dir, Setup } from '@/lib/trader/types'
import { dailyLossLimit, dayPnl, tradeStats, validPosition, viewPosition } from '@/lib/trader/position'
import { nyParts } from '@/lib/trader/time'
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
  account,
  riskPct,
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
  /** Account size and risk per trade (percent) from the settings, for sizing and the daily loss limit. */
  account: number
  riskPct: number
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
  const stats = tradeStats(closed)
  const dateOf = (t: number) => nyParts(t).date
  const today = dayPnl(closed, dateOf(Math.floor(Date.now() / 1000)), dateOf)
  const limit = dailyLossLimit(account, riskPct)
  const stopped = limit > 0 && today <= -limit
  const guard = stopped && (
    <div className="mt-3 rounded-xl px-3 py-2.5" style={{ border: '1px solid var(--down)' }}>
      <div className="text-[13px] font-semibold text-[var(--down)]">הגעת לגבול ההפסד היומי — עוצרים להיום</div>
      <p className="mt-0.5 text-[12px] leading-relaxed text-[var(--dim)]">
        הפסדת היום{' '}
        <span className="mono" dir="ltr">
          {'$' + Math.abs(today).toFixed(2)}
        </span>
        , יותר משלוש פעמים הסיכון שקבעת לעסקה (
        <span className="mono" dir="ltr">
          {'$' + limit.toFixed(2)}
        </span>
        ). עסקה נוספת עכשיו היא בדרך כלל ניסיון להחזיר הפסד, וכך יום רע הופך ליום הרסני.
      </p>
    </div>
  )

  // sizing from the user's own risk setting: how much money fits this entry and stop
  const eNum = Number(entry)
  const sNum = Number(stop)
  const aNum = Number(amount)
  const riskBudget = (account * riskPct) / 100
  const dist = eNum > 0 && stop.trim() !== '' && sNum > 0 ? Math.abs(eNum - sNum) : 0
  const fit = dist > 0 && riskBudget > 0 ? Math.min(account, (riskBudget / dist) * eNum) : 0
  const lossAtStop = dist > 0 && aNum > 0 ? (aNum / eNum) * dist : 0
  const history = closed.length > 0 && (
    <div className="mt-3 border-t border-[var(--line)] pt-2.5">
      <div className="flex items-baseline justify-between text-[12px]">
        <span className="text-[var(--mute)]">עסקאות שסגרת ({closed.length})</span>
        <span className="mono font-semibold" dir="ltr" style={{ color: total >= 0 ? 'var(--up)' : 'var(--down)' }}>
          {usd(total)}
        </span>
      </div>
      {stats && stats.n >= 3 && (
        <div className="mt-2 grid grid-cols-3 gap-2 text-center">
          <div className="card-2 px-1 py-1.5">
            <div className="mono text-[13px] font-semibold" dir="ltr">
              {Math.round(stats.winRate * 100)}%
            </div>
            <div className="text-[10.5px] text-[var(--mute)]">עסקאות ברווח</div>
          </div>
          <div className="card-2 px-1 py-1.5">
            <div className="mono text-[13px] font-semibold" dir="ltr">
              {'$' + stats.avgWin.toFixed(0)} / {'$' + Math.abs(stats.avgLoss).toFixed(0)}
            </div>
            <div className="text-[10.5px] text-[var(--mute)]">רווח / הפסד ממוצע</div>
          </div>
          <div className="card-2 px-1 py-1.5">
            <div className="mono text-[13px] font-semibold" dir="ltr" style={{ color: stats.expectancy >= 0 ? 'var(--up)' : 'var(--down)' }}>
              {usd(stats.expectancy)}
            </div>
            <div className="text-[10.5px] text-[var(--mute)]">ממוצע לעסקה</div>
          </div>
        </div>
      )}
      {today !== 0 && (
        <div className="mt-2 flex items-baseline justify-between text-[12px]">
          <span className="text-[var(--mute)]">היום{limit > 0 ? ' (גבול הפסד יומי $' + limit.toFixed(0) + ')' : ''}</span>
          <span className="mono font-semibold" dir="ltr" style={{ color: today >= 0 ? 'var(--up)' : 'var(--down)' }}>
            {usd(today)}
          </span>
        </div>
      )}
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
        {fit > 0 && (
          <div className="card-2 mt-2.5 flex items-center justify-between gap-3 px-3 py-2">
            <p className="text-[12px] leading-snug text-[var(--dim)]">
              לפי סיכון של {riskPct}% מחשבון של{' '}
              <span className="mono" dir="ltr">
                {'$' + account.toLocaleString('en-US')}
              </span>
              , הסכום שמתאים לסטופ הזה הוא{' '}
              <span className="mono font-semibold text-[var(--text)]" dir="ltr">
                {'$' + fit.toFixed(2)}
              </span>
              .
            </p>
            <button onClick={() => setAmount(fit.toFixed(2))} className="btn shrink-0 px-3 py-1.5 text-[12px]">
              מלא
            </button>
          </div>
        )}
        {lossAtStop > 0 && (
          <p className="mt-2 text-[12px]" style={{ color: riskBudget > 0 && lossAtStop > riskBudget * 1.05 ? 'var(--down)' : 'var(--dim)' }}>
            אם הסטופ ייפגע תפסיד{' '}
            <span className="mono" dir="ltr">
              {'$' + lossAtStop.toFixed(2)}
            </span>
            {account > 0 && (
              <>
                {' '}
                (
                <span className="mono" dir="ltr">
                  {((lossAtStop / account) * 100).toFixed(1)}%
                </span>{' '}
                מהחשבון)
              </>
            )}
            {riskBudget > 0 && lossAtStop > riskBudget * 1.05 && ' — יותר מהסיכון שקבעת לעסקה.'}
          </p>
        )}
        {stop.trim() === '' && <p className="mt-2 text-[12px] text-[var(--amber)]">בלי סטופ אי אפשר לחשב כמה אתה מסכן.</p>}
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
        {guard}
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
