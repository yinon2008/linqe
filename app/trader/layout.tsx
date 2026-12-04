import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { Heebo } from 'next/font/google'

const heebo = Heebo({ subsets: ['hebrew', 'latin'], display: 'swap' })

export const metadata: Metadata = {
  title: 'מנתח גרפים — מסחר יומי',
  description: 'ניתוח גרפים לפי אסטרטגיות מסחר, בלי AI: תנאים, סטאפ וסיכונים.',
}

// Full-screen shell that sits above the site navbar and footer.
export default function TraderLayout({ children }: { children: ReactNode }) {
  return (
    <div dir="rtl" lang="he" className={`${heebo.className} fixed inset-0 z-[100] bg-[#0b0e14] text-[#e6e9ef] antialiased`}>
      {children}
    </div>
  )
}
