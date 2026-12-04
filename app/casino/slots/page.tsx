'use client'

import { useState, useRef } from 'react'
import { useCasino } from '../casino-context'

const SYMBOLS = ['🍒', '🍋', '🍊', '🍇', '⭐', '💎', '7️⃣', '🔔']
const WEIGHTS =  [25,   20,   18,   15,   10,   7,    4,    1  ]

function weightedRandom(): string {
  const total = WEIGHTS.reduce((a, b) => a + b, 0)
  let r = Math.random() * total
  for (let i = 0; i < SYMBOLS.length; i++) {
    r -= WEIGHTS[i]
    if (r <= 0) return SYMBOLS[i]
  }
  return SYMBOLS[0]
}

const PAYOUTS: Record<string, number> = {
  '🍒🍒🍒': 3, '🍋🍋🍋': 5, '🍊🍊🍊': 8, '🍇🍇🍇': 12,
  '⭐⭐⭐': 20, '💎💎💎': 50, '7️⃣7️⃣7️⃣': 100, '🔔🔔🔔': 200,
}

export default function SlotsGame() {
  const { balance, placeBet, addBalance } = useCasino()
  const [betAmount, setBetAmount] = useState(10)
  const [reels, setReels] = useState(['🎰', '🎰', '🎰'])
  const [spinning, setSpinning] = useState(false)
  const [msg, setMsg] = useState('')
  const [history, setHistory] = useState<{ reels: string[]; won: number }[]>([])
  const [spinCount, setSpinCount] = useState(0)

  const spin = () => {
    if (!placeBet(betAmount)) { setMsg('Insufficient balance!'); return }
    setSpinning(true)
    setMsg('')
    setSpinCount(s => s + 1)

    const results = [weightedRandom(), weightedRandom(), weightedRandom()]
    const steps = 15
    let step = 0

    const interval = setInterval(() => {
      setReels([weightedRandom(), weightedRandom(), weightedRandom()])
      step++
      if (step >= steps) {
        clearInterval(interval)
        setReels(results)
        setSpinning(false)
        const key = results.join('')
        const mult = PAYOUTS[key]
        if (mult) {
          const payout = parseFloat((betAmount * mult).toFixed(2))
          addBalance(payout)
          setMsg(`🎉 ${key} — ${mult}x WIN! You got 🪙${payout}!`)
        } else if (results[0] === results[1] || results[1] === results[2] || results[0] === results[2]) {
          const payout = parseFloat((betAmount * 1.5).toFixed(2))
          addBalance(payout)
          setMsg(`✨ Two of a kind! Won 🪙${payout}`)
        } else {
          setMsg('No match. Try again!')
        }
        setHistory(h => [{ reels: results, won: mult ? betAmount * mult : 0 }, ...h.slice(0, 9)])
      }
    }, 80)
  }

  return (
    <div style={{ padding: 28, maxWidth: 700, margin: '0 auto' }}>
      <h1 style={{ margin: '0 0 24px', fontSize: 26, fontWeight: 800 }}>🎳 Slots</h1>

      {/* Machine */}
      <div style={{ background: 'linear-gradient(180deg, #1A1D27 0%, #111520 100%)', border: '2px solid #2A2F45', borderRadius: 24, padding: 32, marginBottom: 24, textAlign: 'center', position: 'relative' }}>
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4, background: 'linear-gradient(90deg, #F7C948, #FB923C, #F7C948)', borderRadius: '24px 24px 0 0' }} />

        <div style={{ display: 'flex', justifyContent: 'center', gap: 16, marginBottom: 24 }}>
          {reels.map((sym, i) => (
            <div key={i} style={{
              width: 110, height: 120, background: '#0B0E13', border: '2px solid #2A2F45',
              borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 52,
              animation: spinning ? `spin-${i} 0.1s infinite` : 'none',
              boxShadow: '0 0 20px #00000040, inset 0 0 20px #00000030',
              transition: spinning ? 'none' : 'all 0.3s',
            }}>
              {sym}
            </div>
          ))}
        </div>

        {/* Paytable */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 20 }}>
          {Object.entries(PAYOUTS).slice(0, 8).map(([combo, mult]) => (
            <div key={combo} style={{ background: '#1A1D27', borderRadius: 8, padding: '8px 4px', fontSize: 11 }}>
              <div style={{ fontSize: 16, marginBottom: 2 }}>{combo.slice(0, 2)}</div>
              <div style={{ color: '#F7C948', fontWeight: 700 }}>{mult}x</div>
            </div>
          ))}
        </div>

        {msg && (
          <div style={{ fontSize: 16, fontWeight: 700, color: msg.includes('WIN') ? '#F7C948' : msg.includes('Won') ? '#00E676' : '#8892A4' }}>{msg}</div>
        )}
      </div>

      {/* Controls */}
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', marginBottom: 24 }}>
        <div style={{ flex: 1 }}>
          <label style={{ fontSize: 12, color: '#8892A4', display: 'block', marginBottom: 6 }}>Bet Per Spin</label>
          <div style={{ display: 'flex', gap: 8 }}>
            {[5, 10, 25, 50, 100].map(v => (
              <button key={v} onClick={() => setBetAmount(v)}
                style={{ flex: 1, padding: '10px 0', borderRadius: 8, border: `2px solid ${betAmount === v ? '#F7C948' : '#2A2F45'}`, background: betAmount === v ? '#F7C94820' : '#1A1D27', color: betAmount === v ? '#F7C948' : '#8892A4', cursor: 'pointer', fontWeight: 700, fontSize: 13 }}>
                {v}
              </button>
            ))}
          </div>
        </div>
        <button onClick={spin} disabled={spinning}
          style={{ padding: '14px 48px', borderRadius: 14, border: 'none', cursor: spinning ? 'default' : 'pointer', background: 'linear-gradient(135deg, #F7C948, #FB923C)', color: '#000', fontWeight: 900, fontSize: 20, opacity: spinning ? 0.7 : 1, boxShadow: '0 4px 20px #F7C94840' }}>
          {spinning ? '⏳' : '🎰 SPIN'}
        </button>
      </div>

      {/* History */}
      {history.length > 0 && (
        <div style={{ background: '#111520', border: '1px solid #1E2535', borderRadius: 12, padding: 16 }}>
          <p style={{ fontSize: 11, color: '#4A5568', textTransform: 'uppercase', letterSpacing: 1, margin: '0 0 12px' }}>Spin History</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {history.map((h, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14 }}>
                <span style={{ fontSize: 18, letterSpacing: 2 }}>{h.reels.join(' ')}</span>
                <span style={{ fontWeight: 700, color: h.won > 0 ? '#00E676' : '#FF4164' }}>
                  {h.won > 0 ? `+🪙${h.won}` : 'No win'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
