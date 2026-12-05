'use client'

import { useEffect, useRef } from 'react'
import type { Annotation, Candle, Setup, Timeframe } from '@/lib/trader/types'
import { nyParts } from '@/lib/trader/time'
import { TWO_POINT, fibPrices, hitTest, measure, setEnd, shift, snapPrice, timeOfX, xOfTime } from '@/lib/trader/drawings'
import type { Drawing, Point, Tool } from '@/lib/trader/drawings'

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
  /** Unix seconds when the last candle (the forming one) closes; shows a countdown under the live price. */
  closeAt?: number | null
  /** Large faint text behind the candles (the symbol). */
  watermark?: string
  /** Candle colours and chart background chosen by the user. */
  colors?: { up: string; down: string; bg: string }
  /** Volume columns along the bottom of the plot. */
  volume?: boolean
  /** Text at the start of the legend line, e.g. "ANT · 5m". */
  title?: string
  /** Active drawing tool, the user's drawings and what to do when they change. */
  tool?: Tool
  drawings?: Drawing[]
  onDrawings?: (list: Drawing[]) => void
  /** Called when a drawing is finished, so the toolbar can go back to the cursor. */
  onToolDone?: () => void
  /** Snap new points to the nearest open, high, low or close. */
  magnet?: boolean
}

type Draft = { type: 'trend' | 'ray' | 'rect' | 'fib' | 'measure'; a: Point; b: Point; placing: boolean; x: number; y: number }
type Geo = { from: number; barW: number; lo: number; hi: number; plotW: number; plotH: number; times: number[]; span: number }
const SPAN: Record<Timeframe, number> = { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '1d': 86400 }
const INK = '#4c8dff'
const NO_DRAWINGS: Drawing[] = []
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

const BASE = {
  bg: '#11141a',
  grid: 'rgba(255,255,255,0.055)',
  axis: '#7c7c85',
  text: '#e6e8ec',
  up: '#1fb893',
  down: '#f0525a',
  entry: '#e6e8ec',
  cross: '#55555d',
}
const AXIS_W = 74
const AXIS_H = 24
const PAD_T = 10

const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
}
/** Text colour that stays readable on a filled tag of the given colour. */
const onTag = (hex: string) => (lum(hex) > 0.5 ? '#0a0c10' : '#ffffff')
/** On a light background, pale drawing colours are darkened so they stay visible. */
function darken(hex: string): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex) || lum(hex) < 0.6) return hex
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number) => Math.round(v * 0.5).toString(16).padStart(2, '0')
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`
}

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

export default function Chart({ candles, annotations, setup, hasTime, showPrices, tf, resetKey, watermark, closeAt, colors, volume, title, tool = 'cursor', drawings = NO_DRAWINGS, onDrawings, onToolDone, magnet }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const view = useRef({ from: 0, to: 100 })
  const cross = useRef<{ x: number; y: number } | null>(null)
  const drag = useRef<{ x: number; y: number; from: number; to: number; shift: number } | null>(null)
  const props = useRef({ candles, annotations, setup, hasTime, showPrices, tf, watermark, closeAt, colors, volume, title, tool, drawings, onDrawings, onToolDone, magnet })
  props.current = { candles, annotations, setup, hasTime, showPrices, tf, watermark, closeAt, colors, volume, title, tool, drawings, onDrawings, onToolDone, magnet }
  const geo = useRef<Geo | null>(null)
  const draft = useRef<Draft | null>(null)
  const selected = useRef<string | null>(null)
  /** A drawing being dragged: shown from here until the pointer is released, then saved. */
  const moving = useRef<{ part: 'a' | 'b' | 'body'; start: Point; orig: Drawing; now: Drawing } | null>(null)
  /** Manual price scale: k stretches the range, shift moves it. k = 1 and shift = 0 is automatic. */
  const yv = useRef({ k: 1, shift: 0 })
  const ydrag = useRef<{ y: number; k: number } | null>(null)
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
    const { candles: cs, annotations: rawAnns, setup: su, hasTime: ht, showPrices: sp, tf: frame } = props.current
    const pick = props.current.colors
    const light = !!pick && lum(pick.bg) > 0.6
    const C = {
      ...BASE,
      ...(pick ?? {}),
      ...(light ? { grid: 'rgba(0,0,0,0.08)', axis: '#5c5c66', text: '#e6e8ec', entry: '#18181b', cross: '#9a9aa3' } : {}),
    }
    const anns = light ? rawAnns.map((a) => ({ ...a, color: darken(a.color) })) : rawAnns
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
    g.fillStyle = C.bg
    g.fillRect(0, 0, W, H)
    const FONT = '12px ' + font.current
    g.font = FONT
    g.direction = 'ltr'
    const n = cs.length
    const plotW = W - AXIS_W
    const plotH = H - AXIS_H - PAD_T
    if (n === 0 || plotW < 40 || plotH < 40) return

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
    {
      const mid = (hi + lo) / 2
      const half = ((hi - lo) / 2) * yv.current.k
      hi = mid + half + yv.current.shift
      lo = mid - half + yv.current.shift
    }
    const times = ht ? cs.map((k) => k.t) : cs.map((_, i) => i)
    const span = ht ? SPAN[frame] : 1
    geo.current = { from, barW, lo, hi, plotW, plotH, times, span }
    const Y = (p: number) => PAD_T + ((hi - p) / (hi - lo)) * plotH

    // grid + price axis
    const step = niceStep((hi - lo) / 7)
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    for (let p = Math.ceil(lo / step) * step; p <= hi; p += step) {
      const y = Math.round(Y(p)) + 0.5
      g.strokeStyle = C.grid
      g.setLineDash([1, 5])
      g.beginPath()
      g.moveTo(0, y)
      g.lineTo(plotW, y)
      g.stroke()
      g.setLineDash([])
      if (sp) {
        g.fillStyle = C.axis
        g.fillText(fmtPrice(p), plotW + 10, y)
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

    const bw = Math.max(1, Math.floor(barW * 0.72))
    // volume columns: bottom sixth of the plot, scaled to the tallest one in view
    if (props.current.volume) {
      let vmax = 0
      for (let i = i0; i <= i1; i++) vmax = Math.max(vmax, cs[i].v ?? 0)
      if (vmax > 0) {
        const vh = plotH * 0.16
        for (let i = i0; i <= i1; i++) {
          const k = cs[i]
          if (!k.v) continue
          const h = Math.max(1, (k.v / vmax) * vh)
          g.fillStyle = rgba(k.c >= k.o ? C.up : C.down, 0.3)
          g.fillRect(Math.round(X(i) - bw / 2), PAD_T + plotH - h, bw, h)
        }
      }
    }

    // candles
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
      g.strokeStyle = rgba(col, 0.55)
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
        g.setLineDash([7, 4])
        g.beginPath()
        g.moveTo(0, y)
        g.lineTo(plotW, y)
        g.stroke()
        g.setLineDash([])
        g.fillStyle = color
        g.textAlign = 'right'
        g.textBaseline = 'bottom'
        label(g, name, plotW - 6, y - 3)
        tags.push({ y, color, text: sp ? fmtPrice(p) : name })
      }
    }
    // the user's drawings
    {
      const tX = (t: number) => (xOfTime(times, t, span) - from + 0.5) * barW
      const handle = (x: number, y: number) => {
        g.fillStyle = C.bg
        g.strokeStyle = INK
        g.lineWidth = 1.5
        g.beginPath()
        g.arc(x, y, 4, 0, Math.PI * 2)
        g.fill()
        g.stroke()
      }
      const one = (d: Drawing | Draft, on: boolean) => {
        g.strokeStyle = INK
        g.fillStyle = INK
        g.lineWidth = on ? 2 : 1.4
        g.setLineDash([])
        if (d.type === 'hline') {
          const y = Math.round(Y(d.p)) + 0.5
          g.beginPath()
          g.moveTo(0, y)
          g.lineTo(plotW, y)
          g.stroke()
          tags.push({ y, color: INK, text: sp ? fmtPrice(d.p) : '' })
          if (on) handle(plotW / 2, y)
          return
        }
        if (d.type === 'vline') {
          const x = Math.round(tX(d.t)) + 0.5
          g.beginPath()
          g.moveTo(x, PAD_T)
          g.lineTo(x, PAD_T + plotH)
          g.stroke()
          if (on) handle(x, PAD_T + plotH / 2)
          return
        }
        const ax = tX(d.a.t)
        const ay = Y(d.a.p)
        const bx = tX(d.b.t)
        const by = Y(d.b.p)
        if (d.type === 'trend' || d.type === 'ray') {
          let ex = bx
          let ey = by
          if (d.type === 'ray' && Math.abs(bx - ax) > 1e-6) {
            ex = bx > ax ? Math.max(plotW, bx) : Math.min(0, bx)
            ey = ay + ((ex - ax) / (bx - ax)) * (by - ay)
          }
          g.beginPath()
          g.moveTo(ax, ay)
          g.lineTo(ex, ey)
          g.stroke()
        } else if (d.type === 'rect') {
          g.fillStyle = rgba(INK, 0.12)
          g.fillRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay))
          g.strokeRect(Math.round(Math.min(ax, bx)) + 0.5, Math.round(Math.min(ay, by)) + 0.5, Math.abs(bx - ax), Math.abs(by - ay))
        } else if (d.type === 'fib') {
          const left = Math.min(ax, bx)
          const tones = ['#9ba1ad', '#f0525a', '#e5a53a', '#1fb893', '#22a6b3', '#4c8dff', '#9ba1ad']
          g.setLineDash([4, 4])
          g.strokeStyle = rgba(INK, 0.5)
          g.lineWidth = 1
          g.beginPath()
          g.moveTo(ax, ay)
          g.lineTo(bx, by)
          g.stroke()
          g.setLineDash([])
          g.textAlign = 'left'
          g.textBaseline = 'bottom'
          fibPrices(d.a.p, d.b.p).forEach((f, i) => {
            const y = Math.round(Y(f.price)) + 0.5
            g.strokeStyle = tones[i]
            g.fillStyle = tones[i]
            g.lineWidth = on ? 1.6 : 1.1
            g.beginPath()
            g.moveTo(left, y)
            g.lineTo(plotW, y)
            g.stroke()
            g.fillText(sp ? `${f.level} (${fmtPrice(f.price)})` : String(f.level), Math.max(left, 0) + 4, y - 2)
          })
        } else if (d.type === 'measure') {
          const m = measure(d.a, d.b, times, span)
          const tone = m.dp >= 0 ? C.up : C.down
          g.fillStyle = rgba(tone, 0.14)
          g.fillRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay))
          g.strokeStyle = rgba(tone, 0.9)
          g.lineWidth = 1
          g.beginPath()
          g.moveTo(ax, ay)
          g.lineTo(bx, by)
          g.stroke()
          const sign = m.dp >= 0 ? '+' : '−'
          const text = `${sp ? `${sign}${fmtPrice(Math.abs(m.dp))}  ` : ''}(${sign}${Math.abs(m.pct * 100).toFixed(2)}%)  ·  ${Math.abs(m.bars)} bars`
          const tw = g.measureText(text).width + 14
          const cx = Math.min(Math.max((ax + bx) / 2, tw / 2 + 4), plotW - tw / 2 - 4)
          const cy = m.dp >= 0 ? Math.min(ay, by) - 16 : Math.max(ay, by) + 16
          g.fillStyle = tone
          g.beginPath()
          g.roundRect(cx - tw / 2, cy - 11, tw, 22, 3)
          g.fill()
          g.fillStyle = onTag(tone)
          g.textAlign = 'center'
          g.textBaseline = 'middle'
          g.fillText(text, cx, cy + 0.5)
        }
        if (on) {
          handle(ax, ay)
          handle(bx, by)
        }
      }
      const mv = moving.current
      for (const d of props.current.drawings) one(mv && mv.orig.id === d.id ? mv.now : d, d.id === selected.current)
      if (draft.current) one(draft.current, draft.current.placing)
    }
    g.restore()

    // axis tags
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    const last = cs[n - 1]
    for (const t of tags) {
      if (t.y < PAD_T - 4 || t.y > PAD_T + plotH + 4) continue
      g.fillStyle = t.color
      g.beginPath()
      g.roundRect(plotW + 1, t.y - 10, AXIS_W - 3, 20, 3)
      g.fill()
      g.fillStyle = onTag(t.color)
      label(g, t.text, plotW + 10, t.y + 0.5)
    }

    // live price tag, drawn last so it sits on top; with a countdown to the candle close when live
    if (sp) {
      const col = last.c >= last.o ? C.up : C.down
      const y = Math.min(PAD_T + plotH - 4, Math.max(PAD_T + 4, Y(last.c)))
      const until = props.current.closeAt
      const left = until ? Math.max(0, Math.round(until - Date.now() / 1000)) : -1
      const tall = left >= 0
      g.fillStyle = col
      g.beginPath()
      g.roundRect(plotW + 1, y - 10, AXIS_W - 3, tall ? 36 : 20, 3)
      g.fill()
      g.fillStyle = onTag(col)
      g.font = '600 ' + FONT
      label(g, fmtPrice(last.c), plotW + 10, y + 0.5)
      g.font = FONT
      if (tall) {
        const mm = left >= 3600 ? `${Math.floor(left / 3600)}:${String(Math.floor((left % 3600) / 60)).padStart(2, '0')}` : String(Math.floor(left / 60)).padStart(2, '0')
        g.fillStyle = rgba(onTag(col), 0.7)
        label(g, `${mm}:${String(left % 60).padStart(2, '0')}`, plotW + 10, y + 16.5)
      }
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
        g.fillStyle = '#363c4a'
        g.beginPath()
        g.roundRect(plotW + 1, cr.y - 10, AXIS_W - 3, 20, 3)
        g.fill()
        g.fillStyle = C.text
        g.fillText(fmtPrice(hi - ((cr.y - PAD_T) / plotH) * (hi - lo)), plotW + 10, cr.y + 0.5)
      }
      // the time under the crosshair, on the time axis
      if (ht) {
        const p = nyParts(cs[hover].t)
        const hhmm = `${String(Math.floor(p.minutes / 60)).padStart(2, '0')}:${String(p.minutes % 60).padStart(2, '0')}`
        const text = frame === '1d' ? `${p.date.slice(8, 10)}/${p.date.slice(5, 7)}/${p.date.slice(2, 4)}` : `${p.date.slice(8, 10)}/${p.date.slice(5, 7)}  ${hhmm}`
        const tw = g.measureText(text).width + 14
        const cx = Math.min(Math.max(X(hover), tw / 2), plotW - tw / 2)
        g.fillStyle = '#363c4a'
        g.beginPath()
        g.roundRect(cx - tw / 2, H - AXIS_H + 1, tw, AXIS_H - 3, 3)
        g.fill()
        g.fillStyle = C.text
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillText(text, cx, H - AXIS_H / 2)
        g.textAlign = 'left'
      }
    }
    if (sp) {
      const k = cs[hover]
      const prev = hover > 0 ? cs[hover - 1].c : k.o
      const tone = k.c >= prev ? C.up : C.down
      const d = k.c - prev
      const parts: [string, string][] = []
      if (props.current.title) parts.push([props.current.title, light ? '#18181b' : '#e6e8ec'])
      for (const [name, v] of [['O', k.o], ['H', k.h], ['L', k.l], ['C', k.c]] as [string, number][]) {
        parts.push([name, C.axis])
        parts.push([fmtPrice(v), tone])
      }
      parts.push([`${d >= 0 ? '+' : '−'}${fmtPrice(Math.abs(d))} (${d >= 0 ? '+' : '−'}${Math.abs(prev ? (d / prev) * 100 : 0).toFixed(2)}%)`, tone])
      g.textAlign = 'left'
      g.textBaseline = 'top'
      let total = 0
      const widths = parts.map(([text, color], i) => {
        g.font = i === 0 && props.current.title ? '600 ' + FONT : FONT
        const w = g.measureText(text).width + (color === C.axis ? 4 : 10)
        total += w
        return w
      })
      g.fillStyle = rgba(C.bg, 0.82)
      g.fillRect(6, 5, total + 6, 22)
      let x = 12
      parts.forEach(([text, color], i) => {
        g.font = i === 0 && props.current.title ? '600 ' + FONT : FONT
        g.fillStyle = color
        g.fillText(text, x, 10)
        x += widths[i]
      })
      g.font = FONT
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
  }, [candles, annotations, setup, hasTime, showPrices, tf, watermark, closeAt, colors, volume, title, tool, drawings, magnet])

  // the countdown ticks once a second
  useEffect(() => {
    if (!closeAt) return
    const timer = setInterval(schedule, 1000)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closeAt])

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
    const at = (e: { clientX: number; clientY: number }) => {
      const rect = canvas.getBoundingClientRect()
      return { x: e.clientX - rect.left, y: e.clientY - rect.top }
    }
    /** Pixel position to time and price; with the magnet on, new points stick to the candle under the pointer. */
    const toPoint = (x: number, y: number, snap: boolean): Point | null => {
      const q = geo.current
      if (!q) return null
      let xi = x / q.barW + q.from - 0.5
      let price = q.hi - ((y - PAD_T) / q.plotH) * (q.hi - q.lo)
      if (snap) {
        const k = props.current.candles[Math.round(xi)]
        const snapped = snapPrice(k, price, ((q.hi - q.lo) / q.plotH) * 10)
        if (snapped !== price) xi = Math.round(xi)
        price = snapped
      }
      return { t: timeOfX(q.times, xi, q.span), p: price }
    }
    const hitAt = (x: number, y: number): { d: Drawing; part: 'a' | 'b' | 'body' } | null => {
      const q = geo.current
      if (!q) return null
      const tX = (t: number) => (xOfTime(q.times, t, q.span) - q.from + 0.5) * q.barW
      const tY = (p: number) => PAD_T + ((q.hi - p) / (q.hi - q.lo)) * q.plotH
      const list = props.current.drawings
      for (let i = list.length - 1; i >= 0; i--) {
        const part = hitTest(list[i], x, y, tX, tY, q.plotW)
        if (part) return { d: list[i], part }
      }
      return null
    }
    const save = (list: Drawing[]) => props.current.onDrawings?.(list)
    const finish = () => {
      const d = draft.current
      if (!d) return
      if (d.type === 'measure') {
        // a measurement is not stored: it stays on screen until the next click
        d.placing = false
      } else {
        const id = newId()
        if (d.type === 'trend' || d.type === 'ray' || d.type === 'rect' || d.type === 'fib') save([...props.current.drawings, { id, type: d.type, a: d.a, b: d.b }])
        selected.current = id
        draft.current = null
      }
      props.current.onToolDone?.()
    }
    const onDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId)
      const { x, y } = at(e)
      const q = geo.current
      if (q && x > q.plotW) {
        ydrag.current = { y, k: yv.current.k }
        return
      }
      const tool = props.current.tool
      if (tool !== 'cursor' && q && props.current.onDrawings) {
        const pt = toPoint(x, y, !!props.current.magnet)
        if (!pt) return
        if (tool === 'hline' || tool === 'vline') {
          const id = newId()
          save([...props.current.drawings, tool === 'hline' ? { id, type: 'hline', p: pt.p } : { id, type: 'vline', t: pt.t }])
          selected.current = id
          props.current.onToolDone?.()
        } else if (draft.current && draft.current.placing && draft.current.type === tool) {
          draft.current.b = pt
          finish()
        } else if (TWO_POINT.indexOf(tool) >= 0) {
          draft.current = { type: tool as Draft['type'], a: pt, b: pt, placing: true, x, y }
        }
        schedule()
        return
      }
      if (draft.current && !draft.current.placing) draft.current = null
      const hit = hitAt(x, y)
      if (hit) {
        selected.current = hit.d.id
        const start = toPoint(x, y, false)
        if (start) moving.current = { part: hit.part, start, orig: hit.d, now: hit.d }
        schedule()
        return
      }
      selected.current = null
      drag.current = { x: e.clientX, y: e.clientY, from: view.current.from, to: view.current.to, shift: yv.current.shift }
      schedule()
    }
    const onMove = (e: PointerEvent) => {
      const { x, y } = at(e)
      const q = geo.current
      if (ydrag.current) {
        yv.current.k = Math.min(8, Math.max(0.15, ydrag.current.k * Math.exp((y - ydrag.current.y) * 0.006)))
      } else if (draft.current && draft.current.placing) {
        const pt = toPoint(x, y, !!props.current.magnet)
        if (pt) draft.current.b = pt
      } else if (moving.current) {
        const m = moving.current
        if (m.part === 'body') {
          const now = toPoint(x, y, false)
          if (now) m.now = shift(m.orig, now.t - m.start.t, now.p - m.start.p)
        } else {
          const pt = toPoint(x, y, !!props.current.magnet)
          if (pt) m.now = setEnd(m.orig, m.part, pt)
        }
      } else if (drag.current) {
        const rect = canvas.getBoundingClientRect()
        const barW = (rect.width - AXIS_W) / (drag.current.to - drag.current.from)
        const d = (e.clientX - drag.current.x) / barW
        clamp(drag.current.from - d, drag.current.to - d)
        // with a manual price scale the chart can also be dragged up and down
        if (q && (yv.current.k !== 1 || yv.current.shift !== 0)) yv.current.shift = drag.current.shift + ((e.clientY - drag.current.y) * (q.hi - q.lo)) / q.plotH
      }
      cross.current = { x, y }
      if (q) canvas.style.cursor = x > q.plotW ? 'ns-resize' : props.current.tool === 'cursor' && !drag.current && hitAt(x, y) ? 'pointer' : 'crosshair'
      schedule()
    }
    const onUp = (e: PointerEvent) => {
      ydrag.current = null
      drag.current = null
      const d = draft.current
      if (d && d.placing) {
        const { x, y } = at(e)
        // press-drag-release draws in one move; a plain click waits for the second click
        if (Math.hypot(x - d.x, y - d.y) > 6) finish()
      }
      const m = moving.current
      if (m) {
        moving.current = null
        if (m.now !== m.orig) save(props.current.drawings.map((x) => (x.id === m.orig.id ? m.now : x)))
      }
      schedule()
    }
    const onLeave = () => {
      cross.current = null
      schedule()
    }
    const onDbl = (e: MouseEvent) => {
      const q = geo.current
      yv.current = { k: 1, shift: 0 }
      if (!q || at(e).x <= q.plotW) resetView()
      schedule()
    }
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      if (e.key === 'Escape' && draft.current) {
        draft.current = null
        props.current.onToolDone?.()
        schedule()
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected.current) {
        const id = selected.current
        selected.current = null
        save(props.current.drawings.filter((x) => x.id !== id))
        schedule()
      }
    }
    window.addEventListener('keydown', onKey)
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
      window.removeEventListener('keydown', onKey)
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
