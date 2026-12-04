import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readChartImage, calibrate, toRelative, MIN_QUALITY } from './reader.ts'
import type { RGB, Img } from './reader.ts'
import { randomWalk } from '../testdata.ts'

const GREEN: RGB = [38, 166, 154]
const RED: RGB = [239, 83, 80]

type Theme = { bg: RGB; volume: boolean; line: boolean; label: boolean }

/** Draw candles the way TradingView does and return the image plus the true pixel geometry. */
function render(n: number, theme: Theme, bodyW = 7, gap = 3) {
  const src = randomWalk(42, n)
  const width = 40 + n * (bodyW + gap) + 90
  const height = 520
  const chartTop = 30
  const chartBot = 380
  const data = new Uint8ClampedArray(width * height * 4)
  const px = (x: number, y: number, c: RGB) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return
    const p = (y * width + x) * 4
    data[p] = c[0]
    data[p + 1] = c[1]
    data[p + 2] = c[2]
    data[p + 3] = 255
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) px(x, y, theme.bg)
  const hi = Math.max(...src.map((c) => c.h))
  const lo = Math.min(...src.map((c) => c.l))
  const Y = (p: number) => Math.round(chartTop + ((hi - p) / (hi - lo)) * (chartBot - chartTop))
  const truth = src.map((c, i) => {
    const x0 = 40 + i * (bodyW + gap)
    const up = c.c >= c.o
    const col = up ? GREEN : RED
    const yh = Y(c.h)
    const yl = Y(c.l)
    let bt = Y(Math.max(c.o, c.c))
    let bb = Y(Math.min(c.o, c.c))
    if (bb === bt) bb = bt + 1
    const mid = x0 + (bodyW >> 1)
    for (let y = yh; y < yl; y++) px(mid, y, col)
    for (let y = bt; y < bb; y++) for (let x = x0; x < x0 + bodyW; x++) px(x, y, col)
    if (theme.volume) {
      const vh = 10 + Math.round(((c.v ?? 0) / 2000) * 60)
      for (let y = 500 - vh; y < 500; y++) for (let x = x0; x < x0 + bodyW; x++) px(x, y, col)
    }
    return { x: x0 + (bodyW - 1) / 2, h: Math.min(yh, bt), l: Math.max(yl, bb), top: bt, bottom: bb, up, price: c }
  })
  if (theme.line) {
    // a thin blue moving-average line across the chart
    for (let x = 30; x < width - 90; x++) {
      const y = Math.round(200 + Math.sin(x / 40) * 60)
      px(x, y, [41, 98, 255])
      px(x, y + 1, [41, 98, 255])
    }
  }
  if (theme.label) {
    // current-price label box on the axis
    for (let y = 180; y < 198; y++) for (let x = width - 70; x < width - 10; x++) px(x, y, RED)
  }
  const img: Img = { data, width, height }
  return { img, truth, Y, hi, lo }
}

const dark: Theme = { bg: [19, 23, 34], volume: true, line: true, label: true }
const light: Theme = { bg: [255, 255, 255], volume: true, line: true, label: true }

for (const [name, theme] of [['dark', dark], ['light', light]] as const) {
  test(`reads 40 rendered candles (${name} theme, with volume pane, indicator line and price label)`, () => {
    const { img, truth } = render(40, theme)
    const r = readChartImage(img)
    assert.equal(r.candles.length, 40, r.problems.join(' | '))
    assert.ok(r.quality >= 0.7, `quality ${r.quality}`)
    for (let i = 0; i < 40; i++) {
      const c = r.candles[i]
      const t = truth[i]
      assert.equal(c.up, t.up, `candle ${i} colour`)
      assert.ok(Math.abs(c.x - t.x) <= 1, `candle ${i} x`)
      assert.ok(Math.abs(c.h - t.h) <= 1.5 && Math.abs(c.l - t.l) <= 1.5, `candle ${i} wick ${c.h}/${c.l} vs ${t.h}/${t.l}`)
      const top = Math.min(c.o, c.c)
      const bot = Math.max(c.o, c.c)
      assert.ok(Math.abs(top - t.top) <= 1.5 && Math.abs(bot - t.bottom) <= 1.5, `candle ${i} body ${top}/${bot} vs ${t.top}/${t.bottom}`)
    }
  })
}

test('a dotted last-price line in a candle colour does not merge candles', () => {
  const { img } = render(40, dark)
  // TradingView draws the current price as a dotted horizontal line in the colour of the last candle
  for (const [y, thick] of [[150, 1], [260, 2]] as const) {
    for (let x = 0; x < img.width; x++) {
      if (x % 3 === 2) continue
      for (let k = 0; k < thick; k++) {
        const p = ((y + k) * img.width + x) * 4
        img.data[p] = RED[0]
        img.data[p + 1] = RED[1]
        img.data[p + 2] = RED[2]
      }
    }
  }
  const r = readChartImage(img)
  assert.equal(r.candles.length, 40, r.problems.join(' | '))
  assert.ok(r.quality >= 0.7, `quality ${r.quality}`)
})

test('coloured legend text above the chart is not read as candles', () => {
  const { img } = render(40, dark)
  // fake "O 661.71 H 661.90 ..." legend: glyph-sized green blobs in one text row
  let x = 12
  for (let g = 0; g < 26; g++) {
    const w = [1, 4, 5, 3, 5, 6, 2][g % 7]
    for (let y = 6; y < 15; y++) {
      for (let xx = x; xx < x + w; xx++) {
        if ((xx + y + g) % 5 === 0) continue // glyphs are not solid
        const p = (y * img.width + xx) * 4
        img.data[p] = GREEN[0]
        img.data[p + 1] = GREEN[1]
        img.data[p + 2] = GREEN[2]
      }
    }
    x += w + (g % 5 === 4 ? 6 : 2)
  }
  const r = readChartImage(img)
  assert.equal(r.candles.length, 40, r.problems.join(' | '))
  assert.ok(r.candles.every((c) => c.h > 20), 'nothing read from the legend row')
})

test('neighbouring candles that touch are split, not merged', () => {
  const { img, truth } = render(40, dark)
  // bridge the 3 px gap between candles 10–11 and 20–21 wherever both bodies overlap
  for (const i of [10, 20]) {
    const a = truth[i]
    const b = truth[i + 1]
    const top = Math.min(a.top, b.top)
    const bot = Math.max(a.bottom, b.bottom)
    for (let y = top; y < bot; y++) {
      for (let x = Math.round(a.x) + 4; x < Math.round(b.x) - 3; x++) {
        const p = (y * img.width + x) * 4
        img.data[p] = GREEN[0]
        img.data[p + 1] = GREEN[1]
        img.data[p + 2] = GREEN[2]
      }
    }
  }
  const r = readChartImage(img)
  assert.equal(r.candles.length, 40, r.problems.join(' | '))
  for (const i of [10, 11, 20, 21]) assert.ok(Math.abs(r.candles[i].x - truth[i].x) <= 1.5, `candle ${i} x ${r.candles[i].x} vs ${truth[i].x}`)
})

test('blurred (anti-aliased) wicks are still measured', () => {
  const { img, truth } = render(40, dark)
  // replace each crisp 1 px wick by two half-intensity columns, as a scaled or anti-aliased image has
  const bg = dark.bg
  for (const t of truth) {
    const col = t.up ? GREEN : RED
    const half: RGB = [Math.round((col[0] + bg[0]) / 2), Math.round((col[1] + bg[1]) / 2), Math.round((col[2] + bg[2]) / 2)]
    const mid = Math.round(t.x)
    for (let y = t.h; y < t.l; y++) {
      if (y >= t.top && y < t.bottom) continue
      for (const x of [mid, mid + 1]) {
        const p = (y * img.width + x) * 4
        img.data[p] = half[0]
        img.data[p + 1] = half[1]
        img.data[p + 2] = half[2]
      }
    }
  }
  const r = readChartImage(img)
  assert.equal(r.candles.length, 40, r.problems.join(' | '))
  for (let i = 0; i < 40; i++) {
    assert.ok(Math.abs(r.candles[i].h - truth[i].h) <= 1.5, `candle ${i} high ${r.candles[i].h} vs ${truth[i].h}`)
    assert.ok(Math.abs(r.candles[i].l - truth[i].l) <= 1.5, `candle ${i} low ${r.candles[i].l} vs ${truth[i].l}`)
  }
})

test('calibrate maps pixels back to the true prices', () => {
  const { img, truth, Y, hi, lo } = render(40, dark)
  const r = readChartImage(img)
  const out = calibrate(r.candles, { y: Y(hi), price: hi }, { y: Y(lo), price: lo })
  const span = hi - lo
  for (let i = 0; i < 40; i++) {
    const p = truth[i].price
    assert.ok(Math.abs(out[i].h - p.h) <= span * 0.01, `high ${i}`)
    assert.ok(Math.abs(out[i].l - p.l) <= span * 0.01, `low ${i}`)
    assert.ok(Math.abs(out[i].c - p.c) <= span * 0.01, `close ${i}`)
    assert.ok(out[i].h >= Math.max(out[i].o, out[i].c) && out[i].l <= Math.min(out[i].o, out[i].c))
    assert.equal(out[i].t, 0)
    assert.equal(out[i].v, null)
  }
})

test('bad calibration falls back to the relative scale', () => {
  const { img } = render(40, dark)
  const r = readChartImage(img)
  const rel = toRelative(r.candles)
  assert.deepEqual(calibrate(r.candles, { y: 100, price: 5 }, { y: 100, price: 6 }), rel)
  assert.deepEqual(calibrate(r.candles, { y: 100, price: 5 }, { y: 200, price: 6 }), rel) // upside down
  assert.ok(rel.every((c) => c.l >= 100 && c.h <= 200))
})

test('single-colour and noise images are rejected', () => {
  const flat: Img = { data: new Uint8ClampedArray(200 * 200 * 4).fill(30), width: 200, height: 200 }
  const a = readChartImage(flat)
  assert.ok(a.quality < MIN_QUALITY)
  assert.ok(a.problems.length > 0)
  assert.equal(a.candles.length, 0)

  let s = 9
  const noise = new Uint8ClampedArray(300 * 300 * 4)
  for (let i = 0; i < noise.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    noise[i] = s >>> 24
  }
  const b = readChartImage({ data: noise, width: 300, height: 300 })
  assert.ok(b.quality < MIN_QUALITY, `noise quality ${b.quality}`)
  assert.ok(b.problems.length > 0)
})

test('few candles lowers quality below the threshold', () => {
  const { img } = render(6, dark)
  const r = readChartImage(img)
  assert.ok(r.quality < MIN_QUALITY)
})

test('a region restricts the reading', () => {
  const { img } = render(40, dark)
  const r = readChartImage(img, { region: { x0: 0, y0: 0, x1: 40 + 20 * 10 - 2, y1: 400 } })
  assert.equal(r.candles.length, 20)
})

test('candles sharing one low are not mistaken for a volume pane', () => {
  // no volume pane; every 3rd candle is forced down to the same low (a flat support)
  const { img, truth } = render(45, { ...dark, volume: false, line: false, label: false })
  const floor = 380
  truth.forEach((t, i) => {
    if (i % 3 !== 0) return
    const col = t.up ? GREEN : RED
    for (let y = t.l; y < floor; y++) {
      const p = (y * img.width + Math.round(t.x)) * 4
      img.data[p] = col[0]
      img.data[p + 1] = col[1]
      img.data[p + 2] = col[2]
    }
  })
  const r = readChartImage(img)
  assert.equal(r.candles.length, 45, r.problems.join(' | '))
})

test('missing candles in the sequence lower the quality and are reported', () => {
  const { img, truth } = render(45, { ...dark, volume: false, line: false, label: false })
  // erase every 3rd candle
  truth.forEach((t, i) => {
    if (i % 3 !== 1) return
    for (let y = 0; y < 400; y++) {
      for (let x = Math.round(t.x) - 4; x <= Math.round(t.x) + 4; x++) {
        const p = (y * img.width + x) * 4
        img.data[p] = dark.bg[0]
        img.data[p + 1] = dark.bg[1]
        img.data[p + 2] = dark.bg[2]
      }
    }
  })
  const r = readChartImage(img)
  assert.ok(r.quality < 0.8, `quality ${r.quality}`)
  assert.ok(r.problems.some((p) => p.includes('חסרים')))
})

test('a price label with digits on it is not cut into candles', () => {
  const { img } = render(40, { ...dark, label: true })
  // punch white "digits" into the red label (drawn at y 180–198, x width-70..width-10)
  for (let g = 0; g < 6; g++) {
    const gx = img.width - 64 + g * 9
    for (let y = 184; y < 194; y++) {
      for (let x = gx; x < gx + 6; x++) {
        if (x > gx && x < gx + 5 && y > 185 && y < 192) continue // hollow glyph
        const p = (y * img.width + x) * 4
        img.data[p] = 255
        img.data[p + 1] = 255
        img.data[p + 2] = 255
      }
    }
  }
  const r = readChartImage(img)
  assert.equal(r.candles.length, 40, r.problems.join(' | '))
})
