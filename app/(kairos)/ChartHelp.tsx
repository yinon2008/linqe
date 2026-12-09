'use client'

import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

const line = (color: string, dashed?: boolean) => (
  <svg viewBox="0 0 28 12" className="h-3 w-7">
    <path d="M1 6h26" stroke={color} strokeWidth="2" strokeDasharray={dashed ? '5 3' : undefined} />
  </svg>
)
const box = (color: string) => <span className="block h-3 w-7 rounded-[2px]" style={{ background: color }} />

const SIGNS: { icon: ReactNode; name: string; note: string }[] = [
  {
    icon: (
      <svg viewBox="0 0 28 14" className="h-3.5 w-7">
        <path d="M8 1v12M20 1v12" stroke="#8a909c" strokeWidth="1" />
        <rect x="5" y="4" width="6" height="7" fill="#1fb893" />
        <rect x="17" y="3" width="6" height="7" fill="#f0525a" />
      </svg>
    ),
    name: 'נר ירוק / נר אדום',
    note: 'ירוק: המחיר עלה בפרק הזמן של הנר. אדום: ירד. הקו הדק מראה את השיא והשפל.',
  },
  { icon: line('#e6e8ec', true), name: 'כניסה', note: 'המחיר שבו השיטה נכנסת לעסקה.' },
  { icon: line('#f0525a', true), name: 'סטופ', note: 'אם המחיר מגיע לכאן התוכנית נכשלה ויוצאים בהפסד.' },
  { icon: line('#1fb893', true), name: 'יעד', note: 'כאן השיטה לוקחת רווח.' },
  { icon: box('rgba(31,184,147,0.3)'), name: 'אזור ירוק', note: 'הרווח האפשרי, מהכניסה עד היעד האחרון.' },
  { icon: box('rgba(240,82,90,0.3)'), name: 'אזור אדום', note: 'הסיכון, מהכניסה עד הסטופ.' },
  { icon: line('#8a909c', true), name: 'רמות מפתח', note: 'שיא, שפל וסגירה של אתמול, פתיחת היום וטרום-מסחר. מחירים שהרבה סוחרים מסתכלים עליהם.' },
  { icon: line('#f472b6'), name: 'VWAP', note: 'המחיר הממוצע של היום לפי נפח. מעליו הקונים חזקים, מתחתיו המוכרים.' },
  { icon: box('rgba(110,135,190,0.3)'), name: 'רקע כחלחל', note: 'מסחר מחוץ לשעות הרגילות (טרום-מסחר ואחרי המסחר). הנפח שם נמוך.' },
  { icon: line('rgba(255,255,255,0.4)', true), name: 'קו אנכי מקווקו', note: 'תחילת יום מסחר חדש.' },
]

const MOVES: [string, string][] = [
  ['גלגלת העכבר', 'זום פנימה והחוצה'],
  ['גרירה על הגרף', 'הזזה אחורה וקדימה בזמן'],
  ['גרירה על ציר המחיר', 'מתיחה וכיווץ של המחירים'],
  ['לחיצה כפולה', 'חזרה לתצוגה הרגילה'],
  ['שתי אצבעות (טלפון)', 'זום'],
  ['לחיצה על ציור ואז Delete', 'מחיקת הציור'],
]

/** "?" button on the chart toolbar: what every line and colour on the chart means, and how to move around. */
export function ChartHelp() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} title="מקרא: מה רואים על הגרף" aria-label="מקרא: מה רואים על הגרף" className="btn flex h-[30px] items-center justify-center gap-1.5 px-2.5 text-[12.5px]">
        <svg viewBox="0 0 24 24" className="h-[15px] w-[15px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M9.6 9.3a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.2 1-1.2 1.9M12 17h.01" />
        </svg>
        מקרא
      </button>
      {open && (
        <div className="pop scroll absolute left-0 top-full z-50 mt-2 max-h-[min(70vh,560px)] w-[min(340px,calc(100vw-2rem))] overflow-y-auto rounded-md border border-[var(--line-strong)] bg-[#191d25] p-3.5 text-right shadow-2xl shadow-black/70" dir="rtl" role="dialog" aria-label="מקרא הגרף">
          <div className="eyebrow mb-2">מה רואים על הגרף</div>
          <ul className="space-y-2.5">
            {SIGNS.map((s) => (
              <li key={s.name} className="flex items-start gap-3">
                <span className="mt-[3px] flex w-7 shrink-0 justify-center">{s.icon}</span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium text-[var(--text)]">{s.name}</span>
                  <span className="block text-[11.5px] leading-snug text-[var(--dim)]">{s.note}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="eyebrow mb-2 mt-4 border-t border-[var(--line)] pt-3">איך זזים בגרף</div>
          <ul className="space-y-1.5 text-[12px]">
            {MOVES.map(([a, b]) => (
              <li key={a} className="flex items-baseline justify-between gap-3">
                <span className="text-[var(--text)]">{a}</span>
                <span className="text-left text-[var(--dim)]">{b}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 border-t border-[var(--line)] pt-2.5 text-[11px] leading-snug text-[var(--mute)]">שורת המספרים בראש הגרף מראה את הנר שמתחת לעכבר: O פתיחה, H שיא, L שפל, C סגירה. השעות על הציר הן לפי שעון ניו יורק.</p>
        </div>
      )}
    </div>
  )
}
