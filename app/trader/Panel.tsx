'use client'

import type { Analysis, Ctx, Instrument, Strategy } from '@/lib/trader/types'
import { STRATEGIES, disabledReason } from '@/lib/trader/strategies/index'
import type { Confluence } from '@/lib/trader/strategies/index'
import { positionSize, rr } from '@/lib/trader/risk'

export type Settings = { account: number; riskPct: number }

type Props = {
  ctx: Ctx | null
  strategyId: string
  onStrategy: (id: string) => void
  analysis: Analysis | null
  all: Confluence | null
  instrument: Instrument
  settings: Settings
  onSettings: (s: Settings) => void
  /** false for uncalibrated screenshots: no real prices, so no numbers and no sizing. */
  showPrices: boolean
}

const GROUPS = Array.from(new Set(STRATEGIES.map((s) => s.group)))

const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const price = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-[#1c2330] px-4 py-4">
      <h3 className="mb-2.5 text-[11px] font-semibold tracking-wide text-[#8a93a6]">{title}</h3>
      {children}
    </section>
  )
}

function StatusBadge({ a }: { a: Analysis }) {
  if (a.status === 'setup') {
    const long = a.bias === 'long'
    return (
      <span className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-semibold ${long ? 'bg-[#2dd4a7]/15 text-[#2dd4a7]' : 'bg-[#f0556a]/15 text-[#f0556a]'}`}>
        {long ? '▲ סטאפ לונג' : '▼ סטאפ שורט'}
        <span className="rounded bg-black/30 px-1.5 text-[11px]">דירוג {a.setup?.grade}</span>
      </span>
    )
  }
  const text = a.status === 'no-setup' ? 'אין סטאפ כרגע' : a.status === 'disabled' ? 'לא זמין לנתונים האלה' : 'אין מספיק נתונים'
  return <span className="inline-flex rounded-md bg-[#1c2330] px-2.5 py-1 text-[13px] font-semibold text-[#aeb6c6]">{text}</span>
}

function SetupCard({ a, instrument, settings, onSettings, showPrices }: { a: Analysis; instrument: Instrument; settings: Settings; onSettings: (s: Settings) => void; showPrices: boolean }) {
  const s = a.setup
  if (!s) return null
  if (!showPrices) {
    return (
      <Section title="סטאפ">
        <p className="text-[13px] leading-relaxed text-[#aeb6c6]">
          רמות הכניסה, הסטופ והיעדים מסומנות על הגרף. כדי לקבל מחירים וגודל פוזיציה, כייל את ציר המחיר בחלון צילום המסך (שתי נקודות עם המחיר שלהן).
        </p>
      </Section>
    )
  }
  const size = positionSize(instrument, s.entry, s.stop, settings.account, settings.riskPct)
  const rows: [string, number, string, string?][] = [
    ['כניסה', s.entry, 'text-[#5aa9ff]'],
    ['סטופ', s.stop, 'text-[#f0556a]'],
    ...s.targets.map((t, i): [string, number, string, string] => [`יעד ${i + 1}`, t, 'text-[#2dd4a7]', `1:${rr(s.entry, s.stop, t).toFixed(1)}`]),
  ]
  const num = 'w-full rounded-md border border-[#232b3a] bg-[#0b0e14] px-2 py-1.5 text-[13px] text-[#e6e9ef] outline-none focus:border-[#5aa9ff]'
  return (
    <Section title="סטאפ">
      <div className="overflow-hidden rounded-lg border border-[#1c2330]">
        {rows.map(([name, p, color, ratio]) => (
          <div key={name} className="flex items-center justify-between border-b border-[#1c2330] px-3 py-2 last:border-b-0">
            <span className={`text-[13px] font-medium ${color}`}>{name}</span>
            <span className="flex items-center gap-2.5" dir="ltr">
              {ratio && <span className="rounded bg-[#1c2330] px-1.5 py-0.5 text-[11px] text-[#aeb6c6]">{ratio}</span>}
              <span className="text-[14px] font-semibold tabular-nums text-[#e6e9ef]">{price(p)}</span>
            </span>
          </div>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="text-[11px] text-[#8a93a6]">
          גודל חשבון ($)
          <input
            dir="ltr"
            type="number"
            min={0}
            className={`mt-1 ${num}`}
            value={settings.account || ''}
            onChange={(e) => onSettings({ ...settings, account: Math.max(0, Number(e.target.value) || 0) })}
          />
        </label>
        <label className="text-[11px] text-[#8a93a6]">
          סיכון לעסקה (%)
          <input
            dir="ltr"
            type="number"
            min={0}
            max={100}
            step={0.25}
            className={`mt-1 ${num}`}
            value={settings.riskPct || ''}
            onChange={(e) => onSettings({ ...settings, riskPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
          />
        </label>
      </div>

      <div className="mt-3 rounded-lg bg-[#131822] px-3 py-2.5 text-[13px]">
        {instrument.kind === 'index' ? (
          <p className="text-[#aeb6c6]">{size.note}</p>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <span className="text-[#8a93a6]">כמות לפי הסיכון שלך</span>
              <span className="font-semibold text-[#e6e9ef]">
                <span dir="ltr" className="tabular-nums">{size.units.toLocaleString('en-US')}</span> {size.unitLabel}
              </span>
            </div>
            {size.microUnits != null && (
              <div className="mt-1 flex items-center justify-between">
                <span className="text-[#8a93a6]">או ב{size.microLabel}</span>
                <span dir="ltr" className="font-semibold tabular-nums text-[#e6e9ef]">{size.microUnits.toLocaleString('en-US')}</span>
              </div>
            )}
            <div className="mt-1 flex items-center justify-between">
              <span className="text-[#8a93a6]">הפסד מקסימלי אם הסטופ נפגע</span>
              <span dir="ltr" className="font-semibold tabular-nums text-[#f0556a]">{money(size.riskUsd)}</span>
            </div>
            {size.note && <p className="mt-1.5 text-[12px] text-[#f5b74a]">{size.note}</p>}
            {!instrument.yahoo && <p className="mt-1.5 text-[12px] text-[#8a93a6]">בצילום מסך הכמות מחושבת כמניות. בחוזים (NQ/ES) חשב לפי שווי הנקודה של החוזה.</p>}
          </>
        )}
      </div>
    </Section>
  )
}

function Detail({ strategy, a, ...rest }: { strategy: Strategy; a: Analysis; instrument: Instrument; settings: Settings; onSettings: (s: Settings) => void; showPrices: boolean }) {
  return (
    <>
      <div className="px-4 pb-4">
        <StatusBadge a={a} />
        <p className="mt-2.5 text-[13px] leading-relaxed text-[#c8cedb]">{a.summary}</p>
      </div>

      {a.conditions.length > 0 && (
        <Section title="תנאי השיטה">
          <ul className="space-y-2">
            {a.conditions.map((c, i) => (
              <li key={i} className="flex items-start gap-2.5 text-[13px] leading-snug">
                <span className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${c.met ? 'bg-[#2dd4a7]/20 text-[#2dd4a7]' : c.required ? 'bg-[#f0556a]/20 text-[#f0556a]' : 'bg-[#1c2330] text-[#6b7487]'}`}>
                  {c.met ? '✓' : '✕'}
                </span>
                <span className={c.met ? 'text-[#e6e9ef]' : 'text-[#aeb6c6]'}>
                  {c.label}
                  {c.detail && <span className="text-[#8a93a6]"> — {c.detail}</span>}
                  <span className={`mr-1.5 rounded px-1 py-px align-middle text-[10px] ${c.required ? 'bg-[#232b3a] text-[#aeb6c6]' : 'text-[#6b7487]'}`}>{c.required ? 'חובה' : 'חיזוק'}</span>
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <SetupCard a={a} {...rest} />

      {a.risks.length > 0 && (
        <Section title="סיכונים">
          <ul className="space-y-2">
            {a.risks.map((r, i) => (
              <li key={i} className="flex items-start gap-2 rounded-md bg-[#f5b74a]/10 px-2.5 py-2 text-[13px] leading-snug text-[#f5cf8a]">
                <span className="shrink-0">⚠</span>
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {a.status === 'setup' && a.risks.length === 0 && (
        <Section title="סיכונים">
          <p className="text-[13px] text-[#aeb6c6]">לא זוהו אזהרות מיוחדות. זה לא אומר שהעסקה בטוחה — כל עסקה יכולה להיכשל.</p>
        </Section>
      )}

      <Section title="איך השיטה עובדת">
        <ol className="space-y-1.5 text-[13px] leading-relaxed text-[#c8cedb]">
          {strategy.explain.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ol>
      </Section>
    </>
  )
}

function AllView({ all, onStrategy }: { all: Confluence; onStrategy: (id: string) => void }) {
  const total = all.long.length + all.short.length
  const verdict =
    total === 0
      ? 'אף שיטה לא מראה סטאפ מלא כרגע. לפעמים העסקה הכי טובה היא לא להיכנס.'
      : all.long.length > 0 && all.short.length > 0
        ? 'השיטות חלוקות בכיוון — סימן לשוק לא ברור. זהירות.'
        : `${total} שיטות מסכימות על ${all.long.length ? 'לונג' : 'שורט'}.`
  return (
    <>
      <div className="px-4 pb-4">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg bg-[#2dd4a7]/10 px-3 py-2.5">
            <div className="text-[11px] text-[#2dd4a7]">▲ לונג</div>
            <div className="text-[22px] font-bold tabular-nums text-[#2dd4a7]">{all.long.length}</div>
          </div>
          <div className="rounded-lg bg-[#f0556a]/10 px-3 py-2.5">
            <div className="text-[11px] text-[#f0556a]">▼ שורט</div>
            <div className="text-[22px] font-bold tabular-nums text-[#f0556a]">{all.short.length}</div>
          </div>
        </div>
        <p className="mt-2.5 text-[13px] leading-relaxed text-[#c8cedb]">{verdict}</p>
      </div>
      <Section title="כל השיטות — לחץ לפירוט">
        <ul className="space-y-1">
          {all.results.map((r) => {
            const s = STRATEGIES.find((x) => x.id === r.strategyId)
            if (!s) return null
            const tone =
              r.status === 'setup' ? (r.bias === 'long' ? 'text-[#2dd4a7]' : 'text-[#f0556a]') : r.status === 'disabled' ? 'text-[#4b5568]' : 'text-[#8a93a6]'
            const text =
              r.status === 'setup' ? `${r.bias === 'long' ? '▲ לונג' : '▼ שורט'} · ${r.setup?.grade}` : r.status === 'disabled' ? 'לא זמין' : r.status === 'no-data' ? 'חסר מידע' : 'אין סטאפ'
            return (
              <li key={s.id}>
                <button onClick={() => onStrategy(s.id)} className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-right text-[13px] hover:bg-[#151b26]">
                  <span className="text-[#e6e9ef]">{s.name}</span>
                  <span className={`font-medium ${tone}`}>{text}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </Section>
    </>
  )
}

export default function Panel({ ctx, strategyId, onStrategy, analysis, all, instrument, settings, onSettings, showPrices }: Props) {
  const strategy = STRATEGIES.find((s) => s.id === strategyId)
  return (
    <aside className="flex w-full flex-col bg-[#0f131b] lg:h-full lg:overflow-y-auto">
      <div className="px-4 pb-3 pt-4">
        <h2 className="mb-2.5 text-[11px] font-semibold tracking-wide text-[#8a93a6]">אסטרטגיה</h2>
        <button
          onClick={() => onStrategy('all')}
          className={`mb-3 w-full rounded-lg border px-3 py-2 text-[13px] font-semibold transition-colors ${strategyId === 'all' ? 'border-[#f5b74a] bg-[#f5b74a]/15 text-[#f5b74a]' : 'border-[#232b3a] text-[#c8cedb] hover:border-[#3a4558]'}`}
        >
          הכול ביחד — מי מסכים עם מי
        </button>
        {GROUPS.map((group) => (
          <div key={group} className="mb-2.5">
            <div className="mb-1.5 text-[11px] text-[#6b7487]">{group}</div>
            <div className="flex flex-wrap gap-1.5">
              {STRATEGIES.filter((s) => s.group === group).map((s) => {
                const off = ctx ? disabledReason(s, ctx) : null
                const active = s.id === strategyId
                return (
                  <button
                    key={s.id}
                    title={off ?? undefined}
                    onClick={() => onStrategy(s.id)}
                    className={`rounded-md border px-2.5 py-1.5 text-[12.5px] transition-colors ${
                      active
                        ? 'border-[#5aa9ff] bg-[#5aa9ff]/15 font-semibold text-[#8cc4ff]'
                        : off
                          ? 'border-[#1c2330] text-[#4b5568] line-through decoration-[#4b5568]/60'
                          : 'border-[#232b3a] text-[#c8cedb] hover:border-[#3a4558] hover:text-white'
                    }`}
                  >
                    {s.name}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="border-t border-[#1c2330] pt-4">
        {!ctx ? (
          <p className="px-4 pb-4 text-[13px] text-[#8a93a6]">טוען נתונים…</p>
        ) : strategyId === 'all' && all ? (
          <AllView all={all} onStrategy={onStrategy} />
        ) : strategy && analysis ? (
          <>
            <h2 className="px-4 pb-2 text-[17px] font-bold text-[#e6e9ef]">{strategy.name}</h2>
            <Detail strategy={strategy} a={analysis} instrument={instrument} settings={settings} onSettings={onSettings} showPrices={showPrices} />
          </>
        ) : null}
      </div>

      <p className="mt-auto border-t border-[#1c2330] px-4 py-3 text-[11px] leading-relaxed text-[#6b7487]">
        כלי ניתוח לפי חוקים קבועים, לא ייעוץ השקעות. המערכת מראה אם תנאי השיטה מתקיימים — ההחלטה והאחריות שלך. רוב הסוחרים היומיים מפסידים כסף.
      </p>
    </aside>
  )
}
