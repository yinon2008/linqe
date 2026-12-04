'use client'

import { useState, useEffect, useRef } from 'react'
import { useCasino } from '../casino-context'

type Phase = 'waiting' | 'running' | 'crashed'

export default function CrashGame() {
  const { balance, placeBet, addBalance } = useCasino()
  const [phase, setPhase] = useState<Phase>('waiting')
  const [multiplier, setMultiplier] = useState(1.0)
  const [betAmount, setBetAmount] = useState(10)
  const [autoCashout, setAutoCashout] = useState('')
  const [betPlaced, setBetPlaced] = useState(false)
  const [cashedOut, setCashedOut] = useState(false)
  const [msg, setMsg] = useState('')
  const [msgType, setMsgType] = useState<'win' | 'lose' | ''>('')
  const [history, setHistory] = useState<number[]>([8.42, 1.30, 23.8, 2.11, 1.01, 47.4, 3.31, 1.72, 5.5, 12.1])
  const [countdown, setCountdown] = useState(5)
  const intervalRef = useRef<NodeJS.Timeout | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pointsRef = useRef<{ x: number; y: number }[]>([])
  const startTimeRef = useRef(0)
  const crashAtRef = useRef(1.0)
  const betRef = useRef({ placed: false, cashedOut: false, amount: 0 })

  const generateCrash = () => {
    const r = Math.random()
    if (r < 0.03) return 1.0
    if (r < 0.10) return parseFloat((1 + Math.random() * 0.5).toFixed(2))
    return parseFloat(Math.max(1.0, (1 / (1 - r * 0.97))).toFixed(2))
  }

  const drawGraph = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const W = canvas.width, H = canvas.height
    ctx.clearRect(0, 0, W, H)

    // Grid lines
    ctx.strokeStyle = '#1E2535'
    ctx.lineWidth = 1
    for (let i = 1; i < 5; i++) {
      ctx.beginPath(); ctx.moveTo(0, H * i / 5); ctx.lineTo(W, H * i / 5); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(W * i / 5, 0); ctx.lineTo(W * i / 5, H); ctx.stroke()
    }

    if (pointsRef.current.length < 2) return
    const maxX = Math.max(...pointsRef.current.map(p => p.x), 1)
    const maxY = Math.max(...pointsRef.current.map(p => p.y), 2)

    const toC = (x: number, y: number) => ({
      cx: 40 + (x / maxX) * (W - 60),
      cy: H - 30 - ((Math.log(y)) / Math.log(maxY)) * (H - 50),
    })

    const crashed = phase === 'crashed'
    const color = crashed ? '#FF4164' : '#00E676'

    // Gradient fill
    const first = toC(0, 1)
    const last = toC(pointsRef.current[pointsRef.current.length - 1].x, pointsRef.current[pointsRef.current.length - 1].y)
    const grad = ctx.createLinearGradient(0, 0, 0, H)
    grad.addColorStop(0, color + '40')
    grad.addColorStop(1, 'transparent')

    ctx.beginPath()
    pointsRef.current.forEach((p, i) => {
      const { cx, cy } = toC(p.x, p.y)
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy)
    })
    ctx.lineTo(last.cx, H - 30)
    ctx.lineTo(first.cx, H - 30)
    ctx.fillStyle = grad
    ctx.fill()

    // Line
    ctx.beginPath()
    ctx.strokeStyle = color
    ctx.lineWidth = 3
    ctx.shadowBlur = 15
    ctx.shadowColor = color
    pointsRef.current.forEach((p, i) => {
      const { cx, cy } = toC(p.x, p.y)
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy)
    })
    ctx.stroke()
    ctx.shadowBlur = 0

    // Dot at end
    ctx.beginPath()
    ctx.arc(last.cx, last.cy, 6, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
  }

  useEffect(() => { drawGraph() })

  const doRound = () => {
    const crash = generateCrash()
    crashAtRef.current = crash
    betRef.current = { placed: false, cashedOut: false, amount: 0 }
    setBetPlaced(false)
    setCashedOut(false)
    setMultiplier(1.0)
    setMsg('')
    setMsgType('')
    pointsRef.current = [{ x: 0, y: 1 }]
    startTimeRef.current = Date.now()
    setPhase('running')

    intervalRef.current = setInterval(() => {
      const elapsed = (Date.now() - startTimeRef.current) / 1000
      const m = parseFloat((Math.pow(Math.E, 0.09 * elapsed)).toFixed(2))

      if (m >= crashAtRef.current) {
        pointsRef.current.push({ x: elapsed, y: crashAtRef.current })
        setMultiplier(crashAtRef.current)
        setPhase('crashed')
        setHistory(h => [crashAtRef.current, ...h.slice(0, 13)])
        if (betRef.current.placed && !betRef.current.cashedOut) {
          setMsg(`💥 Crashed at ${crashAtRef.current}x — Lost 🪙${betRef.current.amount}`)
          setMsgType('lose')
        }
        if (intervalRef.current) clearInterval(intervalRef.current)
        // Countdown
        let c = 5
        setCountdown(c)
        const ct = setInterval(() => {
          c--
          setCountdown(c)
          if (c <= 0) { clearInterval(ct); doRound() }
        }, 1000)
        return
      }

      setMultiplier(m)
      pointsRef.current.push({ x: elapsed, y: m })

      // Auto cashout
      const ac = parseFloat(autoCashout)
      if (betRef.current.placed && !betRef.current.cashedOut && ac > 1 && m >= ac) {
        doCashout(m, betRef.current.amount)
      }
    }, 50)
  }

  const doCashout = (m: number, amt: number) => {
    betRef.current.cashedOut = true
    setCashedOut(true)
    const won = parseFloat((amt * m).toFixed(2))
    addBalance(won)
    setMsg(`✅ Cashed out at ${m.toFixed(2)}x — Won 🪙${won}!`)
    setMsgType('win')
  }

  const handleBetOrCashout = () => {
    if (phase === 'running' && betRef.current.placed && !betRef.current.cashedOut) {
      doCashout(multiplier, betRef.current.amount)
      return
    }
    if (phase === 'running' && !betRef.current.placed) {
      if (!placeBet(betAmount)) { setMsg('Insufficient balance!'); return }
      betRef.current = { placed: true, cashedOut: false, amount: betAmount }
      setBetPlaced(true)
      setMsg('Bet placed!')
    }
  }

  useEffect(() => {
    const t = setTimeout(doRound, 2000)
    return () => { clearTimeout(t); if (intervalRef.current) clearInterval(intervalRef.current) }
  }, [])

  const color = phase === 'crashed' ? '#FF4164' : '#00E676'

  return (
    <div style={{ padding: '24px', display: 'grid', gridTemplateColumns: '1fr 320px', gap: 20, maxWidth: 1000 }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900 }}>🚀 Crash</h1>
          <span style={{ fontSize: 11, background: '#FF416420', color: '#FF4164', padding: '3px 8px', borderRadius: 4, fontWeight: 700 }}>PROVABLY FAIR</span>
        </div>

        {/* History */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
          {history.map((h, i) => (
            <span key={i} style={{ fontSize: 12, padding: '4px 10px', borderRadius: 6, background: h < 1.5 ? '#FF416420' : h < 5 ? '#F7C94820' : '#00E67620', color: h < 1.5 ? '#FF4164' : h < 5 ? '#F7C948' : '#00E676', fontWeight: 700 }}>
              {h.toFixed(2)}x
            </span>
          ))}
        </div>

        {/* Graph */}
        <div style={{ background: '#0D1117', border: '1px solid #1E2535', borderRadius: 16, padding: 12, position: 'relative', marginBottom: 16 }}>
          <canvas ref={canvasRef} width={620} height={300} style={{ width: '100%', height: 300 }} />
          <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', textAlign: 'center', pointerEvents: 'none' }}>
            <div style={{ fontSize: 64, fontWeight: 900, color, textShadow: `0 0 40px ${color}60`, fontFamily: 'monospace' }}>
              {multiplier.toFixed(2)}x
            </div>
            {phase === 'crashed' && <div style={{ color: '#FF4164', fontWeight: 800, fontSize: 20, letterSpacing: 2 }}>BUSTED</div>}
            {phase === 'waiting' && <div style={{ color: '#4A5568', fontSize: 16 }}>Next round in {countdown}s...</div>}
          </div>
        </div>

        {/* Msg */}
        {msg && (
          <div style={{ background: msgType === 'win' ? '#00E67615' : '#FF416415', border: `1px solid ${msgType === 'win' ? '#00E67630' : '#FF416430'}`, borderRadius: 10, padding: '12px 16px', fontSize: 15, fontWeight: 700, color: msgType === 'win' ? '#00E676' : '#FF4164', textAlign: 'center' }}>
            {msg}
          </div>
        )}
      </div>

      {/* Controls */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Multiplier */}
        {phase === 'running' && (
          <div style={{ background: `${color}15`, border: `1px solid ${color}30`, borderRadius: 14, padding: '16px', textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: '#8892A4', marginBottom: 4 }}>Current</div>
            <div style={{ fontSize: 40, fontWeight: 900, color, fontFamily: 'monospace' }}>{multiplier.toFixed(2)}x</div>
            {betRef.current.placed && !betRef.current.cashedOut && (
              <div style={{ fontSize: 13, color: '#8892A4', marginTop: 4 }}>
                Potential: <span style={{ color: '#00E676', fontWeight: 700 }}>🪙{(betAmount * multiplier).toFixed(2)}</span>
              </div>
            )}
          </div>
        )}

        <div style={{ background: '#0D1117', border: '1px solid #1E2535', borderRadius: 14, padding: 18 }}>
          <label style={{ fontSize: 11, color: '#4A5568', display: 'block', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 }}>Bet Amount</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 12 }}>
            {[10, 25, 50, 100, 250, 500].map(v => (
              <button key={v} onClick={() => setBetAmount(v)}
                style={{ padding: '8px 0', borderRadius: 8, border: `1px solid ${betAmount === v ? '#00E676' : '#1E2535'}`, background: betAmount === v ? '#00E67620' : '#131620', color: betAmount === v ? '#00E676' : '#8892A4', cursor: 'pointer', fontSize: 13, fontWeight: betAmount === v ? 700 : 400 }}>
                🪙{v}
              </button>
            ))}
          </div>
          <input type="number" value={betAmount} onChange={e => setBetAmount(Math.max(1, Number(e.target.value)))} min={1}
            style={{ width: '100%', background: '#131620', border: '1px solid #1E2535', borderRadius: 8, padding: '10px 14px', color: '#E2E8F0', fontSize: 15, boxSizing: 'border-box', outline: 'none' }} />

          <label style={{ fontSize: 11, color: '#4A5568', display: 'block', marginTop: 14, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 1 }}>Auto Cashout</label>
          <input type="number" value={autoCashout} onChange={e => setAutoCashout(e.target.value)} placeholder="e.g. 2.00x" step={0.1} min={1.01}
            style={{ width: '100%', background: '#131620', border: '1px solid #1E2535', borderRadius: 8, padding: '10px 14px', color: '#E2E8F0', fontSize: 15, boxSizing: 'border-box', outline: 'none' }} />
        </div>

        <button onClick={handleBetOrCashout}
          disabled={phase === 'crashed' || phase === 'waiting' || (betRef.current.placed && cashedOut)}
          style={{
            padding: '16px 0', borderRadius: 14, border: 'none', cursor: 'pointer', fontWeight: 900, fontSize: 18,
            background: phase === 'running' && betRef.current.placed && !cashedOut
              ? 'linear-gradient(135deg, #F7C948, #FB923C)'
              : 'linear-gradient(135deg, #00E676, #00BFA5)',
            color: '#000',
            opacity: (phase === 'crashed' || phase === 'waiting') ? 0.4 : 1,
            boxShadow: phase === 'running' && betRef.current.placed ? '0 4px 24px #F7C94840' : '0 4px 24px #00E67640',
          }}>
          {phase === 'running' && betRef.current.placed && !cashedOut
            ? `💰 CASHOUT ${(betAmount * multiplier).toFixed(2)}`
            : phase === 'running' && !betRef.current.placed
              ? '🎲 BET NOW'
              : betRef.current.placed && cashedOut
                ? '✅ Cashed Out'
                : phase === 'waiting'
                  ? `⏳ Starting in ${countdown}s`
                  : '💥 Busted'}
        </button>

        {/* Stats */}
        <div style={{ background: '#0D1117', border: '1px solid #1E2535', borderRadius: 14, padding: 14 }}>
          <div style={{ fontSize: 11, color: '#4A5568', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 1 }}>Session Stats</div>
          {[
            { label: 'Avg Multiplier', val: `${(history.reduce((a,b)=>a+b,0)/history.length).toFixed(2)}x` },
            { label: 'Above 2x', val: `${history.filter(h=>h>=2).length}/${history.length}` },
            { label: 'Above 10x', val: `${history.filter(h=>h>=10).length}/${history.length}` },
          ].map(s => (
            <div key={s.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
              <span style={{ color: '#8892A4' }}>{s.label}</span>
              <span style={{ color: '#00E676', fontWeight: 700 }}>{s.val}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
