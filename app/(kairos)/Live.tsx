'use client'

import type { Decision } from '@/lib/trader/decision'
import type { Dir, Timeframe } from '@/lib/trader/types'
import { getStrategy } from '@/lib/trader/strategies/index'

/** The plain answer: buy or do not buy, with every rule behind it. */
export function DecisionCard({ d }: { d: Decision }) {
  const failed = d.checks.filter((c) => !c.ok).length
  return (
    <section className="rise mb-3 overflow-hidden rounded-[22px]" style={d.buy ? { background: 'var(--accent)', color: '#0b0b0d' } : { background: 'var(--card)', border: '1px solid var(--line-strong)' }} aria-label="החלטת המערכת">
      <div className="px-5 pb-3 pt-4">
        <div className="text-[11.5px] font-medium" style={{ opacity: 0.65 }}>
          לפי חוקי המערכת, עכשיו
        </div>
        <div className="mt-0.5 flex items-baseline justify-between gap-3">
          <h2 className="text-[30px] font-bold leading-tight tracking-tight" style={d.buy ? undefined : { color: 'var(--down)' }}>
            {d.buy ? 'לקנות' : 'לא לקנות'}
          </h2>
          <span className="text-[12px]" style={{ opacity: 0.7 }}>
            {d.buy ? `כל ${d.checks.length} הבדיקות עברו` : failed === 1 ? 'בדיקה אחת נכשלה' : `${failed} בדיקות נכשלו`}
          </span>
        </div>
      </div>
      <ul className="space-y-1.5 px-5 pb-4 text-[12.5px] leading-snug">
        {d.checks.map((c, i) => (
          <li key={i} className="flex gap-2">
            <span className="mt-[1px] w-3 shrink-0 font-bold" style={{ color: d.buy ? '#0b0b0d' : c.ok ? 'var(--up)' : 'var(--down)' }}>
              {c.ok ? '✓' : '✕'}
            </span>
            <span style={d.buy ? undefined : { color: c.ok ? 'var(--dim)' : 'var(--text)' }}>{c.text}</span>
          </li>
        ))}
      </ul>
      <p className="px-5 pb-3 text-[10.5px]" style={{ opacity: 0.6 }}>
        בדיקת חוקים אוטומטית, לא ייעוץ השקעות. ״לקנות״ לא מבטיח רווח.
      </p>
    </section>
  )
}

export type JournalEntry = {
  id: string
  symbol: string
  tf: Timeframe
  strategyId: string
  dir: Dir
  entry: number
  stop: number
  target: number
  /** Time of the signal candle (unix seconds). */
  t: number
  state: 'waiting' | 'open' | 'target' | 'stop' | 'missed'
  ret: number | null
}

const STATE: Record<JournalEntry['state'], { label: string; color: string }> = {
  waiting: { label: 'ממתין לכניסה', color: 'var(--mute)' },
  open: { label: 'עסקה פתוחה', color: 'var(--amber)' },
  target: { label: 'הגיע ליעד', color: 'var(--up)' },
  stop: { label: 'נעצר בסטופ', color: 'var(--down)' },
  missed: { label: 'המחיר לא חזר לכניסה', color: 'var(--mute)' },
}

const clock = (t: number) => new Date(t * 1000).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

/** Every setup the system showed while the page was open, followed against the real price. */
export function Journal({ entries, onClear }: { entries: JournalEntry[]; onClear: () => void }) {
  const wins = entries.filter((e) => e.state === 'target').length
  const losses = entries.filter((e) => e.state === 'stop').length
  const live = entries.filter((e) => e.state === 'open' || e.state === 'waiting').length
  const closed = entries.filter((e) => e.ret != null)
  const sum = closed.reduce((s, e) => s + (e.ret ?? 0), 0)
  return (
    <section className="rise mt-4" aria-label="יומן איתותים חי">
      <div className="mb-2 flex items-baseline justify-between gap-2 px-1">
        <h2 className="text-[15px] font-semibold">יומן איתותים חי</h2>
        {entries.length > 0 && (
          <button onClick={onClear} className="text-[11.5px] text-[var(--mute)] underline-offset-2 hover:underline">
            נקה יומן
          </button>
        )}
      </div>
      <div className="card p-4">
        {entries.length === 0 ? (
          <p className="text-[12.5px] leading-relaxed text-[var(--dim)]">
            כאן בודקים את המערכת בזמן אמת. כל סטאפ שהיא מזהה בזמן שהעמוד פתוח נרשם אוטומטית, ואז היא עוקבת אחרי המחיר האמיתי ומסמנת אם הגיע ליעד או נעצר בסטופ. השאר את העמוד פתוח בזמן המסחר.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                ['יעד', String(wins), 'var(--up)'],
                ['סטופ', String(losses), 'var(--down)'],
                ['פתוחים', String(live), 'var(--amber)'],
                ['סה״כ', closed.length ? `${sum >= 0 ? '+' : '−'}${Math.abs(sum * 100).toFixed(2)}%` : '—', closed.length === 0 ? 'var(--mute)' : sum >= 0 ? 'var(--up)' : 'var(--down)'],
              ].map(([k, v, col]) => (
                <div key={k} className="card-2 px-1 py-2">
                  <div className="mono text-[16px] font-semibold" dir="ltr" style={{ color: col }}>
                    {v}
                  </div>
                  <div className="text-[10.5px] text-[var(--mute)]">{k}</div>
                </div>
              ))}
            </div>
            <ul className="mt-3 space-y-1.5">
              {entries.slice(0, 12).map((e) => {
                const s = STATE[e.state]
                return (
                  <li key={e.id} className="flex items-center gap-2 border-t border-[var(--line)] pt-1.5 text-[12px]">
                    <span className="mono w-[46px] shrink-0 font-semibold" dir="ltr">
                      {e.symbol}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate" dir="auto">
                        {e.dir === 'long' ? '▲' : '▼'} {getStrategy(e.strategyId)?.name ?? e.strategyId}
                      </span>
                      <span className="mono block text-[10.5px] text-[var(--mute)]" dir="ltr">
                        {clock(e.t)} · {e.entry.toFixed(2)}
                      </span>
                    </span>
                    <span className="shrink-0 text-left">
                      <span className="block font-semibold" style={{ color: s.color }}>
                        {s.label}
                      </span>
                      {e.ret != null && (
                        <span className="mono block text-[10.5px]" dir="ltr" style={{ color: s.color }}>
                          {e.ret >= 0 ? '+' : '−'}
                          {Math.abs(e.ret * 100).toFixed(2)}%
                        </span>
                      )}
                    </span>
                  </li>
                )
              })}
            </ul>
            <p className="mt-3 text-[10.5px] leading-relaxed text-[var(--mute)]">
              איתות מתעדכן רק כשהמניה שלו פתוחה על המסך באותו טווח זמן. אם נר אחד נגע גם בסטופ וגם ביעד, נספר סטופ.
            </p>
          </>
        )}
      </div>
    </section>
  )
}
