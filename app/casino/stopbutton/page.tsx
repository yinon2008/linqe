'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { useCasino } from '../casino-context'

type Phase = 'idle' | 'countdown' | 'running' | 'result'

interface Round { target: number; stopped: number; diff: number; mult: number; won: boolean; payout: number }

const TIERS = [
  { max: 5,   mult: 500,  label: 'GODLIKE',    color: '#F7C948', glow: '#F7C948' },
  { max: 10,  mult: 100,  label: 'PERFECT',    color: '#FF4164', glow: '#FF4164' },
  { max: 25,  mult: 30,   label: 'INSANE',     color: '#A78BFA', glow: '#A78BFA' },
  { max: 50,  mult: 12,   label: 'AMAZING',    color: '#38BDF8', glow: '#38BDF8' },
  { max: 100, mult: 5,    label: 'GREAT',      color: '#00E676', glow: '#00E676' },
  { max: 250, mult: 2.5,  label: 'GOOD',       color: '#4ADE80', glow: '#4ADE80' },
  { max: 500, mult: 1.5,  label: 'CLOSE',      color: '#8892A4', glow: '#8892A4' },
  { max: Infinity, mult: 0, label: 'MISS',     color: '#FF4164', glow: '#FF4164' },
]

function getTier(diff: number) {
  return TIERS.find(t => diff <= t.max)!
}

function pad2(n: number) { return n.toString().padStart(2, '0') }
function formatTime(ms: number) {
  const s = Math.floor(ms / 1000)
  const cs = Math.floor((ms % 1000) / 10)
  const mss = ms % 10
  return `${pad2(s)}:${pad2(cs)}:${mss}`
}

const TARGETS = [
  { label: '5s',  ms: 5000 },
  { label: '7.5s', ms: 7500 },
  { label: '10s', ms: 10000 },
  { label: '12.5s', ms: 12500 },
  { label: '15s', ms: 15000 },
  { label: '20s', ms: 20000 },
  { label: '30s', ms: 30000 },
]

export default function StopButtonGame() {
  const { placeBet, addBalance } = useCasino()
  const [betAmount, setBetAmount] = useState(10)
  const [phase, setPhase] = useState<Phase>('idle')
  const [targetIdx, setTargetIdx] = useState(2)
  const [elapsed, setElapsed] = useState(0)
  const [countdown, setCountdown] = useState(3)
  const [round, setRound] = useState<Round | null>(null)
  const [history, setHistory] = useState<Round[]>([])
  const [pressed, setPressed] = useState(false)
  const startRef = useRef(0)
  const animRef = useRef(0)
  const countRef = useRef<NodeJS.Timeout | null>(null)
  const target = TARGETS[targetIdx].ms

  const tick = useCallback(() => {
    const now = Date.now() - startRef.current
    setElapsed(now)
    if (now > target + 8000) { stopTimer(now); return }
    animRef.current = requestAnimationFrame(tick)
  }, [target])

  const startCountdown = () => {
    if (!placeBet(betAmount)) return
    setPhase('countdown')
    setElapsed(0)
    setRound(null)
    let c = 3
    setCountdown(c)
    countRef.current = setInterval(() => {
      c--; setCountdown(c)
      if (c <= 0) { clearInterval(countRef.current!); go() }
    }, 1000)
  }

  const go = () => {
    startRef.current = Date.now()
    setPhase('running')
    animRef.current = requestAnimationFrame(tick)
  }

  const stopTimer = (force?: number) => {
    cancelAnimationFrame(animRef.current)
    const stopped = force ?? (Date.now() - startRef.current)
    setElapsed(stopped)
    const diff = Math.abs(stopped - target)
    const tier = getTier(diff)
    const payout = tier.mult > 0 ? parseFloat((betAmount * tier.mult).toFixed(2)) : 0
    if (payout > 0) addBalance(payout)
    const r: Round = { target, stopped, diff, mult: tier.mult, won: tier.mult > 0, payout }
    setRound(r)
    setHistory(h => [r, ...h.slice(0, 9)])
    setPhase('result')
    setPressed(true)
    setTimeout(() => setPressed(false), 200)
  }

  const handleStop = () => { if (phase === 'running') stopTimer() }

  useEffect(() => () => {
    cancelAnimationFrame(animRef.current)
    if (countRef.current) clearInterval(countRef.current)
  }, [])

  const pct = Math.min((elapsed / target) * 100, 200)
  const isOver = elapsed > target
  const remaining = target - elapsed
  const tier = round ? getTier(round.diff) : null
  const proximity = phase === 'running' ? Math.abs(elapsed - target) : null

  return (
    <div style={{ padding: 24, maxWidth: 820, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: 20, display: 'flex', alignItems: 'center', gap: 12 }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900 }}>⏱️ Stop Button</h1>
        <span style={{ fontSize: 11, background: '#FF416420', color: '#FF4164', padding: '3px 8px', borderRadius: 4, fontWeight: 700 }}>EXCLUSIVE</span>
        <span style={{ fontSize: 12, color: '#8892A4', marginLeft: 4 }}>Stop at exactly {TARGETS[targetIdx].label} — millisecond precision</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 20 }}>
        <div>
          {/* Target selector */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 11, color: '#4A5568', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 }}>Target Time</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {TARGETS.map((t, i) => (
                <button key={i} onClick={() => phase === 'idle' || phase === 'result' ? setTargetIdx(i) : null}
                  style={{ padding: '8px 16px', borderRadius: 10, border: `2px solid ${targetIdx === i ? '#FF4164' : '#1E2535'}`, background: targetIdx === i ? '#FF416415' : '#0D1117', color: targetIdx === i ? '#FF4164' : '#8892A4', cursor: 'pointer', fontWeight: targetIdx === i ? 800 : 400, fontSize: 14 }}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Main display */}
          <div style={{ background: '#0D1117', border: '1px solid #1E2535', borderRadius: 20, padding: 28, marginBottom: 20, textAlign: 'center', position: 'relative', overflow: 'hidden', minHeight: 280 }}>
            {/* Progress bar at top */}
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4 }}>
              <div style={{ height: '100%', background: isOver ? 'linear-gradient(90deg,#FF4164,#FF6B8A)' : `linear-gradient(90deg,#00E676,${pct > 80 ? '#F7C948' : '#00E676'})`, width: `${Math.min(pct, 100)}%`, transition: 'none', borderRadius: '0 0 2px 0' }} />
            </div>

            {phase === 'idle' && (
              <div style={{ paddingTop: 30 }}>
                <div style={{ fontSize: 90, marginBottom: 16, filter: 'drop-shadow(0 0 20px #FF416440)' }}>⏱️</div>
                <div style={{ color: '#8892A4', fontSize: 16 }}>Stop at <span style={{ color: '#FF4164', fontWeight: 700 }}>{TARGETS[targetIdx].label}</span></div>
                <div style={{ color: '#4A5568', fontSize: 13, marginTop: 8 }}>≤5ms = 500x jackpot</div>
              </div>
            )}

            {phase === 'countdown' && (
              <div style={{ paddingTop: 30 }}>
                <div style={{ fontSize: 120, fontWeight: 900, lineHeight: 1, color: countdown === 1 ? '#FF4164' : countdown === 2 ? '#F7C948' : '#00E676', textShadow: `0 0 50px currentColor` }}>
                  {countdown > 0 ? countdown : '▶'}
                </div>
                <div style={{ color: '#8892A4', marginTop: 10, fontSize: 15 }}>Get ready...</div>
              </div>
            )}

            {(phase === 'running' || phase === 'result') && (
              <div style={{ paddingTop: 10 }}>
                {/* Giant timer */}
                <div style={{
                  fontSize: 80, fontWeight: 900, fontFamily: '"Courier New", monospace', letterSpacing: -3,
                  color: phase === 'result' ? (tier?.color || '#E2E8F0') : isOver ? '#FF4164' : proximity !== null && proximity < 200 ? '#F7C948' : '#E2E8F0',
                  textShadow: phase === 'result' && round?.won ? `0 0 40px ${tier?.glow}60` : 'none',
                  transition: 'color 0.05s',
                  lineHeight: 1,
                }}>
                  {formatTime(phase === 'result' ? round!.stopped : elapsed)}
                </div>

                {/* Target indicator */}
                <div style={{ fontSize: 15, color: '#4A5568', marginTop: 8, fontFamily: 'monospace' }}>
                  Target: <span style={{ color: '#F7C948', fontWeight: 700 }}>{formatTime(target)}</span>
                </div>

                {/* Proximity bar - running only */}
                {phase === 'running' && (
                  <div style={{ marginTop: 20 }}>
                    <div style={{ height: 10, background: '#1E2535', borderRadius: 5, overflow: 'visible', maxWidth: 400, margin: '0 auto', position: 'relative' }}>
                      {/* Target mark */}
                      <div style={{ position: 'absolute', left: '50%', top: -4, width: 2, height: 18, background: '#F7C948', transform: 'translateX(-50%)' }} />
                      {/* Current position */}
                      <div style={{
                        position: 'absolute', top: 0, height: '100%',
                        left: `${Math.min(95, Math.max(5, pct / 2))}%`,
                        width: 12, background: isOver ? '#FF4164' : '#00E676',
                        borderRadius: 6, transform: 'translateX(-50%)',
                        boxShadow: `0 0 10px ${isOver ? '#FF4164' : '#00E676'}`,
                        transition: 'none',
                      }} />
                    </div>
                    <div style={{ fontSize: 13, marginTop: 8, fontFamily: 'monospace', color: isOver ? '#FF4164' : '#8892A4' }}>
                      {isOver ? `+${(elapsed - target).toFixed(0)}ms over` : `${remaining.toFixed(0)}ms remaining`}
                    </div>
                  </div>
                )}

                {/* Result */}
                {phase === 'result' && round && (
                  <div style={{ marginTop: 20 }}>
                    <div style={{ fontSize: 36, fontWeight: 900, color: tier!.color, textShadow: `0 0 30px ${tier!.glow}80`, letterSpacing: 1 }}>
                      {tier!.label}
                    </div>
                    <div style={{ marginTop: 8, display: 'flex', gap: 16, justifyContent: 'center', fontSize: 15 }}>
                      <span style={{ color: '#8892A4' }}>Off by <span style={{ color: round.diff < 50 ? '#F7C948' : '#8892A4', fontWeight: 700 }}>{round.diff}ms</span></span>
                      {round.won
                        ? <span style={{ color: '#00E676', fontWeight: 800 }}>+🪙{round.payout}</span>
                        : <span style={{ color: '#FF4164', fontWeight: 700 }}>-🪙{betAmount}</span>}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* THE BUTTON */}
          <div style={{ textAlign: 'center' }}>
            <button
              onClick={phase === 'running' ? handleStop : (phase === 'idle' || phase === 'result') ? startCountdown : undefined}
              disabled={phase === 'countdown'}
              style={{
                width: 200, height: 200, borderRadius: '50%', border: 'none',
                cursor: phase === 'countdown' ? 'default' : 'pointer',
                background: phase === 'running'
                  ? 'radial-gradient(circle at 40% 35%, #FF6B8A, #CC0030)'
                  : phase === 'countdown'
                    ? '#1A1D27'
                    : 'radial-gradient(circle at 40% 35%, #4ADE80, #16A34A)',
                color: phase === 'countdown' ? '#4A5568' : '#fff',
                fontWeight: 900,
                fontSize: phase === 'running' ? 28 : 20,
                letterSpacing: 1,
                boxShadow: phase === 'running'
                  ? `0 0 60px #FF416460, 0 0 100px #FF416820, inset 0 -8px 0 #99001E, inset 0 3px 6px #FF8080`
                  : phase === 'countdown' ? 'none'
                    : `0 0 40px #00E67650, inset 0 -8px 0 #0A5C2A, inset 0 3px 6px #4ADE80`,
                transform: pressed ? 'scale(0.91) translateY(4px)' : phase === 'running' ? 'scale(1.08)' : 'scale(1)',
                transition: 'transform 0.1s, box-shadow 0.2s, background 0.3s',
              }}
            >
              {phase === 'running' ? '⏹ STOP' : phase === 'countdown' ? (countdown > 0 ? countdown : '▶') : phase === 'result' ? '▶ AGAIN' : '▶ START'}
            </button>
          </div>
        </div>

        {/* Right panel */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Bet */}
          <div style={{ background: '#0D1117', border: '1px solid #1E2535', borderRadius: 14, padding: 16 }}>
            <label style={{ fontSize: 11, color: '#4A5568', display: 'block', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 }}>Bet Amount</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 10 }}>
              {[5, 10, 25, 50].map(v => (
                <button key={v} onClick={() => (phase === 'idle' || phase === 'result') && setBetAmount(v)}
                  style={{ padding: '8px 0', borderRadius: 8, border: `1px solid ${betAmount === v ? '#FF4164' : '#1E2535'}`, background: betAmount === v ? '#FF416420' : '#131620', color: betAmount === v ? '#FF4164' : '#8892A4', cursor: 'pointer', fontSize: 13, fontWeight: betAmount === v ? 700 : 400 }}>
                  🪙{v}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input type="number" value={betAmount} onChange={e => setBetAmount(Math.max(1, Number(e.target.value)))} min={1}
                style={{ flex: 1, background: '#131620', border: '1px solid #1E2535', borderRadius: 8, padding: '10px 14px', color: '#E2E8F0', fontSize: 15, outline: 'none' }} />
              <button onClick={() => setBetAmount(b => b * 2)} style={{ background: '#131620', border: '1px solid #1E2535', borderRadius: 8, padding: '0 12px', color: '#8892A4', cursor: 'pointer' }}>2×</button>
            </div>
          </div>

          {/* Payout table */}
          <div style={{ background: '#0D1117', border: '1px solid #1E2535', borderRadius: 14, padding: 16 }}>
            <div style={{ fontSize: 11, color: '#4A5568', marginBottom: 12, textTransform: 'uppercase', letterSpacing: 1 }}>Payout Table</div>
            {TIERS.slice(0, 7).map(t => (
              <div key={t.max} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, padding: '6px 10px', borderRadius: 8, background: round && round.diff <= t.max && getTier(round.diff) === t ? t.color + '15' : 'transparent', border: round && round.diff <= t.max && getTier(round.diff) === t ? `1px solid ${t.color}30` : '1px solid transparent' }}>
                <div>
                  <span style={{ fontSize: 11, color: t.color, fontWeight: 700 }}>{t.label}</span>
                  <span style={{ fontSize: 11, color: '#4A5568', marginLeft: 6 }}>≤{t.max}ms</span>
                </div>
                <span style={{ color: t.color, fontWeight: 800, fontSize: 14 }}>{t.mult}x</span>
              </div>
            ))}
          </div>

          {/* History */}
          {history.length > 0 && (
            <div style={{ background: '#0D1117', border: '1px solid #1E2535', borderRadius: 14, padding: 16 }}>
              <div style={{ fontSize: 11, color: '#4A5568', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 1 }}>History</div>
              {history.slice(0, 6).map((r, i) => {
                const t = getTier(r.diff)
                return (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, marginBottom: 6 }}>
                    <span style={{ fontFamily: 'monospace', color: '#8892A4' }}>{formatTime(r.stopped)}</span>
                    <span style={{ color: t.color, fontWeight: 700, fontSize: 11 }}>{t.label}</span>
                    <span style={{ fontWeight: 700, color: r.won ? '#00E676' : '#FF4164' }}>{r.won ? `+${r.payout}` : `-${betAmount}`}</span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
