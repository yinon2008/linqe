'use client'

import { createContext, useContext, useState, useEffect, ReactNode } from 'react'

export interface CasinoContextType {
  balance: number
  addBalance: (amount: number) => void
  placeBet: (amount: number) => boolean
}

export const CasinoContext = createContext<CasinoContextType>({
  balance: 1000,
  addBalance: () => {},
  placeBet: () => false,
})

export const useCasino = () => useContext(CasinoContext)

export function CasinoProvider({ children }: { children: ReactNode }) {
  const [balance, setBalance] = useState(1000)

  useEffect(() => {
    const saved = localStorage.getItem('casino_balance')
    if (saved) setBalance(parseFloat(saved))
  }, [])

  const saveBalance = (val: number) => {
    setBalance(val)
    localStorage.setItem('casino_balance', String(val))
  }

  const addBalance = (amount: number) => saveBalance(balance + amount)
  const placeBet = (amount: number) => {
    if (amount > balance) return false
    saveBalance(balance - amount)
    return true
  }

  return (
    <CasinoContext.Provider value={{ balance, addBalance, placeBet }}>
      {children}
    </CasinoContext.Provider>
  )
}
