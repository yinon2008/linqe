'use client'

import { useEffect, useMemo, useState } from 'react'
import type { Ctx, Dir } from '@/lib/trader/types'
import { STRATEGIES, disabledReason } from '@/lib/trader/strategies/index'
import { backtest, summarize } from '@/lib/trader/backtest'
import type { Stats } from '@/lib/trader/backtest'
import { FRICTION, MIN_SAMPLE } from '@/lib/trader/budget'
import { isRth } from '@/lib/trader/time'
import { Modal } from './Overlays'

type Row = { id: string; name: string; long: Stats; short: Stats }

const pct = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(2)}%`

/**
 * Every strategy replayed on the candles on screen, without look-ahead: how many signals it gave here,
 * how many reached the target, and the average result per trade. Measured history, not a forecast.
 */
export function Scoreboard({ ctx: liveCtx, symbol, tfLabel, onPick, onClose }: { ctx: Ctx; symbol: string; tfLabel: string; onPick: (strategyId: string) => void; onClose: () => void }) {
  // the candles as they were when the window opened: a candle closing mid-run must not restart the whole replay
  const [ctx] = useState(liveCtx)
  const [rows, setRows] = useState<Row[]>([])
  const [done, setDone] = useState(false)
  const [dir, setDir] = useState<Dir>('long')

  // one strategy per tick, so the window stays responsive while 25 replays run
  useEffect(() => {
    let alive = true
    setRows([])
    setDone(false)
    const list = STRATEGIES.filter((s) => !disabledReason(s, ctx))
    const stock = ctx.kind === 'stock' || ctx.kind === 'etf'
    const allow = stock && ctx.tf !== '1d' ? (x: { t: number }) => isRth(x.t) : undefined
    let i = 0
    const step = () => {
      if (!alive) return
      if (i >= list.length) return setDone(true)
      const s = list[i++]
      const run = (d: Dir) => summarize(backtest(s.id, ctx, { maxBars: 24, dir: d, allow }))
      const row = { id: s.id, name: s.name, long: run('long'), short: run('short') }
      setRows((prev) => [...prev, row])
      setTimeout(step, 0)
    }
    const timer = setTimeout(step, 30)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [ctx])

  const sorted = useMemo(() => {
    const st = (r: Row) => (dir === 'long' ? r.long : r.short)
    const enough = (r: Row) => st(r).n >= MIN_SAMPLE
    return [...rows].sort((a, b) => Number(enough(b)) - Number(enough(a)) || (enough(a) ? st(b).avgRet - st(a).avgRet : st(b).n - st(a).n))
  }, [rows, dir])

  const tested = sorted.filter((r) => (dir === 'long' ? r.long : r.short).n >= MIN_SAMPLE)
  const winners = tested.filter((r) => (dir === 'long' ? r.long : r.short).avgRet > FRICTION).length

  return (
    <Modal title={`אילו שיטות עבדו ב-${symbol}`} subtitle={`בדיקת עבר על הנרות שעל המסך (${tfLabel}) · כל שיטה הופעלה נר אחר נר, בלי לראות את העתיד`} onClose={onClose} wide>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="seg" role="group" aria-label="כיוון העסקה">
          <button onClick={() => setDir('long')} aria-pressed={dir === 'long'}>
            קנייה (לונג)
          </button>
          <button onClick={() => setDir('short')} aria-pressed={dir === 'short'}>
            שורט
          </button>
        </div>
        <span className="text-[12px] text-[var(--dim)]">{done ? `${winners} מתוך ${tested.length} שיטות עם מספיק איתותים הרוויחו כאן בממוצע` : `בודק… ${rows.length} שיטות`}</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-[12.5px]">
          <thead>
            <tr className="text-right text-[11px] text-[var(--mute)]">
              <th className="pb-2 font-normal">שיטה</th>
              <th className="pb-2 font-normal">איתותים</th>
              <th className="pb-2 font-normal">הגיעו ליעד</th>
              <th className="pb-2 font-normal">נעצרו בסטופ</th>
              <th className="pb-2 font-normal">ממוצע לעסקה</th>
              <th className="pb-2 font-normal" />
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => {
              const s = dir === 'long' ? r.long : r.short
              const enough = s.n >= MIN_SAMPLE
              const good = enough && s.avgRet > FRICTION
              return (
                <tr key={r.id} className="border-t border-[var(--line)]">
                  <td className="py-2 pl-2 font-medium" dir="auto">
                    {r.name}
                  </td>
                  <td className="mono py-2" dir="ltr">
                    {s.n}
                  </td>
                  <td className="mono py-2" dir="ltr">
                    {s.n ? `${Math.round((s.targets / s.n) * 100)}%` : '—'}
                  </td>
                  <td className="mono py-2" dir="ltr">
                    {s.n ? `${Math.round((s.stops / s.n) * 100)}%` : '—'}
                  </td>
                  <td className="mono py-2 font-semibold" dir="ltr" style={{ color: !enough ? 'var(--mute)' : good ? 'var(--up)' : 'var(--down)' }}>
                    {s.n ? pct(s.avgRet) : '—'}
                  </td>
                  <td className="py-2 text-left">
                    {!enough ? (
                      <span className="text-[11px] text-[var(--mute)]">מעט מדי איתותים</span>
                    ) : (
                      <button
                        onClick={() => {
                          onPick(r.id)
                          onClose()
                        }}
                        className="btn px-3 py-1 text-[11.5px]"
                      >
                        הצג על הגרף
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 space-y-1.5 text-[11.5px] leading-relaxed text-[var(--mute)]">
        <p>״ממוצע לעסקה״ הוא התוצאה הממוצעת של כל האיתותים שהשיטה נתנה כאן, כולל ההפסדים. שיטה עם פחות מ-{MIN_SAMPLE} איתותים לא מדורגת כי אי אפשר ללמוד ממנה.</p>
        <p>
          <span className="text-[var(--amber)]">חשוב:</span> כשבודקים 25 שיטות, כמה מהן ייראו טוב רק במקרה. המקום הראשון בטבלה הוא מה שעבד בעבר על המניה הזו, לא הבטחה שימשיך לעבוד. עמלות ומרווחים לא נכללים.
        </p>
      </div>
    </Modal>
  )
}
