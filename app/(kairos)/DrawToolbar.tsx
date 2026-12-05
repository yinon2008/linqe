'use client'

import type { ReactNode } from 'react'
import type { Tool } from '@/lib/trader/drawings'

const TOOLS: { id: Tool; name: string; icon: ReactNode }[] = [
  { id: 'cursor', name: 'סמן (הזזה וזום)', icon: <path d="M12 3v7M12 14v7M3 12h7M14 12h7" /> },
  {
    id: 'trend',
    name: 'קו מגמה',
    icon: (
      <>
        <path d="M6 18 18 6" />
        <circle cx="5" cy="19" r="1.6" />
        <circle cx="19" cy="5" r="1.6" />
      </>
    ),
  },
  {
    id: 'ray',
    name: 'קרן (קו שממשיך הלאה)',
    icon: (
      <>
        <path d="M6 17 21 8" />
        <circle cx="5" cy="17.6" r="1.6" />
        <circle cx="12" cy="13.4" r="1.6" />
      </>
    ),
  },
  {
    id: 'hline',
    name: 'קו אופקי (רמת מחיר)',
    icon: (
      <>
        <path d="M3 12h18" />
        <circle cx="12" cy="12" r="1.6" />
      </>
    ),
  },
  {
    id: 'vline',
    name: 'קו אנכי (נקודת זמן)',
    icon: (
      <>
        <path d="M12 3v18" />
        <circle cx="12" cy="12" r="1.6" />
      </>
    ),
  },
  { id: 'rect', name: 'מלבן (אזור)', icon: <rect x="4.5" y="7" width="15" height="10" rx="1" /> },
  { id: 'fib', name: 'פיבונאצ׳י (רמות תיקון)', icon: <path d="M4 5h16M4 9.5h16M4 14h16M4 19h16M6 19 18 5" /> },
  { id: 'measure', name: 'סרגל מדידה (שינוי במחיר ובאחוזים)', icon: <path d="M4 16 16 4l4 4L8 20l-4-4ZM8.500 11.500l1.500 1.500M11.500 8.500l1.500 1.500M14.500 5.500 16 7" /> },
]

/** Vertical strip of drawing tools docked to the left edge of the chart. */
export function DrawToolbar({
  tool,
  onTool,
  magnet,
  onMagnet,
  count,
  onClear,
}: {
  tool: Tool
  onTool: (t: Tool) => void
  magnet: boolean
  onMagnet: (on: boolean) => void
  /** Number of drawings on this symbol. */
  count: number
  onClear: () => void
}) {
  const cls = (on: boolean) => `tool ${on ? 'tool-on' : ''}`
  return (
    <div className="toolstrip" role="toolbar" aria-label="כלי ציור" aria-orientation="vertical">
      {TOOLS.map((t) => (
        <button key={t.id} onClick={() => onTool(t.id)} aria-pressed={tool === t.id} title={t.name} aria-label={t.name} className={cls(tool === t.id)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            {t.icon}
          </svg>
        </button>
      ))}
      <span className="toolsep" />
      <button onClick={() => onMagnet(!magnet)} aria-pressed={magnet} title="מגנט: נקודות נצמדות לפתיחה, שיא, שפל וסגירה של הנר" aria-label="מגנט" className={cls(magnet)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4H6ZM6 8h4M14 8h4" />
        </svg>
      </button>
      <button onClick={onClear} disabled={count === 0} title={count ? `מחק את כל הציורים (${count})` : 'אין ציורים למחוק'} aria-label="מחק את כל הציורים" className="tool disabled:opacity-30">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 7h14M10 7V4.500h4V7M7 7l1 12.500h8L17 7M10 11v5M14 11v5" />
        </svg>
      </button>
    </div>
  )
}
