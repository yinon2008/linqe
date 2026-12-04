'use client'

import { useState } from 'react'
import { useCasino } from '../casino-context'

export default function DiceGame() {
  const { balance, placeBet, addBalance } = useCasino()
  const [betAmount, setBetAmount] = useState(10)
  const [target, setTarget] = useState(50)
  const [mode, setMode] = useState<'over' | 'under'>('over')
  const [result, setResult] = useState<number | null>(null)
  const [won, setWon] = useState<boolean | null>(null)
  const [msg, setMsg] = useState('')
  const [rolling, setRolling] = useState(false)
  const [history, setHistory] = useState<{ roll: number; won: boolean }[]>([])

  const winChance = mode === 'over' ? (100 - target) / 100 : target / 100
  const multiplier = winChance > 0 ? parseFloat((0.99 / winChance).toFixed(4)) : 0
  const profit = parseFloat((betAmount * multiplier - betAmount).toFixed(2))

  const roll = () => {
    if (!placeBet(betAmount)) { setMsg('Insufficient balance!'); return }
    setRolling(true)
    setMsg('')
    setTimeout(() => {
      const r = parseFloat((Math.random() * 100).toFixed(2))
      const w = mode === 'over' ? r > target : r < target
      setResult(r)
      setWon(w)
      setRolling(false)
      setHistory(h => [{ roll: r, won: w }, ...h.slice(0, 14)])
      if (w) {
        const payout = parseFloat((betAmount * multiplier).toFixed(2))
        addBalance(payout)
        setMsg(`🎉 Rolled ${r} — You won 🪙${payout}!`)
      } else {
        setMsg(`💀 Rolled ${r} — Better luck next time.`)
      }
    }, 600)
  }

  return (
    <div style={{ padding: 28, maxWidth: 800, margin: '0 auto' }}>
      <h1 style={{ margin: '0 0 24px', fontSize: 26, fontWeight: 800 }}>🎲 Dice</h1>

      {/* Roll result display */}
      <div style={{ background: '#111520', border: '1px solid #1E2535', borderRadius: 20, padding: '40px 0', marginBottom: 24, textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: 'linear-gradient(90deg, #00E676, #00BFA5)' }} />
        <div style={{ fontSize: 72, fontWeight: 900, color: rolling ? '#8892A4' : won === null ? '#E2E8F0' : won ? '#00E676' : '#FF4164', transition: 'color 0.3s', textShadow: won ? '0 0 30px #00E67640' : won === false ? '0 0 30px #FF416440' : 'none' }}>
          {rolling ? '...' : result !== null ? result.toFixed(2) : '—'}
        </div>
        {!rolling && msg && (
          <div style={{ fontSize: 16, fontWeight: 600, color: won ? '#00E676' : '#FF4164', marginTop: 8 }}>{msg}</div>
        )}
      </div>

      {/* Slider */}
      <div style={{ background: '#111520', border: '1px solid #1E2535', borderRadius: 16, padding: 24, marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
          <span style={{ color: '#8892A4', fontSize: 13 }}>Roll {mode === 'over' ? 'OVER' : 'UNDER'}</span>
          <span style={{ color: '#E2E8F0', fontWeight: 700, fontSize: 16 }}>{target}</span>
        </div>
        <div style={{ position: 'relative', height: 8, background: '#1E2535', borderRadius: 4, marginBottom: 16 }}>
          <div style={{
            position: 'absolute', left: mode === 'under' ? 0 : `${target}%`,
            width: mode === 'under' ? `${target}%` : `${100 - target}%`,
            height: '100%', background: 'linear-gradient(90deg, #00E676, #00BFA5)', borderRadius: 4
          }} />
          <input type="range" min={2} max={98} value={target} onChange={e => setTarget(Number(e.target.value))}
            style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%' }} />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => setMode('over')} style={{ flex: 1, padding: '10px 0', borderRadius: 8, border: 'none', cursor: 'pointer', background: mode === 'over' ? '#00E67620' : '#1A1D27', color: mode === 'over' ? '#00E676' : '#8892A4', fontWeight: 700, fontSize: 14 }}>
            Roll Over {target}
          </button>
          <button onClick={() => setMode('under')} style={{ flex: 1, padding: '10px 0', borderRadius: 8, border: 'none', cursor: 'pointer', background: mode === 'under' ? '#00E67620' : '#1A1D27', color: mode === 'under' ? '#00E676' : '#8892A4', fontWeight: 700, fontSize: 14 }}>
            Roll Under {target}
          </button>
        </div>
      </div>

      {/* Stats + Bet */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 20 }}>
        {[
          { label: 'Win Chance', val: `${(winChance * 100).toFixed(1)}%` },
          { label: 'Multiplier', val: `${multiplier}x` },
          { label: 'Profit on Win', val: `🪙${profit}` },
        ].map(s => (
          <div key={s.label} style={{ background: '#111520', border: '1px solid #1E2535', borderRadius: 12, padding: '14px 16px' }}>
            <div style={{ fontSize: 12, color: '#8892A4', marginBottom: 4 }}>{s.label}</div>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#00E676' }}>{s.val}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
        <div style={{ flex: 1 }}>
          <label style={{ fontSize: 12, color: '#8892A4', display: 'block', marginBottom: 6 }}>Bet Amount</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input type="number" value={betAmount} onChange={e => setBetAmount(Number(e.target.value))} min={1}
              style={{ flex: 1, background: '#1A1D27', border: '1px solid #2A2F45', borderRadius: 8, padding: '10px 14px', color: '#E2E8F0', fontSize: 16 }} />
            <button onClick={() => setBetAmount(b => b * 2)} style={{ background: '#252A3D', border: '1px solid #2A2F45', borderRadius: 8, padding: '0 12px', color: '#8892A4', cursor: 'pointer', fontSize: 13 }}>2×</button>
            <button onClick={() => setBetAmount(b => Math.max(1, Math.floor(b / 2)))} style={{ background: '#252A3D', border: '1px solid #2A2F45', borderRadius: 8, padding: '0 12px', color: '#8892A4', cursor: 'pointer', fontSize: 13 }}>½</button>
          </div>
        </div>
        <button onClick={roll} disabled={rolling}
          style={{ padding: '12px 36px', borderRadius: 12, border: 'none', cursor: 'pointer', background: 'linear-gradient(135deg, #00E676, #00BFA5)', color: '#000', fontWeight: 800, fontSize: 18, opacity: rolling ? 0.6 : 1 }}>
          {rolling ? 'Rolling...' : '🎲 Roll'}
        </button>
      </div>

      {/* History */}
      {history.length > 0 && (
        <div style={{ marginTop: 24 }}>
          <p style={{ fontSize: 12, color: '#4A5568', textTransform: 'uppercase', letterSpacing: 1 }}>Last Rolls</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {history.map((h, i) => (
              <span key={i} style={{ fontSize: 13, padding: '4px 10px', borderRadius: 6, background: h.won ? '#00E67620' : '#FF416420', color: h.won ? '#00E676' : '#FF4164', fontWeight: 700 }}>
                {h.roll.toFixed(2)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
