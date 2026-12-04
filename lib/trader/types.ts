// Core types for the trader analyzer. Everything in lib/trader is deterministic: no AI.

/** t = unix seconds (0 when unknown, e.g. candles read from a screenshot). */
export type Candle = { t: number; o: number; h: number; l: number; c: number; v: number | null }

export type Timeframe = '1m' | '5m' | '15m' | '1h' | '1d'
export const TIMEFRAMES: Timeframe[] = ['1m', '5m', '15m', '1h', '1d']

export type Kind = 'stock' | 'etf' | 'future' | 'index'

export type Instrument = {
  symbol: string
  name: string
  kind: Kind
  yahoo: string
  pointValue?: number
  micro?: { symbol: string; pointValue: number }
}

export type Dir = 'long' | 'short'

/** Annotations are positioned by candle index so they work for screenshots too. */
export type Annotation =
  | { type: 'zone'; i1: number; i2: number | null; top: number; bottom: number; color: string; label?: string }
  | { type: 'hline'; i1: number; price: number; color: string; label?: string; dashed?: boolean }
  | { type: 'marker'; i: number; price: number; color: string; label: string; above: boolean }
  | { type: 'line'; i1: number; p1: number; i2: number; p2: number; color: string }
  | { type: 'series'; values: (number | null)[]; color: string; label?: string }

export type Condition = { label: string; met: boolean; required: boolean; detail?: string }

export type Grade = 'A' | 'B' | 'C'

export type Setup = { dir: Dir; entry: number; stop: number; targets: number[]; grade: Grade }

export type Status = 'setup' | 'no-setup' | 'disabled' | 'no-data'

export type Analysis = {
  strategyId: string
  status: Status
  bias: Dir | 'neutral'
  summary: string
  conditions: Condition[]
  setup: Setup | null
  annotations: Annotation[]
  risks: string[]
}

export type Ctx = {
  candles: Candle[]
  htf: Candle[] | null
  tf: Timeframe
  kind: Kind
  hasTime: boolean
  hasVolume: boolean
}

export type Strategy = {
  id: string
  name: string
  group: string
  needsTime: boolean
  needsVolume: boolean
  /** Short plain-Hebrew explanation of how the method works, one idea per line. */
  explain: string[]
  analyze(ctx: Ctx): Analysis
}

export const COLORS = {
  up: '#19f5a5',
  down: '#ff4d6d',
  blue: '#22e3ff',
  amber: '#ffc24a',
  violet: '#9d7bff',
  gray: '#8f9bb8',
}
