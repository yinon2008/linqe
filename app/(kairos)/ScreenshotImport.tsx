'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Candle, Instrument } from '@/lib/trader/types'
import SymbolSearch from './SymbolSearch'
import { MIN_QUALITY, calibrate, readChartImage, toRelative } from '@/lib/trader/image/reader'
import type { ReadResult, Region, RGB } from '@/lib/trader/image/reader'

export type ImportResult = { candles: Candle[]; calibrated: boolean }

type Mode = 'none' | 'up' | 'down' | 'region' | 'cal0' | 'cal1'
type CalPoint = { y: number | null; price: string }

const MAX_W = 2400

const css = (c: RGB | null) => (c ? `rgb(${c[0]},${c[1]},${c[2]})` : 'transparent')

export default function ScreenshotImport({ file, onClose, onDone, onSymbol }: { file: File | null; onClose: () => void; onDone: (r: ImportResult) => void; onSymbol: (i: Instrument) => void }) {
  const [inst, setInst] = useState<Instrument | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const source = useRef<HTMLCanvasElement | null>(null) // the image at reading resolution
  const [version, setVersion] = useState(0)
  const [read, setRead] = useState<ReadResult | null>(null)
  const [up, setUp] = useState<RGB | undefined>()
  const [down, setDown] = useState<RGB | undefined>()
  const [region, setRegion] = useState<Region | undefined>()
  const [mode, setMode] = useState<Mode>('none')
  const [cal, setCal] = useState<[CalPoint, CalPoint]>([{ y: null, price: '' }, { y: null, price: '' }])
  const [error, setError] = useState('')
  const [over, setOver] = useState(false)
  const dragStart = useRef<{ x: number; y: number } | null>(null)
  const [dragBox, setDragBox] = useState<Region | null>(null)

  const load = useCallback((f: File | Blob) => {
    if (!f.type.startsWith('image/')) {
      setError('הקובץ אינו תמונה.')
      return
    }
    const url = URL.createObjectURL(f)
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, MAX_W / img.naturalWidth)
      const cv = document.createElement('canvas')
      cv.width = Math.round(img.naturalWidth * scale)
      cv.height = Math.round(img.naturalHeight * scale)
      cv.getContext('2d', { willReadFrequently: true })?.drawImage(img, 0, 0, cv.width, cv.height)
      source.current = cv
      URL.revokeObjectURL(url)
      setError('')
      setUp(undefined)
      setDown(undefined)
      setRegion(undefined)
      setCal([{ y: null, price: '' }, { y: null, price: '' }])
      setMode('none')
      setVersion((v) => v + 1)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      setError('לא הצלחתי לפתוח את התמונה.')
    }
    img.src = url
  }, [])

  useEffect(() => {
    if (file) load(file)
  }, [file, load])

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items ?? []).find((i) => i.type.startsWith('image/'))
      const f = item?.getAsFile()
      if (f) {
        e.preventDefault()
        load(f)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('paste', onPaste)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('paste', onPaste)
      window.removeEventListener('keydown', onKey)
    }
  }, [load, onClose])

  // read candles whenever the image or the reading options change
  useEffect(() => {
    const src = source.current
    if (!src) return
    const g = src.getContext('2d', { willReadFrequently: true })
    if (!g) return
    const data = g.getImageData(0, 0, src.width, src.height)
    setRead(readChartImage({ data: data.data, width: src.width, height: src.height }, { up, down, region }))
  }, [version, up, down, region])

  // paint the image with the reading drawn over it
  useEffect(() => {
    const src = source.current
    const cv = canvasRef.current
    if (!src || !cv) return
    cv.width = src.width
    cv.height = src.height
    const g = cv.getContext('2d')
    if (!g) return
    g.drawImage(src, 0, 0)
    const lw = Math.max(1.5, src.width / 900)
    if (read) {
      g.lineWidth = lw
      g.strokeStyle = '#00e5ff'
      g.shadowColor = 'rgba(0,0,0,0.9)'
      g.shadowBlur = 2
      for (const c of read.candles) {
        g.beginPath()
        g.moveTo(c.x + 0.5, c.h)
        g.lineTo(c.x + 0.5, c.l)
        g.stroke()
        g.strokeRect(c.x - c.w / 2, Math.min(c.o, c.c), c.w + 1, Math.max(1, Math.abs(c.c - c.o)))
      }
      g.shadowBlur = 0
    }
    const box = dragBox ?? region
    if (box) {
      g.fillStyle = 'rgba(0,0,0,0.45)'
      const x0 = Math.min(box.x0, box.x1)
      const x1 = Math.max(box.x0, box.x1)
      const y0 = Math.min(box.y0, box.y1)
      const y1 = Math.max(box.y0, box.y1)
      g.fillRect(0, 0, cv.width, y0)
      g.fillRect(0, y1, cv.width, cv.height - y1)
      g.fillRect(0, y0, x0, y1 - y0)
      g.fillRect(x1, y0, cv.width - x1, y1 - y0)
      g.strokeStyle = '#d9f24f'
      g.lineWidth = lw
      g.strokeRect(x0, y0, x1 - x0, y1 - y0)
    }
    cal.forEach((p, i) => {
      if (p.y == null) return
      g.strokeStyle = '#d9f24f'
      g.lineWidth = lw
      g.setLineDash([8 * lw, 5 * lw])
      g.beginPath()
      g.moveTo(0, p.y)
      g.lineTo(cv.width, p.y)
      g.stroke()
      g.setLineDash([])
      g.direction = 'ltr'
      g.textAlign = 'left'
      g.font = `bold ${Math.round(14 * lw)}px system-ui`
      g.fillStyle = '#d9f24f'
      g.fillText(`${i + 1}${p.price ? ` = ${p.price}` : ''}`, 8 * lw, p.y - 5 * lw)
    })
  }, [read, region, dragBox, cal, version])

  const toImage = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cv = e.currentTarget
    const r = cv.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * cv.width, y: ((e.clientY - r.top) / r.height) * cv.height }
  }

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = toImage(e)
    if (mode === 'region') {
      e.currentTarget.setPointerCapture(e.pointerId)
      dragStart.current = p
      setDragBox({ x0: p.x, y0: p.y, x1: p.x, y1: p.y })
      return
    }
    if (mode === 'up' || mode === 'down') {
      const d = source.current?.getContext('2d', { willReadFrequently: true })?.getImageData(Math.floor(p.x), Math.floor(p.y), 1, 1).data
      if (d) {
        const c: RGB = [d[0], d[1], d[2]]
        if (mode === 'up') setUp(c)
        else setDown(c)
      }
      setMode('none')
      return
    }
    if (mode === 'cal0' || mode === 'cal1') {
      const i = mode === 'cal0' ? 0 : 1
      setCal((prev) => {
        const next: [CalPoint, CalPoint] = [{ ...prev[0] }, { ...prev[1] }]
        next[i].y = p.y
        return next
      })
      setMode('none')
    }
  }
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'region' || !dragStart.current) return
    const p = toImage(e)
    setDragBox({ x0: dragStart.current.x, y0: dragStart.current.y, x1: p.x, y1: p.y })
  }
  const onPointerUp = () => {
    if (mode !== 'region' || !dragStart.current || !dragBox) return
    dragStart.current = null
    if (Math.abs(dragBox.x1 - dragBox.x0) > 20 && Math.abs(dragBox.y1 - dragBox.y0) > 20) setRegion(dragBox)
    setDragBox(null)
    setMode('none')
  }

  const pa = Number(cal[0].price)
  const pb = Number(cal[1].price)
  const calReady =
    cal[0].y != null && cal[1].y != null && cal[0].price !== '' && cal[1].price !== '' && Number.isFinite(pa) && Number.isFinite(pb) && pa !== pb && cal[0].y !== cal[1].y
  const calUpsideDown = calReady && (cal[0].y as number) < (cal[1].y as number) !== pa > pb
  const calibrated = calReady && !calUpsideDown
  const quality = read?.quality ?? 0
  const canAnalyze = !!read && quality >= MIN_QUALITY

  const finish = () => {
    if (!read || !canAnalyze) return
    const candles = calibrated
      ? calibrate(read.candles, { y: cal[0].y as number, price: pa }, { y: cal[1].y as number, price: pb })
      : toRelative(read.candles)
    onDone({ candles, calibrated })
  }

  const has = version > 0
  const tool = (m: Mode, label: string) => (
    <button
      onClick={() => setMode(mode === m ? 'none' : m)}
      className={`rounded-md border px-2.5 py-1.5 text-[12.5px] ${mode === m ? 'border-[#d9f24f] bg-[#d9f24f]/15 text-[#d9f24f]' : 'border-[#2a2a2e] text-[#d4d4d8] hover:border-[#3a3a40]'}`}
    >
      {label}
    </button>
  )
  const hint: Record<Mode, string> = {
    none: '',
    up: 'לחץ על גוף של נר עולה בתמונה',
    down: 'לחץ על גוף של נר יורד בתמונה',
    region: 'גרור מלבן סביב אזור הנרות בלבד',
    cal0: 'לחץ על גובה בתמונה שאתה יודע את המחיר שלו (למשל קו על ציר המחיר)',
    cal1: 'לחץ על גובה שני, רחוק מהראשון',
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 p-3" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex max-h-full w-full max-w-[1180px] flex-col overflow-hidden rounded-xl border border-[#2a2a2e] bg-[#151517] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1c1c1f] px-4 py-3">
          <h2 className="text-[16px] font-bold text-[#f4f4f5]">פתיחת מניה</h2>
          <button onClick={onClose} aria-label="סגור" className="rounded-md px-2 py-1 text-[#a1a1aa] hover:bg-[#1c1c1f] hover:text-white">
            ✕
          </button>
        </div>

        <div className="relative z-10 border-b border-[#1c1c1f] px-4 py-3">
          <p className="text-[14px] font-semibold text-[#f4f4f5]">איזו מניה זו? (חובה)</p>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#a1a1aa]">
            הקלד את שם המניה והמערכת תפתח אותה בלייב, עם מחירים אמיתיים בכל טווחי הזמן. אין צורך בצילום — הוא רק עוזר לך לזהות על איזה גרף מדובר.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
            <div className="w-[230px]">
              <SymbolSearch value={inst ? inst.symbol : ''} onPick={setInst} />
            </div>
            <button
              onClick={() => inst && onSymbol(inst)}
              disabled={!inst}
              className="rounded-full bg-[#d9f24f] px-5 py-2 text-[14px] font-bold text-[#0b0b0d] disabled:cursor-not-allowed disabled:bg-[#2a2a2e] disabled:text-[#6b6b74]"
            >
              {inst ? `פתח את ${inst.symbol} בלייב` : 'בחר מניה כדי להמשיך'}
            </button>
            {inst && inst.name !== inst.symbol && (
              <span className="truncate text-[12.5px] text-[#a1a1aa]" dir="auto">
                {inst.name}
              </span>
            )}
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <div className="min-h-0 flex-1 overflow-auto bg-[#0b0b0d] p-3">
            {has ? (
              <canvas
                ref={canvasRef}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                className={`block h-auto w-full rounded-md ${mode === 'none' ? '' : 'cursor-crosshair'}`}
                style={{ touchAction: 'none' }}
              />
            ) : (
              <label
                onDragOver={(e) => {
                  e.preventDefault()
                  setOver(true)
                }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setOver(false)
                  const f = e.dataTransfer.files[0]
                  if (f) load(f)
                }}
                className={`flex h-[360px] cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed text-center ${over ? 'border-[#d9f24f] bg-[#d9f24f]/10' : 'border-[#2a2a2e]'}`}
              >
                <span className="text-[15px] font-semibold text-[#f4f4f5]">גרור לכאן צילום מסך, לחץ לבחירת קובץ, או הדבק עם Ctrl+V</span>
                <span className="max-w-[460px] text-[13px] leading-relaxed text-[#a1a1aa]">
                  צילום מסך נקי של גרף נרות (למשל מ-TradingView), עם נרות ירוקים ואדומים מלאים ורווח ביניהם. צילום של המסך בטלפון לא ייקרא נכון.
                </span>
                <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
              </label>
            )}
            {error && <p className="mt-2 text-[13px] text-[#ff8f85]">{error}</p>}
          </div>

          {has && read && (
            <div className="w-full shrink-0 overflow-y-auto border-t border-[#1c1c1f] p-4 lg:w-[320px] lg:border-r lg:border-t-0">
              <div className="mb-1 flex items-center justify-between text-[13px]">
                <span className="text-[#a1a1aa]">נרות שנקראו</span>
                <span className="font-semibold tabular-nums text-[#f4f4f5]">{read.candles.length}</span>
              </div>
              <div className="mb-1 flex items-center justify-between text-[13px]">
                <span className="text-[#a1a1aa]">איכות הקריאה</span>
                <span className={`font-semibold tabular-nums ${quality >= 0.7 ? 'text-[#c5ee4f]' : quality >= MIN_QUALITY ? 'text-[#d9f24f]' : 'text-[#ff8f85]'}`}>{Math.round(quality * 100)}%</span>
              </div>
              <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-[#1c1c1f]">
                <div
                  className={`h-full ${quality >= 0.7 ? 'bg-[#c5ee4f]' : quality >= MIN_QUALITY ? 'bg-[#d9f24f]' : 'bg-[#ff8f85]'}`}
                  style={{ width: `${Math.round(quality * 100)}%` }}
                />
              </div>
              <p className="mb-3 text-[12.5px] leading-relaxed text-[#a1a1aa]">
                המסגרות התכולות על התמונה הן הנרות שהמערכת קראה. ודא שהן יושבות על הנרות האמיתיים לפני שאתה ממשיך.
              </p>
              {read.problems.map((p, i) => (
                <p key={i} className="mb-2 rounded-md bg-[#d9f24f]/10 px-2.5 py-2 text-[12.5px] leading-snug text-[#f2d9a0]">
                  ⚠ {p}
                </p>
              ))}

              <h3 className="mb-2 mt-4 text-[11px] font-semibold tracking-wide text-[#a1a1aa]">תיקון הקריאה</h3>
              <div className="flex flex-wrap gap-1.5">
                {tool('region', 'סמן אזור נרות')}
                {tool('up', 'צבע נר עולה')}
                {tool('down', 'צבע נר יורד')}
              </div>
              <div className="mt-2 flex items-center gap-3 text-[12px] text-[#a1a1aa]">
                <span className="flex items-center gap-1.5">
                  <i className="inline-block h-3 w-3 rounded-sm border border-white/20" style={{ background: css(read.up) }} /> עולה
                </span>
                <span className="flex items-center gap-1.5">
                  <i className="inline-block h-3 w-3 rounded-sm border border-white/20" style={{ background: css(read.down) }} /> יורד
                </span>
                {(region || up || down) && (
                  <button
                    className="mr-auto text-[#d9f24f] hover:underline"
                    onClick={() => {
                      setRegion(undefined)
                      setUp(undefined)
                      setDown(undefined)
                    }}
                  >
                    אפס
                  </button>
                )}
              </div>

              <h3 className="mb-2 mt-5 text-[11px] font-semibold tracking-wide text-[#a1a1aa]">כיול מחיר (מומלץ)</h3>
              <p className="mb-2 text-[12.5px] leading-relaxed text-[#a1a1aa]">
                סמן שני גבהים בתמונה והקלד את המחיר של כל אחד. בלי כיול תקבל סימונים על הגרף בלי מחירים ובלי גודל פוזיציה.
              </p>
              {[0, 1].map((i) => (
                <div key={i} className="mb-2 flex items-center gap-2">
                  {tool(i === 0 ? 'cal0' : 'cal1', `${cal[i].y == null ? 'סמן' : 'שנה'} נקודה ${i + 1}`)}
                  <input
                    dir="ltr"
                    type="number"
                    placeholder="מחיר"
                    value={cal[i].price}
                    onChange={(e) =>
                      setCal((prev) => {
                        const next: [CalPoint, CalPoint] = [{ ...prev[0] }, { ...prev[1] }]
                        next[i].price = e.target.value
                        return next
                      })
                    }
                    className="w-full rounded-md border border-[#2a2a2e] bg-[#0b0b0d] px-2 py-1.5 text-[13px] text-[#f4f4f5] outline-none focus:border-[#d9f24f]"
                  />
                </div>
              ))}
              {calUpsideDown && <p className="text-[12.5px] text-[#ff8f85]">המחיר הגבוה צריך להיות בנקודה הגבוהה יותר בתמונה. בדוק את שתי הנקודות.</p>}
              {calibrated && <p className="text-[12.5px] text-[#c5ee4f]">✓ הכיול תקין — הניתוח יוצג עם מחירים.</p>}

              {mode !== 'none' && <p className="mt-3 rounded-md bg-[#d9f24f]/10 px-2.5 py-2 text-[12.5px] text-[#d9f24f]">{hint[mode]}</p>}
            </div>
          )}
        </div>

        {has && (
          <div className="flex items-center justify-between gap-3 border-t border-[#1c1c1f] px-4 py-3">
            <button
              onClick={() => {
                source.current = null
                setRead(null)
                setVersion(0)
              }}
              className="text-[13px] text-[#a1a1aa] hover:text-white"
            >
              תמונה אחרת
            </button>
            <div className="flex items-center gap-3">
              {!canAnalyze && <span className="text-[12.5px] text-[#ff8f85]">הקריאה לא אמינה מספיק לניתוח</span>}
              <span className="hidden text-[12px] text-[#6b6b74] sm:inline">המניה לא ברשימה?</span>
              <button
                onClick={finish}
                disabled={!canAnalyze}
                title="תמונה קפואה: בלי מחיר חי, בלי ״לקנות / לא לקנות״ ובלי מעקב"
                className="rounded-full border border-[#3a3a3f] px-4 py-2 text-[13px] font-medium text-[#f4f4f5] hover:bg-[#1c1c1f] disabled:cursor-not-allowed disabled:opacity-40"
              >
                נתח רק את הצילום (בלי לייב)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
