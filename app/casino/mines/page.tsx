'use client'

import { useState } from 'react'
import { useCasino } from '../casino-context'

const GRID = 25

type Cell = 'hidden' | 'gem' | 'mine'

export default function MinesGame() {
  const { placeBet, addBalance } = useCasino()
  const [betAmount, setBetAmount] = useState(10)
  const [mineCount, setMineCount] = useState(5)
  const [phase, setPhase] = useState<'idle' | 'playing' | 'over'>('idle')
  const [grid, setGrid] = useState<Cell[]>(Array(GRID).fill('hidden'))
  const [mines, setMines] = useState<Set<number>>(new Set())
  const [revealed, setRevealed] = useState<number[]>([])
  const [msg, setMsg] = useState('')
  const [won, setWon] = useState(false)

  const safe = GRID - mineCount

  // Better multiplier: house edge 2%
  const calcMult = (gems: number): number => {
    let m = 1.0
    for (let i = 0; i < gems; i++) {
      m *= (GRID - mineCount - i) / (GRID - i)
    }
    return parseFloat((0.98 / m).toFixed(3))
  }

  const mult = calcMult(revealed.length)
  const nextMult = calcMult(revealed.length + 1)

  const start = () => {
    if (!placeBet(betAmount)) { setMsg('Insufficient balance!'); return }
    const pos = new Set<number>()
    while (pos.size < mineCount) pos.add(Math.floor(Math.random() * GRID))
    setMines(pos)
    setGrid(Array(GRID).fill('hidden'))
    setRevealed([])
    setPhase('playing')
    setMsg('')
    setWon(false)
  }

  const reveal = (i: number) => {
    if (phase !== 'playing' || grid[i] !== 'hidden') return
    if (mines.has(i)) {
      const g = [...grid] as Cell[]
      g[i] = 'mine'
      mines.forEach(m => { if (g[m] === 'hidden') g[m] = 'mine' })
      setGrid(g)
      setPhase('over')
      setMsg(`💥 Mine hit! Lost 🪙${betAmount}`)
      setWon(false)
    } else {
      const r = [...revealed, i]
      const g = [...grid] as Cell[]
      g[i] = 'gem'
      setGrid(g)
      setRevealed(r)
      if (r.length === safe) {
        // Auto cashout — found all gems
        const payout = parseFloat((betAmount * calcMult(r.length)).toFixed(2))
        addBalance(payout)
        const fg = g.map((c, idx) => mines.has(idx) ? 'mine' : c) as Cell[]
        setGrid(fg)
        setPhase('over')
        setMsg(`🎉 All gems found! Won 🪙${payout}!`)
        setWon(true)
      }
    }
  }

  const cashout = () => {
    if (phase !== 'playing' || revealed.length === 0) return
    const payout = parseFloat((betAmount * mult).toFixed(2))
    addBalance(payout)
    const fg = grid.map((c, i) => mines.has(i) && c === 'hidden' ? 'mine' : c) as Cell[]
    setGrid(fg)
    setPhase('over')
    setMsg(`✅ Cashed out at ${mult}x — Won 🪙${payout}!`)
    setWon(true)
  }

  const MINE_OPTIONS = [1, 3, 5, 10, 15, 20, 24]

  return (
    <div style={{ padding: 24, display: 'grid', gridTemplateColumns: '1fr 300px', gap: 20, maxWidth: 900 }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900 }}>💎 Mines</h1>
          <span style={{ fontSize: 11, background: '#A78BFA20', color: '#A78BFA', padding: '3px 8px', borderRadius: 4, fontWeight: 700 }}>{mineCount} MINES</span>
        </div>

        {/* Grid */}
        <div style={{ background: '#0D1117', border: '1px solid #1E2535', borderRadius: 16, padding: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
            {grid.map((cell, i) => {
              const isGem = cell === 'gem'
              const isMine = cell === 'mine'
              const isHidden = cell === 'hidden'
              return (
                <button key={i} onClick={() => reveal(i)} disabled={phase !== 'playing' || !isHidden}
                  style={{
                    aspectRatio: '1', borderRadius: 12, border: 'none',
                    background: isMine ? 'linear-gradient(135deg, #FF416420, #FF416440)' : isGem ? 'linear-gradient(135deg, #A78BFA20, #A78BFA40)' : phase === 'playing' ? '#131620' : '#0D1117',
                    borderWidth: 1, borderStyle: 'solid',
                    borderColor: isMine ? '#FF416460' : isGem ? '#A78BFA60' : '#1E2535',
                    cursor: phase === 'playing' && isHidden ? 'pointer' : 'default',
                    fontSize: isMine || isGem ? 26 : 0,
                    transition: 'all 0.15s',
                    transform: isGem ? 'scale(1.04)' : 'scale(1)',
                    boxShadow: isMine ? '0 0 12px #FF416430' : isGem ? '0 0 12px #A78BFA30' : 'none',
                  }}
                  onMouseEnter={e => { if (phase === 'playing' && isHidden) (e.currentTarget as HTMLButtonElement).style.background = '#1A1E2E' }}
                  onMouseLeave={e => { if (phase === 'playing' && isHidden) (e.currentTarget as HTMLButtonElement).style.background = '#131620' }}
                >
                  {isGem ? '💎' : isMine ? '💣' : ''}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Live Multiplier */}
        {phase === 'playing' && revealed.length > 0 && (
          <div style={{ background: '#A78BFA15', border: '1px solid #A78BFA40', borderRadius: 14, padding: 16, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: '#A78BFA', marginBottom: 2 }}>Current Payout</div>
            <div style={{ fontSize: 36, fontWeight: 900, color: '#A78BFA' }}>{mult}x</div>
            <div style={{ fontSize: 13, color: '#8892A4', marginTop: 2 }}>🪙 {(betAmount * mult).toFixed(2)}</div>
            <div style={{ fontSize: 11, color: '#4A5568', marginTop: 6 }}>
              Next gem → <span style={{ color: '#A78BFA', fontWeight: 700 }}>{nextMult}x</span>
            </div>
          </div>
        )}

        {/* Result */}
        {phase === 'over' && msg && (
          <div style={{ background: won ? '#00E67615' : '#FF416415', border: `1px solid ${won ? '#00E67630' : '#FF416430'}`, borderRadius: 14, padding: 14, textAlign: 'center', fontSize: 14, fontWeight: 700, color: won ? '#00E676' : '#FF4164' }}>
            {msg}
          </div>
        )}

        <div style={{ background: '#0D1117', border: '1px solid #1E2535', borderRadius: 14, padding: 16 }}>
          <label style={{ fontSize: 11, color: '#4A5568', display: 'block', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 }}>Bet Amount</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 10 }}>
            {[5, 10, 25, 50].map(v => (
              <button key={v} onClick={() => phase !== 'playing' && setBetAmount(v)} disabled={phase === 'playing'}
                style={{ padding: '8px 0', borderRadius: 8, border: `1px solid ${betAmount === v ? '#00E676' : '#1E2535'}`, background: betAmount === v ? '#00E67620' : '#131620', color: betAmount === v ? '#00E676' : '#8892A4', cursor: 'pointer', fontSize: 13, fontWeight: betAmount === v ? 700 : 400, opacity: phase === 'playing' ? 0.5 : 1 }}>
                🪙{v}
              </button>
            ))}
          </div>
          <input type="number" value={betAmount} onChange={e => setBetAmount(Math.max(1, Number(e.target.value)))} disabled={phase === 'playing'} min={1}
            style={{ width: '100%', background: '#131620', border: '1px solid #1E2535', borderRadius: 8, padding: '10px 14px', color: '#E2E8F0', fontSize: 15, boxSizing: 'border-box', opacity: phase === 'playing' ? 0.5 : 1, outline: 'none' }} />

          <label style={{ fontSize: 11, color: '#4A5568', display: 'block', marginTop: 14, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 }}>
            Mines: <span style={{ color: '#FF4164' }}>{mineCount}</span>
          </label>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {MINE_OPTIONS.map(m => (
              <button key={m} onClick={() => phase !== 'playing' && setMineCount(m)} disabled={phase === 'playing'}
                style={{ padding: '5px 10px', borderRadius: 6, border: `1px solid ${mineCount === m ? '#FF4164' : '#1E2535'}`, background: mineCount === m ? '#FF416420' : '#131620', color: mineCount === m ? '#FF4164' : '#8892A4', cursor: 'pointer', fontSize: 12, fontWeight: mineCount === m ? 700 : 400, opacity: phase === 'playing' ? 0.5 : 1 }}>
                {m}
              </button>
            ))}
          </div>
        </div>

        {phase !== 'playing' && (
          <button onClick={start}
            style={{ padding: '15px 0', borderRadius: 14, border: 'none', cursor: 'pointer', background: 'linear-gradient(135deg, #00E676, #00BFA5)', color: '#000', fontWeight: 900, fontSize: 17, boxShadow: '0 4px 24px #00E67640' }}>
            🎮 Start Game
          </button>
        )}

        {phase === 'playing' && revealed.length > 0 && (
          <button onClick={cashout}
            style={{ padding: '15px 0', borderRadius: 14, border: 'none', cursor: 'pointer', background: 'linear-gradient(135deg, #F7C948, #FB923C)', color: '#000', fontWeight: 900, fontSize: 17, boxShadow: '0 4px 24px #F7C94840' }}>
            💰 Cash Out {mult}x
          </button>
        )}

        <div style={{ background: '#0D1117', border: '1px solid #1E2535', borderRadius: 14, padding: 14 }}>
          <div style={{ fontSize: 11, color: '#4A5568', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 1 }}>Progress</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 8 }}>
            <span style={{ color: '#8892A4' }}>💎 Gems found</span>
            <span style={{ color: '#A78BFA', fontWeight: 700 }}>{revealed.length} / {safe}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 10 }}>
            <span style={{ color: '#8892A4' }}>💣 Mines left</span>
            <span style={{ color: '#FF4164', fontWeight: 700 }}>{mineCount}</span>
          </div>
          <div style={{ height: 6, background: '#1E2535', borderRadius: 3, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${(revealed.length / safe) * 100}%`, background: 'linear-gradient(90deg, #A78BFA, #7C3AED)', borderRadius: 3, transition: 'width 0.3s' }} />
          </div>
        </div>
      </div>
    </div>
  )
}
