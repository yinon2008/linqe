'use client'

import { useState } from 'react'
import { useCasino } from '../casino-context'

type Card = { suit: string; value: string; num: number }
type Phase = 'idle' | 'playing' | 'over'

const SUITS = ['♠', '♥', '♦', '♣']
const VALUES = ['A','2','3','4','5','6','7','8','9','10','J','Q','K']

function makeCard(v: string, s: string): Card {
  const num = v === 'A' ? 11 : ['J','Q','K'].includes(v) ? 10 : parseInt(v)
  return { suit: s, value: v, num }
}

function makeDeck(): Card[] {
  const d: Card[] = []
  SUITS.forEach(s => VALUES.forEach(v => d.push(makeCard(v, s))))
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]]
  }
  return d
}

function handValue(cards: Card[]): number {
  let total = cards.reduce((s, c) => s + c.num, 0)
  let aces = cards.filter(c => c.value === 'A').length
  while (total > 21 && aces > 0) { total -= 10; aces-- }
  return total
}

function CardEl({ card, hidden }: { card: Card; hidden?: boolean }) {
  const red = card.suit === '♥' || card.suit === '♦'
  return (
    <div style={{
      width: 60, height: 88, borderRadius: 8, border: '1px solid #2A2F45',
      background: hidden ? 'linear-gradient(135deg, #1A1D27, #252A3D)' : '#F9FAFB',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: hidden ? 24 : 18, color: hidden ? '#4A5568' : red ? '#E53E3E' : '#1A202C',
      fontWeight: 700, flexDirection: 'column', gap: 2, flexShrink: 0,
      boxShadow: '0 2px 8px #00000040',
    }}>
      {hidden ? '🂠' : <><span style={{ fontSize: 14 }}>{card.value}</span><span>{card.suit}</span></>}
    </div>
  )
}

export default function BlackjackGame() {
  const { balance, placeBet, addBalance } = useCasino()
  const [betAmount, setBetAmount] = useState(10)
  const [phase, setPhase] = useState<Phase>('idle')
  const [deck, setDeck] = useState<Card[]>([])
  const [player, setPlayer] = useState<Card[]>([])
  const [dealer, setDealer] = useState<Card[]>([])
  const [msg, setMsg] = useState('')

  const dealCards = () => {
    if (!placeBet(betAmount)) { setMsg('Insufficient balance!'); return }
    const d = makeDeck()
    const p = [d.pop()!, d.pop()!]
    const dl = [d.pop()!, d.pop()!]
    setDeck(d)
    setPlayer(p)
    setDealer(dl)
    setPhase('playing')
    setMsg('')
    if (handValue(p) === 21) resolve(p, dl, d, 'blackjack')
  }

  const resolve = (p: Card[], dl: Card[], d: Card[], trigger: string) => {
    let dealerHand = [...dl]
    const remaining = [...d]
    while (handValue(dealerHand) < 17) dealerHand.push(remaining.pop()!)
    setDealer(dealerHand)
    setDeck(remaining)
    setPhase('over')

    const pv = handValue(p), dv = handValue(dealerHand)
    if (trigger === 'bust') {
      setMsg('💥 Bust! You went over 21.')
    } else if (trigger === 'blackjack') {
      addBalance(parseFloat((betAmount * 2.5).toFixed(2)))
      setMsg(`🃏 Blackjack! Won 🪙${(betAmount * 2.5).toFixed(2)}!`)
    } else if (dv > 21) {
      addBalance(betAmount * 2)
      setMsg(`🎉 Dealer busted! You win 🪙${betAmount * 2}!`)
    } else if (pv > dv) {
      addBalance(betAmount * 2)
      setMsg(`🎉 You win ${pv} vs ${dv}! Won 🪙${betAmount * 2}!`)
    } else if (pv === dv) {
      addBalance(betAmount)
      setMsg(`🤝 Push! ${pv} = ${dv}. Bet returned.`)
    } else {
      setMsg(`💀 Dealer wins ${dv} vs ${pv}. You lost!`)
    }
  }

  const hit = () => {
    const newCard = deck[deck.length - 1]
    const newDeck = deck.slice(0, -1)
    const newPlayer = [...player, newCard]
    setPlayer(newPlayer)
    setDeck(newDeck)
    if (handValue(newPlayer) > 21) {
      setDealer(d => { resolve(newPlayer, dealer, newDeck, 'bust'); return d })
      setPhase('over')
    }
  }

  const stand = () => resolve(player, dealer, deck, 'stand')

  const pv = handValue(player)
  const dv = handValue(dealer)

  return (
    <div style={{ padding: 28, maxWidth: 700, margin: '0 auto' }}>
      <h1 style={{ margin: '0 0 24px', fontSize: 26, fontWeight: 800 }}>🃏 Blackjack</h1>

      <div style={{ background: 'radial-gradient(ellipse at center, #0F4C2A 0%, #0A3020 100%)', border: '2px solid #1E5C35', borderRadius: 24, padding: 32, marginBottom: 24, minHeight: 320 }}>
        {/* Dealer */}
        <div style={{ marginBottom: 28 }}>
          <div style={{ fontSize: 12, color: '#4CAF50', textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 12 }}>
            Dealer {phase === 'over' ? `— ${dv}` : phase === 'playing' ? '— ?' : ''}
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {dealer.map((c, i) => <CardEl key={i} card={c} hidden={phase === 'playing' && i === 1} />)}
            {dealer.length === 0 && <div style={{ color: '#4A5568', fontSize: 14 }}>Waiting for deal...</div>}
          </div>
        </div>

        {/* Divider */}
        <div style={{ borderTop: '1px solid #1E5C35', margin: '0 0 28px' }} />

        {/* Player */}
        <div>
          <div style={{ fontSize: 12, color: '#4CAF50', textTransform: 'uppercase', letterSpacing: 1.5, marginBottom: 12 }}>
            You {phase !== 'idle' ? `— ${pv}` : ''}
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {player.map((c, i) => <CardEl key={i} card={c} />)}
            {player.length === 0 && <div style={{ color: '#4A5568', fontSize: 14 }}>No cards yet</div>}
          </div>
        </div>
      </div>

      {/* Message */}
      {msg && (
        <div style={{ background: msg.includes('win') || msg.includes('Won') || msg.includes('Blackjack') ? '#00E67615' : msg.includes('Push') ? '#F7C94815' : '#FF416415', border: `1px solid ${msg.includes('win') || msg.includes('Won') || msg.includes('Blackjack') ? '#00E67630' : msg.includes('Push') ? '#F7C94830' : '#FF416430'}`, borderRadius: 12, padding: 16, fontSize: 16, fontWeight: 700, textAlign: 'center', marginBottom: 20, color: msg.includes('win') || msg.includes('Won') || msg.includes('Blackjack') ? '#00E676' : msg.includes('Push') ? '#F7C948' : '#FF4164' }}>
          {msg}
        </div>
      )}

      {/* Controls */}
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
        <div style={{ flex: 1 }}>
          <label style={{ fontSize: 12, color: '#8892A4', display: 'block', marginBottom: 6 }}>Bet Amount</label>
          <input type="number" value={betAmount} onChange={e => setBetAmount(Number(e.target.value))} disabled={phase === 'playing'} min={1}
            style={{ width: '100%', background: '#1A1D27', border: '1px solid #2A2F45', borderRadius: 8, padding: '10px 14px', color: '#E2E8F0', fontSize: 16, boxSizing: 'border-box', opacity: phase === 'playing' ? 0.5 : 1 }} />
        </div>
        {phase !== 'playing' && (
          <button onClick={dealCards}
            style={{ padding: '12px 32px', borderRadius: 12, border: 'none', cursor: 'pointer', background: 'linear-gradient(135deg, #00E676, #00BFA5)', color: '#000', fontWeight: 800, fontSize: 18 }}>
            🃏 Deal
          </button>
        )}
        {phase === 'playing' && (
          <>
            <button onClick={hit} style={{ padding: '12px 24px', borderRadius: 12, border: 'none', cursor: 'pointer', background: '#A78BFA', color: '#000', fontWeight: 800, fontSize: 16 }}>Hit</button>
            <button onClick={stand} style={{ padding: '12px 24px', borderRadius: 12, border: 'none', cursor: 'pointer', background: '#FB923C', color: '#000', fontWeight: 800, fontSize: 16 }}>Stand</button>
          </>
        )}
      </div>
    </div>
  )
}
