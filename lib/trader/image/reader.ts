// Reads candlesticks out of a chart screenshot by colour and shape. No AI: pure pixel rules.
//
// 1. Find the two candle colours (dominant green-ish and red-ish clusters, or caller-supplied).
// 2. Mark every pixel that matches one of them.
// 3. Group marked columns into candles; inside each, wide rows are the body and narrow rows the wick.
// 4. Drop a volume pane (bars sharing one baseline) and wide blobs (price labels, buttons).
// 5. Score how trustworthy the reading is.
import type { Candle } from '../types.ts'

export type RGB = [number, number, number]
export type Img = { data: Uint8ClampedArray | Uint8Array; width: number; height: number }
export type Region = { x0: number; y0: number; x1: number; y1: number }
/** Pixel-space candle: y grows downwards, so h < l numerically. */
export type PxCandle = { x: number; w: number; o: number; h: number; l: number; c: number; up: boolean }
/** dense = the chart was so zoomed out that every pixel column is one candle; opens and closes are then estimates. */
export type ReadResult = { candles: PxCandle[]; up: RGB | null; down: RGB | null; quality: number; problems: string[]; dense?: boolean }

const TOL = 55 // max RGB distance to count as a candle colour
export const MIN_QUALITY = 0.4

const dist = (r: number, g: number, b: number, c: RGB) => Math.sqrt((r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2)

/** Dominant green-ish and red-ish colours in the region. */
export function detectColors(img: Img, region?: Region): { up: RGB | null; down: RGB | null } {
  const { data, width, height } = img
  const r0 = region ?? { x0: 0, y0: 0, x1: width, y1: height }
  const green = new Map<number, number>()
  const red = new Map<number, number>()
  for (let y = r0.y0; y < r0.y1; y++) {
    for (let x = r0.x0; x < r0.x1; x++) {
      const p = (y * width + x) * 4
      const r = data[p]
      const g = data[p + 1]
      const b = data[p + 2]
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
      if (g > r + 40 && g >= b - 10 && g > 90) green.set(key, (green.get(key) ?? 0) + 1)
      else if (r > g + 60 && r > b + 60 && r > 120) red.set(key, (red.get(key) ?? 0) + 1)
    }
  }
  const top = (m: Map<number, number>): RGB | null => {
    let best = -1
    let n = 0
    m.forEach((v, k) => {
      if (v > n) {
        n = v
        best = k
      }
    })
    if (best < 0 || n < 20) return null
    return [(((best >> 10) & 31) << 3) + 4, (((best >> 5) & 31) << 3) + 4, ((best & 31) << 3) + 4]
  }
  return { up: top(green), down: top(red) }
}

export function readChartImage(img: Img, opts: { up?: RGB; down?: RGB; region?: Region } = {}): ReadResult {
  const { data, width, height } = img
  const problems: string[] = []
  const reg: Region = opts.region
    ? {
        x0: Math.max(0, Math.floor(Math.min(opts.region.x0, opts.region.x1))),
        y0: Math.max(0, Math.floor(Math.min(opts.region.y0, opts.region.y1))),
        x1: Math.min(width, Math.ceil(Math.max(opts.region.x0, opts.region.x1))),
        y1: Math.min(height, Math.ceil(Math.max(opts.region.y0, opts.region.y1))),
      }
    : { x0: 0, y0: 0, x1: width, y1: height }
  const auto = detectColors(img, reg)
  const up = opts.up ?? auto.up
  const down = opts.down ?? auto.down
  if (!up || !down) {
    problems.push('לא זוהו שני צבעי נרות (ירוק ואדום). לחץ על נר עולה ועל נר יורד כדי לבחור צבעים ידנית.')
    return { candles: [], up, down, quality: 0, problems }
  }

  // label mask: 0 none, 1 up, 2 down
  const W = reg.x1 - reg.x0
  const H = reg.y1 - reg.y0
  if (W < 10 || H < 10) return { candles: [], up, down, quality: 0, problems: ['האזור שנבחר קטן מדי.'] }
  const mask = new Uint8Array(W * H)
  // background = the most common colour in the region; used to recognise blended (anti-aliased) wick pixels
  const bgCount = new Map<number, number>()
  for (let y = 0; y < H; y += 2) {
    for (let x = 0; x < W; x += 2) {
      const p = ((y + reg.y0) * width + (x + reg.x0)) * 4
      const key = ((data[p] >> 3) << 10) | ((data[p + 1] >> 3) << 5) | (data[p + 2] >> 3)
      bgCount.set(key, (bgCount.get(key) ?? 0) + 1)
    }
  }
  let bgKey = 0
  let bgN = -1
  bgCount.forEach((n, k) => {
    if (n > bgN) {
      bgN = n
      bgKey = k
    }
  })
  const bg: RGB = [(((bgKey >> 10) & 31) << 3) + 4, (((bgKey >> 5) & 31) << 3) + 4, ((bgKey & 31) << 3) + 4]
  /** True when the pixel is a blend of background and candle colour with at least 30% candle in it. */
  const soft = (x: number, y: number, c: RGB): boolean => {
    const p = ((y + reg.y0) * width + (x + reg.x0)) * 4
    const vx = c[0] - bg[0]
    const vy = c[1] - bg[1]
    const vz = c[2] - bg[2]
    const len2 = vx * vx + vy * vy + vz * vz
    if (len2 < 1) return false
    const px = data[p] - bg[0]
    const py = data[p + 1] - bg[1]
    const pz = data[p + 2] - bg[2]
    const t = (px * vx + py * vy + pz * vz) / len2
    if (t < 0.3 || t > 1.25) return false
    const rx = px - t * vx
    const ry = py - t * vy
    const rz = pz - t * vz
    return rx * rx + ry * ry + rz * rz <= 40 * 40
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = ((y + reg.y0) * width + (x + reg.x0)) * 4
      const du = dist(data[p], data[p + 1], data[p + 2], up)
      const dd = dist(data[p], data[p + 1], data[p + 2], down)
      if (du <= TOL || dd <= TOL) mask[y * W + x] = du <= dd ? 1 : 2
    }
  }

  // Horizontal lines in a candle colour (the dotted last-price line, drawn levels) would glue
  // neighbouring candles together. A line row is full of pixels that are only 1–3 px tall;
  // candle rows are not. Remove those thin pixels from line rows.
  const thin = new Uint32Array(H)
  const shortRuns: number[] = [] // x, yStart, length triples
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; ) {
      if (!mask[y * W + x]) {
        y++
        continue
      }
      let y1 = y
      while (y1 + 1 < H && mask[(y1 + 1) * W + x]) y1++
      const len = y1 - y + 1
      if (len <= 3) {
        shortRuns.push(x, y, len)
        for (let k = y; k <= y1; k++) thin[k]++
      }
      y = y1 + 1
    }
  }
  const lineMin = Math.max(12, W * 0.1)
  for (let r = 0; r < shortRuns.length; r += 3) {
    const x = shortRuns[r]
    const y0 = shortRuns[r + 1]
    const len = shortRuns[r + 2]
    let allLine = true
    for (let k = y0; k < y0 + len; k++) if (thin[k] < lineMin) allLine = false
    if (allLine) for (let k = y0; k < y0 + len; k++) mask[k * W + x] = 0
  }
  // Bridge small vertical breaks (an indicator line drawn across a wick) so a candle stays one piece.
  for (let x = 0; x < W; x++) {
    let lastY = -10
    let lastV = 0
    for (let y = 0; y < H; y++) {
      const m = mask[y * W + x]
      if (!m) continue
      if (y - lastY > 1 && y - lastY <= 4 && lastV === m) for (let k = lastY + 1; k < y; k++) mask[k * W + x] = m
      lastY = y
      lastV = m
    }
  }

  /** When the normal reading is not usable, try the chart as a dense one (a candle per pixel column). */
  const orDense = (std: ReadResult): ReadResult => {
    const d = readDense(mask, W, H, reg)
    if (!d) return std
    // a usable normal reading wins, unless it only caught a sliver of what is there (legend text read as candles)
    if (std.quality >= MIN_QUALITY ? d.candles.length < std.candles.length * 5 : d.quality <= std.quality) return std
    return {
      candles: d.candles,
      up,
      down,
      quality: d.quality,
      dense: true,
      problems: [
        'הגרף צפוף מאוד (נר לכל פיקסל), ולכן נקרא במצב צפוף: הגבוה והנמוך של כל נר מדויקים, אבל הפתיחה והסגירה מוערכות. לקריאה מדויקת הגדל את הגרף ל-100–150 נרות, או פשוט הקלד את הסימול למעלה.',
      ],
    }
  }

  // Connected components: every blob of candle-coloured pixels, wherever it is in the picture.
  type Comp = { id: number; x0: number; x1: number; y0: number; y1: number; area: number }
  const ids = new Int32Array(W * H)
  const comps: Comp[] = []
  const stack: number[] = []
  for (let start = 0; start < W * H; start++) {
    if (!mask[start] || ids[start]) continue
    const id = comps.length + 1
    const comp: Comp = { id, x0: W, x1: -1, y0: H, y1: -1, area: 0 }
    ids[start] = id
    stack.push(start)
    while (stack.length) {
      const p = stack.pop() as number
      const x = p % W
      const y = (p - x) / W
      comp.area++
      if (x < comp.x0) comp.x0 = x
      if (x > comp.x1) comp.x1 = x
      if (y < comp.y0) comp.y0 = y
      if (y > comp.y1) comp.y1 = y
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy
        if (yy < 0 || yy >= H) continue
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx
          if (xx < 0 || xx >= W) continue
          const q = yy * W + xx
          if (mask[q] && !ids[q]) {
            ids[q] = id
            stack.push(q)
          }
        }
      }
    }
    if (comp.area >= 3) comps.push(comp)
    else comps.push({ ...comp, area: 0 })
  }
  let blobs = comps.filter((c) => c.area > 0)

  // Volume pane: bars that all stand on one shared baseline. Candles never share a bottom edge.
  if (blobs.length >= 8) {
    const bottoms = new Map<number, number>()
    for (const b of blobs) bottoms.set(b.y1, (bottoms.get(b.y1) ?? 0) + 1)
    let base = -1
    let cnt = 0
    bottoms.forEach((n, y) => {
      const near = n + (bottoms.get(y - 1) ?? 0) + (bottoms.get(y + 1) ?? 0)
      if (near > cnt) {
        cnt = near
        base = y
      }
    })
    if (cnt >= 5 && cnt >= blobs.length * 0.3) {
      // a real volume pane sits under the candles: its bars have a candle above them in the same columns
      const onBase = blobs.filter((b) => Math.abs(b.y1 - base) <= 1)
      const others = blobs.filter((b) => Math.abs(b.y1 - base) > 1)
      const under = onBase.filter((v) => others.some((o) => o.y1 < v.y0 && o.x0 <= v.x1 && o.x1 >= v.x0)).length
      if (under >= onBase.length * 0.7) blobs = others
    }
  }

  // Candle width = the most common blob width (all candles share one width; text and icons do not).
  const widthCount = new Map<number, number>()
  for (const b of blobs) widthCount.set(b.x1 - b.x0 + 1, (widthCount.get(b.x1 - b.x0 + 1) ?? 0) + 1)
  let medW = 0
  let best = 0
  widthCount.forEach((n, w) => {
    const near = n + (widthCount.get(w - 1) ?? 0) + (widthCount.get(w + 1) ?? 0)
    if (near > best || (near === best && w > medW)) {
      best = near
      medW = w
    }
  })
  const gapList: number[] = []
  const byX = [...blobs].sort((a, b) => a.x0 - b.x0)
  for (let i = 1; i < byX.length; i++) {
    const g = byX[i].x0 - byX[i - 1].x1 - 1
    if (g > 0 && g <= medW * 2) gapList.push(g)
  }
  gapList.sort((a, b) => a - b)
  const medGap = gapList.length ? gapList[gapList.length >> 1] : 1

  type Built = PxCandle & { top: number; bottom: number; area: number }
  const candleFrom = (b: Comp, x0: number, x1: number): Built | null => {
    const w = x1 - x0 + 1
    const thr = w >= 3 ? Math.max(2, Math.ceil(w * 0.6)) : w
    let top = -1
    let bottom = -1
    let bt = -1
    let bb = -1
    let ups = 0
    let downs = 0
    let area = 0
    for (let y = b.y0; y <= b.y1; y++) {
      let n = 0
      for (let xx = x0; xx <= x1; xx++) {
        const p = y * W + xx
        if (ids[p] !== b.id) continue
        n++
        if (mask[p] === 1) ups++
        else downs++
      }
      if (n === 0) continue
      area += n
      if (top < 0) top = y
      bottom = y
      if (n >= thr) {
        if (bt < 0) bt = y
        bb = y
      }
    }
    if (top < 0 || area < 3) return null
    if (bt < 0) {
      bt = top
      bb = bottom
    }
    const isUp = ups >= downs
    // extend the wick through blended pixels above and below (blurred or scaled screenshots)
    const colour = isUp ? up : down
    const cx = Math.round((x0 + x1) / 2)
    const softRow = (y: number) => {
      for (let xx = Math.max(0, cx - 1); xx <= Math.min(W - 1, cx + 1); xx++) if (soft(xx, y, colour)) return true
      return false
    }
    while (top > 0 && softRow(top - 1)) top--
    while (bottom < H - 1 && softRow(bottom + 1)) bottom++
    return {
      x: reg.x0 + (x0 + x1) / 2,
      w,
      h: reg.y0 + top,
      l: reg.y0 + bottom + 1,
      o: reg.y0 + (isUp ? bb + 1 : bt),
      c: reg.y0 + (isUp ? bt : bb + 1),
      up: isUp,
      top,
      bottom,
      area,
    }
  }

  let built: Built[] = []
  const narrow: { x: number; top: number; bottom: number }[] = []
  let touching = 0
  let split = 0
  for (const b of blobs) {
    const w = b.x1 - b.x0 + 1
    if (medW >= 3 && w < medW * 0.6) {
      // too narrow to be a candle: text, icons, stray pixels
      narrow.push({ x: (b.x0 + b.x1) / 2, top: b.y0, bottom: b.y1 })
      continue
    }
    if (w > medW * 1.5) {
      if (w > medW * 12) continue // price label, button, legend block
      // a solid rectangle fills its bounding box; merged candles do not
      if (w > medW * 2.6 && b.area >= w * (b.y1 - b.y0 + 1) * 0.85) continue
      // a label with text on it is not solid, but its outline is: most columns span the full height
      if (w > medW * 2.6) {
        let full = 0
        for (let xx = b.x0; xx <= b.x1; xx++) if (ids[b.y0 * W + xx] === b.id && ids[b.y1 * W + xx] === b.id) full++
        if (full >= w * 0.8) continue
      }
      const k = Math.round((w + medGap) / (medW + medGap))
      if (k >= 2) {
        // neighbouring candles drawn with no gap between them: cut evenly
        const pitch = (w - medW) / (k - 1)
        for (let i = 0; i < k; i++) {
          const a = Math.round(b.x0 + i * pitch)
          const c = candleFrom(b, a, Math.min(b.x1, a + medW - 1))
          if (c) built.push(c)
        }
        split += k
        continue
      }
      if (w > medW * 2.6) {
        touching++
        continue
      }
    }
    const c = candleFrom(b, b.x0, b.x1)
    if (c) built.push(c)
  }

  // text rows (e.g. the coloured O/H/L/C legend): several narrow glyphs in one short horizontal band.
  // Everything inside that band near the glyphs is text, including glyphs as wide as a candle.
  if (narrow.length >= 2) {
    narrow.sort((a, b) => a.top - b.top)
    const bandH = Math.max(14, medW * 2.5)
    let i = 0
    while (i < narrow.length) {
      let j = i
      let bottom = narrow[i].bottom
      while (j + 1 < narrow.length && narrow[j + 1].top <= bottom + 1) {
        j++
        bottom = Math.max(bottom, narrow[j].bottom)
      }
      const top = narrow[i].top
      if (j > i && bottom - top <= bandH) {
        let minX = Infinity
        let maxX = -Infinity
        for (let k = i; k <= j; k++) {
          minX = Math.min(minX, narrow[k].x)
          maxX = Math.max(maxX, narrow[k].x)
        }
        built = built.filter((c) => !(c.top >= top - 1 && c.bottom <= bottom + 1 && c.x - reg.x0 >= minX - medW * 6 && c.x - reg.x0 <= maxX + medW * 6))
      }
      i = j + 1
    }
  }

  // one candle per column: when two blobs sit above each other, keep the bigger one
  built.sort((a, b) => a.x - b.x)
  const kept: Built[] = []
  for (const c of built) {
    const prev = kept[kept.length - 1]
    if (prev && c.x - prev.x < Math.max(1, medW * 0.5)) {
      if (c.area > prev.area) kept[kept.length - 1] = c
    } else kept.push(c)
  }
  const candles: PxCandle[] = kept.map((k) => ({ x: k.x, w: k.w, o: k.o, h: k.h, l: k.l, c: k.c, up: k.up }))

  // quality
  const n = candles.length
  if (n === 0) {
    problems.push('לא נמצאו נרות בתמונה. ודא שזה צילום מסך נקי של גרף נרות.')
    return orDense({ candles, up, down, quality: 0, problems })
  }
  const pitches: number[] = []
  for (let i = 1; i < n; i++) pitches.push(candles[i].x - candles[i - 1].x)
  const sortedP = [...pitches].sort((a, b) => a - b)
  // base spacing: a low percentile, so that a chart with many holes still measures one candle step
  const pitch = sortedP.length ? sortedP[Math.floor(sortedP.length * 0.2)] : 0
  let regular = 0
  let holes = 0
  for (const p of pitches) {
    const k = Math.max(1, Math.round(p / pitch))
    if (pitch > 0 && Math.abs(p - k * pitch) <= Math.max(1, pitch * 0.25)) regular++
    if (k >= 2) holes += k - 1
  }
  const regularity = pitches.length ? regular / pitches.length : 0
  const widthOk = candles.filter((c) => Math.abs(c.w - medW) <= Math.max(1, medW * 0.3)).length / n
  const countScore = Math.min(1, n / 20)
  const twoSided = Math.min(candles.filter((c) => c.up).length, candles.filter((c) => !c.up).length) / n
  let quality = countScore * (0.5 * regularity + 0.5 * widthOk)
  if (medW < 3) {
    quality *= 0.6
    problems.push('הנרות צרים מדי (פחות מ-3 פיקסלים) — קשה להפריד גוף מפתיל. הגדל את הגרף וצלם שוב.')
  }
  if (split > n * 0.3) {
    quality *= 0.75
    problems.push('חלק מהנרות צמודים זה לזה והופרדו בהערכה. לקריאה מדויקת יותר, הגדל את הגרף.')
  }
  if (touching > n * 0.2) {
    quality *= 0.5
    problems.push('חלק מהנרות נוגעים זה בזה ולא נקראו. הגדל את הגרף כך שיהיה רווח בין הנרות.')
  }
  if (twoSided < 0.05) {
    quality *= 0.5
    problems.push('כמעט כל הנרות באותו צבע — ייתכן שהצבעים זוהו לא נכון.')
  }
  // candles on a chart are evenly spaced with none missing; holes mean some were not read
  if (holes > n * 0.05) {
    quality *= Math.max(0.3, 1 - (holes / (n + holes)) * 1.5)
    problems.push(`חסרים כ-${holes} נרות ברצף — חלק מהנרות לא נקראו, והניתוח עלול להיות שגוי.`)
  }
  if (n < 20) problems.push(`נקראו רק ${n} נרות. לניתוח אמין צריך לפחות 30.`)
  if (regularity < 0.7) problems.push('המרווחים בין הנרות לא אחידים — ייתכן שיש בתמונה אלמנטים שאינם נרות.')
  return orDense({ candles, up, down, quality: Math.max(0, Math.min(1, quality)), problems })
}

/** Convert pixel candles to prices using two reference points on the price axis. */
export function calibrate(px: PxCandle[], a: { y: number; price: number }, b: { y: number; price: number }): Candle[] {
  if (a.y === b.y || !Number.isFinite(a.price) || !Number.isFinite(b.price) || a.price === b.price) return toRelative(px)
  // a higher price must be higher on screen (smaller y)
  if (a.y < b.y !== a.price > b.price) return toRelative(px)
  const k = (b.price - a.price) / (b.y - a.y)
  const f = (y: number) => a.price + (y - a.y) * k
  return px.map((p) => ({ t: 0, o: f(p.o), h: f(p.h), l: f(p.l), c: f(p.c), v: null }))
}

/** Uncalibrated candles on an arbitrary 100–200 scale: shapes are right, prices are not real. */
export function toRelative(px: PxCandle[]): Candle[] {
  if (!px.length) return []
  const top = Math.min(...px.map((p) => p.h))
  const bot = Math.max(...px.map((p) => p.l))
  const span = bot - top || 1
  const f = (y: number) => 100 + ((bot - y) / span) * 100
  return px.map((p) => ({ t: 0, o: f(p.o), h: f(p.h), l: f(p.l), c: f(p.c), v: null }))
}

const median = (v: number[]): number => {
  const a = [...v].sort((x, y) => x - y)
  return a.length ? a[a.length >> 1] : 0
}

/**
 * Dense charts: zoomed out so far that each candle is one pixel wide and neighbours touch.
 * Every pixel column is read as one candle. High and low are the ends of the coloured run;
 * body and wick cannot be told apart at this size, so open and close are estimated from the
 * colour and from the previous candle's close.
 */
function readDense(src: Uint8Array, W: number, H: number, reg: Region): { candles: PxCandle[]; quality: number } | null {
  const mask = src.slice()
  // long thin horizontal strokes are box outlines and underlines, never candles
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; ) {
      if (!mask[y * W + x]) {
        x++
        continue
      }
      let x1 = x
      while (x1 + 1 < W && mask[y * W + x1 + 1]) x1++
      if (x1 - x + 1 >= 10) {
        let thinPx = 0
        for (let k = x; k <= x1; k++) {
          let ext = 1
          for (let a = y - 1; a >= 0 && mask[a * W + k] && ext < 4; a--) ext++
          for (let a = y + 1; a < H && mask[a * W + k] && ext < 4; a++) ext++
          if (ext <= 2) thinPx++
        }
        if (thinPx >= (x1 - x + 1) * 0.9) for (let k = x; k <= x1; k++) mask[y * W + k] = 0
      }
      x = x1 + 1
    }
  }

  type Run = { y0: number; y1: number; ups: number; downs: number }
  const cols: Run[][] = []
  for (let x = 0; x < W; x++) {
    const runs: Run[] = []
    for (let y = 0; y < H; ) {
      if (!mask[y * W + x]) {
        y++
        continue
      }
      const r: Run = { y0: y, y1: y, ups: 0, downs: 0 }
      while (y < H && mask[y * W + x]) {
        if (mask[y * W + x] === 1) r.ups++
        else r.downs++
        r.y1 = y
        y++
      }
      runs.push(r)
    }
    cols.push(runs)
  }

  // volume bars: the lowest run of most columns ends on one shared baseline
  const bottoms = new Map<number, number>()
  let coloured = 0
  for (const runs of cols) {
    if (!runs.length) continue
    coloured++
    const b = runs[runs.length - 1].y1
    bottoms.set(b, (bottoms.get(b) ?? 0) + 1)
  }
  if (coloured < 30) return null
  // the baseline is the deepest row where several columns end; bars standing on it that have a candle above them are volume
  let base = -1
  const need = Math.max(5, Math.round(coloured * 0.01))
  bottoms.forEach((n, y) => {
    const near = n + (bottoms.get(y - 1) ?? 0) + (bottoms.get(y + 1) ?? 0)
    if (near >= need && y > base) base = y
  })
  if (base >= 0) {
    let on = 0
    let under = 0
    for (const runs of cols) {
      if (!runs.length || runs[runs.length - 1].y1 < base - 3) continue
      on++
      if (runs.length > 1) under++
    }
    if (under >= on * 0.6) for (let x = 0; x < W; x++) cols[x] = cols[x].filter((r) => r.y1 < base - 3)
  }

  // price track: centre of the tallest run in each column; a candle must sit near its neighbours' track
  const centre = (r: Run) => (r.y0 + r.y1) / 2
  const xs: number[] = []
  const tall: number[] = []
  for (let x = 0; x < W; x++) {
    const runs = cols[x]
    if (!runs.length) continue
    let best = runs[0]
    for (const r of runs) if (r.y1 - r.y0 > best.y1 - best.y0) best = r
    xs.push(x)
    tall.push(centre(best))
  }
  const lim = Math.max(30, H * 0.12)
  const picked: { x: number; r: Run }[] = []
  for (let i = 0; i < xs.length; i++) {
    const before = tall.slice(Math.max(0, i - 10), i)
    const after = tall.slice(i + 1, i + 11)
    const refs = [before.length ? median(before) : null, after.length ? median(after) : null].filter((v): v is number => v != null)
    let best: Run | null = null
    let bestD = Infinity
    for (const r of cols[xs[i]]) {
      for (const ref of refs) {
        const d = ref < r.y0 ? r.y0 - ref : ref > r.y1 ? ref - r.y1 : 0
        if (d < bestD || (d === bestD && best && r.y1 - r.y0 > best.y1 - best.y0)) {
          bestD = d
          best = r
        }
      }
    }
    if (best && bestD <= lim) picked.push({ x: xs[i], r: best })
  }

  // the chart is the longest stretch of columns with no real break (axis labels and legends sit apart)
  const maxHole = Math.max(8, Math.round(W * 0.025))
  let s0 = 0
  let bestS = 0
  let bestE = -1
  for (let i = 1; i <= picked.length; i++) {
    if (i === picked.length || picked[i].x - picked[i - 1].x > maxHole) {
      if (i - s0 > bestE - bestS + 1) {
        bestS = s0
        bestE = i - 1
      }
      s0 = i
    }
  }
  const seq = picked.slice(bestS, bestE + 1)
  const n = seq.length
  if (n < 30) return null

  // candles several pixels wide repeat the same column; a dense chart almost never does
  let same = 0
  let close = 0
  const tol = Math.max(3, H * 0.02)
  for (let i = 1; i < n; i++) {
    const a = seq[i - 1].r
    const b = seq[i].r
    if (a.y0 === b.y0 && a.y1 === b.y1) same++
    if (b.y0 <= a.y1 + tol && a.y0 <= b.y1 + tol) close++
  }
  if (same / (n - 1) > 0.35) return null
  const continuity = close / (n - 1)
  if (continuity < 0.8) return null

  const candles: PxCandle[] = []
  let prevC: number | null = null
  for (const { x, r } of seq) {
    const top = r.y0
    const bottom = r.y1 + 1
    const span = bottom - top
    const up = r.ups >= r.downs
    // y grows downwards: an up candle opens low on screen (large y) and closes high (small y)
    const c = up ? top + span * 0.2 : bottom - span * 0.2
    let o = up ? bottom - span * 0.2 : top + span * 0.2
    if (prevC != null) {
      const cont = Math.min(bottom, Math.max(top, prevC))
      if (up ? cont > c : cont < c) o = cont
    }
    candles.push({ x: reg.x0 + x + 0.5, w: 1, o: reg.y0 + o, h: reg.y0 + top, l: reg.y0 + bottom, c: reg.y0 + c, up })
    prevC = c
  }
  return { candles, quality: 0.7 * Math.min(1, n / 30) * continuity }
}
