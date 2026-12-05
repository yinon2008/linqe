'use client'

import { useEffect, useMemo, useState } from 'react'
import type { Ctx } from '@/lib/trader/types'
import { STRATEGIES, disabledReason, runStrategy } from '@/lib/trader/strategies/index'
import { backtest, ctxAt, summarize } from '@/lib/trader/backtest'
import type { Outcome } from '@/lib/trader/backtest'
import Chart from './Chart'
import { Modal } from './Overlays'
import { PLAIN } from './copy'

const OUTCOME: Record<Outcome, { label: string; color: string }> = {
  target: { label: 'הגיע ליעד', color: 'var(--up)' },
  stop: { label: 'נעצר בסטופ', color: 'var(--down)' },
  time: { label: 'לא הוכרע בזמן', color: 'var(--amber)' },
}
const GUESSES: Outcome[] = ['target', 'stop', 'time']
const pct = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(2)}%`

/**
 * Self-study for one strategy: the idea, the rules, and real past signals from the chart on screen.
 * Each example is shown as it looked at the moment of the signal; the learner guesses, then sees what happened.
 */
export function Learn({ ctx, symbol, startId, onClose }: { ctx: Ctx | null; symbol: string; startId: string; onClose: () => void }) {
  const [id, setId] = useState(STRATEGIES.some((s) => s.id === startId) ? startId : STRATEGIES[0].id)
  const [k, setK] = useState(0)
  const [guess, setGuess] = useState<Outcome | null>(null)
  const [score, setScore] = useState({ right: 0, total: 0 })
  const strategy = STRATEGIES.find((s) => s.id === id) ?? STRATEGIES[0]
  const live = ctx && ctx.hasTime ? ctx : null
  const off = live ? disabledReason(strategy, live) : null

  // newest first; the replay never looks ahead, so each example is what the system really showed then
  const trades = useMemo(() => (live && !off ? backtest(id, live, { maxBars: 40 }).reverse() : []), [live, off, id])
  const stats = useMemo(() => summarize(trades), [trades])
  useEffect(() => {
    setK(0)
    setGuess(null)
  }, [id])

  const trade = trades[k]
  const example = useMemo(() => {
    if (!live || !trade) return null
    const at = ctxAt(live, trade.i)
    const a = runStrategy(id, at)
    const start = trade.i + 1 - at.candles.length
    return { a, start }
  }, [live, trade, id])

  const revealed = guess !== null
  const candles = useMemo(() => {
    if (!live || !trade || !example) return []
    const end = revealed ? Math.min(live.candles.length, trade.i + 1 + trade.bars + 8) : trade.i + 1
    return live.candles.slice(example.start, end)
  }, [live, trade, example, revealed])

  const pick = (g: Outcome) => {
    if (revealed || !trade) return
    setGuess(g)
    setScore((s) => ({ right: s.right + (g === trade.outcome ? 1 : 0), total: s.total + 1 }))
  }
  const go = (d: number) => {
    setK((x) => Math.min(trades.length - 1, Math.max(0, x + d)))
    setGuess(null)
  }
  const info = PLAIN[id]

  return (
    <Modal title="לימוד שיטות" subtitle="הרעיון, החוקים, ודוגמאות אמיתיות מהגרף — נחש מה קרה ובדוק את עצמך." onClose={onClose} wide>
      <label className="block">
        <span className="eyebrow mb-1.5 block">איזו שיטה ללמוד</span>
        <select value={id} onChange={(e) => setId(e.target.value)} className="field w-full px-3.5 py-2.5 text-[14px]" style={{ background: '#191d25' }} dir="auto" aria-label="בחירת שיטה">
          {STRATEGIES.map((s, i) => (
            <option key={s.id} value={s.id}>
              {String(i + 1).padStart(2, '0')} · {s.name}
              {PLAIN[s.id] ? ` · ${PLAIN[s.id].level}` : ''}
            </option>
          ))}
        </select>
      </label>

      <h3 className="mb-2 mt-5 text-[14px] font-semibold">1 · הרעיון</h3>
      {info && <p className="mb-2 text-[13.5px] text-[var(--text)]">{info.tagline}</p>}
      <ol className="card space-y-2 p-4 text-[13px] leading-relaxed text-[#c9cdd6]">
        {strategy.explain.map((line, i) => (
          <li key={i} className="flex gap-3">
            <span className="mono flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] bg-[var(--card-2)] text-[10.5px] text-[var(--dim)]">{i + 1}</span>
            <span>{line}</span>
          </li>
        ))}
      </ol>

      <h3 className="mb-2 mt-5 text-[14px] font-semibold">2 · דוגמאות אמיתיות{live ? ` מ-${symbol}` : ''}</h3>
      {!live ? (
        <p className="card p-4 text-[13px] leading-relaxed text-[var(--dim)]">כדי לראות דוגמאות אמיתיות צריך גרף חי. סגור את החלון, לחץ ״חזרה לסימול״ והקלד שם של מניה — ואז פתח שוב את הלימוד.</p>
      ) : off ? (
        <p className="card p-4 text-[13px] leading-relaxed text-[var(--dim)]">{off}</p>
      ) : trades.length === 0 ? (
        <p className="card p-4 text-[13px] leading-relaxed text-[var(--dim)]">השיטה הזו לא נתנה אף איתות ב-{symbol} בטווח הזמן שעל המסך. נסה טווח זמן אחר (5 או 15 דקות) או מניה אחרת.</p>
      ) : (
        trade &&
        example && (
          <>
            <p className="mb-2 text-[12.5px] text-[var(--dim)]">
              בנתונים שעל המסך השיטה נתנה {stats.n} איתותים: {stats.targets} הגיעו ליעד, {stats.stops} נעצרו בסטופ, {stats.timeouts} לא הוכרעו. ממוצע לעסקה:{' '}
              <span className="mono" dir="ltr" style={{ color: stats.avgRet > 0 ? 'var(--up)' : 'var(--down)' }}>
                {pct(stats.avgRet)}
              </span>
              .
            </p>
            <div className="card overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-2.5 text-[12.5px]">
                <span>
                  דוגמה {k + 1} מתוך {trades.length} · {trade.dir === 'long' ? 'איתות לעלייה' : 'איתות לירידה'}
                </span>
                <span className="text-[var(--mute)]">כך נראה הגרף ברגע האיתות</span>
              </div>
              <div className="h-[300px]">
                <Chart candles={candles} annotations={example.a.annotations} setup={example.a.setup} hasTime showPrices tf={live.tf} resetKey={`${id}-${k}-${revealed}`} />
              </div>
            </div>

            <div className="card mt-2.5 p-4">
              <div className="mb-2 text-[12.5px] font-semibold">החוקים שהתקיימו באיתות הזה</div>
              <ul className="space-y-1.5 text-[12.5px] leading-snug">
                {example.a.conditions.map((c, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="w-3 shrink-0 font-bold" style={{ color: c.met ? 'var(--up)' : 'var(--mute)' }}>
                      {c.met ? '✓' : '–'}
                    </span>
                    <span className={c.met ? '' : 'text-[var(--mute)]'}>
                      {c.label} <span className="text-[10.5px] text-[var(--mute)]">({c.required ? 'חובה' : 'חיזוק'})</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="card mt-2.5 p-4">
              {!revealed ? (
                <>
                  <div className="mb-2.5 text-[13.5px] font-semibold">מה לדעתך קרה אחר כך?</div>
                  <div className="flex flex-wrap gap-2">
                    {GUESSES.map((g) => (
                      <button key={g} onClick={() => pick(g)} className="btn px-4 py-2 text-[13px] font-medium">
                        {OUTCOME[g].label}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <div className="text-[15px] font-semibold" style={{ color: OUTCOME[trade.outcome].color }}>
                    {OUTCOME[trade.outcome].label} ·{' '}
                    <span className="mono" dir="ltr">
                      {pct(trade.ret)}
                    </span>
                  </div>
                  <p className="mt-1 text-[12.5px] text-[var(--dim)]">
                    {guess === trade.outcome ? 'צדקת.' : `ניחשת ״${OUTCOME[guess as Outcome].label}״.`} הנרות שבאו אחרי האיתות נוספו עכשיו לגרף. העסקה נמשכה {trade.bars} נרות.
                    {trade.outcome === 'stop' && ' גם סטאפ מושלם לפי הספר נכשל לפעמים — בגלל זה יש סטופ.'}
                  </p>
                </>
              )}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3">
                <span className="text-[12px] text-[var(--mute)]">
                  {score.total > 0 ? `הניחושים שלך: ${score.right} נכונים מתוך ${score.total}` : 'נסה לנחש לפני שאתה חושף — ככה לומדים לקרוא את הגרף.'}
                </span>
                <span className="flex gap-2">
                  <button onClick={() => go(-1)} disabled={k === 0} className="btn px-3.5 py-1.5 text-[12.5px] disabled:opacity-40">
                    הקודמת
                  </button>
                  <button onClick={() => go(1)} disabled={k >= trades.length - 1} className="btn btn-primary px-3.5 py-1.5 text-[12.5px] disabled:opacity-40">
                    הדוגמה הבאה
                  </button>
                </span>
              </div>
            </div>
          </>
        )
      )}
    </Modal>
  )
}
