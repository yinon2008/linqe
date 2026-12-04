'use client'

import { useEffect, useRef, useState } from 'react'

export type ChartColors = { up: string; down: string; bg: string }

export const DEFAULT_COLORS: ChartColors = { up: '#c5ee4f', down: '#ff8f85', bg: '#151517' }

const PRESETS: { name: string; up: string; down: string }[] = [
  { name: 'KAIROS', up: '#c5ee4f', down: '#ff8f85' },
  { name: 'קלאסי (ירוק / אדום)', up: '#26a69a', down: '#ef5350' },
  { name: 'כחול / כתום', up: '#4aa3ff', down: '#ff9f43' },
  { name: 'לבן / אפור', up: '#f4f4f5', down: '#77777f' },
]
const BACKGROUNDS: { name: string; bg: string }[] = [
  { name: 'פחם', bg: '#151517' },
  { name: 'שחור', bg: '#000000' },
  { name: 'כחול לילה', bg: '#0f1626' },
  { name: 'בהיר', bg: '#ffffff' },
]

const HEX = /^#[0-9a-fA-F]{6}$/
export function validColors(c: unknown): c is ChartColors {
  const x = c as Partial<ChartColors> | null
  return !!x && typeof x.up === 'string' && typeof x.down === 'string' && typeof x.bg === 'string' && HEX.test(x.up) && HEX.test(x.down) && HEX.test(x.bg)
}

/** Palette button with a small panel: ready-made candle colours, free colour pickers and chart background. */
export function ChartLook({ colors, onChange }: { colors: ChartColors; onChange: (c: ChartColors) => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // close only this panel: Escape must not also leave the big chart behind it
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

  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} title="צבעי הגרף" aria-label="צבעי הגרף" className="btn flex h-[34px] w-[34px] items-center justify-center">
        <svg viewBox="0 0 24 24" className="h-[16px] w-[16px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-.9 2-1.9 0-1.3-1-1.6-1-2.8 0-1 .8-1.8 1.9-1.8H17a4 4 0 0 0 4-4c0-4.2-4-7.5-9-7.5Z" />
          <circle cx="7.5" cy="11.5" r="1" fill="currentColor" />
          <circle cx="11" cy="7.5" r="1" fill="currentColor" />
          <circle cx="15.5" cy="8.5" r="1" fill="currentColor" />
        </svg>
      </button>
      {open && (
        <div className="pop absolute left-0 top-full z-50 mt-2 w-[270px] rounded-2xl border border-[var(--line-strong)] bg-[#1c1c1f] p-3.5 text-right shadow-2xl shadow-black/70" dir="rtl" role="dialog" aria-label="צבעי הגרף">
          <div className="eyebrow mb-2">צבעי הנרות</div>
          <div className="space-y-1">
            {PRESETS.map((p) => {
              const on = same(p.up, colors.up) && same(p.down, colors.down)
              return (
                <button
                  key={p.name}
                  onClick={() => onChange({ ...colors, up: p.up, down: p.down })}
                  aria-pressed={on}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-[13px] ${on ? 'bg-[rgba(255,255,255,0.09)] text-[var(--text)]' : 'text-[var(--dim)] hover:bg-[rgba(255,255,255,0.05)]'}`}
                >
                  <span>{p.name}</span>
                  <span className="flex gap-1" dir="ltr">
                    <span className="h-4 w-2.5 rounded-sm" style={{ background: p.up }} />
                    <span className="h-4 w-2.5 rounded-sm" style={{ background: p.down }} />
                  </span>
                </button>
              )
            })}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="flex items-center justify-between gap-2 rounded-xl bg-[rgba(255,255,255,0.05)] px-2.5 py-2 text-[12.5px] text-[var(--dim)]">
              נר עולה
              <input type="color" value={colors.up} onChange={(e) => onChange({ ...colors, up: e.target.value })} aria-label="צבע נר עולה" className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0" />
            </label>
            <label className="flex items-center justify-between gap-2 rounded-xl bg-[rgba(255,255,255,0.05)] px-2.5 py-2 text-[12.5px] text-[var(--dim)]">
              נר יורד
              <input type="color" value={colors.down} onChange={(e) => onChange({ ...colors, down: e.target.value })} aria-label="צבע נר יורד" className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0" />
            </label>
          </div>

          <div className="eyebrow mb-2 mt-3.5">רקע הגרף</div>
          <div className="flex gap-2">
            {BACKGROUNDS.map((b) => (
              <button
                key={b.bg}
                onClick={() => onChange({ ...colors, bg: b.bg })}
                aria-pressed={same(b.bg, colors.bg)}
                title={b.name}
                aria-label={`רקע ${b.name}`}
                className="h-8 flex-1 rounded-xl border"
                style={{ background: b.bg, borderColor: same(b.bg, colors.bg) ? '#d9f24f' : 'rgba(255,255,255,0.18)', borderWidth: same(b.bg, colors.bg) ? 2 : 1 }}
              />
            ))}
          </div>

          <button onClick={() => onChange(DEFAULT_COLORS)} className="mt-3 w-full text-center text-[12px] text-[var(--mute)] underline-offset-2 hover:underline">
            חזרה לצבעי ברירת המחדל
          </button>
        </div>
      )}
    </div>
  )
}
