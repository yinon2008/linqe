import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import './globals.css'

const TITLE = 'KAIROS — מנתח גרפים למסחר יומי'
const DESCRIPTION = 'מערכת ניתוח גרפים לפי חוקים קבועים, בלי AI: מה קורה עכשיו בגרף, מה התוכנית ומה הסיכון — בשפה פשוטה.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  applicationName: 'KAIROS',
  openGraph: { title: TITLE, description: DESCRIPTION, siteName: 'KAIROS', type: 'website', locale: 'he_IL' },
  twitter: { card: 'summary', title: TITLE, description: DESCRIPTION },
}

export const viewport: Viewport = { themeColor: '#0b0b0d' }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="he">
      <body className="min-h-screen bg-[#0b0b0d] text-white">{children}</body>
    </html>
  )
}
