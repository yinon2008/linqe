'use client'

import Link from 'next/link'
import { useState, useEffect } from 'react'

const GAMES = [
  { href: '/casino/crash', label: 'Crash', players: 234, badge: 'HOT', gradient: 'linear-gradient(135deg, #FF6B6B 0%, #FF416430 100%)', icon: '🚀', accent: '#FF6B6B', desc: 'Up to 1000x' },
  { href: '/casino/dice', label: 'Dice', players: 89, badge: '', gradient: 'linear-gradient(135deg, #4ECDC4 0%, #4ECDC430 100%)', icon: '🎲', accent: '#4ECDC4', desc: '98% RTP' },
  { href: '/casino/mines', label: 'Mines', players: 156, badge: 'NEW', gradient: 'linear-gradient(135deg, #A78BFA 0%, #A78BFA30 100%)', icon: '💎', accent: '#A78BFA', desc: 'Up to 24 gems' },
  { href: '/casino/roulette', label: 'Roulette', players: 312, badge: '', gradient: 'linear-gradient(135deg, #F7C948 0%, #F7C94830 100%)', icon: '🎰', accent: '#F7C948', desc: '35x payout' },
  { href: '/casino/blackjack', label: 'Blackjack', players: 198, badge: '', gradient: 'linear-gradient(135deg, #00E676 0%, #00E67630 100%)', icon: '🃏', accent: '#00E676', desc: 'Beat dealer' },
  { href: '/casino/slots', label: 'Slots', players: 445, badge: 'POPULAR', gradient: 'linear-gradient(135deg, #FB923C 0%, #FB923C30 100%)', icon: '🎳', accent: '#FB923C', desc: '200x jackpot' },
  { href: '/casino/plinko', label: 'Plinko', players: 67, badge: '', gradient: 'linear-gradient(135deg, #38BDF8 0%, #38BDF830 100%)', icon: '🔮', accent: '#38BDF8', desc: '110x max' },
  { href: '/casino/stopbutton', label: 'Stop Button', players: 28, badge: 'EXCLUSIVE', gradient: 'linear-gradient(135deg, #FF4164 0%, #FF416430 100%)', icon: '⏱️', accent: '#FF4164', desc: '100x precision' },
]

const LIVE_BETS = [
  { game: 'Crash', user: 'Anon***', wager: 250, mult: '47.20x', payout: 11800, won: true },
  { game: 'Mines', user: 'Gold***', wager: 100, mult: '12.80x', payout: 1280, won: true },
  { game: 'Dice', user: 'Dark***', wager: 50, mult: '0x', payout: 0, won: false },
  { game: 'Slots', user: 'Luck***', wager: 25, mult: '200x', payout: 5000, won: true },
  { game: 'Plinko', user: 'Nigh***', wager: 75, mult: '0.5x', payout: 37.5, won: false },
  { game: 'Stop Button', user: 'Fast***', wager: 200, mult: '20x', payout: 4000, won: true },
  { game: 'Roulette', user: 'Vega***', wager: 500, mult: '35x', payout: 17500, won: true },
  { game: 'Blackjack', user: 'Card***', wager: 150, mult: '2x', payout: 300, won: true },
]

const BANNERS = [
  {
    title: 'Welcome Bonus',
    sub: 'Up to 🪙50,000 for new players',
    cta: 'Claim Now',
    gradient: 'linear-gradient(135deg, #131620 0%, #1A1E35 60%, #0A0B0F 100%)',
    accent: '#00E676',
    emoji: '🎁',
  },
  {
    title: 'STOP BUTTON',
    sub: 'Exclusive — 100x if you hit the perfect millisecond',
    cta: 'Play Now',
    href: '/casino/stopbutton',
    gradient: 'linear-gradient(135deg, #1A0A15 0%, #2A0A20 60%, #0A0B0F 100%)',
    accent: '#FF4164',
    emoji: '⏱️',
  },
  {
    title: 'Daily Crash',
    sub: 'Biggest multiplier wins 🪙10,000 bonus',
    cta: 'Join',
    href: '/casino/crash',
    gradient: 'linear-gradient(135deg, #0A1020 0%, #0A1830 60%, #0A0B0F 100%)',
    accent: '#38BDF8',
    emoji: '🚀',
  },
]

function LiveBetsRow({ bet, idx }: { bet: typeof LIVE_BETS[0]; idx: number }) {
  return (
    <tr style={{ borderBottom: '1px solid #1A1D27', transition: 'background 0.2s' }}
      onMouseEnter={e => (e.currentTarget.style.background = '#131620')}
      onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
      <td style={{ padding: '10px 16px', fontSize: 13, color: '#8892A4' }}>{bet.game}</td>
      <td style={{ padding: '10px 8px', fontSize: 13, color: '#E2E8F0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ width: 24, height: 24, borderRadius: '50%', background: `hsl(${idx * 40}, 60%, 40%)`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, color: '#fff' }}>
            {bet.user[0]}
          </div>
          {bet.user}
        </div>
      </td>
      <td style={{ padding: '10px 8px', fontSize: 13, color: '#F7C948', textAlign: 'right' }}>🪙{bet.wager.toLocaleString()}</td>
      <td style={{ padding: '10px 8px', fontSize: 13, color: bet.won ? '#00E676' : '#FF4164', fontWeight: 700, textAlign: 'center' }}>{bet.mult}</td>
      <td style={{ padding: '10px 16px', fontSize: 13, fontWeight: 700, color: bet.won ? '#00E676' : '#FF4164', textAlign: 'right' }}>
        {bet.won ? `+🪙${bet.payout.toLocaleString()}` : `-🪙${bet.wager}`}
      </td>
    </tr>
  )
}

export default function CasinoPage() {
  const [banner, setBanner] = useState(0)
  const [liveBets, setLiveBets] = useState(LIVE_BETS)

  useEffect(() => {
    const t = setInterval(() => setBanner(b => (b + 1) % BANNERS.length), 4000)
    return () => clearInterval(t)
  }, [])

  // Simulate live bets
  useEffect(() => {
    const games = ['Crash', 'Dice', 'Mines', 'Slots', 'Plinko', 'Roulette', 'Blackjack', 'Stop Button']
    const t = setInterval(() => {
      const won = Math.random() > 0.4
      const wager = Math.floor(Math.random() * 500) + 10
      const mult = won ? `${(Math.random() * 50 + 1).toFixed(2)}x` : '0x'
      const payout = won ? parseFloat((wager * parseFloat(mult)).toFixed(2)) : 0
      const newBet = {
        game: games[Math.floor(Math.random() * games.length)],
        user: `${'ABCDEFGHIJK'[Math.floor(Math.random() * 11)]}***`,
        wager, mult, payout, won,
      }
      setLiveBets(b => [newBet, ...b.slice(0, 9)])
    }, 2500)
    return () => clearInterval(t)
  }, [])

  const b = BANNERS[banner]

  return (
    <div style={{ padding: '20px 24px', maxWidth: 1100 }}>
      {/* Hero Banner */}
      <div style={{ background: b.gradient, border: `1px solid ${b.accent}30`, borderRadius: 20, padding: '32px 40px', marginBottom: 28, position: 'relative', overflow: 'hidden', minHeight: 160, transition: 'all 0.5s' }}>
        <div style={{ position: 'absolute', right: 40, top: '50%', transform: 'translateY(-50%)', fontSize: 100, opacity: 0.15 }}>{b.emoji}</div>
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg, transparent, ${b.accent}, transparent)` }} />
        <div style={{ fontSize: 11, color: b.accent, textTransform: 'uppercase', letterSpacing: 2, marginBottom: 8, fontWeight: 700 }}>Featured</div>
        <h2 style={{ margin: '0 0 8px', fontSize: 32, fontWeight: 900, color: '#E2E8F0' }}>{b.title}</h2>
        <p style={{ margin: '0 0 20px', color: '#8892A4', fontSize: 15 }}>{b.sub}</p>
        <Link href={(b as any).href || '/casino'}>
          <button style={{ background: b.accent, border: 'none', borderRadius: 10, padding: '11px 28px', color: b.accent === '#F7C948' || b.accent === '#00E676' ? '#000' : '#fff', fontWeight: 800, fontSize: 15, cursor: 'pointer', boxShadow: `0 4px 20px ${b.accent}40` }}>
            {b.cta}
          </button>
        </Link>

        {/* Dots */}
        <div style={{ position: 'absolute', bottom: 16, right: 20, display: 'flex', gap: 6 }}>
          {BANNERS.map((_, i) => (
            <button key={i} onClick={() => setBanner(i)} style={{ width: i === banner ? 20 : 6, height: 6, borderRadius: 3, background: i === banner ? b.accent : '#2A2F45', border: 'none', cursor: 'pointer', transition: 'all 0.3s' }} />
          ))}
        </div>
      </div>

      {/* Stats bar */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 28 }}>
        {[
          { label: 'Total Wagered', val: '🪙 2,847,291', color: '#F7C948' },
          { label: 'Active Players', val: '1,329', color: '#00E676' },
          { label: 'Biggest Win Today', val: '🪙 47,500', color: '#A78BFA' },
          { label: 'Games Available', val: '8', color: '#38BDF8' },
        ].map(s => (
          <div key={s.label} style={{ background: '#0D1117', border: '1px solid #1E2535', borderRadius: 12, padding: '14px 18px' }}>
            <div style={{ fontSize: 11, color: '#4A5568', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 1 }}>{s.label}</div>
            <div style={{ fontSize: 17, fontWeight: 800, color: s.color }}>{s.val}</div>
          </div>
        ))}
      </div>

      {/* Games Grid */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#E2E8F0' }}>🔥 Popular Games</h2>
        <div style={{ display: 'flex', gap: 6 }}>
          {['All', 'New', 'Hot', 'Slots'].map((f, i) => (
            <button key={f} style={{ padding: '5px 14px', borderRadius: 20, border: 'none', background: i === 0 ? '#1A2535' : 'transparent', color: i === 0 ? '#00E676' : '#4A5568', cursor: 'pointer', fontSize: 12, fontWeight: i === 0 ? 700 : 400 }}>{f}</button>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 32 }}>
        {GAMES.map(g => (
          <Link key={g.href} href={g.href} style={{ textDecoration: 'none' }}>
            <div style={{ background: '#0D1117', border: `1px solid #1E2535`, borderRadius: 16, overflow: 'hidden', cursor: 'pointer', transition: 'transform 0.15s, border-color 0.15s' }}
              onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.transform = 'translateY(-4px)'; (e.currentTarget as HTMLDivElement).style.borderColor = g.accent + '50' }}
              onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.transform = 'translateY(0)'; (e.currentTarget as HTMLDivElement).style.borderColor = '#1E2535' }}>

              {/* Thumbnail */}
              <div style={{ height: 120, background: g.gradient, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                <span style={{ fontSize: 52, filter: 'drop-shadow(0 4px 12px rgba(0,0,0,0.5))' }}>{g.icon}</span>
                {g.badge && (
                  <span style={{ position: 'absolute', top: 10, right: 10, fontSize: 9, background: g.accent, color: g.accent === '#F7C948' ? '#000' : '#000', padding: '3px 7px', borderRadius: 4, fontWeight: 800, letterSpacing: 0.5 }}>{g.badge}</span>
                )}
                <div style={{ position: 'absolute', bottom: 8, left: 10, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <div style={{ width: 6, height: 6, background: '#00E676', borderRadius: '50%' }} />
                  <span style={{ fontSize: 10, color: '#E2E8F0', fontWeight: 600 }}>{g.players} playing</span>
                </div>
              </div>

              {/* Info */}
              <div style={{ padding: '12px 14px' }}>
                <div style={{ fontWeight: 700, fontSize: 14, color: '#E2E8F0', marginBottom: 2 }}>{g.label}</div>
                <div style={{ fontSize: 12, color: g.accent, fontWeight: 600 }}>{g.desc}</div>
              </div>
            </div>
          </Link>
        ))}
      </div>

      {/* Live Bets */}
      <div style={{ marginBottom: 32 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>📊 Live Bets</h2>
          <div style={{ width: 8, height: 8, background: '#FF4164', borderRadius: '50%', boxShadow: '0 0 8px #FF4164', animation: 'pulse 1s infinite' }} />
          <span style={{ fontSize: 11, color: '#4A5568' }}>LIVE</span>
        </div>
        <div style={{ background: '#0D1117', border: '1px solid #1E2535', borderRadius: 16, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #1E2535' }}>
                {['Game', 'Player', 'Wager', 'Multiplier', 'Payout'].map((h, i) => (
                  <th key={h} style={{ padding: '10px 16px', fontSize: 11, color: '#4A5568', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, textAlign: i >= 2 ? 'right' : 'left' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {liveBets.slice(0, 8).map((bet, i) => <LiveBetsRow key={i} bet={bet} idx={i} />)}
            </tbody>
          </table>
        </div>
      </div>

      <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.3} }`}</style>
    </div>
  )
}
