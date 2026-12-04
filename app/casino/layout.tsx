import { ReactNode } from 'react'
import CasinoShell from './casino-shell'

export default function CasinoLayout({ children }: { children: ReactNode }) {
  return <CasinoShell>{children}</CasinoShell>
}
