'use client'

import { useEffect, useState } from 'react'

type Item = { title: string; publisher: string; link: string; t: number }

function ago(t: number): string {
  const m = Math.max(0, Math.round((Date.now() / 1000 - t) / 60))
  if (m < 60) return `לפני ${m} דק׳`
  const h = Math.round(m / 60)
  if (h < 24) return `לפני ${h} שע׳`
  return `לפני ${Math.round(h / 24)} ימים`
}

/** Latest headlines the data source lists for the ticker. Shown as they are: the system does not read or score news. */
export function NewsCard({ symbol }: { symbol: string }) {
  const [items, setItems] = useState<Item[] | null>(null)

  useEffect(() => {
    let alive = true
    setItems(null)
    fetch(`/api/trader/news?symbol=${encodeURIComponent(symbol)}`)
      .then((r) => r.json())
      .then((j: { items?: Item[] }) => alive && setItems(Array.isArray(j.items) ? j.items : []))
      .catch(() => alive && setItems([]))
    return () => {
      alive = false
    }
  }, [symbol])

  if (!items || items.length === 0) return null
  const fresh = items.some((i) => Date.now() / 1000 - i.t < 6 * 3600)
  return (
    <section className="card rise mt-6 p-4" aria-label="חדשות">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[14px] font-semibold">
          חדשות על <span dir="ltr">{symbol}</span>
        </h2>
        {fresh && <span className="text-[11px] font-medium text-[var(--amber)]">יש חדשות מהשעות האחרונות</span>}
      </div>
      <ul className="mt-2">
        {items.map((n) => (
          <li key={n.link} className="border-t border-[var(--line)] py-2 first:border-t-0">
            <a href={n.link} target="_blank" rel="noopener noreferrer nofollow" className="block text-left text-[12.5px] leading-snug text-[var(--text)] underline-offset-2 hover:underline" dir="ltr">
              {n.title}
            </a>
            <div className="mt-0.5 flex justify-between text-[11px] text-[var(--mute)]">
              <span>{ago(n.t)}</span>
              <span dir="ltr">{n.publisher}</span>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-1 border-t border-[var(--line)] pt-2 text-[11px] leading-snug text-[var(--mute)]">כותרות באנגלית מ-Yahoo Finance, כפי שהן. המערכת לא מנתחת חדשות; חדשות טריות יכולות להזיז את המחיר בחדות ולשבור כל סטאפ.</p>
    </section>
  )
}
