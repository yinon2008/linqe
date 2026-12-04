import Link from 'next/link'

export default function NotFound() {
  return (
    <div dir="rtl" lang="he" className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-[64px] font-black leading-none text-[#22e3ff]">404</p>
      <p className="text-[16px] text-[#9aa6c2]">הדף הזה לא קיים.</p>
      <Link href="/" className="rounded-xl bg-[#22e3ff] px-5 py-2.5 text-[14px] font-bold text-[#04060c]">
        חזרה למנתח הגרפים
      </Link>
    </div>
  )
}
