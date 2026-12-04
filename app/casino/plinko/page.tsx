'use client'

import { useState, useRef, useEffect } from 'react'
import { useCasino } from '../casino-context'

const ROWS = 12
const MULTIPLIERS = [110, 41, 10, 5, 3, 1.5, 1, 0.5, 1, 1.5, 3, 5, 10, 41, 110]

function getBucketColor(mult: number): string {
  if (mult >= 100) return '#FF4164'
  if (mult >= 40) return '#FB923C'
  if (mult >= 10) return '#F7C948'
  if (mult >= 3) return '#A78BFA'
  if (mult >= 1.5) return '#38BDF8'
  return '#4A5568'
}

type Ball = {
  id: number
  x: number
  y: number
  vx: number
  vy: number
  done: boolean
  won: number
  betAmount: number
}

export default function PlinkoGame() {
  const { balance, placeBet, addBalance } = useCasino()
  const [betAmount, setBetAmount] = useState(10)
  const [balls, setBalls] = useState<Ball[]>([])
  const [msg, setMsg] = useState('')
  const [history, setHistory] = useState<{ mult: number; won: number }[]>([])
  const animRef = useRef<number>(0)
  const nextId = useRef(0)

  const W = 500, H = 480
  const pegSpacing = W / (ROWS + 2)
  const rowSpacing = H / (ROWS + 3)

  const pegs: { x: number; y: number }[] = []
  for (let row = 0; row < ROWS; row++) {
    const cols = row + 2
    for (let col = 0; col < cols; col++) {
      const x = W / 2 - ((cols - 1) / 2) * pegSpacing + col * pegSpacing
      const y = (row + 2) * rowSpacing
      pegs.push({ x, y })
    }
  }

  const dropBall = () => {
    if (!placeBet(betAmount)) { setMsg('Insufficient balance!'); return }
    const id = nextId.current++
    setBalls(b => [...b, {
      id, x: W / 2 + (Math.random() - 0.5) * 10,
      y: rowSpacing * 0.5, vx: (Math.random() - 0.5) * 1.5, vy: 2,
      done: false, won: 0, betAmount,
    }])
  }

  useEffect(() => {
    const animate = () => {
      setBalls(prev => {
        if (prev.length === 0) return prev
        return prev.map(ball => {
          if (ball.done) return ball
          let { x, y, vx, vy } = ball

          vy += 0.25
          x += vx
          y += vy

          for (const peg of pegs) {
            const dx = x - peg.x, dy = y - peg.y
            const dist = Math.sqrt(dx * dx + dy * dy)
            if (dist < 10) {
              const nx = dx / dist, ny = dy / dist
              const dot = vx * nx + vy * ny
              vx -= 2 * dot * nx * (0.6 + Math.random() * 0.2)
              vy -= 2 * dot * ny * (0.6 + Math.random() * 0.2)
              vx += (Math.random() - 0.5) * 1.5
              x = peg.x + nx * 11
              y = peg.y + ny * 11
            }
          }

          if (x < 12) { x = 12; vx = Math.abs(vx) }
          if (x > W - 12) { x = W - 12; vx = -Math.abs(vx) }

          if (y > H - 30) {
            const bucketW = W / MULTIPLIERS.length
            const bucketIdx = Math.min(MULTIPLIERS.length - 1, Math.max(0, Math.floor(x / bucketW)))
            const mult = MULTIPLIERS[bucketIdx]
            const won = parseFloat((ball.betAmount * mult).toFixed(2))
            addBalance(won)
            setMsg(`🔮 ${mult}x — Won 🪙${won}!`)
            setHistory(h => [{ mult, won }, ...h.slice(0, 9)])
            return { ...ball, x, y: H - 25, vx, vy, done: true, won }
          }

          return { ...ball, x, y, vx, vy }
        }).filter(b => !b.done || b.y < H)
      })
      animRef.current = requestAnimationFrame(animate)
    }
    animRef.current = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(animRef.current)
  }, [])

  return (
    <div style={{ padding: 28, maxWidth: 700, margin: '0 auto' }}>
      <h1 style={{ margin: '0 0 24px', fontSize: 26, fontWeight: 800 }}>🔮 Plinko</h1>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 260px', gap: 20 }}>
        {/* Board */}
        <div style={{ background: '#111520', border: '1px solid #1E2535', borderRadius: 16, padding: 16, overflow: 'hidden' }}>
          <svg width={W} height={H} style={{ width: '100%' }} viewBox={`0 0 ${W} ${H}`}>
            {/* Pegs */}
            {pegs.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r={4} fill="#2A2F45" />
            ))}
            {/* Buckets */}
            {MULTIPLIERS.map((m, i) => {
              const bw = W / MULTIPLIERS.length
              return (
                <g key={i}>
                  <rect x={i * bw + 1} y={H - 28} width={bw - 2} height={26} fill={getBucketColor(m) + '30'} rx={3} />
                  <text x={i * bw + bw / 2} y={H - 10} textAnchor="middle" fill={getBucketColor(m)} fontSize={8} fontWeight="bold">
                    {m}x
                  </text>
                </g>
              )
            })}
            {/* Balls */}
            {balls.map(ball => (
              <circle key={ball.id} cx={ball.x} cy={ball.y} r={7} fill="#F7C948" opacity={0.9}
                style={{ filter: 'drop-shadow(0 0 6px #F7C94880)' }} />
            ))}
          </svg>
        </div>

        {/* Controls */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ fontSize: 12, color: '#8892A4', display: 'block', marginBottom: 6 }}>Bet Amount</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input type="number" value={betAmount} onChange={e => setBetAmount(Number(e.target.value))} min={1}
                style={{ flex: 1, background: '#1A1D27', border: '1px solid #2A2F45', borderRadius: 8, padding: '10px 14px', color: '#E2E8F0', fontSize: 16 }} />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => setBetAmount(b => Math.max(1, Math.floor(b / 2)))} style={{ flex: 1, background: '#252A3D', border: '1px solid #2A2F45', borderRadius: 8, padding: '10px 0', color: '#8892A4', cursor: 'pointer', fontWeight: 700 }}>½</button>
            <button onClick={() => setBetAmount(b => b * 2)} style={{ flex: 1, background: '#252A3D', border: '1px solid #2A2F45', borderRadius: 8, padding: '10px 0', color: '#8892A4', cursor: 'pointer', fontWeight: 700 }}>2×</button>
          </div>

          <button onClick={dropBall}
            style={{ padding: '16px 0', borderRadius: 12, border: 'none', cursor: 'pointer', background: 'linear-gradient(135deg, #38BDF8, #0EA5E9)', color: '#000', fontWeight: 800, fontSize: 16, boxShadow: '0 4px 20px #38BDF840' }}>
            🔮 Drop Ball
          </button>

          {msg && (
            <div style={{ background: '#38BDF815', border: '1px solid #38BDF830', borderRadius: 10, padding: 14, fontSize: 14, fontWeight: 600, color: '#38BDF8' }}>
              {msg}
            </div>
          )}

          {/* Multiplier legend */}
          <div style={{ background: '#111520', border: '1px solid #1E2535', borderRadius: 12, padding: 14 }}>
            <p style={{ fontSize: 11, color: '#4A5568', textTransform: 'uppercase', letterSpacing: 1, margin: '0 0 10px' }}>Top Multipliers</p>
            {[110, 41, 10, 5, 3].map(m => (
              <div key={m} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                <span style={{ color: '#8892A4' }}>Prize</span>
                <span style={{ color: getBucketColor(m), fontWeight: 700 }}>{m}x</span>
              </div>
            ))}
          </div>

          {history.length > 0 && (
            <div style={{ background: '#111520', border: '1px solid #1E2535', borderRadius: 12, padding: 14 }}>
              <p style={{ fontSize: 11, color: '#4A5568', textTransform: 'uppercase', letterSpacing: 1, margin: '0 0 10px' }}>Last Drops</p>
              {history.slice(0, 5).map((h, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                  <span style={{ color: getBucketColor(h.mult), fontWeight: 700 }}>{h.mult}x</span>
                  <span style={{ color: '#00E676' }}>+🪙{h.won}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
