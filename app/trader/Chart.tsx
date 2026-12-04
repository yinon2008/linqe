'use client'

import { useEffect, useRef } from 'react'
import type { Annotation, Candle, Setup, Timeframe } from '@/lib/trader/types'
import { nyParts } from '@/lib/trader/time'

type Props = {
  candles: Candle[]
  annotations: Annotation[]
  setup: Setup | null
  hasTime: boolean
  /** false for uncalibrated screenshots: the price scale is not real, so no numbers are shown. */
  showPrices: boolean
  tf: Timeframe
  /** Changing this resets zoom and pan (new symbol, timeframe or image). */
  resetKey: string
  /** Large faint text behind the candles (the symbol). */
  watermark?: string
}

const C = {
  bg: '#070a12',
  grid: 'rgba(120,160,255,0.07)',
  axis: '#8f9bb8',
  text: '#eaf0ff',
  up: '#19f5a5',
  down: '#ff4d6d',
  entry: '#22e3ff',
  cross: '#5f6b88',
}
const AXIS_W = 66
const AXIS_H = 24
const PAD_T = 10

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

const HEB = /[֐-׿]/
/** Draw a label with the right bidi base direction (Hebrew labels read right-to-left). */
function label(g: CanvasRenderingContext2D, text: string, x: number, y: number) {
  g.direction = HEB.test(text) ? 'rtl' : 'ltr'
  g.fillText(text, x, y)
  g.direction = 'ltr'
}

function niceStep(raw: number): number {
  if (!(raw > 0)) return 1
  const p = Math.pow(10, Math.floor(Math.log10(raw)))
  const f = raw / p
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p
}

function fmtPrice(p: number): string {
  const a = Math.abs(p)
  return p.toLocaleString('en-US', { minimumFractionDigits: a >= 1000 ? 1 : 2, maximumFractionDigits: a >= 1000 ? 1 : 2 })
}

export default function Chart({ candles, annotations, setup, hasTime, showPrices, tf, resetKey, watermark }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const view = useRef({ from: 0, to: 100 })
  const cross = useRef<{ x: number; y: number } | null>(null)
  const drag = useRef<{ x: number; from: number; to: number } | null>(null)
  const props = useRef({ candles, annotations, setup, hasTime, showPrices, tf, watermark })
  props.current = { candles, annotations, setup, hasTime, showPrices, tf, watermark }
  const font = useRef("system-ui, sans-serif")
  const raf = useRef(0)

  const resetView = () => {
    const n = props.current.candles.length
    const to = n + 8
    view.current = { from: Math.max(-2, to - 140), to }
  }

  const draw = () => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const { candles: cs, annotations: anns, setup: su, hasTime: ht, showPrices: sp, tf: frame, watermark: wm } = props.current
    const dpr = window.devicePixelRatio || 1
    const W = wrap.clientWidth
    const H = wrap.clientHeight
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr)
      canvas.height = Math.round(H * dpr)
    }
    const g = canvas.getContext('2d')
    if (!g) return
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    const bgGrad = g.createLinearGradient(0, 0, 0, H)
    bgGrad.addColorStop(0, '#0a0f1c')
    bgGrad.addColorStop(1, '#05070d')
    g.fillStyle = bgGrad
    g.fillRect(0, 0, W, H)
    const FONT = '12px ' + font.current
    g.font = FONT
    g.direction = 'ltr'
    const n = cs.length
    const plotW = W - AXIS_W
    const plotH = H - AXIS_H - PAD_T
    if (n === 0 || plotW < 40 || plotH < 40) return

    if (wm) {
      g.save()
      g.font = '800 ' + Math.round(Math.min(plotW / Math.max(wm.length, 3) * 1.1, plotH * 0.42)) + 'px ' + font.current
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillStyle = 'rgba(120,160,255,0.045)'
      g.fillText(wm, plotW / 2, PAD_T + plotH / 2)
      g.restore()
    }

    const { from, to } = view.current
    const barW = plotW / (to - from)
    const X = (i: number) => (i - from + 0.5) * barW
    const i0 = Math.max(0, Math.floor(from))
    const i1 = Math.min(n - 1, Math.ceil(to))

    let lo = Infinity
    let hi = -Infinity
    for (let i = i0; i <= i1; i++) {
      lo = Math.min(lo, cs[i].l)
      hi = Math.max(hi, cs[i].h)
    }
    if (!Number.isFinite(lo)) {
      lo = cs[n - 1].l
      hi = cs[n - 1].h
    }
    if (su) {
      const span = Math.max(hi - lo, 1e-9)
      for (const p of [su.entry, su.stop, ...su.targets]) {
        if (p > hi && p - hi < span * 1.5) hi = p
        if (p < lo && lo - p < span * 1.5) lo = p
      }
    }
    if (hi - lo < 1e-9) {
      hi += 1
      lo -= 1
    }
    const padY = (hi - lo) * 0.07
    hi += padY
    lo -= padY
    const Y = (p: number) => PAD_T + ((hi - p) / (hi - lo)) * plotH

    // grid + price axis
    const step = niceStep((hi - lo) / 7)
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    for (let p = Math.ceil(lo / step) * step; p <= hi; p += step) {
      const y = Math.round(Y(p)) + 0.5
      g.strokeStyle = C.grid
      g.beginPath()
      g.moveTo(0, y)
      g.lineTo(plotW, y)
      g.stroke()
      if (sp) {
        g.fillStyle = C.axis
        g.fillText(fmtPrice(p), plotW + 8, y)
      }
    }

    // time axis
    if (ht) {
      g.textAlign = 'center'
      g.fillStyle = C.axis
      const every = Math.max(1, Math.round(96 / barW))
      let lastDate = ''
      for (let i = Math.ceil(i0 / every) * every; i <= i1; i += every) {
        const p = nyParts(cs[i].t)
        const hhmm = `${String(Math.floor(p.minutes / 60)).padStart(2, '0')}:${String(p.minutes % 60).padStart(2, '0')}`
        const dm = `${p.date.slice(8, 10)}/${p.date.slice(5, 7)}`
        const label = frame === '1d' ? dm : p.date !== lastDate ? dm : hhmm
        lastDate = p.date
        g.fillText(label, X(i), H - AXIS_H / 2)
        g.strokeStyle = C.grid
        g.beginPath()
        g.moveTo(Math.round(X(i)) + 0.5, PAD_T)
        g.lineTo(Math.round(X(i)) + 0.5, PAD_T + plotH)
        g.stroke()
      }
    }

    g.save()
    g.beginPath()
    g.rect(0, 0, plotW, PAD_T + plotH)
    g.clip()

    // zones behind candles
    for (const a of anns) {
      if (a.type !== 'zone') continue
      const x1 = X(a.i1) - barW / 2
      const x2 = a.i2 == null ? plotW : X(a.i2) + barW / 2
      const y1 = Y(a.top)
      const y2 = Y(a.bottom)
      g.fillStyle = rgba(a.color, 0.13)
      g.fillRect(x1, y1, x2 - x1, y2 - y1)
      g.strokeStyle = rgba(a.color, 0.55)
      g.lineWidth = 1
      g.strokeRect(Math.round(x1) + 0.5, Math.round(y1) + 0.5, x2 - x1, y2 - y1)
      if (a.label) {
        g.fillStyle = rgba(a.color, 0.95)
        g.textAlign = 'left'
        g.textBaseline = 'top'
        label(g, a.label, Math.max(x1, 0) + 5, y1 + 4)
      }
    }

    // risk / reward bands for the setup
    if (su) {
      const x0 = Math.max(0, X(n - 1) + barW)
      const ye = Y(su.entry)
      g.fillStyle = rgba(C.down, 0.1)
      g.fillRect(x0, Math.min(ye, Y(su.stop)), plotW - x0, Math.abs(Y(su.stop) - ye))
      g.fillStyle = rgba(C.up, 0.1)
      const yt = Y(su.targets[su.targets.length - 1])
      g.fillRect(x0, Math.min(ye, yt), plotW - x0, Math.abs(yt - ye))
    }

    // candles
    const bw = Math.max(1, Math.floor(barW * 0.72))
    for (let i = i0; i <= i1; i++) {
      const k = cs[i]
      const up = k.c >= k.o
      const x = X(i)
      g.fillStyle = up ? C.up : C.down
      g.fillRect(Math.round(x), Math.round(Y(k.h)), 1, Math.max(1, Math.round(Y(k.l) - Y(k.h))))
      const top = Y(Math.max(k.o, k.c))
      g.fillRect(Math.round(x - bw / 2), top, bw, Math.max(1, Y(Math.min(k.o, k.c)) - top))
    }

    // last price: dotted glowing line
    {
      const k = cs[n - 1]
      const col = k.c >= k.o ? C.up : C.down
      const y = Math.round(Y(k.c)) + 0.5
      g.save()
      g.strokeStyle = rgba(col, 0.75)
      g.shadowColor = col
      g.shadowBlur = 8
      g.setLineDash([2, 4])
      g.beginPath()
      g.moveTo(0, y)
      g.lineTo(plotW, y)
      g.stroke()
      g.restore()
    }

    // series, lines, hlines, markers
    for (const a of anns) {
      if (a.type === 'series') {
        g.strokeStyle = rgba(a.color, 0.9)
        g.lineWidth = 1.4
        g.beginPath()
        let started = false
        for (let i = Math.max(0, i0 - 1); i <= i1; i++) {
          const v = a.values[i]
          if (v == null) {
            started = false
            continue
          }
          if (started) g.lineTo(X(i), Y(v))
          else g.moveTo(X(i), Y(v))
          started = true
        }
        g.stroke()
      } else if (a.type === 'line') {
        g.strokeStyle = rgba(a.color, 0.9)
        g.lineWidth = 1.2
        g.setLineDash([4, 4])
        g.beginPath()
        g.moveTo(X(a.i1), Y(a.p1))
        g.lineTo(X(a.i2), Y(a.p2))
        g.stroke()
        g.setLineDash([])
      } else if (a.type === 'hline') {
        const y = Math.round(Y(a.price)) + 0.5
        g.strokeStyle = rgba(a.color, 0.9)
        g.lineWidth = 1
        if (a.dashed) g.setLineDash([5, 4])
        g.beginPath()
        g.moveTo(Math.max(0, X(a.i1)), y)
        g.lineTo(plotW, y)
        g.stroke()
        g.setLineDash([])
        if (a.label) {
          g.fillStyle = rgba(a.color, 1)
          g.textAlign = 'left'
          g.textBaseline = 'bottom'
          label(g, a.label, Math.max(4, X(a.i1) + 4), y - 3)
        }
      }
    }
    for (const a of anns) {
      if (a.type !== 'marker') continue
      const x = X(a.i)
      const y = Y(a.price) + (a.above ? -7 : 7)
      g.fillStyle = a.color
      g.beginPath()
      if (a.above) {
        g.moveTo(x, y + 4)
        g.lineTo(x - 5, y - 4)
        g.lineTo(x + 5, y - 4)
      } else {
        g.moveTo(x, y - 4)
        g.lineTo(x - 5, y + 4)
        g.lineTo(x + 5, y + 4)
      }
      g.closePath()
      g.fill()
      g.textAlign = 'center'
      g.textBaseline = a.above ? 'bottom' : 'top'
      const tw = g.measureText(a.label).width
      const tx = Math.min(Math.max(x, tw / 2 + 4), plotW - tw / 2 - 4)
      const ty = a.above ? y - 7 : y + 7
      g.fillStyle = rgba(C.bg, 0.75)
      g.fillRect(tx - tw / 2 - 3, a.above ? ty - 15 : ty - 1, tw + 6, 16)
      g.fillStyle = a.color
      label(g, a.label, tx, ty)
    }

    // setup lines
    const tags: { y: number; color: string; text: string }[] = []
    if (su) {
      const rows: [number, string, string][] = [
        [su.entry, C.entry, 'כניסה'],
        [su.stop, C.down, 'סטופ'],
        ...su.targets.map((t, i): [number, string, string] => [t, C.up, `יעד ${i + 1}`]),
      ]
      for (const [p, color, name] of rows) {
        const y = Math.round(Y(p)) + 0.5
        g.strokeStyle = rgba(color, 0.95)
        g.lineWidth = 1.4
        g.shadowColor = color
        g.shadowBlur = 10
        g.setLineDash([7, 4])
        g.beginPath()
        g.moveTo(0, y)
        g.lineTo(plotW, y)
        g.stroke()
        g.setLineDash([])
        g.shadowBlur = 0
        g.fillStyle = color
        g.textAlign = 'right'
        g.textBaseline = 'bottom'
        label(g, name, plotW - 6, y - 3)
        tags.push({ y, color, text: sp ? fmtPrice(p) : name })
      }
    }
    g.restore()

    // axis tags
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    const last = cs[n - 1]
    if (sp) tags.unshift({ y: Y(last.c), color: last.c >= last.o ? C.up : C.down, text: fmtPrice(last.c) })
    for (const t of tags) {
      if (t.y < PAD_T - 4 || t.y > PAD_T + plotH + 4) continue
      g.fillStyle = t.color
      g.fillRect(plotW + 1, t.y - 9, AXIS_W - 2, 18)
      g.fillStyle = '#04060c'
      label(g, t.text, plotW + 7, t.y + 0.5)
    }

    // crosshair + readout
    const cr = cross.current
    let hover = n - 1
    if (cr && cr.x < plotW && cr.y < PAD_T + plotH) {
      hover = Math.min(n - 1, Math.max(0, Math.round(cr.x / barW + from - 0.5)))
      g.strokeStyle = C.cross
      g.setLineDash([3, 3])
      g.beginPath()
      g.moveTo(Math.round(X(hover)) + 0.5, PAD_T)
      g.lineTo(Math.round(X(hover)) + 0.5, PAD_T + plotH)
      g.moveTo(0, Math.round(cr.y) + 0.5)
      g.lineTo(plotW, Math.round(cr.y) + 0.5)
      g.stroke()
      g.setLineDash([])
      if (sp) {
        g.fillStyle = '#1c2540'
        g.fillRect(plotW + 1, cr.y - 9, AXIS_W - 2, 18)
        g.fillStyle = C.text
        g.fillText(fmtPrice(hi - ((cr.y - PAD_T) / plotH) * (hi - lo)), plotW + 7, cr.y + 0.5)
      }
    }
    if (sp) {
      const k = cs[hover]
      const parts = [`O ${fmtPrice(k.o)}`, `H ${fmtPrice(k.h)}`, `L ${fmtPrice(k.l)}`, `C ${fmtPrice(k.c)}`]
      if (ht) {
        const p = nyParts(k.t)
        const hhmm = `${String(Math.floor(p.minutes / 60)).padStart(2, '0')}:${String(p.minutes % 60).padStart(2, '0')}`
        parts.unshift(frame === '1d' ? p.date : `${p.date.slice(8, 10)}/${p.date.slice(5, 7)} ${hhmm}`)
      }
      const text = parts.join('   ')
      g.textAlign = 'left'
      g.textBaseline = 'top'
      g.fillStyle = rgba(C.bg, 0.8)
      g.fillRect(6, 6, g.measureText(text).width + 12, 20)
      g.fillStyle = k.c >= k.o ? C.up : C.down
      g.fillText(text, 12, 10)
    }
  }

  const schedule = () => {
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(draw)
  }

  useEffect(() => {
    resetView()
    schedule()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey])

  useEffect(() => {
    schedule()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candles, annotations, setup, hasTime, showPrices, tf, watermark])

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    font.current = getComputedStyle(wrap).fontFamily || font.current
    const ro = new ResizeObserver(schedule)
    ro.observe(wrap)
    const clamp = (from: number, to: number) => {
      const n = props.current.candles.length
      const count = Math.min(Math.max(to - from, 15), Math.max(n + 40, 60))
      let f = from
      if (f + count > n + count * 0.6) f = n + count * 0.6 - count
      if (f < -count * 0.6) f = -count * 0.6
      view.current = { from: f, to: f + count }
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = canvas.getBoundingClientRect()
      const plotW = rect.width - AXIS_W
      const { from, to } = view.current
      const at = from + ((e.clientX - rect.left) / plotW) * (to - from)
      const k = e.deltaY > 0 ? 1.15 : 1 / 1.15
      clamp(at - (at - from) * k, at + (to - at) * k)
      schedule()
    }
    const onDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId)
      drag.current = { x: e.clientX, from: view.current.from, to: view.current.to }
    }
    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      if (drag.current) {
        const barW = (rect.width - AXIS_W) / (drag.current.to - drag.current.from)
        const d = (e.clientX - drag.current.x) / barW
        clamp(drag.current.from - d, drag.current.to - d)
      }
      cross.current = { x: e.clientX - rect.left, y: e.clientY - rect.top }
      schedule()
    }
    const onUp = () => {
      drag.current = null
    }
    const onLeave = () => {
      cross.current = null
      schedule()
    }
    const onDbl = () => {
      resetView()
      schedule()
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)
    canvas.addEventListener('pointerleave', onLeave)
    canvas.addEventListener('dblclick', onDbl)
    return () => {
      ro.disconnect()
      cancelAnimationFrame(raf.current)
      canvas.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      canvas.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('dblclick', onDbl)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div ref={wrapRef} dir="ltr" className="relative h-full w-full overflow-hidden">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full cursor-crosshair" style={{ touchAction: 'none' }} />
    </div>
  )
}
