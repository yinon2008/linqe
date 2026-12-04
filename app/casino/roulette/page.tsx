'use client'

import { useState } from 'react'
import { useCasino } from '../casino-context'

type BetType = 'red' | 'black' | 'green' | 'odd' | 'even' | 'low' | 'high'

const RED_NUMBERS = [1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]
const BLACK_NUMBERS = [2,4,6,8,10,11,13,15,17,20,22,24,26,28,29,31,33,35]

function getColor(n: number) {
  if (n === 0) return '#00C85A'
  if (RED_NUMBERS.includes(n)) return '#E53E3E'
  return '#2D3748'
}

function getMultiplier(bet: BetType): number {
  if (bet === 'green') return 35
  if (bet === 'red' || bet === 'black') return 2
  return 2
}

export default function RouletteGame() {
  const { balance, placeBet, addBalance } = useCasino()
  const [betAmount, setBetAmount] = useState(10)
  const [selectedBet, setSelectedBet] = useState<BetType>('red')
  const [spinning, setSpinning] = useState(false)
  const [result, setResult] = useState<number | null>(null)
  const [msg, setMsg] = useState('')
  const [history, setHistory] = useState<number[]>([])
  const [ballAngle, setBallAngle] = useState(0)
  const [wheelAngle, setWheelAngle] = useState(0)

  const checkWin = (num: number, bet: BetType): boolean => {
    if (bet === 'red') return RED_NUMBERS.includes(num)
    if (bet === 'black') return BLACK_NUMBERS.includes(num)
    if (bet === 'green') return num === 0
    if (bet === 'odd') return num !== 0 && num % 2 === 1
    if (bet === 'even') return num !== 0 && num % 2 === 0
    if (bet === 'low') return num >= 1 && num <= 18
    if (bet === 'high') return num >= 19 && num <= 36
    return false
  }

  const spin = () => {
    if (!placeBet(betAmount)) { setMsg('Insufficient balance!'); return }
    setSpinning(true)
    setMsg('')

    const totalRotation = 1440 + Math.random() * 720
    setWheelAngle(a => a + totalRotation)
    setBallAngle(a => a - totalRotation * 1.3)

    setTimeout(() => {
      const num = Math.floor(Math.random() * 37)
      setResult(num)
      setHistory(h => [num, ...h.slice(0, 14)])
      setSpinning(false)
      const won = checkWin(num, selectedBet)
      if (won) {
        const mult = getMultiplier(selectedBet)
        const payout = parseFloat((betAmount * mult).toFixed(2))
        addBalance(payout)
        setMsg(`🎉 ${num} — You won 🪙${payout}! (${mult}x)`)
      } else {
        setMsg(`${num === 0 ? '🟢' : RED_NUMBERS.includes(num) ? '🔴' : '⚫'} ${num} — You lost!`)
      }
    }, 3000)
  }

  const bets: { type: BetType; label: string; color: string; desc: string }[] = [
    { type: 'red', label: '🔴 Red', color: '#E53E3E', desc: '2x' },
    { type: 'black', label: '⚫ Black', color: '#4A5568', desc: '2x' },
    { type: 'green', label: '🟢 0 Green', color: '#00C85A', desc: '35x' },
    { type: 'odd', label: 'ODD', color: '#A78BFA', desc: '2x' },
    { type: 'even', label: 'EVEN', color: '#38BDF8', desc: '2x' },
    { type: 'low', label: '1-18', color: '#FB923C', desc: '2x' },
    { type: 'high', label: '19-36', color: '#F7C948', desc: '2x' },
  ]

  return (
    <div style={{ padding: 28, maxWidth: 900, margin: '0 auto' }}>
      <h1 style={{ margin: '0 0 24px', fontSize: 26, fontWeight: 800 }}>🎰 Roulette</h1>

      {/* Wheel visual */}
      <div style={{ background: '#111520', border: '1px solid #1E2535', borderRadius: 20, padding: 32, marginBottom: 24, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ position: 'relative', width: 200, height: 200, marginBottom: 24 }}>
          <div style={{
            width: 200, height: 200, borderRadius: '50%',
            background: 'conic-gradient(#E53E3E 0deg 10deg, #2D3748 10deg 20deg, #E53E3E 20deg 30deg, #2D3748 30deg 40deg, #00C85A 40deg 50deg, #E53E3E 50deg 60deg, #2D3748 60deg 70deg, #E53E3E 70deg 80deg, #2D3748 80deg 90deg, #E53E3E 90deg 100deg, #2D3748 100deg 110deg, #E53E3E 110deg 120deg, #2D3748 120deg 130deg, #E53E3E 130deg 140deg, #2D3748 140deg 150deg, #E53E3E 150deg 160deg, #2D3748 160deg 180deg, #E53E3E 180deg 200deg, #2D3748 200deg 220deg, #E53E3E 220deg 240deg, #2D3748 240deg 260deg, #E53E3E 260deg 280deg, #2D3748 280deg 300deg, #E53E3E 300deg 320deg, #2D3748 320deg 340deg, #E53E3E 340deg 360deg)',
            border: '4px solid #F7C948',
            boxShadow: '0 0 30px #F7C94830',
            transition: spinning ? 'transform 3s cubic-bezier(0.17, 0.67, 0.12, 1)' : 'none',
            transform: `rotate(${wheelAngle}deg)`,
          }} />
          <div style={{ position: 'absolute', inset: '30%', borderRadius: '50%', background: '#111520', border: '3px solid #F7C948', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontSize: 22, fontWeight: 900, color: result !== null ? getColor(result) : '#8892A4' }}>
              {spinning ? '?' : result !== null ? result : '?'}
            </span>
          </div>
        </div>

        {msg && (
          <div style={{ fontSize: 16, fontWeight: 700, color: msg.includes('won') ? '#00E676' : '#FF4164', textAlign: 'center' }}>{msg}</div>
        )}

        {/* History */}
        <div style={{ display: 'flex', gap: 6, marginTop: 16, flexWrap: 'wrap', justifyContent: 'center' }}>
          {history.slice(0, 10).map((n, i) => (
            <span key={i} style={{ width: 32, height: 32, borderRadius: '50%', background: getColor(n), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#fff' }}>{n}</span>
          ))}
        </div>
      </div>

      {/* Bet options */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 20 }}>
        {bets.map(b => (
          <button key={b.type} onClick={() => setSelectedBet(b.type)}
            style={{
              padding: '14px 8px', borderRadius: 10, border: `2px solid ${selectedBet === b.type ? b.color : '#1E2535'}`,
              background: selectedBet === b.type ? b.color + '20' : '#111520',
              cursor: 'pointer', color: selectedBet === b.type ? b.color : '#8892A4', fontWeight: 700, fontSize: 14,
              transition: 'all 0.15s',
            }}>
            <div>{b.label}</div>
            <div style={{ fontSize: 11, marginTop: 3, opacity: 0.7 }}>{b.desc} payout</div>
          </button>
        ))}
      </div>

      {/* Bet controls */}
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
        <div style={{ flex: 1 }}>
          <label style={{ fontSize: 12, color: '#8892A4', display: 'block', marginBottom: 6 }}>Bet Amount</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input type="number" value={betAmount} onChange={e => setBetAmount(Number(e.target.value))} min={1}
              style={{ flex: 1, background: '#1A1D27', border: '1px solid #2A2F45', borderRadius: 8, padding: '10px 14px', color: '#E2E8F0', fontSize: 16 }} />
            <button onClick={() => setBetAmount(b => b * 2)} style={{ background: '#252A3D', border: '1px solid #2A2F45', borderRadius: 8, padding: '0 12px', color: '#8892A4', cursor: 'pointer' }}>2×</button>
            <button onClick={() => setBetAmount(b => Math.max(1, Math.floor(b / 2)))} style={{ background: '#252A3D', border: '1px solid #2A2F45', borderRadius: 8, padding: '0 12px', color: '#8892A4', cursor: 'pointer' }}>½</button>
          </div>
        </div>
        <button onClick={spin} disabled={spinning}
          style={{ padding: '12px 36px', borderRadius: 12, border: 'none', cursor: spinning ? 'default' : 'pointer', background: 'linear-gradient(135deg, #00E676, #00BFA5)', color: '#000', fontWeight: 800, fontSize: 18, opacity: spinning ? 0.6 : 1 }}>
          {spinning ? '🌀 Spinning...' : '🎰 Spin'}
        </button>
      </div>
    </div>
  )
}
