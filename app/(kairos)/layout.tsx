import type { ReactNode } from 'react'
import { Heebo, JetBrains_Mono } from 'next/font/google'
import './trader.css'

const heebo = Heebo({ subsets: ['hebrew', 'latin'], display: 'swap', variable: '--font-heebo' })
const mono = JetBrains_Mono({ subsets: ['latin'], display: 'swap', variable: '--font-mono' })

// Full-screen shell with its own fonts, colours and chrome.
export default function KairosLayout({ children }: { children: ReactNode }) {
  return (
    <div dir="rtl" lang="he" className={`${heebo.variable} ${mono.variable} kx fixed inset-0 z-[100] antialiased`}>
      <div className="kx-bg" aria-hidden />
      <div className="relative h-full">{children}</div>
    </div>
  )
}
