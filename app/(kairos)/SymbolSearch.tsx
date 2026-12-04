'use client'

import { useEffect, useRef, useState } from 'react'
import type { Instrument } from '@/lib/trader/types'
import { searchInstruments } from '@/lib/trader/symbols'

const KIND: Record<Instrument['kind'], string> = { stock: 'מניה', etf: 'ETF', future: 'חוזה', index: 'מדד' }

export default function SymbolSearch({ value, onPick }: { value: string; onPick: (i: Instrument) => void }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const results = open ? searchInstruments(q, 8) : []

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const pick = (i: Instrument) => {
    onPick(i)
    setOpen(false)
    setQ('')
  }

  return (
    <div ref={box} className="relative" dir="ltr">
      <input
        aria-label="חיפוש סימול"
        value={open ? q : value}
        placeholder="AAPL, QQQ, NQ…"
        spellCheck={false}
        onFocus={() => {
          setOpen(true)
          setQ('')
          setHi(0)
        }}
        onChange={(e) => {
          setQ(e.target.value)
          setHi(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setHi((h) => Math.min(h + 1, results.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setHi((h) => Math.max(h - 1, 0))
          } else if (e.key === 'Enter' && results[hi]) {
            pick(results[hi])
            ;(e.target as HTMLInputElement).blur()
          } else if (e.key === 'Escape') {
            setOpen(false)
            ;(e.target as HTMLInputElement).blur()
          }
        }}
        className="field mono w-[150px] rounded-full px-4 py-2 text-[15px] font-semibold uppercase tracking-wide placeholder:font-normal placeholder:normal-case placeholder:text-[var(--mute)]"
      />
      {open && (
        <div className="absolute left-0 top-full z-50 mt-1 w-[300px] overflow-hidden pop rounded-2xl border border-[var(--line-strong)] bg-[#1c1c1f] shadow-2xl shadow-black/70">
          {results.length === 0 ? (
            <div className="px-3 py-3 text-right text-[13px] text-[var(--dim)]" dir="rtl">
              הסימול לא ברשימה. נתמכות מניות S&amp;P 500 ו-NASDAQ-100, וגם SPY, QQQ, ES, NQ.
            </div>
          ) : (
            results.map((r, i) => (
              <button
                key={r.symbol}
                onMouseDown={(e) => {
                  e.preventDefault()
                  pick(r)
                }}
                onMouseEnter={() => setHi(i)}
                className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left ${i === hi ? 'bg-[rgba(255,255,255,0.07)]' : ''}`}
              >
                <span className="w-16 shrink-0 mono text-[13px] font-bold text-[var(--text)]">{r.symbol}</span>
                <span className="flex-1 truncate text-[12px] text-[var(--dim)]" dir="auto">
                  {r.name === r.symbol ? '' : r.name}
                </span>
                <span className="shrink-0 text-[11px] text-[var(--mute)]">{KIND[r.kind]}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
