'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Analysis, Candle, Ctx, Instrument, Timeframe } from '@/lib/trader/types'
import { TIMEFRAMES } from '@/lib/trader/types'
import { confluence } from '@/lib/trader/strategies/index'
import { marketPulse, overall } from '@/lib/trader/insight'
import { findInstrument } from '@/lib/trader/symbols'
import { nyParts } from '@/lib/trader/time'
import Chart from './Chart'
import Panel from './Panel'
import type { Settings } from './Panel'
import SymbolSearch from './SymbolSearch'
import ScreenshotImport from './ScreenshotImport'
import type { ImportResult } from './ScreenshotImport'
import { Glossary, Radar, Welcome } from './Overlays'

type Data = { instrument: Instrument; tf: Timeframe; candles: Candle[]; htf: Candle[] | null; fetchedAt: number }

const TF_LABEL: Record<Timeframe, string> = { '1m': '1 דק׳', '5m': '5 דק׳', '15m': '15 דק׳', '1h': 'שעה', '1d': 'יומי' }
const STORE = 'trader.settings'
const SEEN = 'trader.welcome'
const IMAGE_INSTRUMENT: Instrument = { symbol: 'צילום מסך', name: 'צילום מסך', kind: 'stock', yahoo: '' }
const DEFAULT: Instrument = findInstrument('QQQ') as Instrument

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 64 64" className="h-8 w-8" aria-hidden>
        <defs>
          <linearGradient id="kx-logo" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#22e3ff" />
            <stop offset="1" stopColor="#9d7bff" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="14" fill="#04060c" stroke="url(#kx-logo)" strokeWidth="3" />
        <path d="M20 14v36M20 33l22-19M27 27l17 23" fill="none" stroke="url(#kx-logo)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="brand mono hidden text-[17px] font-extrabold sm:inline">KAIROS</span>
    </div>
  )
}

/** Change of the last close against the previous session's close. */
function dayChange(candles: Candle[], tf: Timeframe): number | null {
  const n = candles.length
  if (n < 2) return null
  const last = candles[n - 1]
  if (tf === '1d') return last.c / candles[n - 2].c - 1
  const day = nyParts(last.t).date
  for (let i = n - 2; i >= 0; i--) if (nyParts(candles[i].t).date !== day) return last.c / candles[i].c - 1
  return null
}

export default function TraderPage() {
  const [instrument, setInstrument] = useState<Instrument>(DEFAULT)
  const [tf, setTf] = useState<Timeframe>('5m')
  const [data, setData] = useState<Data | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [strategyId, setStrategyId] = useState('auto')
  const [settings, setSettings] = useState<Settings>({ account: 10000, riskPct: 1 })
  const [simple, setSimple] = useState(true)
  const [image, setImage] = useState<ImportResult | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [pasted, setPasted] = useState<File | null>(null)
  const [glossary, setGlossary] = useState<{ focus: string | null } | null>(null)
  const [radar, setRadar] = useState(false)
  const [welcome, setWelcome] = useState(false)
  const reqId = useRef(0)
  const [loaded, setLoaded] = useState(false)

  // settings persistence
  useEffect(() => {
    try {
      if (!localStorage.getItem(SEEN)) setWelcome(true)
      const raw = localStorage.getItem(STORE)
      if (raw) {
        const s = JSON.parse(raw) as Partial<Settings & { symbol: string; tf: Timeframe; strategyId: string; simple: boolean }>
        if (typeof s.account === 'number' && typeof s.riskPct === 'number') setSettings({ account: s.account, riskPct: s.riskPct })
        const inst = s.symbol ? findInstrument(s.symbol) : undefined
        if (inst) setInstrument(inst)
        if (s.tf && TIMEFRAMES.includes(s.tf)) setTf(s.tf)
        if (typeof s.strategyId === 'string') setStrategyId(s.strategyId === 'all' ? 'auto' : s.strategyId)
        if (typeof s.simple === 'boolean') setSimple(s.simple)
      }
    } catch {
      /* ignore corrupt settings */
    }
    setLoaded(true)
  }, [])
  useEffect(() => {
    if (!loaded) return // do not overwrite saved settings with defaults before they are read
    try {
      localStorage.setItem(STORE, JSON.stringify({ ...settings, symbol: instrument.symbol, tf, strategyId, simple }))
    } catch {
      /* storage unavailable */
    }
  }, [loaded, settings, instrument, tf, strategyId, simple])

  const closeWelcome = useCallback(() => {
    setWelcome(false)
    try {
      localStorage.setItem(SEEN, '1')
    } catch {
      /* storage unavailable */
    }
  }, [])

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

  const all = useMemo(() => (ctx ? confluence(ctx) : null), [ctx])
  const verdict = useMemo(() => (all ? overall(all.results) : null), [all])
  const pulse = useMemo(() => (ctx ? marketPulse(ctx) : null), [ctx])
  const shown = useMemo<Analysis | null>(() => {
    if (!all || !verdict) return null
    if (strategyId === 'auto') return verdict.best ?? verdict.closest
    return all.results.find((r) => r.strategyId === strategyId) ?? null
  }, [all, verdict, strategyId])

  const showPrices = image ? image.calibrated : true
  const last = data?.candles[data.candles.length - 1]
  const updated = useMemo(() => {
    if (!last) return ''
    const p = nyParts(last.t)
    return `${p.date.slice(8, 10)}/${p.date.slice(5, 7)} ${String(Math.floor(p.minutes / 60)).padStart(2, '0')}:${String(p.minutes % 60).padStart(2, '0')}`
  }, [last])
  const change = useMemo(() => (data && !image ? dayChange(data.candles, data.tf) : null), [data, image])
  const openTerm = useCallback((term: string) => setGlossary({ focus: term }), [])

  return (
    <div className="flex h-full flex-col">
      <header className="glass relative z-20 m-2 mb-0 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl px-3 py-2.5 lg:m-3 lg:mb-0">
        <Logo />

        {image ? (
          <div className="flex items-center gap-2 rounded-xl border border-[var(--line)] px-3 py-2 text-[13px]">
            <span className="font-bold">צילום מסך</span>
            <span className="text-[var(--dim)]">
              {image.candles.length} נרות · {image.calibrated ? 'מכויל' : 'בלי מחירים'}
            </span>
            <button onClick={() => setImage(null)} className="mr-1 text-[var(--cyan)] hover:underline">
              חזרה לסימול
            </button>
          </div>
        ) : (
          <>
            <SymbolSearch value={instrument.symbol} onPick={setInstrument} />
            <div className="flex rounded-xl border border-[var(--line)] p-0.5" role="group" aria-label="טווח זמן">
              {TIMEFRAMES.map((t) => (
                <button
                  key={t}
                  onClick={() => setTf(t)}
                  aria-pressed={t === tf}
                  className={`rounded-[10px] px-2.5 py-1.5 text-[12.5px] font-semibold transition-colors ${t === tf ? 'bg-[rgba(34,227,255,0.16)] text-[var(--cyan)] shadow-[0_0_16px_-4px_var(--cyan)]' : 'text-[var(--dim)] hover:text-[var(--text)]'}`}
                >
                  {TF_LABEL[t]}
                </button>
              ))}
            </div>
            {last && (
              <div className="flex items-baseline gap-2" dir="ltr">
                <span className="mono text-[18px] font-bold">{last.c.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                {change != null && (
                  <span className="mono text-[12.5px] font-bold" style={{ color: change >= 0 ? 'var(--up)' : 'var(--down)' }} title="שינוי מול הסגירה הקודמת">
                    {change >= 0 ? '▲' : '▼'} {Math.abs(change * 100).toFixed(2)}%
                  </span>
                )}
              </div>
            )}
            <span className="hidden max-w-[220px] truncate text-[12.5px] text-[var(--mute)] xl:inline" dir="auto">
              {instrument.name !== instrument.symbol ? instrument.name : ''}
            </span>
          </>
        )}

        <div className="mr-auto flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-[var(--line)] p-0.5" role="group" aria-label="רמת פירוט">
            {[
              [true, 'פשוט'],
              [false, 'מקצועי'],
            ].map(([v, name]) => (
              <button
                key={String(v)}
                onClick={() => setSimple(v as boolean)}
                aria-pressed={simple === v}
                className={`rounded-[10px] px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${simple === v ? 'bg-[rgba(157,123,255,0.2)] text-[#c9b8ff]' : 'text-[var(--dim)] hover:text-[var(--text)]'}`}
              >
                {name}
              </button>
            ))}
          </div>
          {!image && (
            <button onClick={() => setRadar(true)} className="btn px-3 py-2 text-[13px] font-semibold" title="סריקת נכסים פופולריים בכל השיטות">
              <span className="text-[var(--cyan)]">◉</span> רדאר
            </button>
          )}
          <button onClick={() => setGlossary({ focus: null })} className="btn px-3 py-2 text-[13px] font-semibold" title="הסבר על כל המונחים">
            <span className="text-[var(--violet)]">?</span> מילון
          </button>
          {!image && (
            <button onClick={() => fetchData(instrument, tf, false)} disabled={loading} title="רענן נתונים" aria-label="רענן נתונים" className="btn h-[38px] w-[38px] text-[15px] disabled:opacity-50">
              <span className={loading ? 'inline-block animate-spin' : ''}>↻</span>
            </button>
          )}
          <button
            onClick={() => {
              setPasted(null)
              setImportOpen(true)
            }}
            className="btn btn-primary px-3.5 py-2 text-[13px]"
          >
            העלאת צילום מסך
          </button>
        </div>
      </header>

      <main className="scroll flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2 lg:flex-row lg:gap-3 lg:overflow-hidden lg:p-3">
        <div className="card relative flex h-[46vh] shrink-0 flex-col overflow-hidden lg:order-2 lg:h-auto lg:min-w-0 lg:flex-1">
          <div className="relative min-h-0 flex-1">
            {ctx ? (
              <Chart
                candles={ctx.candles}
                annotations={shown?.annotations ?? []}
                setup={shown?.setup ?? null}
                hasTime={ctx.hasTime}
                showPrices={showPrices}
                tf={ctx.tf}
                watermark={image ? '' : (data?.instrument.symbol ?? '')}
                resetKey={image ? `img-${image.candles.length}-${image.calibrated}` : `${data?.instrument.symbol}-${data?.tf}`}
              />
            ) : (
              <div className="flex h-full items-center justify-center px-6 text-center text-[14px] text-[var(--dim)]">
                {error ? (
                  <div>
                    <p className="mb-3 text-[var(--down)]">{error}</p>
                    <button onClick={() => fetchData(instrument, tf, false)} className="btn px-4 py-2">
                      נסה שוב
                    </button>
                  </div>
                ) : (
                  <div className="relative h-24 w-56 overflow-hidden rounded-xl border border-[var(--line)] scan">
                    <span className="absolute inset-0 flex items-center justify-center">טוען נתונים…</span>
                  </div>
                )}
              </div>
            )}
            {image && !image.calibrated && (
              <div className="absolute bottom-3 right-3 rounded-lg border border-[rgba(255,194,74,0.3)] bg-[rgba(9,13,23,0.9)] px-2.5 py-1.5 text-[11.5px] text-[#ffdf9c]">בלי כיול מחיר — הסקאלה לא אמיתית</div>
            )}
          </div>
          <div className="flex items-center gap-2 border-t border-[var(--line)] px-3 py-1.5 text-[11px] text-[var(--mute)]">
            {image ? (
              <span>נרות שנקראו מצילום מסך · גלגלת לזום, גרירה להזזה</span>
            ) : (
              <>
                <span className={loading ? 'live opacity-40' : 'live'} />
                <span className="truncate">
                  {loading ? 'מעדכן…' : `נר אחרון ${updated} (שעון ניו יורק)`} · נתונים מ-Yahoo, עשויים להתעכב עד 15 דק׳ · רק נרות סגורים
                </span>
              </>
            )}
          </div>
        </div>
        <div className="shrink-0 lg:order-1 lg:h-full lg:w-[410px]">
          <Panel
            ctx={ctx}
            strategyId={strategyId}
            onStrategy={setStrategyId}
            all={all}
            verdict={verdict}
            pulse={pulse}
            shown={shown}
            instrument={image ? IMAGE_INSTRUMENT : (data?.instrument ?? instrument)}
            settings={settings}
            onSettings={setSettings}
            showPrices={showPrices}
            simple={simple}
            onTerm={openTerm}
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
      {radar && <Radar tf={tf} tfLabel={TF_LABEL[tf]} onPick={setInstrument} onClose={() => setRadar(false)} />}
      {glossary && <Glossary focus={glossary.focus} onClose={() => setGlossary(null)} />}
      {welcome && <Welcome onClose={closeWelcome} />}
    </div>
  )
}
