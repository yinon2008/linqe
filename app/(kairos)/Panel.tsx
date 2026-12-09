'use client'

import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Analysis, Ctx, Instrument, Strategy } from '@/lib/trader/types'
import { STRATEGIES, disabledReason } from '@/lib/trader/strategies/index'
import type { Confluence } from '@/lib/trader/strategies/index'
import { readiness } from '@/lib/trader/insight'
import type { Pulse, Verdict } from '@/lib/trader/insight'
import { positionSize, rr } from '@/lib/trader/risk'
import { PLAIN, splitTerms } from './copy'

export type Settings = { account: number; riskPct: number }

type Props = {
  /** The buy / do-not-buy card, first thing on the decision tab. */
  decision?: ReactNode
  /** The user's own trade, shown under the plan. */
  trade?: ReactNode
  /** Market tab content (context and news); the tab is hidden when empty. */
  market?: ReactNode
  /** Headlines, shown at the end of the market tab. */
  news?: ReactNode
  /** Journal tab content; the tab is hidden when empty. */
  journal?: ReactNode
  onLearn?: (strategyId: string) => void
  ctx: Ctx | null
  /** 'auto' lets the system show the strongest result; otherwise a strategy id. */
  strategyId: string
  onStrategy: (id: string) => void
  all: Confluence | null
  verdict: Verdict | null
  pulse: Pulse | null
  /** The analysis currently drawn on the chart. */
  shown: Analysis | null
  instrument: Instrument
  settings: Settings
  onSettings: (s: Settings) => void
  /** false for uncalibrated screenshots: no real prices, so no numbers and no sizing. */
  showPrices: boolean
  /** Beginner mode: more explanations, fewer raw numbers. */
  simple: boolean
  onTerm: (term: string) => void
}

const UP = 'var(--up)'
const DOWN = 'var(--down)'
const AMBER = 'var(--amber)'
const CYAN = 'var(--cyan)'

const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const price = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const nameOf = (id: string) => STRATEGIES.find((s) => s.id === id)?.name ?? id

/** Text with glossary terms turned into tappable explanations. */
function T({ children, onTerm }: { children: string; onTerm: (term: string) => void }) {
  return (
    <>
      {splitTerms(children).map((p, i) =>
        typeof p === 'string' ? (
          p
        ) : (
          <button key={i} type="button" className="term" title={p.term.short} onClick={() => onTerm(p.term.term)}>
            {p.text}
          </button>
        ),
      )}
    </>
  )
}

function Block({ title, hint, children, delay = 0 }: { title: string; hint?: string; children: ReactNode; delay?: number }) {
  return (
    <section className="rise pt-6 first:pt-1" style={{ animationDelay: `${delay}ms` }}>
      <div className="mb-3 flex items-baseline justify-between gap-3 px-1">
        <h3 className="text-[15px] font-medium text-[var(--text)]">{title}</h3>
        {hint && <span className="text-[11.5px] text-[var(--mute)]">{hint}</span>}
      </div>
      {children}
    </section>
  )
}

function Ring({ value, color, caption, track = "rgba(255,255,255,0.1)", sub = "var(--dim)" }: { value: number; color: string; caption: string; track?: string; sub?: string }) {
  const R = 44
  const LEN = 2 * Math.PI * R
  return (
    <div className="relative h-[84px] w-[84px] shrink-0" role="img" aria-label={`${caption} ${value} מתוך 100`}>
      <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
        <circle cx="56" cy="56" r={R} fill="none" stroke={track} strokeWidth="6" />
        <circle
          className="ring-arc"
          cx="56"
          cy="56"
          r={R}
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={LEN}
          strokeDashoffset={LEN * (1 - Math.max(0, Math.min(100, value)) / 100)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="mono text-[24px] font-semibold leading-none" style={{ color }}>
          {value}
        </span>
        <span className="mt-1 text-[10px]" style={{ color: sub }}>{caption}</span>
      </div>
    </div>
  )
}

type HeroCopy = { color: string; kicker: string; title: string; body: string; score: number }

function heroFor(strategyId: string, verdict: Verdict | null, shown: Analysis | null): HeroCopy {
  if (strategyId !== 'auto' && shown) {
    const score = readiness(shown)
    if (shown.status === 'setup' && shown.setup) {
      const long = shown.setup.dir === 'long'
      return {
        color: long ? UP : DOWN,
        kicker: `כל תנאי החובה מתקיימים · דירוג ${shown.setup.grade}`,
        title: long ? 'סטאפ לעלייה (לונג)' : 'סטאפ לירידה (שורט)',
        body: shown.summary,
        score,
      }
    }
    if (shown.status === 'disabled' || shown.status === 'no-data') {
      return { color: 'var(--mute)', kicker: 'לא ניתן לבדוק', title: shown.status === 'disabled' ? 'השיטה לא זמינה כאן' : 'אין מספיק נתונים', body: shown.summary, score: 0 }
    }
    return { color: CYAN, kicker: 'חסר לפחות תנאי חובה אחד', title: 'עדיין אין סטאפ', body: shown.summary, score }
  }
  if (!verdict) return { color: 'var(--mute)', kicker: '', title: 'סורק…', body: '', score: 0 }
  const best = verdict.best
  if (verdict.kind === 'long' || verdict.kind === 'short') {
    const long = verdict.kind === 'long'
    const n = long ? verdict.longCount : verdict.shortCount
    return {
      color: long ? UP : DOWN,
      kicker: n === 1 ? 'שיטה אחת מזהה סטאפ מלא' : `${n} שיטות מזהות סטאפ מלא`,
      title: long ? 'יש סטאפ לעלייה (לונג)' : 'יש סטאפ לירידה (שורט)',
      body: best ? `הסטאפ החזק ביותר: ${nameOf(best.strategyId)}, דירוג ${best.setup?.grade}. הוא מסומן עכשיו על הגרף.` : '',
      score: best ? readiness(best) : 0,
    }
  }
  if (verdict.kind === 'mixed') {
    return {
      color: AMBER,
      kicker: `${verdict.longCount} לעלייה · ${verdict.shortCount} לירידה`,
      title: 'השיטות חלוקות',
      body: 'חלק מהשיטות מצביעות למעלה וחלק למטה. זה סימן לשוק לא ברור — במצב כזה הסיכון גבוה יותר.',
      score: best ? readiness(best) : 0,
    }
  }
  const c = verdict.closest
  return {
    color: CYAN,
    kicker: 'אף שיטה לא השלימה את כל תנאי החובה',
    title: 'כרגע אין סטאפ',
    body: c ? `הכי קרובה: ${nameOf(c.strategyId)}.${verdict.missing ? ` מחכה ל: ${verdict.missing}.` : ''} לפעמים העסקה הכי טובה היא לא להיכנס.` : 'לפעמים העסקה הכי טובה היא לא להיכנס.',
    score: c ? readiness(c) : 0,
  }
}

function Hero({ copy, shown, showPrices, onTerm }: { copy: HeroCopy; shown: Analysis | null; showPrices: boolean; onTerm: (t: string) => void }) {
  // a complete verdict fills the whole card with its colour; waiting states stay quiet
  const tone = copy.color === UP ? 'var(--up)' : copy.color === DOWN ? 'var(--down)' : copy.color === AMBER ? 'var(--amber)' : null
  const soft = 'var(--dim)'
  return (
    <div className="rise overflow-hidden rounded-md p-4" style={{ background: 'var(--card)', color: 'var(--text)', border: '1px solid var(--line)' }}>
      <div className="eyebrow mb-3">מה השיטות מזהות על הגרף</div>
      <div className="flex items-center gap-4">
        <Ring value={copy.score} color={tone ?? 'var(--accent)'} caption="מוכנות" sub={soft} />
        <div className="min-w-0">
          {copy.kicker && (
            <div className="mb-1.5 text-[12px] font-medium" style={{ color: soft }}>
              {copy.kicker}
            </div>
          )}
          <h2 className="text-[18px] font-semibold leading-[1.25]" style={{ color: tone ?? 'var(--text)' }}>
            <T onTerm={onTerm}>{copy.title}</T>
          </h2>
        </div>
      </div>
      {copy.body && (
        <p className="mt-4 text-[13.5px] leading-relaxed" style={{ color: 'var(--dim)' }}>
          <T onTerm={onTerm}>{copy.body}</T>
        </p>
      )}
    </div>
  )
}

function PulseMeter({ pulse, simple }: { pulse: Pulse; simple: boolean }) {
  const pos = 50 + pulse.score / 2 // 0 = far bearish, 100 = far bullish (visual left→right)
  const color = pulse.score >= 20 ? UP : pulse.score <= -20 ? DOWN : AMBER
  return (
    <Block title="דופק השוק" hint="לאן המחיר נוטה עכשיו" delay={60}>
      <div className="card p-3.5">
        <div className="mb-2.5 flex items-baseline justify-between">
          <span className="text-[20px] font-medium" style={{ color }}>
            {pulse.label}
          </span>
          <span className="mono text-[12px] text-[var(--dim)]" dir="ltr">
            {pulse.score > 0 ? '+' : ''}
            {pulse.score}
          </span>
        </div>
        <div dir="ltr" className="relative mx-2 h-2 rounded-[3px]" style={{ background: 'linear-gradient(90deg, #f0525a, #e5a53a 50%, #1fb893)' }}>
          <span
            className="needle absolute top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-[3px] border-[3px] border-[#11141a] bg-white"
            style={{ insetInlineStart: `${pos}%` }}
          />
        </div>
        <div dir="ltr" className="mt-1.5 flex justify-between text-[10.5px] text-[var(--mute)]">
          <span>יורד</span>
          <span>מדשדש</span>
          <span>עולה</span>
        </div>
        {pulse.factors.length > 0 && (
          <ul className="mt-3 space-y-1.5">
            {pulse.factors.map((f) => (
              <li key={f.label} className="flex items-start gap-2 text-[12.5px] leading-snug">
                <span className="mt-[3px] text-[10px]" style={{ color: f.value > 0 ? UP : f.value < 0 ? DOWN : 'var(--mute)' }}>
                  {f.value > 0 ? '▲' : f.value < 0 ? '▼' : '■'}
                </span>
                <span className="text-[#c9cdd6]">
                  {!simple && <span className="text-[var(--dim)]">{f.label}: </span>}
                  {f.text}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Block>
  )
}

function Plan({ a, instrument, settings, onSettings, showPrices, simple, onTerm }: { a: Analysis; instrument: Instrument; settings: Settings; onSettings: (s: Settings) => void; showPrices: boolean; simple: boolean; onTerm: (t: string) => void }) {
  const s = a.setup
  if (!s) return null
  if (!showPrices) {
    return (
      <Block title="התוכנית" delay={120}>
        <p className="card p-3.5 text-[13px] leading-relaxed text-[var(--dim)]">
          רמות הכניסה, הסטופ והיעדים מסומנות על הגרף. כדי לקבל מחירים וגודל פוזיציה, כייל את ציר המחיר בחלון צילום המסך (שתי נקודות עם המחיר שלהן).
        </p>
      </Block>
    )
  }
  const size = positionSize(instrument, s.entry, s.stop, settings.account, settings.riskPct)
  const long = s.dir === 'long'
  const steps: { tag: string; color: string; p: number; text: string; ratio?: number }[] = [
    { tag: 'כניסה', color: 'var(--text)', p: s.entry, text: long ? 'קונים סביב המחיר הזה' : 'מוכרים בחסר סביב המחיר הזה' },
    { tag: 'סטופ', color: DOWN, p: s.stop, text: 'אם המחיר מגיע לכאן — התוכנית נכשלה, יוצאים בהפסד' },
    ...s.targets.map((t, i) => ({ tag: `יעד ${i + 1}`, color: UP, p: t, text: i === 0 ? 'כאן לוקחים רווח' : 'יעד נוסף אם התנועה ממשיכה', ratio: rr(s.entry, s.stop, t) })),
  ]
  const lastRatio = rr(s.entry, s.stop, s.targets[s.targets.length - 1])
  const riskShare = 100 / (1 + Math.max(lastRatio, 0.01))
  return (
    <Block title="התוכנית" hint={long ? 'עסקת קנייה (לונג)' : 'עסקת מכירה (שורט)'} delay={120}>
      <div className="card overflow-hidden">
        {steps.map((r) => (
          <div key={r.tag} className="flex items-center gap-3 border-b border-[var(--line)] px-3.5 py-2.5 last:border-b-0">
            <span className="h-8 w-1 shrink-0 rounded-[3px]" style={{ background: r.color }} />
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-bold" style={{ color: r.color }}>
                <T onTerm={onTerm}>{r.tag}</T>
              </div>
              {simple && <div className="text-[11.5px] leading-snug text-[var(--dim)]">{r.text}</div>}
            </div>
            <div className="flex items-center gap-2" dir="ltr">
              {r.ratio != null && <span className="mono rounded-md bg-[rgba(255,255,255,0.12)] px-1.5 py-0.5 text-[11px] text-[var(--dim)]">1:{r.ratio.toFixed(1)}</span>}
              <span className="mono text-[15px] font-bold text-[var(--text)]">{price(r.p)}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="card mt-2.5 p-3.5">
        <div className="mb-1.5 flex justify-between text-[11.5px] text-[var(--dim)]">
          <span>מה מסכנים</span>
          <span>מה אפשר להרוויח (יעד אחרון)</span>
        </div>
        <div className="flex h-1.5 gap-1 overflow-hidden rounded-[3px]">
          <span style={{ width: `${riskShare}%`, background: DOWN }} />
          <span className="flex-1" style={{ background: UP }} />
        </div>
        {instrument.kind === 'index' ? (
          <p className="mt-3 text-[13px] text-[var(--dim)]">{size.note}</p>
        ) : (
          <>
            <div className="mt-2 flex justify-between">
              <span className="mono text-[22px] font-medium" style={{ color: DOWN }} dir="ltr">
                −{money(size.riskUsd)}
              </span>
              <span className="mono text-[22px] font-medium" style={{ color: UP }} dir="ltr">
                +{money(size.riskUsd * lastRatio)}
              </span>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-[var(--line)] pt-3 text-[13px]">
              <span className="text-[var(--dim)]">כמות לפי הסיכון שלך</span>
              <span className="font-bold">
                <span dir="ltr" className="mono">
                  {size.units.toLocaleString('en-US')}
                </span>{' '}
                {size.unitLabel}
              </span>
            </div>
            {size.microUnits != null && (
              <div className="mt-1 flex items-center justify-between text-[13px]">
                <span className="text-[var(--dim)]">או ב{size.microLabel}</span>
                <span dir="ltr" className="mono font-bold">
                  {size.microUnits.toLocaleString('en-US')}
                </span>
              </div>
            )}
            {size.note && <p className="mt-2 text-[12px]" style={{ color: AMBER }}>{size.note}</p>}
            {!instrument.yahoo && <p className="mt-2 text-[12px] text-[var(--dim)]">בצילום מסך הכמות מחושבת כמניות. בחוזים (NQ/ES) חשב לפי שווי הנקודה של החוזה.</p>}
          </>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label className="text-[11px] text-[var(--dim)]">
            גודל החשבון שלך ($)
            <input
              dir="ltr"
              type="number"
              min={0}
              className="field mono mt-1 w-full px-2.5 py-2 text-[13px]"
              value={settings.account || ''}
              onChange={(e) => onSettings({ ...settings, account: Math.max(0, Number(e.target.value) || 0) })}
            />
          </label>
          <label className="text-[11px] text-[var(--dim)]">
            כמה מסכנים בעסקה (%)
            <input
              dir="ltr"
              type="number"
              min={0}
              max={100}
              step={0.25}
              className="field mono mt-1 w-full px-2.5 py-2 text-[13px]"
              value={settings.riskPct || ''}
              onChange={(e) => onSettings({ ...settings, riskPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
            />
          </label>
        </div>
        {simple && <p className="mt-2 text-[11.5px] leading-snug text-[var(--mute)]">כלל אצבע מקובל: לא לסכן יותר מ-1% מהחשבון בעסקה אחת.</p>}
      </div>
    </Block>
  )
}

function Checklist({ a, onTerm }: { a: Analysis; onTerm: (t: string) => void }) {
  if (a.conditions.length === 0) return null
  const met = a.conditions.filter((c) => c.met).length
  return (
    <Block title="הצ׳ק-ליסט של השיטה" hint={`${met} מתוך ${a.conditions.length}`} delay={180}>
      <ul className="card divide-y divide-[var(--line)]">
        {a.conditions.map((c, i) => {
          const color = c.met ? UP : c.required ? DOWN : 'var(--mute)'
          return (
            <li key={i} className="flex items-start gap-3 px-3.5 py-2.5 text-[13px] leading-snug">
              <span
                className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] text-[11px] font-black"
                style={{ color, background: `color-mix(in srgb, ${color} 18%, transparent)` }}
              >
                {c.met ? '✓' : c.required ? '✕' : '–'}
              </span>
              <span className={c.met ? 'text-[var(--text)]' : 'text-[var(--dim)]'}>
                <T onTerm={onTerm}>{c.label}</T>
                {c.detail && (
                  <span className="text-[var(--mute)]">
                    {' — '}
                    <T onTerm={onTerm}>{c.detail}</T>
                  </span>
                )}
              </span>
              <span className={`mr-auto shrink-0 rounded-md px-1.5 py-0.5 text-[10px] ${c.required ? 'bg-[rgba(255,255,255,0.14)] text-[var(--dim)]' : 'text-[var(--mute)]'}`}>{c.required ? 'חובה' : 'חיזוק'}</span>
            </li>
          )
        })}
      </ul>
    </Block>
  )
}

function Risks({ a, onTerm }: { a: Analysis; onTerm: (t: string) => void }) {
  if (a.status !== 'setup' && a.risks.length === 0) return null
  return (
    <Block title="סיכונים" hint="חשוב לקרוא לפני כל עסקה" delay={240}>
      {a.risks.length === 0 ? (
        <p className="card p-3.5 text-[13px] leading-relaxed text-[var(--dim)]">לא זוהו אזהרות מיוחדות. זה לא אומר שהעסקה בטוחה — כל עסקה יכולה להיכשל.</p>
      ) : (
        <ul className="space-y-2">
          {a.risks.map((r, i) => (
            <li key={i} className="flex items-start gap-2.5 rounded border border-[rgba(242,196,109,0.25)] bg-[rgba(242,196,109,0.07)] px-3 py-2.5 text-[13px] leading-snug text-[#e9c988]">
              <span className="shrink-0">⚠</span>
              <span>
                <T onTerm={onTerm}>{r}</T>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Block>
  )
}

function StatusPill({ r }: { r: Analysis | undefined }) {
  if (!r) return null
  if (r.status === 'setup' && r.setup) {
    const long = r.setup.dir === 'long'
    const color = long ? UP : DOWN
    return (
      <span className="shrink-0 rounded-lg px-2 py-1 text-[11.5px] font-bold" style={{ color, background: `color-mix(in srgb, ${color} 14%, transparent)` }}>
        {long ? '▲ לונג' : '▼ שורט'} · {r.setup.grade}
      </span>
    )
  }
  if (r.status === 'disabled') return <span className="shrink-0 text-[11.5px] text-[var(--mute)]">לא זמין</span>
  if (r.status === 'no-data') return <span className="shrink-0 text-[11.5px] text-[var(--mute)]">חסר מידע</span>
  const v = readiness(r)
  return (
    <span className="flex shrink-0 items-center gap-1.5" title="כמה מתנאי החובה כבר מתקיימים">
      <span className="h-1.5 w-10 overflow-hidden rounded-[3px] bg-[rgba(255,255,255,0.14)]">
        <span className="block h-full rounded-[3px] bg-[var(--cyan)]" style={{ width: `${Math.round((v / 69) * 100)}%`, opacity: 0.8 }} />
      </span>
    </span>
  )
}

const LEVEL_COLOR: Record<string, string> = { קל: UP, בינוני: AMBER, מתקדם: '#c4b5fd' }

function StrategyList({ ctx, all, strategyId, onStrategy, simple }: { ctx: Ctx | null; all: Confluence | null; strategyId: string; onStrategy: (id: string) => void; simple: boolean }) {
  const res = new Map((all?.results ?? []).map((r) => [r.strategyId, r]))
  const score = (s: Strategy) => {
    const r = res.get(s.id)
    return r ? (r.status === 'setup' ? 200 : 0) + readiness(r) : -1
  }
  const list = simple ? [...STRATEGIES].sort((a, b) => score(b) - score(a)) : STRATEGIES
  const row = (s: Strategy) => {
    const off = ctx ? disabledReason(s, ctx) : null
    const active = s.id === strategyId
    const info = PLAIN[s.id]
    return (
      <li key={s.id}>
        <button
          onClick={() => onStrategy(s.id)}
          title={off ?? undefined}
          aria-pressed={active}
          className={`flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-right transition-colors ${
            active ? 'border-[var(--line-strong)] bg-[var(--card-2)]' : 'border-transparent hover:bg-[rgba(255,255,255,0.04)]'
          } ${off ? 'opacity-45' : ''}`}
        >
          <span className="mono flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] bg-[var(--card-2)] text-[11px] text-[var(--dim)]">{String(STRATEGIES.indexOf(s) + 1).padStart(2, '0')}</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate text-[13.5px] font-semibold text-[var(--text)]" dir="auto">
                {s.name}
              </span>
              {simple && info && (
                <span className="shrink-0 rounded px-1 text-[10px]" style={{ color: LEVEL_COLOR[info.level], background: `color-mix(in srgb, ${LEVEL_COLOR[info.level]} 13%, transparent)` }}>
                  {info.level}
                </span>
              )}
            </span>
            {simple && info && <span className="mt-0.5 block text-[11.5px] leading-snug text-[var(--dim)]">{info.tagline}</span>}
          </span>
          <StatusPill r={res.get(s.id)} />
        </button>
      </li>
    )
  }
  const groups = Array.from(new Set(STRATEGIES.map((s) => s.group)))
  return (
    <Block title="כל השיטות" hint={simple ? 'ממוין: מה שהכי קרוב לסטאפ למעלה' : 'לחץ כדי לראות שיטה על הגרף'} delay={300}>
      <button
        onClick={() => onStrategy('auto')}
        aria-pressed={strategyId === 'auto'}
        className={`mb-2 flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-right transition-colors ${
          strategyId === 'auto' ? 'border-[var(--line-strong)] bg-[var(--card-2)]' : 'border-[var(--line)] hover:bg-[rgba(255,255,255,0.04)]'
        }`}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] bg-[var(--accent)]">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="#0a0c10" strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="12" r="8" /><path d="M12 12 17 7" /></svg>
        </span>
        <span className="flex-1">
          <span className="block text-[13.5px] font-semibold">סריקה אוטומטית</span>
          <span className="block text-[11.5px] text-[var(--dim)]">המערכת בודקת את כל {STRATEGIES.length} השיטות ומציגה את החזקה ביותר</span>
        </span>
      </button>
      {simple ? (
        <ul className="space-y-0.5">{list.map(row)}</ul>
      ) : (
        groups.map((g) => (
          <div key={g} className="mb-2">
            <div className="mb-1 px-1 text-[11px] tracking-wide text-[var(--mute)]">{g}</div>
            <ul className="space-y-0.5">{STRATEGIES.filter((s) => s.group === g).map(row)}</ul>
          </div>
        ))
      )}
    </Block>
  )
}

type Tab = 'main' | 'market' | 'methods' | 'journal'

export default function Panel({ decision, trade, market, news, journal, onLearn, ctx, strategyId, onStrategy, all, verdict, pulse, shown, instrument, settings, onSettings, showPrices, simple, onTerm }: Props) {
  const strategy = shown ? STRATEGIES.find((s) => s.id === shown.strategyId) : undefined
  const box = useRef<HTMLElement>(null)
  const [tab, setTab] = useState<Tab>('main')
  const setups = (all?.results ?? []).filter((r) => r.status === 'setup').length
  const tabs: { id: Tab; name: string; n?: number }[] = [{ id: 'main', name: 'החלטה' }]
  if (market) tabs.push({ id: 'market', name: 'שוק' })
  tabs.push({ id: 'methods', name: 'שיטות', n: setups })
  if (journal) tabs.push({ id: 'journal', name: 'יומן' })
  const active: Tab = tabs.some((t) => t.id === tab) ? tab : 'main'
  // a new symbol, strategy or tab starts from the top
  useEffect(() => {
    box.current?.scrollTo({ top: 0 })
  }, [instrument.symbol, strategyId, active])
  // choosing a method shows its result, which lives on the decision tab
  const pick = (id: string) => {
    onStrategy(id)
    setTab('main')
  }
  const show = (id: Tab) => (active === id ? undefined : 'hidden')
  return (
    <aside ref={box} className="scroll flex w-full flex-col [&>*]:shrink-0 lg:h-full lg:overflow-y-auto lg:pl-1">
      {!ctx ? (
        <div className="space-y-3">
          <div className="shimmer h-[150px] rounded-md" />
          <div className="shimmer h-[120px] rounded-md" />
          <div className="shimmer h-[220px] rounded-md" />
        </div>
      ) : (
        <>
          <div className="tabs" role="tablist" aria-label="חלקי הניתוח">
            {tabs.map((t) => (
              <button key={t.id} role="tab" aria-selected={active === t.id} onClick={() => setTab(t.id)}>
                {t.name}
                {t.n ? <span className="tabs-n mono">{t.n}</span> : null}
              </button>
            ))}
          </div>

          <div className={show('main')}>
            {decision}
            <Hero key={`${strategyId}-${shown?.strategyId}-${shown?.status}`} copy={heroFor(strategyId, verdict, shown)} shown={shown} showPrices={showPrices} onTerm={onTerm} />

            {strategy && shown && (
              <div className="rise mt-2.5 flex items-center justify-between gap-2 px-1 text-[12.5px]">
                <span className="text-[var(--dim)]">
                  מוצג על הגרף: <span className="font-semibold text-[var(--text)]" dir="auto">{strategy.name}</span>
                </span>
                {strategyId !== 'auto' ? (
                  <button onClick={() => onStrategy('auto')} className="text-[var(--cyan)] hover:underline">
                    חזרה לסריקה אוטומטית
                  </button>
                ) : (
                  <button onClick={() => setTab('methods')} className="text-[var(--cyan)] hover:underline">
                    כל השיטות
                  </button>
                )}
              </div>
            )}

            {shown && <Plan a={shown} instrument={instrument} settings={settings} onSettings={onSettings} showPrices={showPrices} simple={simple} onTerm={onTerm} />}
            {trade && <div className="pt-6">{trade}</div>}
            {shown && <Checklist a={shown} onTerm={onTerm} />}
            {shown && <Risks a={shown} onTerm={onTerm} />}

            {strategy && (
              <Block title={`איך עובדת ${strategy.name}`} delay={270}>
                <ol className="card space-y-2 p-3.5 text-[13px] leading-relaxed text-[#c9cdd6]">
                  {strategy.explain.map((line, i) => (
                    <li key={i} className="flex gap-2.5">
                      <span className="mono mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] bg-[var(--card-2)] text-[11px] text-[var(--dim)]">{i + 1}</span>
                      <span>
                        <T onTerm={onTerm}>{line.replace(/^\s*\d+[.)]\s*/, '')}</T>
                      </span>
                    </li>
                  ))}
                </ol>
                {onLearn && (
                  <button onClick={() => onLearn(strategy.id)} className="btn mt-2 w-full px-4 py-2.5 text-[13px] font-medium">
                    למד את השיטה עם דוגמאות אמיתיות
                  </button>
                )}
              </Block>
            )}
          </div>

          {market && (
            <div className={show('market')}>
              {market}
              {pulse && pulse.factors.length > 0 && <PulseMeter pulse={pulse} simple={simple} />}
              {news}
            </div>
          )}

          <div className={show('methods')}>
            <StrategyList ctx={ctx} all={all} strategyId={strategyId} onStrategy={pick} simple={simple} />
          </div>

          {journal && <div className={show('journal')}>{journal}</div>}
        </>
      )}

      <p className="mt-auto px-1 pb-2 pt-8 text-[11px] leading-relaxed text-[var(--mute)]">
        כלי ניתוח לפי חוקים קבועים, לא ייעוץ השקעות. המערכת מראה אם תנאי השיטה מתקיימים — ההחלטה והאחריות שלך. רוב הסוחרים היומיים מפסידים כסף.
      </p>
    </aside>
  )
}
