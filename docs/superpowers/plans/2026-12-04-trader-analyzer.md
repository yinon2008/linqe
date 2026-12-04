# Trader Analyzer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A rule-based (no AI) day-trading chart analyzer at `/trader`: pick a symbol or upload a screenshot, pick a strategy, see annotations, conditions, setup and risks.

**Architecture:** Pure TypeScript engine in `lib/trader/` (candles → analysis), a thin Next.js API route that proxies Yahoo Finance candles, and a client page in `app/trader/` with a custom canvas chart. The screenshot reader runs in the browser on raw pixel data and produces the same `Candle[]` the engine consumes.

**Tech Stack:** Next.js 14 (app router), React 18, Tailwind, TypeScript. Tests: Node's built-in runner with native type stripping (`node --test`). No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-04-trader-analyzer-design.md`

## Global Constraints

- No AI anywhere; every analysis is deterministic.
- No new npm dependencies. No auth, no database; settings in `localStorage`.
- UI copy in Hebrew, RTL, dark theme. Never "buy/sell" wording; always "the strategy's conditions are / are not met". A fixed line: analysis tool, not investment advice.
- A setup (entry/stop/targets) is produced only when every *required* condition is met; otherwise "אין סטאפ כרגע" plus what is missing.
- Allowed symbols only: S&P 500 + NASDAQ-100 constituents, SPY, QQQ, ES, NQ, ^GSPC, ^NDX.
- All session logic in New York time.
- `lib/trader/**` must run under `node --test` type stripping: no enums, no parameter properties, no `@/` alias, relative imports with explicit `.ts` extension (`allowImportingTsExtensions` added to tsconfig).
- No git commits: the user has not asked for any.

## Review Focus

1. Too few candles (fewer than ~30) → every strategy returns "not enough data", never throws.
2. Screenshot candles have `t = 0` and `v = null` → time/volume strategies report disabled with a reason; others still work.
3. Flat / gapless / single-colour data (doji runs, zero range) → no division by zero, no `NaN` prices in a setup.
4. Yahoo returns nulls inside OHLC arrays or an error body → nulls dropped, error surfaced as a readable Hebrew message.
5. Unreadable screenshot (photo, no candles, one colour) → quality below threshold, no setup, clear message.

---

## File Structure

```
lib/trader/
  types.ts            Candle, Timeframe, Instrument, Annotation, Condition, Setup, Analysis, Ctx, Strategy
  time.ts             nyParts(t), session helpers
  indicators.ts       sma, ema, rsi, macd, bollinger, atr, vwap
  structure.ts        swings, structure events (BOS/CHoCH), trend, FVGs, order blocks, liquidity levels, sweeps
  risk.ts             buildSetup, gradeOf, positionSize, commonRisks
  symbols.ts          instrument list + lookup/search
  yahoo.ts            timeframe → Yahoo params, parseYahooChart
  strategies/
    helpers.ts        cond(), finish(), notEnough(), disabled()
    smc.ts            tjr, obFvg, silverBullet, powerOf3, ote
    breakout.ts       orb, breakRetest, gap
    trend.ts          emaPullback, vwapStrategy, macdStrategy
    reversal.ts       rsiDivergence, bollingerStrategy, supplyDemand
    patterns.ts       candlePatterns, doubleTopBottom, headShoulders
    index.ts          STRATEGIES, runStrategy, confluence
  image/reader.ts     readChartImage, calibrate
  *.test.ts           next to the file under test
app/api/trader/candles/route.ts
app/trader/
  layout.tsx          full-screen RTL shell over the site navbar
  page.tsx            state, data loading, wiring
  Chart.tsx           canvas candles + annotations, zoom/pan/crosshair
  Panel.tsx           strategy picker, conditions, setup, risks, explanation
  SymbolSearch.tsx    autocomplete
  ScreenshotImport.tsx upload/paste, colour pick, price calibration, overlay check
  RiskSettings.tsx    account size + risk %
```

## Core interfaces (all tasks rely on these)

```ts
type Candle = { t: number; o: number; h: number; l: number; c: number; v: number | null } // t = unix sec, 0 = unknown
type Timeframe = '1m' | '5m' | '15m' | '1h' | '1d'
type Kind = 'stock' | 'etf' | 'future' | 'index'
type Instrument = { symbol: string; name: string; kind: Kind; yahoo: string; pointValue?: number; micro?: { symbol: string; pointValue: number } }
type Dir = 'long' | 'short'
type Annotation =
  | { type: 'zone'; i1: number; i2: number | null; top: number; bottom: number; color: string; label?: string }  // i2 null = extend right
  | { type: 'hline'; i1: number; price: number; color: string; label?: string; dashed?: boolean }
  | { type: 'marker'; i: number; price: number; color: string; label: string; above: boolean }
  | { type: 'line'; i1: number; p1: number; i2: number; p2: number; color: string }
  | { type: 'series'; values: (number | null)[]; color: string; label?: string }
type Condition = { label: string; met: boolean; required: boolean; detail?: string }
type Setup = { dir: Dir; entry: number; stop: number; targets: number[]; grade: 'A' | 'B' | 'C' }
type Analysis = { strategyId: string; status: 'setup' | 'no-setup' | 'disabled' | 'no-data'; bias: Dir | 'neutral'; summary: string; conditions: Condition[]; setup: Setup | null; annotations: Annotation[]; risks: string[] }
type Ctx = { candles: Candle[]; htf: Candle[] | null; tf: Timeframe; kind: Kind; hasTime: boolean; hasVolume: boolean }
type Strategy = { id: string; name: string; group: string; needsTime: boolean; needsVolume: boolean; explain: string[]; analyze(ctx: Ctx): Analysis }
```

---

### Task 1: Types, time, indicators

**Files:** Create `lib/trader/types.ts`, `time.ts`, `indicators.ts`, `indicators.test.ts`, `testdata.ts`; modify `tsconfig.json` (`allowImportingTsExtensions: true`), `package.json` (`"test:trader": "node --test lib/trader"`).

**Produces:** the core types above;
`nyParts(t): { date: string; minutes: number; dow: number }`;
`sma(v, n)`, `ema(v, n)`, `rsi(closes, n=14)`, `atr(candles, n=14)` → `(number|null)[]` aligned to input;
`macd(closes) → { macd, signal, hist }`; `bollinger(closes, n=20, k=2) → { mid, upper, lower }`;
`vwap(candles)` resetting on each NY date;
`testdata.ts`: `mk(closes: number[], spread=0.5): Candle[]` and `fromOHLC(rows: number[][])`.

- [ ] Tests: `sma([1,2,3,4],2)` → `[null,1.5,2.5,3.5]`; `ema` of a constant series is that constant; `rsi` of a strictly rising series is 100; `atr` of candles with constant range 1 and no gaps is 1; `nyParts(1764945000)` (2025-12-05 14:30 UTC) → date `2025-12-05`, minutes `570`; all functions return arrays of input length on empty and 1-element input.
- [ ] Run `npm run test:trader` → fail, implement, run → pass.

### Task 2: Market structure primitives

**Files:** Create `lib/trader/structure.ts`, `structure.test.ts`.

**Produces:**
`swings(c, k=3): { i: number; price: number; kind: 'high' | 'low' }[]` (strict pivot with k candles each side);
`structureEvents(c, sw): { i: number; kind: 'BOS' | 'CHoCH'; dir: Dir; level: number; swingI: number }[]` (close beyond last swing; CHoCH when against current trend);
`trendOf(c): Dir | 'neutral'` (last structure event direction, falling back to EMA50 slope);
`fvgs(c): { i: number; dir: Dir; top: number; bottom: number; filled: boolean }[]` (3-candle gap, `i` = middle candle; filled when later price trades through the whole gap);
`orderBlocks(c, events): { i: number; dir: Dir; top: number; bottom: number; mitigated: boolean }[]` (last opposite candle before the impulse that caused each event);
`liquidityLevels(ctx): { price: number; kind: 'high' | 'low'; label: string; i: number }[]` (equal highs/lows within 0.1×ATR; with time: previous-day H/L, pre-market H/L for stocks, Asia/London H/L for futures);
`sweeps(c, levels): { i: number; level: number; side: 'high' | 'low'; label: string }[]` (wick beyond level, close back inside).

- [ ] Tests on hand-built series: a V-shape yields one swing low at the bottom; rising staircase yields bullish BOS events and `trendOf` = long; a down-break after it yields a bearish CHoCH; a 3-candle up-gap yields one unfilled bullish FVG that becomes filled when price returns; a wick below a prior equal-lows level closing above it yields a low-side sweep; fewer than 2k+1 candles → empty arrays.
- [ ] Fail → implement → pass.

### Task 3: Risk

**Files:** Create `lib/trader/risk.ts`, `risk.test.ts`.

**Produces:**
`positionSize(inst: Instrument, entry, stop, account, riskPct): { units: number; unitLabel: string; riskUsd: number; microUnits?: number; note?: string }` — stocks/ETF whole shares, futures whole contracts via `pointValue` (ES 50, NQ 20, micro 5 / 2), index → `units 0` + note;
`rr(setup, target): number`;
`gradeOf(conditions): 'A' | 'B' | 'C'` (share of optional conditions met: ≥2/3 A, ≥1/3 B, else C);
`commonRisks(ctx, setup): string[]` — against HTF trend, stop <0.3×ATR or >3×ATR, R:R to first target <1.5, weak volume (<0.7× 20-bar average), first 15 min / 11:30–13:30 / last 15 min NY.

- [ ] Tests: $10,000, 1%, entry 100, stop 99 → 100 shares, risk $100; same with a $600 stock and a $1 stop → 100 shares capped so position value ≤ account ×4 (day-trade margin) → 66; NQ entry 20000 stop 19990 risk $500 → 2 contracts, 25 micros; entry == stop → 0 units with note; R:R <1.5 produces the warning; no HTF and no time → no throw.
- [ ] Fail → implement → pass.

### Task 4: Strategy framework + Smart Money group

**Files:** Create `lib/trader/strategies/helpers.ts`, `smc.ts`, `index.ts`, `smc.test.ts`.

**Produces:** `finish(id, ctx, { bias, conditions, annotations, plan })` where `plan = { dir, entry, stop, targets } | null` → `Analysis` (applies the required-conditions rule, grade, `commonRisks`, Hebrew summary); `notEnough(id)`, `disabled(id, reason)`; `STRATEGIES: Strategy[]`; `runStrategy(id, ctx)` (wraps: <30 candles → no-data; needsTime/needsVolume unmet → disabled; try/catch → no-data); `confluence(ctx): { long: string[]; short: string[]; results: Analysis[] }`.

Strategies (required conditions → plan):
- `tjr`: sweep of a liquidity level in the last 40 candles → structure shift (CHoCH/BOS) in the opposite direction after it → unfilled FVG or unmitigated OB left by that move. Entry = FVG/OB midpoint, stop beyond the sweep extreme, targets = nearest opposite liquidity, then 2R/3R fallback. Optional: HTF trend agrees, entry in discount/premium half of the range, price currently back inside the entry zone.
- `obfvg`: trend defined → unmitigated OB in trend direction overlapping or adjacent to an unfilled FVG. Entry OB top/bottom edge, stop beyond OB.
- `silverbullet` (needsTime): FVG formed 10:00–11:00 NY today after a sweep; entry at FVG edge, stop beyond FVG candle, target opposite liquidity.
- `po3` (needsTime): accumulation range (first 60 min of session, range <1.5×ATR×√n), manipulation = sweep of one side, distribution = close back through range midpoint; entry midpoint, stop beyond manipulation extreme, target opposite side + range height.
- `ote`: last impulse leg between two swings in trend direction, price retraced into 0.62–0.79; entry 0.705, stop beyond leg origin, targets leg extreme and −0.27 extension.

- [ ] Tests: synthetic bullish TJR series (equal lows → sweep wick → up-impulse with gap → pullback) → status `setup`, dir long, stop < sweep low < entry < target; same series cut before the structure shift → `no-setup`, `setup === null`, the missing condition listed unmet; 10 candles → `no-data`; `silverbullet` with `hasTime: false` → `disabled`; flat series (all OHLC equal) → no throw and no `NaN` in any strategy.
- [ ] Fail → implement → pass.

### Task 5: Remaining strategies

**Files:** Create `breakout.ts`, `trend.ts`, `reversal.ts`, `patterns.ts`, `strategies.test.ts`; register all in `index.ts`.

- `orb` (needsTime): 9:30–9:45 NY range; close beyond it; optional volume > average and retest hold. Stop = range midpoint, targets 1× and 2× range height.
- `breakretest`: S/R level touched ≥2 times by swings, close through it, later candle retests and holds.
- `gap` (needsTime): today's open vs previous close ≥0.5%; Gap&Go when price holds above first-15-min high (below low for gap down); gap-fill plan when it fails back through the open.
- `ema`: EMA9 vs EMA21 order with EMA21 slope, pullback touching the 9–21 band, confirmation candle closing back in trend direction.
- `vwap` (needsTime + needsVolume): trend side of VWAP, pullback touch and rejection; mean-reversion note when price is >2×ATR away.
- `macd`: MACD/signal cross within the last 5 candles, histogram expanding, optional zero-line side and EMA50 agreement.
- `rsidiv`: price lower low with RSI higher low (or mirror) across the last two swings, RSI was <35 / >65, confirmation candle.
- `bollinger`: squeeze (band width in lowest 20% of last 120) then close outside band → breakout plan; otherwise close back inside after a tag outside → mean-reversion plan to the mid band.
- `supplydemand`: base (≤3 small candles) followed by an impulse ≥2×ATR; fresh zone, price returning to it.
- `candles`: engulfing, pin bar, inside-bar break, morning/evening star on the last 3 candles, required to occur at a swing level or EMA21.
- `doubletop`: two swing highs/lows within 0.3×ATR, neckline break; target = pattern height.
- `hns`: three swing highs with the middle highest and shoulders within 0.5×ATR, neckline break (mirror for inverse).

- [ ] Tests: one positive series per strategy (status `setup`, direction and stop/entry/target ordering correct) built with `testdata.ts` helpers; every strategy on the flat series and on 30 random-walk seeds (fixed LCG) → never throws, never `NaN`, and `setup` implies all required conditions met; screenshot-style ctx (`t=0`, `v=null`) → `orb`, `gap`, `vwap`, `silverbullet`, `po3` disabled, others run.
- [ ] Fail → implement → pass.

### Task 6: Symbols, Yahoo parsing, API route

**Files:** Create `lib/trader/symbols.ts`, `yahoo.ts`, `yahoo.test.ts`, `app/api/trader/candles/route.ts`.

**Produces:** `INSTRUMENTS`, `findInstrument(symbol)`, `searchInstruments(q, limit=8)`; `yahooParams(tf): { interval: string; range: string }` (1m→1m/5d, 5m→5m/1mo, 15m→15m/1mo, 1h→60m/3mo, 1d→1d/2y); `htfOf(tf): Timeframe | null` (1m→15m, 5m→1h, 15m→1h, 1h→1d, 1d→null); `parseYahooChart(json): Candle[]`.
Route: `GET /api/trader/candles?symbol=QQQ&tf=5m` → `{ candles, htf, instrument, fetchedAt }`; 400 on unknown symbol/tf; 502 with `{ error }` when Yahoo fails; in-memory cache 30 s per symbol+tf; `includePrePost=true` for stocks/ETF; a generic browser User-Agent header.

- [ ] Tests: `parseYahooChart` on a fixture with a null row drops it and keeps order; on `{ chart: { error: {...} } }` throws a readable error; `findInstrument('aapl')` finds AAPL; `findInstrument('TSLAX')` undefined; `NQ` maps to `NQ=F` with pointValue 20 and micro 2.
- [ ] Fail → implement → pass. Then `curl` the running route for QQQ 5m and confirm non-empty candles.

### Task 7: Screenshot reader

**Files:** Create `lib/trader/image/reader.ts`, `reader.test.ts`.

**Produces:**
`readChartImage(img: { data: Uint8ClampedArray; width: number; height: number }, opts?: { up?: RGB; down?: RGB }): { candles: PxCandle[]; up: RGB; down: RGB; quality: number; problems: string[] }` where `PxCandle = { x: number; o: number; h: number; l: number; c: number; up: boolean }` in pixel y;
`calibrate(px: PxCandle[], a: { y: number; price: number }, b: { y: number; price: number }): Candle[]`; `toRelative(px): Candle[]` (0–100 scale when uncalibrated).

Algorithm: (1) colour detection — histogram of saturated pixels, pick the dominant greenish and reddish clusters (fallback: two largest saturated clusters); (2) per column, count pixels of each candle colour; (3) group adjacent columns with body-width runs into candles, body = columns with the tallest thick run, wick = thin centre column extent; (4) crop the bottom volume pane by detecting a second band of bars anchored to a common baseline; (5) quality = f(count ≥ 20, regular spacing, width consistency); problems in Hebrew.

- [ ] Tests: render 40 known candles into an RGBA buffer (dark background, TradingView-like green `#26a69a` / red `#ef5350`, 7 px bodies, 1 px wicks, 3 px gaps, plus a thin blue indicator line and a volume pane) → 40 candles read, each OHLC within 1.5 px, quality ≥ 0.7; `calibrate` maps back within 0.5% of the true prices; an all-noise buffer and a single-colour buffer → quality < 0.4 and a problem message; light-theme render also passes.
- [ ] Fail → implement → pass.

### Task 8: Chart component

**Files:** Create `app/trader/Chart.tsx`.

**Produces:** `<Chart candles annotations setup hasTime onReady? />` — canvas with devicePixelRatio scaling, wheel zoom around cursor, drag pan, crosshair with price/time readout, price axis on the right, time axis (hidden when `hasTime` false), all five annotation types, entry/stop/target bands with labels. LTR inside an RTL page.

- [ ] Type-check with `npx tsc --noEmit`; verified visually in Task 10.

### Task 9: Page and panels

**Files:** Create `app/trader/layout.tsx`, `page.tsx`, `Panel.tsx`, `SymbolSearch.tsx`, `ScreenshotImport.tsx`, `RiskSettings.tsx`.

Behaviour: default QQQ 5m; timeframe buttons; strategy picker grouped, with disabled strategies greyed and their reason; "הכול ביחד" confluence view; conditions list (required marked "חובה"); setup card with units, max loss, R:R per target and grade; risks; "איך השיטה עובדת"; delay notice; auto refresh every 60 s while the last candle is under 10 min old; screenshot modal: drop / file / Ctrl+V, detected colours with click-to-pick, two-click price calibration (optional), reconstructed candles drawn over the image, quality bar, "נתח" button disabled under quality 0.4. Settings persisted in `localStorage` key `trader.settings`.

- [ ] `npx tsc --noEmit` clean; `npm run test:trader` green.

### Task 10: Browser verification

- [ ] Start the dev server, open `/trader`: QQQ loads, each timeframe loads, every strategy renders without console errors, an unknown symbol is rejected.
- [ ] Take a screenshot of the app's own chart, feed it to the screenshot import, confirm candles overlay correctly and analysis runs with time-based strategies disabled.
- [ ] Narrow viewport: panel drops below the chart.
