'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Candle, Ctx, Instrument, Timeframe } from '@/lib/trader/types'
import { TIMEFRAMES } from '@/lib/trader/types'
import { confluence, runStrategy } from '@/lib/trader/strategies/index'
import { findInstrument } from '@/lib/trader/symbols'
import { nyParts } from '@/lib/trader/time'
import Chart from './Chart'
import Panel from './Panel'
import type { Settings } from './Panel'
import SymbolSearch from './SymbolSearch'
import ScreenshotImport from './ScreenshotImport'
import type { ImportResult } from './ScreenshotImport'

type Data = { instrument: Instrument; tf: Timeframe; candles: Candle[]; htf: Candle[] | null; fetchedAt: number }

const TF_LABEL: Record<Timeframe, string> = { '1m': '1 דק׳', '5m': '5 דק׳', '15m': '15 דק׳', '1h': 'שעה', '1d': 'יומי' }
const STORE = 'trader.settings'
const IMAGE_INSTRUMENT: Instrument = { symbol: 'צילום מסך', name: 'צילום מסך', kind: 'stock', yahoo: '' }
const DEFAULT: Instrument = findInstrument('QQQ') as Instrument

export default function TraderPage() {
  const [instrument, setInstrument] = useState<Instrument>(DEFAULT)
  const [tf, setTf] = useState<Timeframe>('5m')
  const [data, setData] = useState<Data | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [strategyId, setStrategyId] = useState('tjr')
  const [settings, setSettings] = useState<Settings>({ account: 10000, riskPct: 1 })
  const [image, setImage] = useState<ImportResult | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [pasted, setPasted] = useState<File | null>(null)
  const reqId = useRef(0)
  const [loaded, setLoaded] = useState(false)

  // settings persistence
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE)
      if (!raw) return
      const s = JSON.parse(raw) as Partial<Settings & { symbol: string; tf: Timeframe; strategyId: string }>
      if (typeof s.account === 'number' && typeof s.riskPct === 'number') setSettings({ account: s.account, riskPct: s.riskPct })
      const inst = s.symbol ? findInstrument(s.symbol) : undefined
      if (inst) setInstrument(inst)
      if (s.tf && TIMEFRAMES.includes(s.tf)) setTf(s.tf)
      if (typeof s.strategyId === 'string') setStrategyId(s.strategyId)
    } catch {
      /* ignore corrupt settings */
    }
    setLoaded(true)
  }, [])
  useEffect(() => {
    if (!loaded) return // do not overwrite saved settings with defaults before they are read
    try {
      localStorage.setItem(STORE, JSON.stringify({ ...settings, symbol: instrument.symbol, tf, strategyId }))
    } catch {
      /* storage unavailable */
    }
  }, [loaded, settings, instrument, tf, strategyId])

  const fetchData = useCallback(async (inst: Instrument, frame: Timeframe, quiet: boolean) => {
    const id = ++reqId.current
    if (!quiet) {
      setLoading(true)
      setError('')
    }
    try {
      const res = await fetch(`/api/trader/candles?symbol=${encodeURIComponent(inst.symbol)}&tf=${frame}`)
      const json = await res.json()
      if (id !== reqId.current) return
      if (!res.ok) throw new Error(json?.error || 'שגיאה במשיכת הנתונים.')
      setData(json as Data)
      setError('')
    } catch (e) {
      if (id !== reqId.current) return
      if (!quiet) {
        setData(null)
        setError(e instanceof Error ? e.message : 'שגיאה במשיכת הנתונים.')
      }
    } finally {
      if (id === reqId.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData(instrument, tf, false)
  }, [instrument, tf, fetchData])

  // auto refresh once a minute (the server caches for 30 s, and only closed candles come back)
  useEffect(() => {
    if (image) return
    const timer = setInterval(() => {
      if (!document.hidden) fetchData(instrument, tf, true)
    }, 60_000)
    return () => clearInterval(timer)
  }, [image, instrument, tf, fetchData])

  // Ctrl+V anywhere opens the screenshot import with the pasted image
  useEffect(() => {
    if (importOpen) return
    const onPaste = (e: ClipboardEvent) => {
      const f = Array.from(e.clipboardData?.items ?? []).find((i) => i.type.startsWith('image/'))?.getAsFile()
      if (f) {
        setPasted(f)
        setImportOpen(true)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [importOpen])

  const ctx = useMemo<Ctx | null>(() => {
    if (image) return { candles: image.candles, htf: null, tf: '5m', kind: 'stock', hasTime: false, hasVolume: false }
    if (!data) return null
    return {
      candles: data.candles,
      htf: data.htf,
      tf: data.tf,
      kind: data.instrument.kind,
      hasTime: true,
      hasVolume: data.candles.some((c) => (c.v ?? 0) > 0),
    }
  }, [image, data])

  const analysis = useMemo(() => (ctx && strategyId !== 'all' ? runStrategy(strategyId, ctx) : null), [ctx, strategyId])
  const all = useMemo(() => (ctx && strategyId === 'all' ? confluence(ctx) : null), [ctx, strategyId])

  const showPrices = image ? image.calibrated : true
  const last = data?.candles[data.candles.length - 1]
  const updated = useMemo(() => {
    if (!last) return ''
    const p = nyParts(last.t)
    return `${p.date.slice(8, 10)}/${p.date.slice(5, 7)} ${String(Math.floor(p.minutes / 60)).padStart(2, '0')}:${String(p.minutes % 60).padStart(2, '0')}`
  }, [last])

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[#1c2330] bg-[#0f131b] px-3 py-2.5">
        <div className="flex items-center gap-2 pl-1">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#f5b74a] text-[15px] font-black text-[#0b0e14]">ג</span>
          <span className="hidden text-[15px] font-bold sm:inline">מנתח גרפים</span>
        </div>

        {image ? (
          <div className="flex items-center gap-2 rounded-lg border border-[#232b3a] bg-[#0b0e14] px-3 py-1.5 text-[13px]">
            <span className="font-semibold">צילום מסך</span>
            <span className="text-[#8a93a6]">{image.candles.length} נרות · {image.calibrated ? 'מכויל' : 'בלי מחירים'}</span>
            <button onClick={() => setImage(null)} className="mr-1 text-[#5aa9ff] hover:underline">
              חזרה לסימול
            </button>
          </div>
        ) : (
          <>
            <SymbolSearch value={instrument.symbol} onPick={setInstrument} />
            <div className="flex overflow-hidden rounded-lg border border-[#232b3a]">
              {TIMEFRAMES.map((t) => (
                <button
                  key={t}
                  onClick={() => setTf(t)}
                  className={`px-2.5 py-2 text-[12.5px] font-medium ${t === tf ? 'bg-[#5aa9ff]/20 text-[#8cc4ff]' : 'text-[#aeb6c6] hover:bg-[#151b26]'}`}
                >
                  {TF_LABEL[t]}
                </button>
              ))}
            </div>
            <span className="hidden text-[12.5px] text-[#8a93a6] md:inline" dir="auto">
              {instrument.name !== instrument.symbol ? instrument.name : ''}
            </span>
          </>
        )}

        <div className="mr-auto flex items-center gap-2.5">
          {!image && (
            <span className="hidden text-[11.5px] leading-tight text-[#6b7487] xl:inline">
              נתונים מ-Yahoo, עשויים להתעכב עד 15 דק׳ · רק נרות סגורים · שעון ניו יורק{updated && ` · נר אחרון ${updated}`}
            </span>
          )}
          {!image && (
            <button
              onClick={() => fetchData(instrument, tf, false)}
              disabled={loading}
              title="רענן נתונים"
              className="rounded-lg border border-[#232b3a] px-2.5 py-2 text-[13px] text-[#c8cedb] hover:border-[#3a4558] disabled:opacity-50"
            >
              {loading ? '…' : '↻'}
            </button>
          )}
          <button
            onClick={() => {
              setPasted(null)
              setImportOpen(true)
            }}
            className="rounded-lg bg-[#f5b74a] px-3.5 py-2 text-[13px] font-bold text-[#0b0e14] hover:bg-[#ffc864]"
          >
            העלאת צילום מסך
          </button>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        <div className="relative h-[58vh] shrink-0 lg:order-2 lg:h-auto lg:min-w-0 lg:flex-1">
          {ctx ? (
            <Chart
              candles={ctx.candles}
              annotations={analysis?.annotations ?? []}
              setup={analysis?.setup ?? null}
              hasTime={ctx.hasTime}
              showPrices={showPrices}
              tf={ctx.tf}
              resetKey={image ? `img-${image.candles.length}-${image.calibrated}` : `${data?.instrument.symbol}-${data?.tf}`}
            />
          ) : (
            <div className="flex h-full items-center justify-center px-6 text-center text-[14px] text-[#8a93a6]">
              {error ? (
                <div>
                  <p className="mb-3 text-[#f0556a]">{error}</p>
                  <button onClick={() => fetchData(instrument, tf, false)} className="rounded-lg border border-[#232b3a] px-4 py-2 text-[#e6e9ef] hover:border-[#3a4558]">
                    נסה שוב
                  </button>
                </div>
              ) : (
                'טוען נתונים…'
              )}
            </div>
          )}
          {ctx && loading && <div className="absolute left-3 top-9 rounded bg-[#131822] px-2 py-1 text-[11px] text-[#8a93a6]">מעדכן…</div>}
          {image && !image.calibrated && (
            <div className="absolute bottom-8 right-3 rounded-md bg-[#131822]/90 px-2.5 py-1.5 text-[11.5px] text-[#f5cf8a]">בלי כיול מחיר — הסקאלה לא אמיתית</div>
          )}
        </div>
        <div className="shrink-0 lg:order-1 lg:h-full lg:w-[390px] lg:border-l lg:border-[#1c2330]">
          <Panel
            ctx={ctx}
            strategyId={strategyId}
            onStrategy={setStrategyId}
            analysis={analysis}
            all={all}
            instrument={image ? IMAGE_INSTRUMENT : (data?.instrument ?? instrument)}
            settings={settings}
            onSettings={setSettings}
            showPrices={showPrices}
          />
        </div>
      </main>

      {importOpen && (
        <ScreenshotImport
          file={pasted}
          onClose={() => setImportOpen(false)}
          onDone={(r) => {
            setImage(r)
            setImportOpen(false)
          }}
        />
      )}
    </div>
  )
}
