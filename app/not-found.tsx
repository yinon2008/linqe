import Link from 'next/link'

export default function NotFound() {
  return (
    <div dir="rtl" lang="he" className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0b0b0d] px-6 text-center">
      <p className="text-[72px] font-semibold leading-none tracking-tight text-[#f4f4f5]">404</p>
      <p className="text-[16px] text-[#a1a1aa]">הדף הזה לא קיים.</p>
      <Link href="/" className="rounded-full bg-[#d9f24f] px-6 py-2.5 text-[14px] font-bold text-[#0b0b0d]">
        חזרה למנתח הגרפים
      </Link>
    </div>
  )
}
