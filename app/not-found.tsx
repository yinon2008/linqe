import Link from 'next/link'

export default function NotFound() {
  return (
    <div dir="rtl" lang="he" className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0a0c10] px-6 text-center">
      <p className="text-[72px] font-semibold leading-none tracking-tight text-[#e6e8ec]">404</p>
      <p className="text-[16px] text-[#9ba1ad]">הדף הזה לא קיים.</p>
      <Link href="/" className="rounded-[3px] bg-[#3d7fff] px-6 py-2.5 text-[14px] font-bold text-white">
        חזרה למנתח הגרפים
      </Link>
    </div>
  )
}
