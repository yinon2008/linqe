import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { Heebo, JetBrains_Mono } from 'next/font/google'
import './trader.css'

const heebo = Heebo({ subsets: ['hebrew', 'latin'], display: 'swap', variable: '--font-heebo' })
const mono = JetBrains_Mono({ subsets: ['latin'], display: 'swap', variable: '--font-mono' })

const TITLE = 'KAIROS — מנתח גרפים למסחר יומי'
const DESCRIPTION = 'מערכת ניתוח גרפים לפי חוקים קבועים, בלי AI: מה קורה עכשיו בגרף, מה התוכנית ומה הסיכון — בשפה פשוטה.'

// Standalone product: every piece of metadata is set here so nothing is inherited from the host site.
export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  applicationName: 'KAIROS',
  openGraph: { title: TITLE, description: DESCRIPTION, siteName: 'KAIROS', type: 'website', locale: 'he_IL' },
  twitter: { card: 'summary', title: TITLE, description: DESCRIPTION },
}

export const viewport: Viewport = { themeColor: '#04060c' }

// Full-screen shell with its own fonts, colours and chrome.
export default function TraderLayout({ children }: { children: ReactNode }) {
  return (
    <div dir="rtl" lang="he" className={`${heebo.variable} ${mono.variable} kx fixed inset-0 z-[100] antialiased`}>
      <div className="kx-bg" aria-hidden />
      <div className="relative h-full">{children}</div>
    </div>
  )
}
