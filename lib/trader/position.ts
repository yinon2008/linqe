// The user's own open trade: live profit and loss, and what their own plan says to do now.
// Rule check only: it compares the price with the levels the user (or the setup) fixed in advance.
import type { Dir } from './types.ts'

export type Position = {
  dir: Dir
  entry: number
  /** Dollars put into the trade. */
  amount: number
  stop: number | null
  target: number | null
  /** When it was recorded (unix seconds). */
  t: number
}

export type PositionState = 'stop-hit' | 'target-hit' | 'against' | 'no-stop' | 'hold'

export type PositionView = {
  units: number
  pnl: number
  /** Return on the money in the trade, as a fraction. */
  ret: number
  state: PositionState
  title: string
  text: string
  /** Dollars lost if the stop is hit / gained if the target is hit, when those levels exist. */
  atStop: number | null
  atTarget: number | null
}

const usd = (x: number) => `$${Math.abs(x).toFixed(2)}`

export function validPosition(p: Position): string | null {
  if (!(p.entry > 0) || !Number.isFinite(p.entry)) return 'הכנס את המחיר שבו נכנסת.'
  if (!(p.amount > 0) || !Number.isFinite(p.amount)) return 'הכנס את הסכום שהשקעת.'
  const sign = p.dir === 'long' ? 1 : -1
  if (p.stop != null && !(sign * (p.entry - p.stop) > 0)) return p.dir === 'long' ? 'בעסקת קנייה הסטופ צריך להיות מתחת למחיר הכניסה.' : 'בעסקת שורט הסטופ צריך להיות מעל מחיר הכניסה.'
  if (p.target != null && !(sign * (p.target - p.entry) > 0)) return p.dir === 'long' ? 'בעסקת קנייה היעד צריך להיות מעל מחיר הכניסה.' : 'בעסקת שורט היעד צריך להיות מתחת למחיר הכניסה.'
  return null
}

/** `systemDir`: direction of the system's complete setup right now, or null when there is none or they disagree. */
export function viewPosition(p: Position, price: number, systemDir: Dir | null): PositionView {
  const sign = p.dir === 'long' ? 1 : -1
  const units = p.amount / p.entry
  const pnl = sign * (price - p.entry) * units
  const ret = (sign * (price - p.entry)) / p.entry
  const atStop = p.stop != null ? sign * (p.stop - p.entry) * units : null
  const atTarget = p.target != null ? sign * (p.target - p.entry) * units : null
  const base = { units, pnl, ret, atStop, atTarget }
  if (p.stop != null && sign * (price - p.stop) <= 0) {
    return { ...base, state: 'stop-hit', title: 'המחיר הגיע לסטופ שלך', text: 'לפי התוכנית שקבעת מראש — יוצאים עכשיו. להזיז את הסטופ כדי ״לתת לזה עוד צ׳אנס״ זו הדרך שבה הפסד קטן הופך לגדול.' }
  }
  if (p.target != null && sign * (price - p.target) >= 0) {
    return { ...base, state: 'target-hit', title: 'המחיר הגיע ליעד שלך', text: 'לפי התוכנית שקבעת מראש — כאן לוקחים רווח, לפחות על חלק מהעסקה.' }
  }
  if (systemDir && systemDir !== p.dir) {
    return {
      ...base,
      state: 'against',
      title: 'העסקה שלך נגד מה שהמערכת מזהה עכשיו',
      text:
        p.dir === 'long'
          ? 'אתה בקנייה, והמערכת מזהה כרגע סטאפ לירידה. זה לא אומר שחייבים לצאת, אבל הסיכון גבוה יותר — ודא שיש לך סטופ.'
          : 'אתה בשורט, והמערכת מזהה כרגע סטאפ לעלייה. זה לא אומר שחייבים לצאת, אבל הסיכון גבוה יותר — ודא שיש לך סטופ.',
    }
  }
  if (p.stop == null) {
    return { ...base, state: 'no-stop', title: 'אין לעסקה הזו סטופ', text: 'קבע עכשיו מחיר שבו אתה יוצא אם טעית. בלי סטופ אין גבול להפסד.' }
  }
  const parts = [`עד הסטופ: ${usd(Math.abs(price - p.stop))} במחיר (${usd(atStop ?? 0)} הפסד אם יגיע).`]
  if (p.target != null) parts.push(`עד היעד: ${usd(Math.abs(p.target - price))} במחיר (${usd(atTarget ?? 0)} רווח אם יגיע).`)
  return { ...base, state: 'hold', title: 'העסקה בתוך התוכנית', text: parts.join(' ') }
}

export type ClosedLike = { pnl: number; t: number }

export type TradeStats = {
  n: number
  wins: number
  losses: number
  winRate: number
  /** Average dollars on a winning / losing trade (avgLoss is negative). */
  avgWin: number
  avgLoss: number
  /** Average dollars per trade over everything. */
  expectancy: number
  /** Gross profit divided by gross loss; null when there were no losses. */
  profitFactor: number | null
  total: number
}

/** Plain bookkeeping over the trades the user closed. */
export function tradeStats(closed: ClosedLike[]): TradeStats | null {
  const n = closed.length
  if (n === 0) return null
  const wins = closed.filter((c) => c.pnl > 0)
  const losses = closed.filter((c) => c.pnl < 0)
  const gain = wins.reduce((s, c) => s + c.pnl, 0)
  const loss = losses.reduce((s, c) => s + c.pnl, 0)
  return {
    n,
    wins: wins.length,
    losses: losses.length,
    winRate: wins.length / n,
    avgWin: wins.length ? gain / wins.length : 0,
    avgLoss: losses.length ? loss / losses.length : 0,
    expectancy: (gain + loss) / n,
    profitFactor: loss < 0 ? gain / -loss : null,
    total: gain + loss,
  }
}

/** Realised profit and loss on the given New York calendar date (YYYY-MM-DD); `dateOf` maps unix seconds to that date. */
export function dayPnl(closed: ClosedLike[], date: string, dateOf: (t: number) => string): number {
  return closed.reduce((s, c) => (dateOf(c.t) === date ? s + c.pnl : s), 0)
}

/** Daily stop: three times the risk of one trade. Reaching it means the day's plan has failed three times over. */
export function dailyLossLimit(account: number, riskPct: number): number {
  const one = (account * riskPct) / 100
  return one > 0 && Number.isFinite(one) ? one * 3 : 0
}
