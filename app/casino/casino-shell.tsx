'use client'

import { useState, useEffect, useRef, ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CasinoProvider, useCasino } from './casino-context'

const NAV_ITEMS = [
  { href: '/casino', label: 'Home', icon: HomeIcon, exact: true },
  { href: '/casino/crash', label: 'Crash', icon: CrashIcon },
  { href: '/casino/dice', label: 'Dice', icon: DiceIcon },
  { href: '/casino/mines', label: 'Mines', icon: MinesIcon },
  { href: '/casino/roulette', label: 'Roulette', icon: RouletteIcon },
  { href: '/casino/blackjack', label: 'Blackjack', icon: BlackjackIcon },
  { href: '/casino/slots', label: 'Slots', icon: SlotsIcon },
  { href: '/casino/plinko', label: 'Plinko', icon: PlinkoIcon },
  { href: '/casino/stopbutton', label: 'Stop', icon: StopIcon, hot: true },
]

function HomeIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg> }
function CrashIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M2.5 19h19l-9.5-15z"/></svg> }
function DiceIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="2" y="2" width="20" height="20" rx="3" ry="3" fill="none" stroke="currentColor" strokeWidth="2"/><circle cx="8" cy="8" r="1.5"/><circle cx="16" cy="16" r="1.5"/><circle cx="16" cy="8" r="1.5"/><circle cx="8" cy="16" r="1.5"/><circle cx="12" cy="12" r="1.5"/></svg> }
function MinesIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" strokeWidth="2"/><line x1="12" y1="2" x2="12" y2="5" stroke="currentColor" strokeWidth="2"/><line x1="12" y1="19" x2="12" y2="22" stroke="currentColor" strokeWidth="2"/><line x1="2" y1="12" x2="5" y2="12" stroke="currentColor" strokeWidth="2"/><line x1="19" y1="12" x2="22" y2="12" stroke="currentColor" strokeWidth="2"/><circle cx="12" cy="12" r="3"/></svg> }
function RouletteIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="2" x2="12" y2="9"/><line x1="12" y1="15" x2="12" y2="22"/><line x1="2" y1="12" x2="9" y2="12"/><line x1="15" y1="12" x2="22" y2="12"/></svg> }
function BlackjackIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="2" width="13" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="2"/><rect x="8" y="4" width="13" height="18" rx="2" fill="currentColor" opacity="0.3" stroke="currentColor" strokeWidth="2"/><text x="7" y="14" fontSize="8" fill="currentColor">A♠</text></svg> }
function SlotsIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="2" y="4" width="20" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="2"/><line x1="9" y1="4" x2="9" y2="20" stroke="currentColor" strokeWidth="1.5"/><line x1="15" y1="4" x2="15" y2="20" stroke="currentColor" strokeWidth="1.5"/><circle cx="6" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18" cy="12" r="2"/></svg> }
function PlinkoIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="4" r="2"/><circle cx="7" cy="10" r="1.5"/><circle cx="17" cy="10" r="1.5"/><circle cx="4" cy="16" r="1.5"/><circle cx="12" cy="16" r="1.5"/><circle cx="20" cy="16" r="1.5"/></svg> }
function StopIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2"/><rect x="9" y="9" width="6" height="6"/></svg> }

const CHAT_MESSAGES = [
  { user: 'CryptoKing', msg: 'Just hit 47x on crash 🚀', time: '12s', color: '#A78BFA' },
  { user: 'LuckyDan', msg: 'mines is insane today', time: '34s', color: '#38BDF8' },
  { user: 'QueenBet', msg: 'STOP BUTTON 8ms diff 😭', time: '1m', color: '#FB923C' },
  { user: 'GoldRush', msg: 'anyone hitting jackpot on slots?', time: '2m', color: '#F7C948' },
  { user: 'NightOwl', msg: 'plinko 110x lets gooo', time: '3m', color: '#00E676' },
  { user: 'BetMaster', msg: 'roulette 0 green 35x 🟢', time: '4m', color: '#FF4164' },
  { user: 'CryptoKing', msg: 'blackjack dealer bust again lol', time: '5m', color: '#A78BFA' },
  { user: 'Shadow77', msg: 'dice 98 roll over easy money', time: '6m', color: '#4ADE80' },
]

function ChatPanel() {
  const [msg, setMsg] = useState('')
  const [messages, setMessages] = useState(CHAT_MESSAGES)
  const bottomRef = useRef<HTMLDivElement>(null)

  const send = () => {
    if (!msg.trim()) return
    setMessages(m => [...m, { user: 'You', msg: msg, time: 'now', color: '#00E676' }])
    setMsg('')
  }

  return (
    <div style={{ width: 260, background: '#0D1117', borderLeft: '1px solid #1E2535', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
      <div style={{ padding: '14px 16px', borderBottom: '1px solid #1E2535', display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ width: 8, height: 8, background: '#00E676', borderRadius: '50%', boxShadow: '0 0 6px #00E676' }} />
        <span style={{ fontWeight: 700, fontSize: 13, color: '#E2E8F0' }}>LIVE CHAT</span>
        <span style={{ marginLeft: 'auto', fontSize: 11, color: '#4A5568' }}>47 online</span>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 0' }}>
        {messages.map((m, i) => (
          <div key={i} style={{ padding: '6px 14px', display: 'flex', flexDirection: 'column', gap: 2 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ width: 20, height: 20, borderRadius: '50%', background: m.color + '30', border: `1px solid ${m.color}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, color: m.color, fontWeight: 700, flexShrink: 0 }}>
                {m.user[0]}
              </div>
              <span style={{ fontSize: 12, color: m.color, fontWeight: 700 }}>{m.user}</span>
              <span style={{ fontSize: 10, color: '#4A5568', marginLeft: 'auto' }}>{m.time}</span>
            </div>
            <div style={{ fontSize: 12, color: '#8892A4', paddingLeft: 26, lineHeight: 1.4 }}>{m.msg}</div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
      <div style={{ padding: 12, borderTop: '1px solid #1E2535', display: 'flex', gap: 8 }}>
        <input value={msg} onChange={e => setMsg(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder="Send a message..."
          style={{ flex: 1, background: '#1A1D27', border: '1px solid #2A2F45', borderRadius: 8, padding: '8px 12px', color: '#E2E8F0', fontSize: 12, outline: 'none' }} />
        <button onClick={send} style={{ background: '#00E676', border: 'none', borderRadius: 8, width: 34, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="#000"><path d="M2 21l21-9L2 3v7l15 2-15 2z"/></svg>
        </button>
      </div>
    </div>
  )
}

function TopBar() {
  const { balance, addBalance } = useCasino()
  const [showDeposit, setShowDeposit] = useState(false)

  return (
    <>
      <nav style={{ background: '#0D1117', borderBottom: '1px solid #1E2535', height: 56, display: 'flex', alignItems: 'center', padding: '0 20px', gap: 20, position: 'sticky', top: 0, zIndex: 100 }}>
        {/* Logo */}
        <Link href="/casino" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 8, marginRight: 8 }}>
          <div style={{ width: 32, height: 32, borderRadius: 8, background: 'linear-gradient(135deg, #00E676, #00BFA5)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>⚡</div>
          <span style={{ fontSize: 18, fontWeight: 900, color: '#E2E8F0', letterSpacing: -0.5 }}>BETX</span>
        </Link>

        {/* Nav pills */}
        <div style={{ display: 'flex', gap: 4 }}>
          {['Casino', 'Sports', 'Live', 'Bonuses'].map((t, i) => (
            <button key={t} style={{ padding: '6px 14px', borderRadius: 20, border: 'none', background: i === 0 ? '#1A2535' : 'transparent', color: i === 0 ? '#00E676' : '#8892A4', cursor: 'pointer', fontSize: 13, fontWeight: i === 0 ? 700 : 400 }}>{t}</button>
          ))}
        </div>

        <div style={{ flex: 1 }} />

        {/* Balance */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#131620', border: '1px solid #1E2535', borderRadius: 10, padding: '6px 14px' }}>
          <div style={{ width: 22, height: 22, borderRadius: '50%', background: 'linear-gradient(135deg, #F7C948, #FB923C)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12 }}>🪙</div>
          <div>
            <div style={{ fontSize: 10, color: '#4A5568', lineHeight: 1 }}>Balance</div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#F7C948', lineHeight: 1.2 }}>{balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          </div>
          <button onClick={() => setShowDeposit(true)} style={{ background: 'linear-gradient(135deg, #00E676, #00BFA5)', border: 'none', borderRadius: 6, padding: '5px 12px', color: '#000', fontWeight: 700, fontSize: 12, cursor: 'pointer', marginLeft: 4 }}>+</button>
        </div>

        {/* User */}
        <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'linear-gradient(135deg, #A78BFA, #7C3AED)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 14, color: '#fff', cursor: 'pointer' }}>Y</div>
      </nav>

      {showDeposit && (
        <div style={{ position: 'fixed', inset: 0, background: '#00000090', zIndex: 999, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => setShowDeposit(false)}>
          <div style={{ background: '#131620', border: '1px solid #2A2F45', borderRadius: 20, padding: 32, width: 380 }} onClick={e => e.stopPropagation()}>
            <h2 style={{ margin: '0 0 4px', fontSize: 22, fontWeight: 800 }}>Add Demo Coins</h2>
            <p style={{ color: '#8892A4', fontSize: 14, margin: '0 0 24px' }}>Demo mode — no real money.</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {[100, 500, 1000, 5000, 10000, 50000].map(amt => (
                <button key={amt} onClick={() => { addBalance(amt); setShowDeposit(false) }}
                  style={{ background: '#1A1D27', border: '1px solid #2A2F45', borderRadius: 12, padding: '14px 0', color: '#E2E8F0', fontSize: 15, fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s' }}
                  onMouseEnter={e => (e.currentTarget.style.borderColor = '#00E676')}
                  onMouseLeave={e => (e.currentTarget.style.borderColor = '#2A2F45')}>
                  🪙 {amt.toLocaleString()}
                </button>
              ))}
            </div>
            <button onClick={() => setShowDeposit(false)} style={{ marginTop: 16, width: '100%', background: 'none', border: '1px solid #2A2F45', borderRadius: 12, padding: 12, color: '#8892A4', cursor: 'pointer', fontSize: 14 }}>Cancel</button>
          </div>
        </div>
      )}
    </>
  )
}

function Sidebar() {
  const pathname = usePathname()
  return (
    <aside style={{ width: 64, background: '#0D1117', borderRight: '1px solid #1E2535', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '12px 0', gap: 4, flexShrink: 0, overflowY: 'auto' }}>
      {NAV_ITEMS.map(item => {
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href)
        return (
          <Link key={item.href} href={item.href} style={{ textDecoration: 'none', width: '100%' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '10px 0', cursor: 'pointer', position: 'relative',
              color: active ? '#00E676' : '#4A5568',
              background: active ? '#00E67610' : 'transparent',
              borderLeft: active ? '2px solid #00E676' : '2px solid transparent',
              transition: 'all 0.15s',
            }}
              onMouseEnter={e => { if (!active) (e.currentTarget as HTMLDivElement).style.color = '#8892A4' }}
              onMouseLeave={e => { if (!active) (e.currentTarget as HTMLDivElement).style.color = '#4A5568' }}>
              <item.icon />
              <span style={{ fontSize: 9, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>{item.label}</span>
              {item.hot && <div style={{ position: 'absolute', top: 6, right: 8, width: 6, height: 6, background: '#FF4164', borderRadius: '50%' }} />}
            </div>
          </Link>
        )
      })}
    </aside>
  )
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: '#0A0B0F', color: '#E2E8F0', fontFamily: "'Inter', -apple-system, sans-serif" }}>
      <TopBar />
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <Sidebar />
        <main style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>{children}</main>
        <ChatPanel />
      </div>
    </div>
  )
}

export default function CasinoShell({ children }: { children: ReactNode }) {
  return (
    <CasinoProvider>
      <Shell>{children}</Shell>
    </CasinoProvider>
  )
}
