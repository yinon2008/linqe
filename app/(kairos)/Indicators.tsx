'use client'

import { useEffect, useRef, useState } from 'react'
import type { OverlayFlags } from '@/lib/trader/overlays'

const ROWS: { key: keyof OverlayFlags; name: string; note: string; color: string }[] = [
  { key: 'volume', name: 'נפח מסחר', note: 'עמודות בתחתית הגרף', color: '#8e8e96' },
  { key: 'levels', name: 'רמות מפתח', note: 'שיא, שפל וסגירה של אתמול, פתיחת היום וטרום-מסחר', color: '#8e8e96' },
  { key: 'vwap', name: 'VWAP', note: 'המחיר הממוצע של היום לפי נפח', color: '#f472b6' },
  { key: 'ema9', name: 'EMA 9', note: 'ממוצע נע מהיר', color: '#9ec1ff' },
  { key: 'ema21', name: 'EMA 21', note: 'ממוצע נע בינוני', color: '#f2c46d' },
  { key: 'ema200', name: 'EMA 200', note: 'המגמה הארוכה', color: '#c4b5fd' },
  { key: 'bb', name: 'רצועות בולינגר', note: 'טווח התנודה הרגיל של המחיר', color: '#8e8e96' },
]

/** Button with a small panel of switches for what is drawn on the chart. */
export function Indicators({ flags, onChange }: { flags: OverlayFlags; onChange: (f: OverlayFlags) => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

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

  const on = ROWS.filter((r) => flags[r.key]).length
  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} title="מדדים על הגרף" aria-label="מדדים על הגרף" className="btn flex h-[34px] items-center justify-center gap-1.5 px-3 text-[12.5px]">
        <svg viewBox="0 0 24 24" className="h-[15px] w-[15px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 17l5-6 4 4 8-10M3 21h18" />
        </svg>
        מדדים
        {on > 0 && <span className="mono text-[11px] text-[var(--mute)]">{on}</span>}
      </button>
      {open && (
        <div className="pop absolute left-0 top-full z-50 mt-2 w-[290px] rounded-2xl border border-[var(--line-strong)] bg-[#1c1c1f] p-2 text-right shadow-2xl shadow-black/70" dir="rtl" role="dialog" aria-label="מדדים על הגרף">
          {ROWS.map((r) => (
            <label key={r.key} className="flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 hover:bg-[rgba(255,255,255,0.05)]">
              <input type="checkbox" checked={flags[r.key]} onChange={(e) => onChange({ ...flags, [r.key]: e.target.checked })} className="h-4 w-4 accent-[#d9f24f]" />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium text-[var(--text)]">{r.name}</span>
                <span className="block text-[11.5px] leading-snug text-[var(--mute)]">{r.note}</span>
              </span>
              <span className="h-[3px] w-5 shrink-0 rounded-full" style={{ background: r.color }} />
            </label>
          ))}
          <p className="px-2.5 pb-1 pt-2 text-[11px] leading-snug text-[var(--mute)]">המדדים הם עזר ויזואלי. ״לקנות / לא לקנות״ נקבע רק לפי חוקי השיטה ובדיקת העבר.</p>
        </div>
      )}
    </div>
  )
}
