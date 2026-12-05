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
  const [remote, setRemote] = useState<{ q: string; list: Instrument[] } | null>(null)
  const local = open ? searchInstruments(q, 8) : []
  const term = q.trim()
  // the built-in list first, then any other US stock found by the live search
  const extra = remote && remote.q === term ? remote.list.filter((r) => !local.some((l) => l.symbol === r.symbol)) : []
  // an exact ticker always wins; then tickers that start with the text, then the live search, then name matches
  const up = term.toUpperCase()
  const rank = (i: Instrument, isLocal: boolean) => (i.symbol === up ? 0 : !isLocal ? 2 : i.symbol.startsWith(up) ? 1 : 3)
  const results = [...local.map((i) => ({ i, r: rank(i, true) })), ...extra.map((i) => ({ i, r: rank(i, false) }))]
    .sort((a, b) => a.r - b.r)
    .map((x) => x.i)
    .slice(0, 8)
  const enterWaiting = useRef(false)
  const pickRef = useRef<(i: Instrument) => void>(() => {})
  const searching = open && term.length > 0 && (!remote || remote.q !== term)

  useEffect(() => {
    if (!open || !term) return
    const ctl = new AbortController()
    const timer = setTimeout(() => {
      fetch(`/api/trader/search?q=${encodeURIComponent(term)}`, { signal: ctl.signal })
        .then((r) => r.json())
        .then((j: { results?: Instrument[] }) => {
          const list = Array.isArray(j.results) ? j.results : []
          setRemote({ q: term, list })
          // Enter was pressed before the live search answered: open the exact ticker if it exists
          if (enterWaiting.current) {
            enterWaiting.current = false
            const exact = list.find((r) => r.symbol === term.toUpperCase())
            if (exact) {
              pickRef.current(exact)
              box.current?.querySelector('input')?.blur()
            }
          }
        })
        .catch(() => {
          if (!ctl.signal.aborted) setRemote({ q: term, list: [] })
        })
    }, 250)
    return () => {
      clearTimeout(timer)
      ctl.abort()
    }
  }, [open, term])

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const pick = (i: Instrument) => {
    enterWaiting.current = false
    onPick(i)
    setOpen(false)
    setQ('')
  }
  pickRef.current = pick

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
          enterWaiting.current = false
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
          } else if (e.key === 'Enter') {
            // while the live search is still running, the first row may not be the ticker that was typed
            if (searching && hi === 0 && results[0]?.symbol !== up) {
              enterWaiting.current = true
              return
            }
            if (!results[hi]) return
            pick(results[hi])
            ;(e.target as HTMLInputElement).blur()
          } else if (e.key === 'Escape') {
            setOpen(false)
            ;(e.target as HTMLInputElement).blur()
          }
        }}
        className="field mono w-[130px] rounded-[3px] px-3 py-1.5 text-[14px] font-semibold uppercase tracking-wide placeholder:font-normal placeholder:normal-case placeholder:text-[var(--mute)]"
      />
      {open && (
        <div className="absolute left-0 top-full z-50 mt-1 w-[300px] overflow-hidden pop rounded-md border border-[var(--line-strong)] bg-[#191d25] shadow-2xl shadow-black/70">
          {results.length === 0 ? (
            <div className="px-3 py-3 text-right text-[13px] text-[var(--dim)]" dir="rtl">
              {searching ? 'מחפש…' : 'לא נמצאה מניה כזו בבורסות בארה״ב. נסה את הסימול (למשל AAPL) או את שם החברה באנגלית.'}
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
