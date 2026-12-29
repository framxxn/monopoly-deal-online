import { createDeck } from './deck';
import type { Card, GameState, Player, Suit } from './types';

export const SET_SIZE: Record<Suit, number> = {
  Brown: 2, 'Light Blue': 3, Pink: 3, Orange: 3, Red: 3,
  Yellow: 3, Green: 3, 'Dark Blue': 2, Railroad: 4, Utility: 2,
};
const uid = () => Math.random().toString(36).slice(2, 10);
const clone = <T,>(value: T): T => structuredClone(value);
const current = (s: GameState) => s.players[s.currentPlayer];
const player = (s: GameState, id: string) => {
  const found = s.players.find(p => p.id === id);
  if (!found) throw new Error('Player not found.');
  return found;
};
const assertTurn = (s: GameState, id: string) => {
  if (s.phase !== 'playing') throw new Error('Game is not active.');
  if (current(s).id !== id) throw new Error('It is not your turn.');
};
const assertDrawn = (s: GameState) => { if (!s.hasDrawn) throw new Error('Draw before playing cards.'); };
const assertPlay = (s: GameState) => { if (s.playsThisTurn >= 3) throw new Error('You have used all three plays this turn.'); };
const consumePlay = (s: GameState) => { s.playsThisTurn += 1; };
const take = (hand: Card[], id: string) => {
  const index = hand.findIndex(c => c.instanceId === id);
  if (index < 0) throw new Error('Card is not in your hand.');
  return hand.splice(index, 1)[0];
};
const shuffle = <T,>(items: T[]) => {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
};
function drawInto(s: GameState, p: Player, count: number) {
  for (let i = 0; i < count; i++) {
    if (!s.deck.length && s.discard.length) { s.deck = s.discard.splice(0); shuffle(s.deck); }
    const card = s.deck.pop();
    if (!card) break;
    p.hand.push(card);
  }
}
function finishIfNeeded(s: GameState) {
  const w = winner(s);
  if (w) { s.phase = 'finished'; s.winnerId = w.id; s.log.push(`${w.name} wins with three different complete property sets!`); }
  return s;
}
function setForCard(card: Card): Suit | undefined {
  return card.assignedSuit ?? (card.kind === 'wild' ? undefined : card.suits?.[0]);
}
function cardsInSet(p: Player, suit: Suit) {
  return p.properties.filter(c => (c.kind === 'property' || c.kind === 'wild') && setForCard(c) === suit);
}
function isEveryColorWild(card: Card) {
  return card.kind === 'wild' && (card.suits?.length ?? 0) >= 10;
}
function isCompleteSet(p: Player, suit: Suit) {
  const cards = cardsInSet(p, suit);
  return cards.length >= SET_SIZE[suit] && cards.some(card => !isEveryColorWild(card));
}
export function createGame(names: string[], random: () => number = Math.random): GameState {
  if (names.length < 2 || names.length > 5) throw new Error('A game needs 2–5 players.');
  const deck = createDeck(random);
  const players: Player[] = names.map(name => ({
    id: uid(), name: name.trim() || 'Player', hand: [], bank: [], properties: [], connected: true,
  }));
  players.forEach(p => p.hand.push(...deck.splice(0, 5)));
  return {
    id: uid(), players, deck, discard: [], currentPlayer: 0, turn: 1,
    playsThisTurn: 0, hasDrawn: false, phase: 'playing',
    log: ['Game started. Each player received five cards.'],
  };
}
export function draw(state: GameState, playerId: string): GameState {
  const s = clone(state); assertTurn(s, playerId);
  if (s.hasDrawn) throw new Error('You have already drawn this turn.');
  const p = current(s); const count = p.hand.length === 0 ? 5 : 2;
  const before = p.hand.length; drawInto(s, p, count);
  s.hasDrawn = true; s.log.push(`${p.name} drew ${p.hand.length - before} card(s).`);
  return s;
}
export function bankCard(state: GameState, playerId: string, cardId: string): GameState {
  const s = clone(state); assertTurn(s, playerId); assertDrawn(s); assertPlay(s);
  const p = current(s); const card = take(p.hand, cardId);
  if (card.kind === 'wild' && card.value === 0) throw new Error('A multicolour wild property cannot be banked.');
  if (!['money', 'action', 'rent', 'building', 'wild'].includes(card.kind)) throw new Error('This card cannot be banked.');
  p.bank.push(card); consumePlay(s); s.log.push(`${p.name} banked ${card.name}.`);
  return finishIfNeeded(s);
}
export function placeProperty(state: GameState, playerId: string, cardId: string, suit?: Suit): GameState {
  const s = clone(state); assertTurn(s, playerId); assertDrawn(s); assertPlay(s);
  const p = current(s); const card = take(p.hand, cardId);
  if (!['property', 'wild'].includes(card.kind)) throw new Error('Only property cards can be placed here.');
  if (card.kind === 'wild' && !suit) throw new Error('Choose a colour for this wild property.');
  if (suit && card.suits && !card.suits.includes(suit)) throw new Error('That wild card cannot represent this colour.');
  if (card.kind === 'property') card.assignedSuit = card.suits?.[0];
  else card.assignedSuit = suit;
  const assignedSuit = card.assignedSuit;
  if (assignedSuit && cardsInSet(p, assignedSuit).length >= SET_SIZE[assignedSuit]) {
    throw new Error(`The ${assignedSuit} set is already full.`);
  }
  p.properties.push(card); consumePlay(s);
  s.log.push(`${p.name} placed ${card.name}${card.assignedSuit ? ` as ${card.assignedSuit}` : ''}.`);
  return finishIfNeeded(s);
}
export function rearrangeWild(state: GameState, playerId: string, cardId: string, suit: Suit): GameState {
  const s = clone(state); assertTurn(s, playerId);
  const card = current(s).properties.find(c => c.instanceId === cardId);
  if (!card || card.kind !== 'wild') throw new Error('Choose a wild property in your collection.');
  if (!card.suits?.includes(suit)) throw new Error('That wild card cannot represent this colour.');
  if (cardsInSet(current(s), suit).filter(c => c.instanceId !== cardId).length >= SET_SIZE[suit]) {
    throw new Error(`The ${suit} set is already full.`);
  }
  const oldSuit = card.assignedSuit;
  const oldWasComplete = oldSuit ? isCompleteSet(current(s), oldSuit) : false;
  card.assignedSuit = suit;
  if (oldSuit && oldSuit !== suit && oldWasComplete && !isCompleteSet(current(s), oldSuit)) {
    const improvements = current(s).properties.filter(c => c.kind === 'building' && c.assignedSuit === oldSuit);
    current(s).properties = current(s).properties.filter(c => !improvements.includes(c));
    current(s).bank.push(...improvements);
    if (improvements.length) s.log.push(`The ${oldSuit} set was broken; its improvements moved to the Bank.`);
  }
  s.log.push(`${current(s).name} moved a wild property to ${suit}.`);
  return finishIfNeeded(s);
}
export function placeBuilding(state: GameState, playerId: string, cardId: string, suit: Suit): GameState {
  const s = clone(state); assertTurn(s, playerId); assertDrawn(s); assertPlay(s);
  const p = current(s); const card = take(p.hand, cardId);
  if (card.kind !== 'building' || !['house', 'hotel'].includes(card.effect ?? '')) throw new Error('Choose a House or Hotel card.');
  if (suit === 'Railroad' || suit === 'Utility') throw new Error('Buildings cannot be placed on Railroad or Utility sets.');
  if (!getCompletedSets(p).includes(suit)) throw new Error('You need a complete property set before adding a building.');
  const existing = p.properties.filter(c => c.kind === 'building' && c.assignedSuit === suit);
  if (card.effect === 'house' && existing.some(c => c.effect === 'house' || c.effect === 'hotel')) throw new Error('This set already has a house.');
  if (card.effect === 'hotel' && !existing.some(c => c.effect === 'house')) throw new Error('A hotel requires a house in that set.');
  if (card.effect === 'hotel' && existing.some(c => c.effect === 'hotel')) throw new Error('This set already has a hotel.');
  card.assignedSuit = suit; p.properties.push(card); consumePlay(s);
  s.log.push(`${p.name} added a ${card.name} to the ${suit} set.`);
  return s;
}
export function playAction(state: GameState, playerId: string, cardId: string, targetId?: string, targetPropertyId?: string): GameState {
  const s = clone(state); assertTurn(s, playerId); assertDrawn(s); assertPlay(s);
  const actor = current(s); const card = take(actor.hand, cardId);
  if (card.kind !== 'action' || !card.effect) throw new Error('Choose an action card.');
  const effect = card.effect;
  if (effect === 'just-say-no' || effect === 'double-rent') throw new Error('This card must be used as a reaction or with a Rent card.');
  if (effect === 'pass-go') {
    s.discard.push(card); drawInto(s, actor, 2); consumePlay(s);
    s.log.push(`${actor.name} played Pass Go and drew two cards.`);
    return s;
  }
  if (effect === 'birthday' || effect === 'debt-collector') {
    throw new Error('Use the payment-action flow for Birthday and Debt Collector.');
  }
  if (effect === 'forced-deal') throw new Error('Use the Forced Deal swap flow.');
  if (effect === 'deal-breaker' || effect === 'sly-deal') {
    if (!targetId || targetId === actor.id) throw new Error('Choose an opponent.');
    if (!targetPropertyId) throw new Error('Choose a target property.');
    const target = player(s, targetId);
    const chosen = target.properties.find(c => c.instanceId === targetPropertyId);
    if (!chosen || !['property', 'wild'].includes(chosen.kind)) throw new Error('Target property not found.');
    const suit = setForCard(chosen);
    if (effect === 'deal-breaker') {
      if (!suit || !isCompleteSet(target, suit)) throw new Error('Deal Breaker requires a complete property set.');
    } else if (suit && isCompleteSet(target, suit)) {
      throw new Error('Sly Deal cannot take a card from a complete set.');
    }
    consumePlay(s);
    s.pending = {
      type: effect === 'deal-breaker' ? 'deal-breaker' : 'steal',
      actorId: actor.id,
      targetIds: [target.id],
      card,
      selectedPropertyIds: [targetPropertyId],
    };
    s.log.push(`${actor.name} played ${card.name}; ${target.name} may respond.`);
    return s;
  }
  throw new Error('Unsupported action card.');
}
export function startForcedDeal(state: GameState, actorId: string, cardId: string, ownPropertyId: string, targetId: string, targetPropertyId: string): GameState {
  const s = clone(state); assertTurn(s, actorId); assertDrawn(s); assertPlay(s);
  if (actorId === targetId) throw new Error('Choose another player.');
  const actor = current(s); const card = take(actor.hand, cardId);
  if (card.effect !== 'forced-deal') throw new Error('Choose a Forced Deal card.');
  const target = player(s, targetId);
  const own = actor.properties.find(c => c.instanceId === ownPropertyId);
  const theirs = target.properties.find(c => c.instanceId === targetPropertyId);
  if (!own || !theirs || !['property', 'wild'].includes(own.kind) || !['property', 'wild'].includes(theirs.kind)) {
    throw new Error('Choose two property cards to swap.');
  }
  for (const [owner, propertyCard] of [[actor, own], [target, theirs]] as [Player, Card][]) {
    const suit = setForCard(propertyCard);
    if (suit && isCompleteSet(owner, suit)) {
      throw new Error('Forced Deal cannot take a card from a complete set.');
    }
  }
  consumePlay(s);
  s.pending = {
    type: 'swap', actorId, targetIds: [targetId], card,
    selectedPropertyIds: [ownPropertyId, targetPropertyId],
  };
  s.log.push(`${actor.name} played Forced Deal; ${target.name} may respond.`);
  return s;
}
export function resolvePendingAction(state: GameState, responderId: string): GameState {
  const s = clone(state);
  const pending = s.pending;
  if (!pending || !['steal', 'deal-breaker', 'swap'].includes(pending.type) || !pending.targetIds.includes(responderId)) {
    throw new Error('This player has no pending property action to resolve.');
  }
  const actor = player(s, pending.actorId);
  const target = player(s, responderId);
  const ids = pending.selectedPropertyIds ?? [];
  if (pending.type === 'swap') {
    const own = actor.properties.find(c => c.instanceId === ids[0]);
    const theirs = target.properties.find(c => c.instanceId === ids[1]);
    if (!own || !theirs) throw new Error('A selected property is no longer available.');
    for (const [owner, propertyCard] of [[actor, own], [target, theirs]] as [Player, Card][]) {
      const suit = setForCard(propertyCard);
      if (suit && isCompleteSet(owner, suit)) throw new Error('Forced Deal cannot take a card from a complete set.');
    }
    actor.properties = actor.properties.filter(c => c.instanceId !== own.instanceId);
    target.properties = target.properties.filter(c => c.instanceId !== theirs.instanceId);
    actor.properties.push(theirs); target.properties.push(own);
  } else {
    const chosen = target.properties.find(c => c.instanceId === ids[0]);
    if (!chosen) throw new Error('The selected target property is no longer available.');
    const suit = setForCard(chosen);
    if (!suit) throw new Error('The target wild property has no assigned colour.');
    if (pending.type === 'steal') {
      if (isCompleteSet(target, suit)) throw new Error('Sly Deal cannot take a card from a complete set.');
      target.properties = target.properties.filter(c => c.instanceId !== chosen.instanceId);
      actor.properties.push(chosen);
    } else {
      if (!isCompleteSet(target, suit)) throw new Error('Deal Breaker requires a complete property set.');
      const stolen = target.properties.filter(c =>
        ((c.kind === 'property' || c.kind === 'wild') && setForCard(c) === suit)
        || (c.kind === 'building' && c.assignedSuit === suit),
      );
      target.properties = target.properties.filter(c => !stolen.includes(c));
      actor.properties.push(...stolen);
    }
  }
  s.discard.push(pending.card);
  s.pending = undefined;
  s.log.push(`${actor.name} resolved ${pending.card.name} against ${target.name}.`);
  return finishIfNeeded(s);
}
export function forcedDeal(state: GameState, actorId: string, ownPropertyId: string, targetId: string, targetPropertyId: string): GameState {
  const s = clone(state); assertTurn(s, actorId); assertDrawn(s); assertPlay(s);
  if (actorId === targetId) throw new Error('Choose another player.');
  const actor = current(s); const target = player(s, targetId);
  const own = actor.properties.find(c => c.instanceId === ownPropertyId);
  const theirs = target.properties.find(c => c.instanceId === targetPropertyId);
  if (!own || !theirs || !['property', 'wild'].includes(own.kind) || !['property', 'wild'].includes(theirs.kind)) throw new Error('Choose two property cards to swap.');
  for (const [owner, card] of [[actor, own], [target, theirs]] as [Player, Card][]) {
    const suit = setForCard(card);
    if (suit && cardsInSet(owner, suit).length >= SET_SIZE[suit]) throw new Error('Forced Deal cannot take a card from a complete set.');
  }
  actor.properties = actor.properties.filter(c => c.instanceId !== ownPropertyId);
  target.properties = target.properties.filter(c => c.instanceId !== targetPropertyId);
  actor.properties.push(theirs); target.properties.push(own); consumePlay(s);
  s.log.push(`${actor.name} swapped a property with ${target.name}.`);
  return finishIfNeeded(s);
}
export function endTurn(state: GameState, playerId: string): GameState {
  const s = clone(state); assertTurn(s, playerId); assertDrawn(s);
  const p = current(s);
  if (p.hand.length > 7) throw new Error(`Discard ${p.hand.length - 7} card(s) before ending your turn.`);
  s.currentPlayer = (s.currentPlayer + 1) % s.players.length; s.turn += 1;
  s.playsThisTurn = 0; s.hasDrawn = false; s.log.push(`${p.name} ended their turn.`);
  return s;
}
export function discardCard(state: GameState, playerId: string, cardId: string): GameState {
  const s = clone(state); assertTurn(s, playerId); assertDrawn(s);
  const p = current(s);
  if (p.hand.length <= 7) throw new Error('You only discard at the end of a turn when you have more than seven cards.');
  const card = take(p.hand, cardId); s.deck.unshift(card); s.log.push(`${p.name} placed ${card.name} at the bottom of the draw pile.`);
  return s;
}
export function payFromBank(state: GameState, payerId: string, recipientId: string, amount: number, cardIds: string[]): GameState {
  const s = clone(state); const payer = player(s, payerId); const recipient = player(s, recipientId);
  if (payerId === recipientId) throw new Error('Cannot pay yourself.');
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Payment amount must be positive.');
  const chosen = cardIds.map(id => payer.bank.find(c => c.instanceId === id)).filter((c): c is Card => Boolean(c));
  if (new Set(cardIds).size !== cardIds.length || chosen.length !== cardIds.length) throw new Error('Invalid payment selection.');
  if (chosen.reduce((n, c) => n + c.value, 0) < amount) throw new Error('Selected bank cards do not cover the payment.');
  payer.bank = payer.bank.filter(c => !cardIds.includes(c.instanceId)); recipient.bank.push(...chosen);
  s.log.push(`${payer.name} paid ${recipient.name} ${chosen.reduce((n, c) => n + c.value, 0)}M.`);
  return s;
}
export function getCompletedSets(p: Player): Suit[] {
  return (Object.keys(SET_SIZE) as Suit[]).filter(suit => isCompleteSet(p, suit));
}
export function winner(state: GameState): Player | undefined {
  return state.players.find(p => new Set(getCompletedSets(p)).size >= 3);
}
