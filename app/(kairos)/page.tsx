'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Analysis, Candle, Ctx, Instrument, Timeframe } from '@/lib/trader/types'
import { TIMEFRAMES } from '@/lib/trader/types'
import { confluence } from '@/lib/trader/strategies/index'
import { marketPulse, overall } from '@/lib/trader/insight'
import { findInstrument, resolveInstrument } from '@/lib/trader/symbols'
import { nyParts } from '@/lib/trader/time'
import Chart from './Chart'
import Panel from './Panel'
import type { Settings } from './Panel'
import SymbolSearch from './SymbolSearch'
import ScreenshotImport from './ScreenshotImport'
import type { ImportResult } from './ScreenshotImport'
import { Glossary, Radar, Welcome } from './Overlays'
import { Budget } from './Budget'
import { Learn } from './Learn'
import { MyTrade } from './MyTrade'
import { ChartLook, DEFAULT_COLORS, validColors } from './ChartLook'
import { Indicators } from './Indicators'
import { ChartHelp } from './ChartHelp'
import { DrawToolbar } from './DrawToolbar'
import { cleanDrawings } from '@/lib/trader/drawings'
import type { Drawing, Tool } from '@/lib/trader/drawings'
import { ContextCard } from './ContextCard'
import { NewsCard } from './NewsCard'
import { Scoreboard } from './Scoreboard'
import { AlertsButton, Toasts, useAlerts } from './Alerts'
import { DEFAULT_OVERLAYS, overlayAnnotations, validOverlays } from '@/lib/trader/overlays'
import type { OverlayFlags } from '@/lib/trader/overlays'
import { viewPosition } from '@/lib/trader/position'
import type { ChartColors } from './ChartLook'
import type { ClosedTrade } from './MyTrade'
import type { Position } from '@/lib/trader/position'
import { DecisionCard, Journal } from './Live'
import type { JournalEntry } from './Live'
import { backtest, follow, summarize } from '@/lib/trader/backtest'
import { decide } from '@/lib/trader/decision'
import { isRth } from '@/lib/trader/time'
import { tickCandle } from '@/lib/trader/yahoo'

type Data = { instrument: Instrument; tf: Timeframe; candles: Candle[]; htf: Candle[] | null; live: { price: number; t: number } | null; forming: Candle | null; fetchedAt: number }

const JOURNAL = 'trader.journal'
const CHART = 'trader.chart'
const NO_DRAWINGS: Drawing[] = []
const OVERLAYS = 'trader.overlays'
const DRAWINGS = 'trader.drawings'
const ALERTS = 'trader.alerts'
const POSITIONS = 'trader.positions'
const CLOSED = 'trader.closed'

const sameSeries = (a: Candle[] | null, b: Candle[] | null) => a === b || (!!a && !!b && a.length === b.length && a[a.length - 1]?.t === b[b.length - 1]?.t && a[a.length - 1]?.c === b[b.length - 1]?.c)

const TF_LABEL: Record<Timeframe, string> = { '1m': '1 דק׳', '5m': '5 דק׳', '15m': '15 דק׳', '1h': 'שעה', '1d': 'יומי' }
const STORE = 'trader.settings'
const SEEN = 'trader.welcome'
const IMAGE_INSTRUMENT: Instrument = { symbol: 'צילום מסך', name: 'צילום מסך', kind: 'stock', yahoo: '' }
const DEFAULT: Instrument = findInstrument('QQQ') as Instrument

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-7 w-7 items-center justify-center rounded-[4px] bg-[var(--accent)]" aria-hidden>
        <svg viewBox="0 0 24 24" className="h-[15px] w-[15px]" fill="none" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 4v16M7 12.5 16 4M10.5 9.5 17 20" />
        </svg>
      </span>
      <span className="brand text-[14px] font-semibold">KAIROS</span>
    </div>
  )
}

type DayStats = { high: number; low: number; volume: number; upShare: number | null }

/** High, low, volume and the share of volume traded in rising candles, for the last session on the chart. */
function dayStats(candles: Candle[], tf: Timeframe): DayStats | null {
  const n = candles.length
  if (!n) return null
  const day = nyParts(candles[n - 1].t).date
  let high = -Infinity
  let low = Infinity
  let volume = 0
  let upVol = 0
  for (let i = n - 1; i >= 0; i--) {
    const k = candles[i]
    if (tf !== '1d' && nyParts(k.t).date !== day) break
    if (tf === '1d' && i < n - 20) break
    high = Math.max(high, k.h)
    low = Math.min(low, k.l)
    volume += k.v ?? 0
    if (k.c >= k.o) upVol += k.v ?? 0
  }
  // before the open the current session has no volume yet: fall back to the latest session that traded
  if (volume === 0 && tf !== '1d') {
    let d = ''
    for (let i = n - 1; i >= 0; i--) {
      const k = candles[i]
      if (!(k.v && k.v > 0) && !d) continue
      const date = nyParts(k.t).date
      if (!d) d = date
      if (date !== d) break
      volume += k.v ?? 0
      if (k.c >= k.o) upVol += k.v ?? 0
    }
  }
  return { high, low, volume, upShare: volume > 0 ? upVol / volume : null }
}

const compact = (v: number) => (v >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(0) + 'K' : String(Math.round(v)))
const px2 = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="eyebrow">{label}</div>
      <div className="mono mt-1 whitespace-nowrap text-[14px] font-medium" dir="ltr" style={{ textAlign: 'right' }}>
        {children}
      </div>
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
  const [budget, setBudget] = useState(false)
  const [learn, setLearn] = useState<string | null>(null)
  const [tick, setTick] = useState<{ symbol: string; price: number; t: number } | null>(null)
  const [forming, setForming] = useState<Candle | null>(null)
  const formingKey = useRef('')
  const [chartColors, setChartColors] = useState<ChartColors>(DEFAULT_COLORS)
  const [bigChart, setBigChart] = useState(false)
  const [overlays, setOverlays] = useState<OverlayFlags>(DEFAULT_OVERLAYS)
  const [score, setScore] = useState(false)
  const [tool, setTool] = useState<Tool>('cursor')
  const [magnet, setMagnet] = useState(true)
  const [drawings, setDrawings] = useState<Record<string, Drawing[]>>({})
  const [alertsOn, setAlertsOn] = useState(false)
  const [priceAlerts, setPriceAlerts] = useState<Record<string, number[]>>({})
  const saveLocal = (key: string, value: unknown) => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* storage unavailable */
    }
  }
  const pickOverlays = (f: OverlayFlags) => {
    setOverlays(f)
    saveLocal(OVERLAYS, f)
  }
  const pickColors = (c: ChartColors) => {
    setChartColors(c)
    try {
      localStorage.setItem(CHART, JSON.stringify(c))
    } catch {
      /* storage unavailable */
    }
  }
  useEffect(() => {
    try {
      const c = JSON.parse(localStorage.getItem(CHART) ?? 'null') as unknown
      if (validColors(c)) setChartColors(c)
      const o = JSON.parse(localStorage.getItem(OVERLAYS) ?? 'null') as unknown
      if (validOverlays(o)) setOverlays(o)
      const dr = JSON.parse(localStorage.getItem(DRAWINGS) ?? 'null') as unknown
      if (dr && typeof dr === 'object' && !Array.isArray(dr)) {
        const clean: Record<string, Drawing[]> = {}
        for (const [k, v] of Object.entries(dr as Record<string, unknown>)) {
          const list = cleanDrawings(v)
          if (list.length) clean[k] = list
        }
        setDrawings(clean)
      }
      const a = JSON.parse(localStorage.getItem(ALERTS) ?? 'null') as { on?: unknown; levels?: unknown } | null
      if (a && typeof a === 'object') {
        setAlertsOn(a.on === true)
        if (a.levels && typeof a.levels === 'object' && !Array.isArray(a.levels)) {
          const clean: Record<string, number[]> = {}
          for (const [k, v] of Object.entries(a.levels as Record<string, unknown>)) {
            if (Array.isArray(v)) clean[k] = v.filter((x): x is number => typeof x === 'number' && x > 0 && Number.isFinite(x)).slice(0, 8)
          }
          setPriceAlerts(clean)
        }
      }
    } catch {
      /* keep the defaults */
    }
  }, [])
  useEffect(() => {
    if (!bigChart) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBigChart(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [bigChart])
  const [positions, setPositions] = useState<Record<string, Position>>({})
  const [closedTrades, setClosedTrades] = useState<ClosedTrade[]>([])
  const [journal, setJournal] = useState<JournalEntry[]>([])
  const [welcome, setWelcome] = useState(false)
  const reqId = useRef(0)
  const [loaded, setLoaded] = useState(false)

  // settings persistence
  useEffect(() => {
    try {
      if (!localStorage.getItem(SEEN)) setWelcome(true)
      const raw = localStorage.getItem(STORE)
      if (raw) {
        const s = JSON.parse(raw) as Partial<Settings & { symbol: string; name: string; kind: string; tf: Timeframe; strategyId: string; simple: boolean }>
        if (typeof s.account === 'number' && typeof s.riskPct === 'number') setSettings({ account: s.account, riskPct: s.riskPct })
        const inst = s.symbol ? resolveInstrument(s.symbol, s.name, s.kind) : undefined
        if (inst) setInstrument(inst)
        if (s.tf && TIMEFRAMES.includes(s.tf)) setTf(s.tf)
        if (typeof s.strategyId === 'string') setStrategyId(s.strategyId === 'all' ? 'auto' : s.strategyId)
        if (typeof s.simple === 'boolean') setSimple(s.simple)
      }
      const ps = JSON.parse(localStorage.getItem(POSITIONS) ?? '{}') as Record<string, Position>
      if (ps && typeof ps === 'object' && !Array.isArray(ps)) setPositions(ps)
      const cl = JSON.parse(localStorage.getItem(CLOSED) ?? '[]') as ClosedTrade[]
      if (Array.isArray(cl)) setClosedTrades(cl.slice(0, 40))
      const j = JSON.parse(localStorage.getItem(JOURNAL) ?? '[]') as JournalEntry[]
      if (Array.isArray(j)) setJournal(j.filter((e) => e && typeof e.id === 'string' && typeof e.t === 'number').slice(0, 60))
    } catch {
      /* ignore corrupt settings */
    }
    setLoaded(true)
  }, [])
  useEffect(() => {
    if (!loaded) return // do not overwrite saved settings with defaults before they are read
    try {
      localStorage.setItem(STORE, JSON.stringify({ ...settings, symbol: instrument.symbol, name: instrument.name, kind: instrument.kind, tf, strategyId, simple }))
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
      const res = await fetch(`/api/trader/candles?symbol=${encodeURIComponent(inst.symbol)}&tf=${frame}&kind=${inst.kind}`)
      const json = await res.json()
      if (id !== reqId.current) return
      if (!res.ok) throw new Error(json?.error || 'שגיאה במשיכת הנתונים.')
      const next = json as Data
      // keep the same candle arrays when nothing new closed, so the analysis is not recomputed on every poll
      setData((prev) =>
        prev && prev.instrument.symbol === next.instrument.symbol && prev.tf === next.tf && sameSeries(prev.candles, next.candles)
          ? { ...next, candles: prev.candles, htf: sameSeries(prev.htf, next.htf) ? prev.htf : next.htf }
          : next,
      )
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

  // poll every 10 s for the live price and newly closed candles
  useEffect(() => {
    if (image) return
    const timer = setInterval(() => {
      if (!document.hidden) fetchData(instrument, tf, true)
    }, 10_000)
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
  const closeChange = useMemo(() => (data && !image ? dayChange(data.candles, data.tf) : null), [data, image])
  // the live trade is used when it is newer than the last closed candle
  const live = useMemo(() => {
    if (!data || image || !last) return null
    const fast = tick && tick.symbol === data.instrument.symbol ? tick : null
    const best = fast && (!data.live || fast.t >= data.live.t) ? fast : data.live
    return best && best.t >= last.t ? { price: best.price, t: best.t } : null
  }, [data, image, last, tick])
  const price = live ? live.price : last?.c
  const change = closeChange != null && last && price != null ? (price / last.c) * (1 + closeChange) - 1 : closeChange
  // a setup is read from the last closed candle; the live price may already have left it behind
  const voided = useMemo(() => {
    const st = shown?.status === 'setup' ? shown.setup : null
    if (!live || !st) return ''
    const sign = st.dir === 'long' ? 1 : -1
    if (sign * (live.price - st.stop) <= 0) return 'המחיר החי כבר עבר את הסטופ — הסטאפ הזה כבר לא בתוקף.'
    if (sign * (live.price - st.targets[0]) >= 0) return 'המחיר החי כבר הגיע ליעד הראשון — מאוחר מדי להיכנס לסטאפ הזה.'
    return ''
  }, [live, shown])
  // fast price loop: one small request every 2 s while the tab is visible
  useEffect(() => {
    if (image) return
    let alive = true
    const symbol = instrument.symbol
    const pull = async () => {
      if (document.hidden) return
      try {
        const res = await fetch(`/api/trader/quote?symbol=${encodeURIComponent(symbol)}`)
        const j = (await res.json()) as { live?: { price: number; t: number } | null }
        if (alive && res.ok && j.live) setTick((p) => (p && p.symbol === symbol && p.t === j.live!.t && p.price === j.live!.price ? p : { symbol, ...j.live! }))
      } catch {
        /* the next pull will try again */
      }
    }
    pull()
    const timer = setInterval(pull, 2000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [image, instrument])

  // the forming candle: the server's copy, moved by every live trade in between
  useEffect(() => {
    if (!data || image || !last) return setForming(null)
    // a forming candle built for another symbol or timeframe must never leak into this one
    const key = `${data.instrument.symbol}|${data.tf}`
    const fresh = formingKey.current !== key
    formingKey.current = key
    setForming((old) => {
      const prev = fresh ? null : old
      const f = data.forming && data.forming.t > last.t ? data.forming : null
      if (!f) return prev && prev.t > last.t ? prev : null
      if (prev && prev.t === f.t) return { ...f, h: Math.max(f.h, prev.h), l: Math.min(f.l, prev.l), c: prev.c }
      return prev && prev.t > f.t ? prev : f
    })
  }, [data, image, last])
  useEffect(() => {
    if (!data || image || !last || !tick || tick.symbol !== data.instrument.symbol) return
    if (formingKey.current !== `${data.instrument.symbol}|${data.tf}`) return
    setForming((prev) => {
      const next = tickCandle(prev, last.t, data.tf, tick)
      // a candle just closed: fetch it right away so the analysis sees it
      if (next && prev && next.t > prev.t) fetchData(data.instrument, data.tf, true)
      return next
    })
  }, [tick, data, image, last, fetchData])
  const closeAt = forming && data && data.tf !== '1d' ? forming.t + (data.tf === '1h' ? 3600 : data.tf === '15m' ? 900 : data.tf === '5m' ? 300 : 60) : null

  // the forming candle is drawn on the chart but never analysed
  const chartCandles = useMemo(() => {
    if (!ctx) return []
    return !image && forming && last && forming.t > last.t ? [...ctx.candles, forming] : ctx.candles
  }, [ctx, image, forming, last])

  // past results of the strategy on screen, for the buy / do not buy answer
  const history = useMemo(() => {
    if (!ctx || image || !shown || shown.status !== 'setup' || shown.setup?.dir !== 'long') return null
    const stock = ctx.kind === 'stock' || ctx.kind === 'etf'
    return summarize(backtest(shown.strategyId, ctx, { maxBars: 24, dir: 'long', allow: stock && ctx.tf !== '1d' ? (x) => isRth(x.t) : undefined }))
  }, [ctx, image, shown])
  const marketOpen = !!data && !image && !!data.live && data.fetchedAt / 1000 - data.live.t < 180
  const decision = useMemo(
    () => (ctx ? decide({ shown, kind: ctx.kind, live: live ? live.price : null, stats: history, marketOpen, shortCount: verdict?.shortCount ?? 0 }) : null),
    [ctx, shown, live, history, marketOpen, verdict],
  )

  // live journal: record each new setup, then follow it against the real candles
  useEffect(() => {
    if (!loaded || image || !data || !last) return
    const symbol = data.instrument.symbol
    setJournal((prev) => {
      let next = prev
      let changed = false
      const updated = prev.map((e) => {
        if (e.symbol !== symbol || e.tf !== data.tf || (e.state !== 'waiting' && e.state !== 'open')) return e
        const f = follow(e, chartCandles)
        if (f.state === e.state) return e
        changed = true
        return { ...e, state: f.state, ret: f.ret }
      })
      if (changed) next = updated
      const st = shown?.status === 'setup' ? shown.setup : null
      if (st && shown && marketOpen && data.instrument.kind !== 'index') {
        const id = `${symbol}|${data.tf}|${shown.strategyId}|${last.t}`
        const busy = next.some((e) => e.id === id || (e.symbol === symbol && e.tf === data.tf && e.strategyId === shown.strategyId && (e.state === 'waiting' || e.state === 'open')))
        if (!busy) {
          next = [{ id, symbol, tf: data.tf, strategyId: shown.strategyId, dir: st.dir, entry: st.entry, stop: st.stop, target: st.targets[0], t: last.t, state: 'waiting' as const, ret: null }, ...next].slice(0, 60)
          changed = true
        }
      }
      if (!changed) return prev
      try {
        localStorage.setItem(JOURNAL, JSON.stringify(next))
      } catch {
        /* storage unavailable */
      }
      return next
    })
  }, [loaded, image, data, last, chartCandles, shown, marketOpen])
  const clearJournal = useCallback(() => {
    setJournal([])
    try {
      localStorage.removeItem(JOURNAL)
    } catch {
      /* storage unavailable */
    }
  }, [])

  // the user's own trade on this symbol
  const symbolNow = data?.instrument.symbol ?? instrument.symbol
  const myPos = !image ? (positions[symbolNow] ?? null) : null
  const store = (key: string, value: unknown) => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* storage unavailable */
    }
  }
  const savePosition = (p: Position) =>
    setPositions((prev) => {
      const next = { ...prev, [symbolNow]: p }
      store(POSITIONS, next)
      return next
    })
  const closePosition = (exit: number) => {
    if (!myPos) return
    const sign = myPos.dir === 'long' ? 1 : -1
    const pnl = (sign * (exit - myPos.entry) * myPos.amount) / myPos.entry
    setClosedTrades((prev) => {
      const next = [{ symbol: symbolNow, dir: myPos.dir, entry: myPos.entry, exit, amount: myPos.amount, pnl, t: Math.floor(Date.now() / 1000) }, ...prev].slice(0, 40)
      store(CLOSED, next)
      return next
    })
    setPositions((prev) => {
      const next = { ...prev }
      delete next[symbolNow]
      store(POSITIONS, next)
      return next
    })
  }
  const systemDir = verdict && (verdict.kind === 'long' || verdict.kind === 'short') ? verdict.kind : null
  const levelsNow = useMemo(() => (image ? [] : (priceAlerts[symbolNow] ?? [])), [image, priceAlerts, symbolNow])
  const overlayLines = useMemo(() => (ctx ? overlayAnnotations(chartCandles, ctx.tf, ctx.hasTime, ctx.hasVolume, overlays) : []), [ctx, chartCandles, overlays])
  const chartAnnotations = useMemo(() => {
    const base: NonNullable<typeof shown>['annotations'] = [...overlayLines, ...(shown?.annotations ?? [])]
    if (alertsOn) for (const lv of levelsNow) base.push({ type: 'hline', i1: 0, price: lv, color: '#e5a53a', label: 'התראה', dashed: true })
    if (!myPos) return base
    const mine: typeof base = [{ type: 'hline', i1: 0, price: myPos.entry, color: '#9ec1ff', label: 'הכניסה שלי' }]
    if (myPos.stop != null) mine.push({ type: 'hline', i1: 0, price: myPos.stop, color: '#f0525a', label: 'הסטופ שלי', dashed: true })
    if (myPos.target != null) mine.push({ type: 'hline', i1: 0, price: myPos.target, color: '#1fb893', label: 'היעד שלי', dashed: true })
    return [...base, ...mine]
  }, [shown, myPos, overlayLines, alertsOn, levelsNow])

  // alerts for the symbol on screen
  const saveAlerts = (on: boolean, levels: Record<string, number[]>) => saveLocal(ALERTS, { on, levels })
  const toggleAlerts = (on: boolean) => {
    setAlertsOn(on)
    saveAlerts(on, priceAlerts)
  }
  const setLevels = (list: number[]) =>
    setPriceAlerts((prev) => {
      const next = { ...prev, [symbolNow]: list }
      if (list.length === 0) delete next[symbolNow]
      saveAlerts(alertsOn, next)
      return next
    })
  const onLevelHit = useCallback(
    (lv: number) =>
      setPriceAlerts((prev) => {
        const next = { ...prev, [symbolNow]: (prev[symbolNow] ?? []).filter((x) => x !== lv) }
        if (next[symbolNow].length === 0) delete next[symbolNow]
        try {
          localStorage.setItem(ALERTS, JSON.stringify({ on: true, levels: next }))
        } catch {
          /* storage unavailable */
        }
        return next
      }),
    [symbolNow],
  )
  const posState = myPos && price != null ? viewPosition(myPos, price, systemDir).state : null
  const { toasts, dismiss } = useAlerts({ on: alertsOn && !image, symbol: symbolNow, price: live ? live.price : null, buy: !!decision?.buy, journal, posState, levels: levelsNow, onLevelHit })

  // the browser tab shows the live price, so it can be followed from another window
  useEffect(() => {
    if (image || price == null) {
      document.title = 'KAIROS — מנתח גרפים למסחר יומי'
      return
    }
    document.title = `${symbolNow} ${price.toFixed(2)}${change != null ? (change >= 0 ? ' ▲' : ' ▼') : ''} · KAIROS`
  }, [image, price, change, symbolNow])

  // drawings belong to the symbol; a screenshot gets a scratch set that is not kept
  const drawKey = image ? '' : symbolNow
  const drawingsNow = drawings[drawKey] ?? NO_DRAWINGS
  const saveDrawings = (list: Drawing[]) =>
    setDrawings((prev) => {
      const next = { ...prev, [drawKey]: list }
      if (list.length === 0) delete next[drawKey]
      const keep = { ...next }
      delete keep['']
      saveLocal(DRAWINGS, keep)
      return next
    })

  const chartTools = (
    <>
      <Indicators flags={overlays} onChange={pickOverlays} />
      <ChartLook colors={chartColors} onChange={pickColors} />
      <ChartHelp />
      <button
        onClick={() => setBigChart((b) => !b)}
        aria-pressed={bigChart}
        title={bigChart ? 'חזרה לתצוגה רגילה (Esc)' : 'גרף גדול על כל המסך'}
        aria-label={bigChart ? 'חזרה לתצוגה רגילה' : 'גרף גדול על כל המסך'}
        className="btn flex h-[30px] w-[30px] items-center justify-center"
      >
        <svg viewBox="0 0 24 24" className="h-[15px] w-[15px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {bigChart ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
        </svg>
      </button>
    </>
  )

  const liveClock = live ? new Date(live.t * 1000).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : ''
  const openTerm = useCallback((term: string) => setGlossary({ focus: term }), [])

  const stats = data && !image ? dayStats(data.candles, data.tf) : null
  const pulseColor = !pulse ? 'var(--dim)' : pulse.score >= 20 ? 'var(--up)' : pulse.score <= -20 ? 'var(--down)' : 'var(--amber)'

  return (
    <div className="flex h-full flex-col">
      <header className="appbar relative z-20 flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2 lg:px-6">
        <Logo />
        <nav className="navrow order-last flex w-full items-center gap-0.5 overflow-x-auto md:order-none md:w-auto md:flex-wrap md:overflow-visible lg:mr-3" aria-label="כלים">
          {!image && (
            <button onClick={() => setBudget(true)} className="navbtn" title="מניות מתאימות לתקציב ולזמן שלך, עם תוצאות עבר">
              תכנון לפי תקציב
            </button>
          )}
          {!image && ctx && (
            <button onClick={() => setScore(true)} className="navbtn" title="בדיקת עבר של כל השיטות על המניה שעל המסך">
              אילו שיטות עובדות
            </button>
          )}
          {!image && (
            <button onClick={() => setRadar(true)} className="navbtn" title="סריקת נכסים פופולריים בכל השיטות">
              רדאר שוק
            </button>
          )}
          <button onClick={() => setLearn(shown?.strategyId ?? 'ema')} className="navbtn" title="לימוד עצמי של כל שיטה עם דוגמאות אמיתיות">
            לימוד שיטות
          </button>
          <button onClick={() => setGlossary({ focus: null })} className="navbtn" title="הסבר על כל המונחים">
            מילון מושגים
          </button>
        </nav>
        <div className="mr-auto flex flex-wrap items-center gap-2">
          <div className="seg" role="group" aria-label="רמת פירוט">
            <button onClick={() => setSimple(true)} aria-pressed={simple} title="יותר הסברים, פחות מספרים">
              פשוט
            </button>
            <button onClick={() => setSimple(false)} aria-pressed={!simple} title="פחות הסברים, יותר נתונים">
              מקצועי
            </button>
          </div>
          {!image && <AlertsButton on={alertsOn} onToggle={toggleAlerts} symbol={symbolNow} price={price ?? null} levels={levelsNow} onLevels={setLevels} />}
          <button
            onClick={() => {
              setPasted(null)
              setImportOpen(true)
            }}
            className="btn btn-primary h-[32px] px-3.5 text-[12.5px]"
          >
            פתיחת מניה / צילום
          </button>
        </div>
      </header>

      <main className="scroll flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 lg:flex-row lg:gap-3 lg:overflow-hidden lg:px-6 lg:pb-4 lg:pt-3">
        <section className={bigChart ? 'fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#0a0c10]' : 'card flex shrink-0 flex-col overflow-hidden lg:order-2 lg:min-w-0 lg:flex-1'}>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[var(--line)] px-3 py-2">
            {image ? (
              <div>
                <div className="flex items-center gap-3">
                  <h1 className="text-[22px] font-medium">צילום מסך</h1>
                  <button onClick={() => setImage(null)} className="btn px-3 py-1 text-[12px]">
                    חזרה לסימול
                  </button>
                  {chartTools}
                </div>
                <p className="mt-1 text-[13px] text-[var(--dim)]">
                  {image.candles.length} נרות · {image.calibrated ? 'מחירים מכוילים' : 'בלי מחירים אמיתיים'}
                </p>
                <div className="mt-3 rounded-md px-4 py-3" style={{ border: '1px solid var(--amber)' }}>
                  <p className="text-[13px] font-semibold text-[var(--amber)]">צילום מסך הוא תמונה קפואה: הוא לא זז ואין בו מחיר חי.</p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--dim)]">כדי לראות את הגרף בלייב עם מחירים, ״לקנות / לא לקנות״ ויומן איתותים — הקלד כאן את שם המניה:</p>
                  <div className="mt-2">
                    <SymbolSearch
                      value=""
                      onPick={(inst) => {
                        setImage(null)
                        setInstrument(inst)
                      }}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
                <div className="flex items-center gap-3">
                  <SymbolSearch value={instrument.symbol} onPick={setInstrument} />
                  <span className="hidden max-w-[200px] truncate text-[12.5px] text-[var(--mute)] 2xl:inline" dir="auto">
                    {instrument.name !== instrument.symbol ? instrument.name : ''}
                  </span>
                </div>
                <div className="flex items-baseline gap-2" dir="ltr">
                  {last ? (
                    <>
                      <span className="mono text-[22px] font-semibold leading-none">{px2(price ?? last.c)}</span>
                      <span className="text-[11px] text-[var(--mute)]">USD</span>
                      {change != null && (
                        <span className="mono text-[13px] font-medium" style={{ color: change >= 0 ? 'var(--up)' : 'var(--down)' }} title="שינוי מול הסגירה הקודמת">
                          {change >= 0 ? '+' : '−'}
                          {Math.abs(change * 100).toFixed(2)}%
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="shimmer h-[24px] w-[120px] rounded" />
                  )}
                </div>
                {voided && (
                  <p className="order-last w-full rounded px-3 py-1 text-[12px] font-medium" style={{ color: 'var(--amber)', border: '1px solid var(--amber)' }}>
                    {voided}
                  </p>
                )}
                {last && (
                  <p className="flex items-center gap-1.5 text-[11.5px] text-[var(--mute)]" dir="rtl">
                    {live ? (
                      <>
                        <span className="live" /> חי ·{' '}
                        <span className="mono" dir="ltr" title="שעת העסקה האחרונה">
                          {liveClock}
                        </span>
                      </>
                    ) : (
                      <>סגירת הנר האחרון</>
                    )}
                  </p>
                )}
              </div>
            )}
            {!image && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="seg seg-quiet" role="group" aria-label="טווח זמן">
                  {TIMEFRAMES.map((t) => (
                    <button key={t} onClick={() => setTf(t)} aria-pressed={t === tf}>
                      {TF_LABEL[t]}
                    </button>
                  ))}
                </div>
                <button onClick={() => fetchData(instrument, tf, false)} disabled={loading} title="רענן נתונים" aria-label="רענן נתונים" className="btn flex h-[30px] w-[30px] items-center justify-center disabled:opacity-50">
                  <svg viewBox="0 0 24 24" className={`h-[15px] w-[15px] ${loading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
                  </svg>
                </button>
                {chartTools}
              </div>
            )}
          </div>

          <div className={bigChart ? 'relative min-h-0 flex-1' : 'relative h-[52vh] min-h-[300px] lg:h-auto lg:min-h-0 lg:flex-1'}>
            {ctx ? (
              <div className="flex h-full" dir="ltr">
                <DrawToolbar tool={tool} onTool={setTool} magnet={magnet} onMagnet={setMagnet} count={drawingsNow.length} onClear={() => saveDrawings([])} />
                <div className="relative min-w-0 flex-1">
                  <Chart
                    candles={chartCandles}
                    colors={chartColors}
                    volume={overlays.volume && ctx.hasVolume}
                    closeAt={image ? null : closeAt}
                    annotations={chartAnnotations}
                    setup={shown?.setup ?? null}
                    hasTime={ctx.hasTime}
                    showPrices={showPrices}
                    tf={ctx.tf}
                    resetKey={image ? `img-${image.candles.length}-${image.calibrated}` : `${data?.instrument.symbol}-${data?.tf}`}
                    title={image ? undefined : `${symbolNow} · ${ctx.tf}`}
                    watermark={image ? undefined : symbolNow}
                    sessions={!image && (ctx.kind === 'stock' || ctx.kind === 'etf')}
                    tool={tool}
                    magnet={magnet}
                    drawings={drawingsNow}
                    onDrawings={saveDrawings}
                    onToolDone={() => setTool('cursor')}
                  />
                </div>
              </div>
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
                  <div className="dots scan relative h-24 w-56 overflow-hidden rounded-md">
                    <span className="absolute inset-0 flex items-center justify-center">טוען נתונים…</span>
                  </div>
                )}
              </div>
            )}
            {image && !image.calibrated && (
              <div className="card-2 absolute bottom-3 right-4 px-3 py-1.5 text-[11.5px] text-[#e9c988]">בלי כיול מחיר — הסקאלה לא אמיתית</div>
            )}
          </div>

          {stats && (
            <div className="grid grid-cols-2 gap-x-5 gap-y-3 border-t border-[var(--line)] px-4 py-3 md:grid-cols-[1.3fr_1fr_1fr_1.4fr]">
              <Stat label={tf === '1d' ? 'טווח 20 ימים' : 'טווח היום'}>
                {px2(stats.low)} – {px2(stats.high)}
              </Stat>
              <Stat label={tf === '1d' ? 'נפח 20 ימים' : 'נפח יום המסחר האחרון'}>{stats.volume > 0 ? compact(stats.volume) : '—'}</Stat>
              <div className="min-w-0">
                <div className="eyebrow">דופק השוק</div>
                <div className="mt-1 truncate text-[14px] font-medium" style={{ color: pulseColor }}>
                  {pulse?.label ?? '—'}
                </div>
              </div>
              <div className="col-span-2 min-w-0 md:col-span-1">
                <div className="eyebrow">נפח בנרות עולים מול יורדים</div>
                {stats.upShare != null ? (
                  <>
                    <div className="mt-2.5 flex h-1.5 overflow-hidden rounded-[3px] bg-[var(--card-2)]" dir="ltr">
                      <span className="rounded-[3px]" style={{ width: `${stats.upShare * 100}%`, background: 'var(--accent)' }} />
                    </div>
                    <div className="mono mt-1.5 flex justify-between text-[12px] text-[var(--dim)]" dir="ltr">
                      <span>{Math.round(stats.upShare * 100)}% עולים</span>
                      <span>{100 - Math.round(stats.upShare * 100)}% יורדים</span>
                    </div>
                  </>
                ) : (
                  <div className="mt-1 text-[15px] text-[var(--dim)]">—</div>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 border-t border-[var(--line)] px-5 py-2.5 text-[11px] text-[var(--mute)]">
            {image ? (
              <span>נרות שנקראו מצילום מסך · גלגלת לזום, גרירה להזזה</span>
            ) : (
              <>
                <span className={loading ? 'live opacity-40' : 'live'} />
                <span className="truncate">
                  {loading ? 'מעדכן…' : `נר אחרון ${updated} (שעון ניו יורק)`} · מחיר ונרות מ-Yahoo, המחיר מתעדכן כל 2 שניות · הניתוח על נרות סגורים בלבד
                </span>
              </>
            )}
          </div>
        </section>

        <div className="shrink-0 lg:order-1 lg:h-full lg:w-[400px]">
          <Panel
            decision={decision && <DecisionCard d={decision} />}
            trade={
              <MyTrade
                key={symbolNow}
                symbol={symbolNow}
                price={image ? null : (price ?? null)}
                position={myPos}
                setup={shown?.status === 'setup' ? shown.setup : null}
                systemDir={systemDir}
                closed={closedTrades}
                account={settings.account}
                riskPct={settings.riskPct}
                onSave={savePosition}
                onClose={closePosition}
              />
            }
            market={
!image && <ContextCard symbol={symbolNow} />}
            news={!image && <NewsCard symbol={symbolNow} />}
            journal={!image && <Journal entries={journal} onClear={clearJournal} />}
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
            onLearn={setLearn}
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
          onSymbol={(inst) => {
            setImage(null)
            setInstrument(inst)
            setStrategyId('auto')
            setImportOpen(false)
          }}
        />
      )}
      {learn && <Learn ctx={ctx} symbol={data?.instrument.symbol ?? instrument.symbol} startId={learn} onClose={() => setLearn(null)} />}
      {budget && (
        <Budget
          onOpen={(inst, frame, strategy) => {
            setInstrument(inst)
            setTf(frame)
            setStrategyId(strategy)
          }}
          onClose={() => setBudget(false)}
        />
      )}
      {score && ctx && !image && <Scoreboard ctx={ctx} symbol={symbolNow} tfLabel={TF_LABEL[ctx.tf]} onPick={setStrategyId} onClose={() => setScore(false)} />}
      <Toasts toasts={toasts} onDismiss={dismiss} />
      {radar && <Radar tf={tf} tfLabel={TF_LABEL[tf]} onPick={setInstrument} onClose={() => setRadar(false)} />}
      {glossary && <Glossary focus={glossary.focus} onClose={() => setGlossary(null)} />}
      {welcome && <Welcome onClose={closeWelcome} />}
    </div>
  )
}
