'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { JournalEntry } from './Live'

export type Toast = { id: number; title: string; body: string; tone: 'up' | 'down' | 'info' }

/** Two short tones; silent when the browser has not allowed audio yet. */
function beep(tone: Toast['tone']) {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    const ac = new AC()
    const notes = tone === 'down' ? [660, 440] : tone === 'up' ? [660, 880] : [740, 740]
    notes.forEach((f, i) => {
      const o = ac.createOscillator()
      const g = ac.createGain()
      o.frequency.value = f
      o.type = 'sine'
      g.gain.setValueAtTime(0.0001, ac.currentTime + i * 0.18)
      g.gain.exponentialRampToValueAtTime(0.18, ac.currentTime + i * 0.18 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + i * 0.18 + 0.16)
      o.connect(g).connect(ac.destination)
      o.start(ac.currentTime + i * 0.18)
      o.stop(ac.currentTime + i * 0.18 + 0.17)
    })
    setTimeout(() => ac.close().catch(() => {}), 800)
  } catch {
    /* no audio */
  }
}

type Inputs = {
  on: boolean
  symbol: string
  /** Live price of the symbol on screen, or null. */
  price: number | null
  buy: boolean
  journal: JournalEntry[]
  /** State of the user's own trade on this symbol. */
  posState: string | null
  levels: number[]
  onLevelHit: (level: number) => void
}

/**
 * Watches the symbol on screen and raises an alert when something the user is waiting for happens.
 * Works only while this tab is open: there is no server watching in the background.
 */
export function useAlerts({ on, symbol, price, buy, journal, posState, levels, onLevelHit }: Inputs) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const seq = useRef(0)
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), [])

  const raise = useCallback(
    (title: string, body: string, tone: Toast['tone']) => {
      const id = ++seq.current
      setToasts((t) => [...t.slice(-3), { id, title, body, tone }])
      setTimeout(() => dismiss(id), 15_000)
      beep(tone)
      try {
        if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body, tag: `kairos-${id}` })
      } catch {
        /* notifications unavailable */
      }
    },
    [dismiss],
  )

  // everything below compares with the previous value for the same symbol, so opening a symbol never fires by itself
  const prev = useRef<{ symbol: string; buy: boolean; price: number | null; posState: string | null; states: Map<string, string> } | null>(null)
  useEffect(() => {
    const states = new Map(journal.filter((e) => e.symbol === symbol).map((e) => [e.id, e.state]))
    const p = prev.current
    prev.current = { symbol, buy, price, posState, states }
    if (!on || !p || p.symbol !== symbol) return

    if (buy && !p.buy) raise(`${symbol}: לקנות`, 'כל בדיקות המערכת עברו עכשיו. בדוק את הכניסה, הסטופ והיעד לפני כל פעולה.', 'up')

    for (const e of journal) {
      if (e.symbol !== symbol) continue
      const was = p.states.get(e.id)
      const side = e.dir === 'long' ? 'לעלייה' : 'לירידה'
      if (was == null && e.state === 'waiting' && p.states.size + 1 === states.size) raise(`${symbol}: סטאפ חדש ${side}`, `כניסה ${e.entry.toFixed(2)} · סטופ ${e.stop.toFixed(2)} · יעד ${e.target.toFixed(2)}`, 'info')
      else if (was && was !== e.state && e.state === 'target') raise(`${symbol}: האיתות הגיע ליעד`, `איתות ${side} שהמערכת נתנה הגיע ליעד ${e.target.toFixed(2)}.`, 'up')
      else if (was && was !== e.state && e.state === 'stop') raise(`${symbol}: האיתות נעצר בסטופ`, `איתות ${side} שהמערכת נתנה נעצר בסטופ ${e.stop.toFixed(2)}.`, 'down')
    }

    if (posState !== p.posState) {
      if (posState === 'stop-hit') raise(`${symbol}: המחיר הגיע לסטופ שלך`, 'לפי התוכנית שקבעת — יוצאים עכשיו.', 'down')
      else if (posState === 'target-hit') raise(`${symbol}: המחיר הגיע ליעד שלך`, 'לפי התוכנית שקבעת — כאן לוקחים רווח.', 'up')
    }

    if (price != null && p.price != null && price !== p.price) {
      for (const lv of levels) {
        if ((p.price < lv && price >= lv) || (p.price > lv && price <= lv)) {
          raise(`${symbol}: המחיר חצה את ${lv.toFixed(2)}`, `המחיר עכשיו ${price.toFixed(2)}. ההתראה הזו הוסרה.`, 'info')
          onLevelHit(lv)
        }
      }
    }
  }, [on, symbol, price, buy, journal, posState, levels, onLevelHit, raise])

  return { toasts, dismiss }
}

const TONE = { up: 'var(--up)', down: 'var(--down)', info: 'var(--amber)' }

export function Toasts({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  if (toasts.length === 0) return null
  return (
    <div className="pointer-events-none fixed bottom-4 left-4 z-[300] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="pop pointer-events-auto rounded-md border bg-[#191d25] p-3.5 shadow-2xl shadow-black/70" style={{ borderColor: TONE[t.tone] }}>
          <div className="flex items-start justify-between gap-3">
            <div className="text-[13.5px] font-semibold" style={{ color: TONE[t.tone] }}>
              {t.title}
            </div>
            <button onClick={() => onDismiss(t.id)} aria-label="סגור התראה" className="text-[12px] text-[var(--mute)] hover:text-[var(--text)]">
              ✕
            </button>
          </div>
          <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--dim)]">{t.body}</p>
        </div>
      ))}
    </div>
  )
}

/** Bell button: switch alerts on, and add price levels to be told about for the symbol on screen. */
export function AlertsButton({
  on,
  onToggle,
  symbol,
  price,
  levels,
  onLevels,
}: {
  on: boolean
  onToggle: (on: boolean) => void
  symbol: string
  price: number | null
  levels: number[]
  onLevels: (levels: number[]) => void
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [perm, setPerm] = useState<string>('default')
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if ('Notification' in window) setPerm(Notification.permission)
    else setPerm('unsupported')
  }, [open])
  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  const toggle = async () => {
    const next = !on
    onToggle(next)
    // the browser's own permission prompt; without it alerts still show inside the page, with sound
    if (next && 'Notification' in window && Notification.permission === 'default') {
      try {
        setPerm(await Notification.requestPermission())
      } catch {
        /* prompt unavailable */
      }
    }
  }
  const add = () => {
    const v = Number(text)
    if (!(v > 0) || !Number.isFinite(v) || levels.length >= 8) return
    onLevels(Array.from(new Set([...levels, Math.round(v * 100) / 100])).sort((a, b) => a - b))
    setText('')
  }

  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="btn flex h-[32px] items-center gap-1.5 px-3 text-[12.5px] font-medium" title="התראות על סטאפ, יעד, סטופ ומחיר">
        <svg viewBox="0 0 24 24" className="h-[14px] w-[14px]" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={on ? { color: '#3d7fff' } : undefined}>
          <path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7 2.5 7h-17S6 15 6 9ZM10 20a2 2 0 0 0 4 0" />
        </svg>
        התראות
        {on && levels.length > 0 && <span className="mono text-[11px] text-[var(--mute)]">{levels.length}</span>}
      </button>
      {open && (
        <div className="pop absolute left-0 top-full z-[60] mt-2 w-[310px] rounded-md border border-[var(--line-strong)] bg-[#191d25] p-4 text-right shadow-2xl shadow-black/70" dir="rtl" role="dialog" aria-label="התראות">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span className="text-[14px] font-semibold">התראות פעילות</span>
            <input type="checkbox" checked={on} onChange={toggle} className="h-4 w-4 accent-[#3d7fff]" />
          </label>
          <ul className="mt-2.5 space-y-1 text-[12px] leading-snug text-[var(--dim)]">
            <li>· ההחלטה משתנה ל״לקנות״</li>
            <li>· המערכת מזהה סטאפ חדש, או שאיתות שלה מגיע ליעד או לסטופ</li>
            <li>· העסקה שרשמת מגיעה לסטופ או ליעד שלך</li>
            <li>· המחיר חוצה רמה שהגדרת כאן למטה</li>
          </ul>

          <div className="eyebrow mb-1.5 mt-3.5">
            התראת מחיר ל-<span dir="ltr">{symbol}</span>
          </div>
          <div className="flex gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value.replace(/[^\d.]/g, ''))}
              onKeyDown={(e) => e.key === 'Enter' && add()}
              inputMode="decimal"
              dir="ltr"
              placeholder={price != null ? price.toFixed(2) : 'מחיר'}
              aria-label="מחיר להתראה"
              className="field mono min-w-0 flex-1 px-3 py-2 text-[13.5px]"
            />
            <button onClick={add} disabled={!on || !text} className="btn px-3.5 py-2 text-[12.5px] disabled:opacity-40">
              הוסף
            </button>
          </div>
          {levels.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {levels.map((lv) => (
                <button key={lv} onClick={() => onLevels(levels.filter((x) => x !== lv))} className="card-2 mono rounded-[3px] px-2.5 py-1 text-[12px]" dir="ltr" title="הסר התראה">
                  {lv.toFixed(2)} ✕
                </button>
              ))}
            </div>
          )}

          <p className="mt-3 border-t border-[var(--line)] pt-2.5 text-[11px] leading-snug text-[var(--mute)]">
            ההתראות עובדות רק כשהאתר פתוח בדפדפן, ורק על המניה שעל המסך. הן לא מחליפות פקודת סטופ אצל הברוקר.
            {perm === 'denied' && ' הדפדפן חוסם התראות מערכת, אז הן יופיעו רק בתוך האתר עם צליל.'}
            {perm === 'unsupported' && ' הדפדפן הזה לא תומך בהתראות מערכת, אז הן יופיעו רק בתוך האתר עם צליל.'}
          </p>
        </div>
      )}
    </div>
  )
}
