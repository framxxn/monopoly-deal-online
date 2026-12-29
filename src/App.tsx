import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crown, Plus, Play, BookOpen, Users, Wifi, ArrowRight, Coins, Layers, ShieldCheck,
} from 'lucide-react';
import {
  createGame, draw, bankCard, placeProperty, endTurn, getCompletedSets, rearrangeWild,
  playAction, placeBuilding, discardCard, startForcedDeal, resolvePendingAction,
} from './game/engine';
import { acceptJustSayNo, calculateRent, payPending, playJustSayNo, startPaymentAction, startRent } from './game/transactions';
import { deckComposition } from './game/deck';
import type { GameState, Suit } from './game/types';

interface OnlineCredentials { code: string; playerId: string; token: string; isHost: boolean; }
interface OnlineSnapshot { type: 'snapshot'; selfPlayerId: string; room: { code: string; phase: 'lobby'|'playing'|'finished'; hostId: string; players: Array<{id:string;name:string;isHost:boolean;connected:boolean}> }; game: GameState | null; }

const SUITS: Suit[] = [
  'Brown', 'Light Blue', 'Pink', 'Orange', 'Red', 'Yellow', 'Green',
  'Dark Blue', 'Railroad', 'Utility',
];

export default function App() {
  const [game, setGame] = useState<GameState | null>(null);
  const [credentials, setCredentials] = useState<OnlineCredentials | null>(null);
  const [roomSnapshot, setRoomSnapshot] = useState<OnlineSnapshot['room'] | null>(null);
  const [roomCodeInput, setRoomCodeInput] = useState(() => new URLSearchParams(window.location.search).get('room')?.toUpperCase() ?? '');
  const [onlineStatus, setOnlineStatus] = useState('Offline');
  const [onlineBusy, setOnlineBusy] = useState(false);
  const socketRef = useRef<WebSocket | null>(null);
  const [name, setName] = useState('You');
  const [opponent, setOpponent] = useState('Friend');
  const [notice, setNotice] = useState('Create a local table to preview the game flow. Online rooms are not connected yet.');
  const [tab, setTab] = useState<'table' | 'rules'>('table');
  const [selected, setSelected] = useState<string | null>(null);
  const [chosenSuit, setChosenSuit] = useState<Suit>('Brown');
  const [targetId, setTargetId] = useState('');
  const [targetPropertyId, setTargetPropertyId] = useState('');
  const [ownPropertyId, setOwnPropertyId] = useState('');
  const [doubleRentIds, setDoubleRentIds] = useState<string[]>([]);
  const [paymentSelection, setPaymentSelection] = useState<string[]>([]);
  const comp = useMemo(deckComposition, []);
  const me = game?.players.find(p => p.id === credentials?.playerId) ?? game?.players[game.currentPlayer];
  const currentPlayer = game?.players[game.currentPlayer];
  const isMyTurn = !credentials || currentPlayer?.id === credentials.playerId;
  const selectedCard = me?.hand.find(c => c.instanceId === selected);
  const opponents = game?.players.filter(p => p.id !== me?.id) ?? [];
  const target = opponents.find(p => p.id === targetId) ?? opponents[0];
  const pendingPayerId = game?.pending?.type === 'pay'
    ? (credentials ? (game.pending.targetIds.includes(credentials.playerId) ? credentials.playerId : undefined) : game.pending.targetIds[0])
    : undefined;
  const pendingPayer = pendingPayerId ? game?.players.find(p => p.id === pendingPayerId) : undefined;
  const counterResponder = game?.pending?.type === 'counter'
    ? game.players.find(p => p.id === game.pending!.counterResponseId)
    : undefined;
  const canRespondToCounter = !!counterResponder && (!credentials || counterResponder.id === credentials.playerId);
  const counterCard = canRespondToCounter ? counterResponder?.hand.find(c => c.effect === 'just-say-no') : undefined;
  const pendingActionTarget = game?.pending && ['steal', 'swap', 'deal-breaker'].includes(game.pending.type)
    ? game.players.find(p => p.id === game.pending!.targetIds[0])
    : undefined;
  const canRespondToPropertyAction = !!pendingActionTarget && (!credentials || pendingActionTarget.id === credentials.playerId);
  const pendingActionCounterCard = canRespondToPropertyAction ? pendingActionTarget?.hand.find(c => c.effect === 'just-say-no') : undefined;
  const paymentAssets = pendingPayer ? [...pendingPayer.bank, ...pendingPayer.properties].filter(card => card.value > 0) : [];
  const paymentCounterCard = pendingPayer && (!credentials || pendingPayer.id === credentials.playerId) ? pendingPayer.hand.find(c => c.effect === 'just-say-no') : undefined;
  const rentSuitOptions = selectedCard?.kind === 'rent'
    ? (selectedCard.suits ?? []).filter(s => SUITS.includes(s))
    : [];
  const effectiveRentSuit = rentSuitOptions.includes(chosenSuit) ? chosenSuit : (rentSuitOptions[0] ?? 'Brown');
  const needsSingleRentTarget = selectedCard?.kind === 'rent' && (selectedCard.suits?.length ?? 0) > 2;
  const availableDoubles = me?.hand.filter(c => c.effect === 'double-rent' && c.instanceId !== selected) ?? [];

  function act(fn: () => GameState, onlineCommand?: Record<string, unknown>) {
    if (credentials) {
      const socket = socketRef.current;
      if (!socket || socket.readyState !== WebSocket.OPEN || !onlineCommand) {
        setNotice('Your online connection is not ready. Reconnect and try again.');
        return;
      }
      socket.send(JSON.stringify({ type: 'action', token: credentials.token, ...onlineCommand }));
      setNotice('Move sent to the game room…');
      setSelected(null);
      setPaymentSelection([]);
      setDoubleRentIds([]);
      return;
    }
    try {
      if (!game) return;
      setGame(fn());
      setNotice('Move accepted.');
      setSelected(null);
      setPaymentSelection([]);
      setDoubleRentIds([]);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Move rejected.');
    }
  }

  async function enterOnlineRoom(mode: 'create' | 'join') {
    setOnlineBusy(true);
    try {
      const code = roomCodeInput.trim().toUpperCase();
      const endpoint = mode === 'create' ? '/api/rooms' : `/api/rooms/${encodeURIComponent(code)}/join`;
      const result = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await result.json() as OnlineCredentials & { error?: string };
      if (!result.ok) throw new Error(data.error || 'Could not enter the room.');
      setGame(null);
      setCredentials(data);
      setRoomSnapshot(null);
      setNotice(mode === 'create' ? 'Room created. Share the code with your friends.' : 'Joined the room.');
      window.history.replaceState({}, '', `?room=${data.code}`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Online room request failed.');
    } finally {
      setOnlineBusy(false);
    }
  }

  function sendStartGame() {
    const socket = socketRef.current;
    if (!credentials || !socket || socket.readyState !== WebSocket.OPEN) {
      setNotice('Connect to the room before starting.');
      return;
    }
    socket.send(JSON.stringify({ type: 'start-game', token: credentials.token }));
  }

  function leaveOnlineRoom() {
    socketRef.current?.close();
    socketRef.current = null;
    setCredentials(null);
    setRoomSnapshot(null);
    setGame(null);
    setOnlineStatus('Offline');
    window.history.replaceState({}, '', window.location.pathname);
    setNotice('You left the online room.');
  }

  useEffect(() => {
    if (!credentials) return;
    let disposed = false;
    let retryCount = 0;
    let retryTimer = 0;
    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${protocol}//${window.location.host}/api/rooms/${credentials.code}/ws?playerId=${encodeURIComponent(credentials.playerId)}&token=${encodeURIComponent(credentials.token)}`);
      socketRef.current = socket;
      setOnlineStatus(retryCount ? 'Reconnecting…' : 'Connecting…');
      socket.onopen = () => { retryCount = 0; setOnlineStatus('Connected'); };
      socket.onmessage = event => {
        try {
          const message = JSON.parse(String(event.data)) as OnlineSnapshot | {type:'error';message:string};
          if (message.type === 'snapshot') {
            setRoomSnapshot(message.room);
            setGame(message.game);
          } else if (message.type === 'error') {
            setNotice(message.message);
          }
        } catch {
          setNotice('Received an invalid message from the game room.');
        }
      };
      socket.onclose = () => {
        if (disposed) return;
        setOnlineStatus('Disconnected');
        if (retryCount < 5) {
          retryCount += 1;
          retryTimer = window.setTimeout(connect, Math.min(1000 * (2 ** (retryCount - 1)), 10000));
        }
      };
      socket.onerror = () => setOnlineStatus('Connection issue');
    };
    connect();
    return () => {
      disposed = true;
      window.clearTimeout(retryTimer);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [credentials]);

  function start() {
    try {
      setCredentials(null); setRoomSnapshot(null); setGame(createGame([name, opponent]));
      setNotice('New local game started.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not start the game.');
    }
  }

  return (
    <main className="shell">
      <header className="top">
        <div className="brand">
          <div className="brandmark">D</div>
          <div><b>DEAL TABLE</b><small>THE PROPERTY TRADING CARD GAME</small></div>
        </div>
        <div className="topright">
          <span className="live"><i /> {credentials ? `ONLINE · ${onlineStatus}` : 'LOCAL TABLE'}</span>
          <button className="ghost" onClick={() => setTab(tab === 'table' ? 'rules' : 'table')}>
            <BookOpen size={16} /> How to play
          </button>
        </div>
      </header>

      {!game && credentials ? (
        <section className="hero online-lobby">
          <div className="eyebrow">PRIVATE GAME ROOM</div>
          <h1>Room <em>{credentials.code}</em></h1>
          <p>Share this six-character code with friends. Up to five players can join this room.</p>
          <div className="room-code">{credentials.code}</div>
          <div className="room-actions">
            <button className="primary" onClick={() => void navigator.clipboard.writeText(`${window.location.origin}?room=${credentials.code}`)}>Copy invite link</button>
            <button className="ghost" onClick={() => void navigator.clipboard.writeText(credentials.code)}>Copy room code</button>
          </div>
          <div className="room-roster">
            <b>PLAYERS · {roomSnapshot?.players.length ?? 0}/5</b>
            {(roomSnapshot?.players ?? []).map(player => (
              <div key={player.id}><span>{player.name}{player.isHost ? ' · HOST' : ''}{player.id === credentials.playerId ? ' · YOU' : ''}</span><small>{player.connected ? 'CONNECTED' : 'WAITING'}</small></div>
            ))}
          </div>
          <p className="muted">Connection: {onlineStatus}</p>
          {credentials.isHost && <button className="primary" disabled={onlineStatus !== 'Connected' || (roomSnapshot?.players.length ?? 0) < 2} onClick={sendStartGame}><Play size={16} /> Start online game</button>}
          <button className="ghost" onClick={leaveOnlineRoom}>Leave room</button>
        </section>
      ) : !game ? (
        <section className="hero">
          <div className="eyebrow">A CLASSIC GAME NIGHT, REIMAGINED</div>
          <h1>Make your move.<br /><em>Make your fortune.</em></h1>
          <p>Play a local table or create a private online room. Invite friends with a six-character code and play in real time.</p>
          <div className="setup">
            <label>Your name<input value={name} onChange={e => setName(e.target.value)} maxLength={18} /></label>
            <label>Friend's name<input value={opponent} onChange={e => setOpponent(e.target.value)} maxLength={18} /></label>
            <button className="primary" onClick={start}><Play size={17} fill="currentColor" /> Start local game <ArrowRight size={17} /></button>
            <button className="ghost" disabled={onlineBusy} onClick={() => void enterOnlineRoom('create')}>Create online room</button>
            <label>Room code<input value={roomCodeInput} onChange={e => setRoomCodeInput(e.target.value.toUpperCase().slice(0,6))} placeholder="6-character code" maxLength={6} /></label>
            <button className="ghost" disabled={onlineBusy || roomCodeInput.trim().length !== 6} onClick={() => void enterOnlineRoom('join')}>Join online room</button>
          </div>
          <div className="features">
            <span><ShieldCheck /> Rules-engine foundation</span>
            <span><Users /> 2–5 player rules</span>
            <span><Wifi /> Multiplayer planned</span>
          </div>
          <div className="deckinfo">
            <b>{comp.playable} playable cards</b>
            <span>106 playing cards plus 4 quick-reference cards in the standard 110-card pack</span>
          </div>
        </section>
      ) : (
        <>
          <section className="gamehead">
            <div>
              <div className="eyebrow">GAME {game.id.toUpperCase()}</div>
              <h2>{game.phase === 'finished' ? 'Game complete' : pendingPayer ? `${pendingPayer.name} must pay` : counterResponder ? `${counterResponder.name} may respond` : `${currentPlayer?.name ?? 'Player'}’s turn`}</h2>
              <p>{game.pending ? `Payment due: ${game.pending.amount ?? 0}M · ${game.pending.targetIds.length} player(s) remaining` : `Turn ${game.turn} · ${game.playsThisTurn}/3 plays used`}</p>
            </div>
            <div className="actions">
              <button className="ghost" onClick={() => setTab('rules')}><BookOpen size={16} /> Rules</button>
              <button className="primary small" disabled={!isMyTurn || !!game.pending || game.phase !== 'playing'} onClick={() => act(() => draw(game, me!.id), {action:'draw'})}>Draw cards</button>
              <button className="ghost" disabled={!isMyTurn || !!game.pending || game.phase !== 'playing'} onClick={() => act(() => endTurn(game, me!.id), {action:'end-turn'})}>End turn <ArrowRight size={15} /></button>
            </div>
          </section>

          <section className="table">
            <div className="opponents">
              {[...game.players].sort((a, b) => Number(a.id === me?.id) - Number(b.id === me?.id)).map((p, i) => (
                <article className={`player ${p.id === me?.id ? 'self-player' : 'opponent-player'} ${p.id === game.players[game.currentPlayer]?.id ? 'active' : ''}`} key={p.id}>
                  <div className="playerhead">
                    <div className="avatar">{p.name.slice(0, 1).toUpperCase()}</div>
                    <div><b>{p.name}</b><small>{i === game.currentPlayer ? 'ACTIVE PLAYER' : 'OPPONENT'}</small></div>
                    <span className="count">{p.handCount ?? p.hand.length} cards</span>
                  </div>
                  <div className="zones">
                    <div><small>BANK</small><b><Coins size={14} />{p.bank.reduce((n, c) => n + c.value, 0)}M</b></div>
                    <div><small>PROPERTIES</small><b><Layers size={14} />{p.properties.length}</b></div>
                    <div><small>SETS</small><b><Crown size={14} />{getCompletedSets(p).length}/3</b></div>
                  </div>
                  <div className="tableau">
                    <div className="tableau-zone">
                      <div className="zone-heading"><span>BANK</span><b>{p.bank.reduce((n, c) => n + c.value, 0)}M</b></div>
                      <div className="tableau-cards money-cards">
                        {p.bank.length ? p.bank.map(c => <div key={c.instanceId} className="table-card bank-note"><small>MONEY</small><b>{c.value}M</b><span>{c.name}</span></div>) : <span className="empty">No money banked</span>}
                      </div>
                    </div>
                    <div className="tableau-zone">
                      <div className="zone-heading"><span>PROPERTIES</span><b>{p.properties.length} cards · {getCompletedSets(p).length}/3 sets</b></div>
                      <div className="tableau-cards property-cards">
                        {p.properties.length ? p.properties.map(c => {
                          const suit = c.assignedSuit ?? c.suits?.[0] ?? 'Wild';
                          const colour = suit.toLowerCase().replaceAll(' ', '-');
                          return <div key={c.instanceId} className={`table-card property-note suit-${colour} ${c.kind === 'building' ? 'building-note' : ''}`}><small>{suit.toUpperCase()}</small><b>{c.name}</b><span>{c.kind === 'building' ? 'IMPROVEMENT' : 'PROPERTY'}</span><i>{c.value}M</i></div>;
                        }) : <span className="empty">No properties placed yet</span>}
                      </div>
                    </div>
                  </div>
                  {i === game.currentPlayer && p.id === me?.id && isMyTurn && p.properties.some(c => c.kind === 'wild') && !game.pending && (
                    <div className="wild-tools">
                      <small>MOVE A WILD PROPERTY (FREE ON YOUR TURN)</small>
                      {p.properties.filter(c => c.kind === 'wild').map(c => (
                        <div className="wild-tool" key={c.instanceId}>
                          <span>{c.name} · currently {c.assignedSuit ?? 'unassigned'}</span>
                          <select
                            aria-label={`Move ${c.name} to colour`}
                            value={c.assignedSuit ?? c.suits?.[0] ?? 'Brown'}
                            onChange={e => act(() => rearrangeWild(game, p.id, c.instanceId, e.target.value as Suit), {action:'rearrange-wild',cardId:c.instanceId,suit:e.target.value})}
                          >
                            {SUITS.filter(s => c.suits?.includes(s)).map(s => <option key={s}>{s}</option>)}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>

            <div className="piles">
              <div className="pile"><div className="back">DEAL<br />TABLE</div><b>DRAW PILE</b><small>{game.deckCount ?? game.deck.length} cards</small></div>
              <div className="pile discard"><div className="emptycard">{game.discard.at(-1)?.name || '—'}</div><b>DISCARD PILE</b><small>{game.discard.length} cards</small></div>
            </div>

            {pendingActionTarget && game.pending && canRespondToPropertyAction && (
              <section className="playbar paymentbar">
                <div>
                  <b>{pendingActionTarget.name}: respond to {game.pending.card.name}</b>
                  <span>This action affects your properties. Accept it to resolve the action, or use Just Say No to cancel it.</span>
                </div>
                <div className="paymentactions">
                  {pendingActionCounterCard && <button className="primary small" onClick={() => act(() => playJustSayNo(game, pendingActionTarget.id, pendingActionCounterCard.instanceId), {action:'just-say-no',cardId:pendingActionCounterCard.instanceId})}>Play Just Say No</button>}
                  <button className="ghost small" onClick={() => act(() => resolvePendingAction(game, pendingActionTarget.id), {action:'resolve-action'})}>Accept and resolve</button>
                </div>
              </section>
            )}

            {game.pending?.type === 'counter' && counterResponder && canRespondToCounter && (
              <section className="playbar paymentbar">
                <div>
                  <b>{counterResponder.name}: Just Say No response</b>
                  <span>{counterResponder.id === game.pending.actorId ? 'You can counter the latest Just Say No.' : 'You can counter again or accept the cancellation.'} The response chain currently has {game.pending.counterCount ?? 1} card(s).</span>
                </div>
                <div className="paymentactions">
                  {counterCard && <button className="primary small" onClick={() => act(() => playJustSayNo(game, counterResponder.id, counterCard.instanceId), {action:'just-say-no',cardId:counterCard.instanceId})}>Play Just Say No</button>}
                  <button className="ghost small" onClick={() => act(() => acceptJustSayNo(game, counterResponder.id), {action:'accept-counter'})}>Accept response</button>
                </div>
              </section>
            )}

            {game.pending?.type === 'pay' && credentials && !pendingPayer ? (
              <section className="playbar paymentbar"><b>Waiting for payment</b><span>Waiting for {game.pending.targetIds.map(id => game.players.find(p => p.id === id)?.name ?? 'a player').join(', ')} to settle this request.</span></section>
            ) : game.pending?.type === 'pay' && pendingPayer ? (
              <section className="playbar paymentbar">
                <div>
                  <b>{pendingPayer.name}, choose your payment</b>
                  <span>{game.players.find(p => p.id === game.pending!.actorId)?.name} is owed {game.pending.amount}M. Pay with Bank or tabled property cards, not your hand. No change is returned.</span>
                </div>
                <div className="paymentchoices">
                  {paymentAssets.map(card => (
                    <label key={card.instanceId}>
                      <input
                        type="checkbox"
                        checked={paymentSelection.includes(card.instanceId)}
                        onChange={e => setPaymentSelection(current => e.target.checked
                          ? [...current, card.instanceId]
                          : current.filter(id => id !== card.instanceId))}
                      />
                      {card.name} · {card.value}M · {card.kind === 'building' ? 'Improvement' : card.kind === 'property' || card.kind === 'wild' ? 'Property' : 'Bank'}
                    </label>
                  ))}
                  {!paymentAssets.length && <span>No assets available. Confirm to resolve the unpaid amount.</span>}
                </div>
                <div className="paymentactions">
                  {paymentCounterCard && <button className="ghost small" onClick={() => act(() => playJustSayNo(game, pendingPayer.id, paymentCounterCard.instanceId), {action:'just-say-no',cardId:paymentCounterCard.instanceId})}>Play Just Say No</button>}
                  <button className="ghost small" onClick={() => setPaymentSelection(paymentAssets.map(c => c.instanceId))}>Select all assets</button>
                  <button className="primary small" onClick={() => act(() => payPending(game, pendingPayer.id, paymentSelection), {action:'pay',cardIds:paymentSelection})}>Confirm payment</button>
                </div>
              </section>
            ) : null}

            <div className="handarea">
              <div className="handtitle">
                <div><small>{game.pending ? 'ACTION PAUSED FOR PAYMENT' : 'ACTIVE HAND'}</small><h3>{me?.hand.length} cards</h3></div>
                <span>{game.pending ? 'Resolve the pending payment above' : 'Select a card to choose an action'}</span>
              </div>
              <div className="hand">
                {me?.hand.map(c => (
                  <button key={c.instanceId} disabled={!isMyTurn || !!game.pending || game.phase !== 'playing'} onClick={() => setSelected(selected === c.instanceId ? null : c.instanceId)} className={`playing-card ${c.kind} ${c.kind === 'property' ? `card-${c.suits?.[0]?.toLowerCase().replaceAll(' ', '-')}` : ''} ${c.kind === 'wild' ? 'card-wild' : ''} ${c.kind === 'rent' ? 'card-rent' : ''} ${c.kind === 'money' ? 'card-money' : ''} ${selected === c.instanceId ? 'chosen' : ''}`}>
                    <span className="card-ribbon">{c.kind === 'property' ? c.suits?.[0] : c.kind === 'wild' ? 'WILD PROPERTY' : c.kind === 'money' ? 'MONEY' : c.kind === 'rent' ? 'RENT' : c.kind === 'building' ? 'IMPROVEMENT' : 'ACTION'}</span>
                    <span className="card-brand">DEAL</span>
                    <strong>{c.name}</strong>
                    <span className="card-value">{c.value ? `${c.value}M` : c.suits?.join('  /  ') || 'ACTION'}</span>
                    <i>{c.text}</i>
                    <span className="card-corner">{c.value ? `${c.value}M` : '★'}</span>
                  </button>
                ))}
              </div>

              {selected && selectedCard && !game.pending && (
                <div className="playbar">
                  <span>Selected: <b>{selectedCard.name}</b></span>

                  {selectedCard.kind === 'wild' && (
                    <select value={chosenSuit} onChange={e => setChosenSuit(e.target.value as Suit)}>
                      {SUITS.filter(s => selectedCard.suits?.includes(s)).map(s => <option key={s}>{s}</option>)}
                    </select>
                  )}

                  {(selectedCard.effect === 'sly-deal' || selectedCard.effect === 'deal-breaker' || selectedCard.effect === 'forced-deal') && (
                    <>
                      <select value={targetId || target?.id || ''} onChange={e => { setTargetId(e.target.value); setTargetPropertyId(''); }}>
                        {opponents.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                      {selectedCard.effect === 'forced-deal' && (
                        <select value={ownPropertyId} onChange={e => setOwnPropertyId(e.target.value)}>
                          <option value="">Choose your property to swap</option>
                          {me?.properties.filter(c => c.kind === 'property' || c.kind === 'wild').map(c => <option key={c.instanceId} value={c.instanceId}>{c.name}{c.assignedSuit ? ` · ${c.assignedSuit}` : ''}</option>)}
                        </select>
                      )}
                      <select value={targetPropertyId} onChange={e => setTargetPropertyId(e.target.value)}>
                        <option value="">Choose target property</option>
                        {target?.properties.filter(c => c.kind === 'property' || c.kind === 'wild').map(c => (
                          <option key={c.instanceId} value={c.instanceId}>{c.name}{c.assignedSuit ? ` · ${c.assignedSuit}` : ''}</option>
                        ))}
                      </select>
                    </>
                  )}

                  {selectedCard.effect === 'debt-collector' && (
                    <select value={targetId || target?.id || ''} onChange={e => setTargetId(e.target.value)}>
                      {opponents.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  )}

                  {selectedCard.kind === 'rent' && (
                    <>
                      <select value={effectiveRentSuit} onChange={e => setChosenSuit(e.target.value as Suit)}>
                        {rentSuitOptions.map(s => <option key={s}>{s}</option>)}
                      </select>
                      {needsSingleRentTarget && (
                        <select value={targetId || target?.id || ''} onChange={e => setTargetId(e.target.value)}>
                          {opponents.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                      )}
                      {!!availableDoubles.length && (
                        <div className="double-rent-options">
                          {availableDoubles.map(c => (
                            <label key={c.instanceId}>
                              <input
                                type="checkbox"
                                checked={doubleRentIds.includes(c.instanceId)}
                                disabled={doubleRentIds.length >= 2 && !doubleRentIds.includes(c.instanceId)}
                                onChange={e => setDoubleRentIds(current => e.target.checked
                                  ? [...current, c.instanceId]
                                  : current.filter(id => id !== c.instanceId))}
                              />
                              Double the Rent
                            </label>
                          ))}
                        </div>
                      )}
                      <span>Rent: {calculateRent(game, me!.id, effectiveRentSuit) * (2 ** doubleRentIds.length)}M per payer</span>
                      <button className="primary small" onClick={() => act(() => startRent(game, me!.id, selected, effectiveRentSuit, needsSingleRentTarget ? (target?.id) : undefined, doubleRentIds), {action:'rent',cardId:selected,suit:effectiveRentSuit,targetId:needsSingleRentTarget ? target?.id : undefined,doubleRentCardIds:doubleRentIds})}>Play Rent</button>
                    </>
                  )}

                  {(selectedCard.kind === 'money' || selectedCard.kind === 'rent' || selectedCard.kind === 'action' || selectedCard.kind === 'building' || (selectedCard.kind === 'wild' && selectedCard.value > 0)) && (
                    <button className="primary small" onClick={() => act(() => bankCard(game, me!.id, selected), {action:'bank',cardId:selected})}>Bank</button>
                  )}

                  {(selectedCard.kind === 'property' || selectedCard.kind === 'wild') && (
                    <button className="primary small" onClick={() => act(() => placeProperty(game, me!.id, selected, selectedCard.kind === 'wild' ? chosenSuit : undefined), {action:'place-property',cardId:selected,suit:selectedCard.kind === 'wild' ? chosenSuit : undefined})}>Place property</button>
                  )}

                  {selectedCard.kind === 'building' && (
                    <>
                      <select value={chosenSuit} onChange={e => setChosenSuit(e.target.value as Suit)}>
                        {SUITS.filter(s => s !== 'Railroad' && s !== 'Utility').map(s => <option key={s}>{s}</option>)}
                      </select>
                      <button className="primary small" onClick={() => act(() => placeBuilding(game, me!.id, selected, chosenSuit), {action:'place-building',cardId:selected,suit:chosenSuit})}>Place building</button>
                    </>
                  )}

                  {selectedCard.effect === 'pass-go' && <button className="primary small" onClick={() => act(() => playAction(game, me!.id, selected), {action:'play-action',cardId:selected})}>Play Pass Go</button>}

                  {(selectedCard.effect === 'sly-deal' || selectedCard.effect === 'deal-breaker') && (
                    <button className="primary small" disabled={!targetPropertyId} onClick={() => act(() => playAction(game, me!.id, selected, target?.id, targetPropertyId), {action:'play-action',cardId:selected,targetId:target?.id,targetPropertyId})}>Play action</button>
                  )}

                  {selectedCard.effect === 'forced-deal' && (
                    <button className="primary small" disabled={!targetPropertyId || !ownPropertyId} onClick={() => act(() => startForcedDeal(game, me!.id, selected, ownPropertyId, target?.id ?? '', targetPropertyId), {action:'forced-deal',cardId:selected,ownPropertyId,targetId:target?.id,targetPropertyId})}>Play Forced Deal</button>
                  )}

                  {(selectedCard.effect === 'birthday' || selectedCard.effect === 'debt-collector') && (
                    <button className="primary small" onClick={() => act(() => startPaymentAction(game, me!.id, selected, selectedCard.effect === 'debt-collector' ? target?.id : undefined), {action:'payment-action',cardId:selected,targetId:selectedCard.effect === 'debt-collector' ? target?.id : undefined})}>Play action</button>
                  )}

                  {me!.hand.length > 7 && <button className="ghost small" onClick={() => act(() => discardCard(game, me!.id, selected), {action:'discard',cardId:selected})}>Discard</button>}
                </div>
              )}
            </div>
          </section>

          <div className="notice">{notice}</div>
          <div className="log"><b>GAME ACTIVITY</b>{game.log.slice(-5).reverse().map((line, i) => <p key={i}>{line}</p>)}</div>
          <button className="restart" onClick={() => { setGame(null); if (credentials) leaveOnlineRoom(); setNotice('Ready for another game.'); }}><Plus size={15} /> New game</button>
        </>
      )}

      {tab === 'rules' && (
        <div className="modalback" onClick={() => setTab('table')}>
          <section className="modal" onClick={e => e.stopPropagation()}>
            <button className="close" onClick={() => setTab('table')}>×</button>
            <div className="eyebrow">QUICK RULEBOOK</div><h2>How to play</h2>
            <ol>
              <li>Deal five cards to each player. On your turn, draw two cards; if you begin with no cards, draw five.</li>
              <li>Play up to three cards: bank money/action cards, lay properties, or play action cards.</li>
              <li>Build three complete property sets of different colours to win.</li>
              <li>Pay debts with cards already on the table: Bank cards, properties, or a combination. Never pay from your hand. No change is returned.</li>
              <li>Wild properties can represent one of their printed colours and can be rearranged on your turn.</li>
              <li>Rent cards charge rent for the selected colour. Two-colour Rent charges all opponents; multicolour Rent targets one opponent. Double the Rent doubles a Rent card.</li>
              <li>House and Hotel add rent to complete non-Railroad/non-Utility sets. A Hotel requires a House.</li>
            </ol>
            <p className="muted">Play is still being refined; this quick guide is a practical summary of the implemented card mechanics.</p>
          </section>
        </div>
      )}

      <footer>DEAL TABLE <span>Independent fan-made implementation · Not affiliated with Hasbro</span></footer>
    </main>
  );
}
