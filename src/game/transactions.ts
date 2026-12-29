import type { Card, GameState, Player, Suit } from './types';

const SET_SIZE: Record<Suit, number> = {
  Brown: 2, 'Light Blue': 3, Pink: 3, Orange: 3, Red: 3,
  Yellow: 3, Green: 3, 'Dark Blue': 2, Railroad: 4, Utility: 2,
};
const RENT_VALUES: Record<Suit, number[]> = {
  Brown: [1, 2], 'Light Blue': [1, 2, 3], Pink: [1, 2, 4],
  Orange: [1, 3, 5], Red: [2, 3, 6], Yellow: [2, 4, 6],
  Green: [2, 4, 7], 'Dark Blue': [3, 8], Railroad: [1, 2, 3, 4],
  Utility: [1, 2],
};
const copy = <T,>(value: T): T => structuredClone(value);
const getPlayer = (state: GameState, id: string): Player => {
  const found = state.players.find(p => p.id === id);
  if (!found) throw new Error('Player not found.');
  return found;
};
const activePlayer = (state: GameState) => state.players[state.currentPlayer];
const cardsInSet = (p: Player, suit: Suit) =>
  p.properties.filter(c => (c.kind === 'property' || c.kind === 'wild') &&
    (c.assignedSuit ?? (c.kind === 'property' ? c.suits?.[0] : undefined)) === suit);
const isEveryColorWild = (card: Card) => card.kind === 'wild' && (card.suits?.length ?? 0) >= 10;
const isCompleteSet = (p: Player, suit: Suit) => {
  const cards = cardsInSet(p, suit);
  return cards.length >= SET_SIZE[suit] && cards.some(card => !isEveryColorWild(card));
};
const winCheck = (state: GameState) => {
  const winner = state.players.find(p => {
    const sets = (Object.keys(SET_SIZE) as Suit[]).filter(s => isCompleteSet(p, s));
    return new Set(sets).size >= 3;
  });
  if (winner) {
    state.phase = 'finished';
    state.winnerId = winner.id;
    state.pending = undefined;
    state.log.push(`${winner.name} wins with three different complete property sets!`);
  }
  return state;
};
const take = (hand: Card[], id: string) => {
  const index = hand.findIndex(c => c.instanceId === id);
  if (index < 0) throw new Error('Card is not in your hand.');
  return hand.splice(index, 1)[0];
};
function assertCanPlay(state: GameState, playerId: string, count: number) {
  if (state.phase !== 'playing') throw new Error('Game is not active.');
  if (activePlayer(state).id !== playerId) throw new Error('It is not your turn.');
  if (!state.hasDrawn) throw new Error('Draw before playing cards.');
  if (state.playsThisTurn + count > 3) throw new Error('You have used all three plays this turn.');
}
function requirePendingPayer(state: GameState, payerId: string) {
  const pending = state.pending;
  if (!pending || pending.type !== 'pay' || !pending.targetIds.includes(payerId)) {
    throw new Error('This player does not currently owe a payment.');
  }
  return pending;
}

/** Calculate the rent for one property colour, including any attached House and Hotel. */
export function calculateRent(state: GameState, ownerId: string, suit: Suit): number {
  const owner = getPlayer(state, ownerId);
  const count = cardsInSet(owner, suit).length;
  if (!count) return 0;
  const base = RENT_VALUES[suit][Math.min(count, RENT_VALUES[suit].length) - 1];
  const complete = isCompleteSet(owner, suit);
  const buildings = owner.properties.filter(c => c.kind === 'building' && c.assignedSuit === suit);
  return base + (complete && buildings.some(c => c.effect === 'house') ? 3 : 0)
    + (complete && buildings.some(c => c.effect === 'hotel') ? 4 : 0);
}

/**
 * Play a Rent card. Two-colour Rent cards charge every opponent; the multicolour
 * Rent card targets exactly one opponent. Double the Rent cards each use one play.
 */
export function startRent(
  state: GameState,
  actorId: string,
  rentCardId: string,
  suit: Suit,
  targetId?: string,
  doubleRentCardIds: string[] = [],
): GameState {
  const s = copy(state);
  assertCanPlay(s, actorId, 1 + doubleRentCardIds.length);
  if (new Set(doubleRentCardIds).size !== doubleRentCardIds.length || doubleRentCardIds.includes(rentCardId)) {
    throw new Error('Invalid Double the Rent selection.');
  }
  if (doubleRentCardIds.length > 2) throw new Error('You can play at most two Double the Rent cards with one Rent card.');
  const actor = activePlayer(s);
  const rentCard = actor.hand.find(c => c.instanceId === rentCardId);
  if (!rentCard || rentCard.kind !== 'rent') throw new Error('Choose a Rent card from your hand.');
  if (!rentCard.suits?.includes(suit)) throw new Error('That Rent card cannot charge this colour.');
  const doubles = doubleRentCardIds.map(id => actor.hand.find(c => c.instanceId === id));
  if (doubles.some(c => !c || c.effect !== 'double-rent')) throw new Error('Choose valid Double the Rent cards.');
  const opponents = s.players.filter(p => p.id !== actorId);
  const isMulticolour = (rentCard.suits?.length ?? 0) > 2;
  if (isMulticolour && (!targetId || !opponents.some(p => p.id === targetId))) {
    throw new Error('Choose one opponent for the multicolour Rent card.');
  }
  if (!isMulticolour && targetId) throw new Error('Two-colour Rent cards charge all opponents.');
  const amount = calculateRent(s, actorId, suit) * (2 ** doubleRentCardIds.length);
  if (amount <= 0) throw new Error(`You do not own any ${suit} properties to charge rent on.`);
  take(actor.hand, rentCardId);
  s.discard.push(rentCard);
  for (const id of doubleRentCardIds) s.discard.push(take(actor.hand, id));
  s.playsThisTurn += 1 + doubleRentCardIds.length;
  const targetIds = isMulticolour ? [targetId!] : opponents.map(p => p.id);
  s.pending = { type: 'pay', actorId, targetIds, card: rentCard, amount };
  s.log.push(`${actor.name} charged ${amount}M rent on ${suit}.`);
  return s;
}

/** Start Debt Collector (M5) or It's My Birthday (M2) payment requests. */
export function startPaymentAction(state: GameState, actorId: string, cardId: string, targetId?: string): GameState {
  const s = copy(state);
  assertCanPlay(s, actorId, 1);
  const actor = activePlayer(s);
  const card = actor.hand.find(c => c.instanceId === cardId);
  if (!card || card.kind !== 'action' || !['birthday', 'debt-collector'].includes(card.effect ?? '')) {
    throw new Error('Choose Debt Collector or It’s My Birthday.');
  }
  const opponents = s.players.filter(p => p.id !== actorId);
  let targetIds: string[];
  let amount: number;
  if (card.effect === 'birthday') {
    targetIds = opponents.map(p => p.id);
    amount = 2;
  } else {
    if (!targetId || !opponents.some(p => p.id === targetId)) throw new Error('Choose one opponent.');
    targetIds = [targetId];
    amount = 5;
  }
  take(actor.hand, cardId);
  s.discard.push(card);
  s.playsThisTurn += 1;
  s.pending = { type: 'pay', actorId, targetIds, card, amount };
  s.log.push(`${actor.name} played ${card.name}; ${targetIds.length} player(s) owe ${amount}M each.`);
  return s;
}

/**
 * Resolve the current payment using only cards already on the table.
 * No change is ever returned. If the payer cannot cover the amount, they must
 * give every asset they have in front of them.
 */
export function payPending(state: GameState, payerId: string, cardIds: string[]): GameState {
  const s = copy(state);
  const pending = requirePendingPayer(s, payerId);
  const recipient = getPlayer(s, pending.actorId);
  const payer = getPlayer(s, payerId);
  if (payerId === recipient.id) throw new Error('A player cannot pay themselves.');
  if (new Set(cardIds).size !== cardIds.length) throw new Error('A card can only be selected once.');
  const available = [...payer.bank, ...payer.properties].filter(card => card.value > 0);
  const chosen = cardIds.map(id => available.find(c => c.instanceId === id));
  if (chosen.some(c => !c)) throw new Error('Payments can only use cards in your Bank or property collection, never your hand.');
  const cards = chosen as Card[];
  const total = cards.reduce((sum, c) => sum + c.value, 0);
  const allAssetsValue = available.reduce((sum, c) => sum + c.value, 0);
  if (total < (pending.amount ?? 0) && cardIds.length !== available.length) {
    throw new Error('Choose cards covering the debt, or give every asset you have if you cannot cover it.');
  }

  const selected = new Set(cardIds);
  const propertyCountsBefore = new Map<Suit, boolean>();
  const buildingSuits = new Set<Suit>();
  for (const card of cards) {
    if (card.kind === 'property' || card.kind === 'wild') {
      const suit = card.assignedSuit ?? (card.kind === 'property' ? card.suits?.[0] : undefined);
      if (suit) propertyCountsBefore.set(suit, isCompleteSet(payer, suit));
    }
    if (card.kind === 'building' && card.assignedSuit) buildingSuits.add(card.assignedSuit);
  }
  payer.bank = payer.bank.filter(c => !selected.has(c.instanceId));
  payer.properties = payer.properties.filter(c => !selected.has(c.instanceId));

  for (const card of cards) {
    if (card.kind === 'property' || card.kind === 'wild') recipient.properties.push(card);
    else recipient.bank.push(card);
  }

  // Improvements attached to a set that has been broken become money in the
  // original owner's Bank, rather than travelling with the transferred property.
  for (const [suit, wasComplete] of propertyCountsBefore) {
    if (wasComplete && !isCompleteSet(payer, suit)) buildingSuits.add(suit);
  }
  for (const suit of buildingSuits) {
    const hasHouse = payer.properties.some(c => c.kind === 'building' && c.effect === 'house' && c.assignedSuit === suit);
    const invalidImprovements = payer.properties.filter(c =>
      c.kind === 'building' && c.assignedSuit === suit
      && (cardsInSet(payer, suit).length < SET_SIZE[suit]
        || (c.effect === 'hotel' && !hasHouse)),
    );
    payer.properties = payer.properties.filter(c => !invalidImprovements.includes(c));
    payer.bank.push(...invalidImprovements);
  }

  const owing = pending.targetIds.filter(id => id !== payerId);
  s.pending = owing.length ? { ...pending, targetIds: owing } : undefined;
  s.log.push(`${payer.name} paid ${recipient.name} ${total}M in cards.${total < (pending.amount ?? 0) ? ' (All available assets.)' : ''}`);
  if (allAssetsValue === 0) s.log.push(`${payer.name} had no assets available to pay.`);
  return winCheck(s);
}

/** Play Just Say No against the current payment request or the latest counter. */
export function playJustSayNo(state: GameState, responderId: string, cardId: string): GameState {
  const s = copy(state);
  const pending = s.pending;
  if (!pending) throw new Error('There is no action to counter.');
  const responder = getPlayer(s, responderId);
  const card = responder.hand.find(c => c.instanceId === cardId);
  if (!card || card.effect !== 'just-say-no') throw new Error('Choose a Just Say No card from this player’s hand.');

  if (pending.type !== 'counter') {
    if (!pending.targetIds.includes(responderId)) throw new Error('Only a player affected by this action can counter it.');
    take(responder.hand, cardId);
    s.discard.push(card);
    s.pending = {
      type: 'counter',
      actorId: pending.actorId,
      targetIds: [pending.actorId],
      card,
      amount: pending.amount,
      countered: pending,
      counteredTargetId: responderId,
      counterResponseId: pending.actorId,
      counterCount: 1,
    };
    s.log.push(`${responder.name} played Just Say No against ${pending.card.name}.`);
    return s;
  }

  if (!pending.countered || pending.counterResponseId !== responderId) {
    throw new Error('It is not this player’s turn to respond to Just Say No.');
  }
  take(responder.hand, cardId);
  s.discard.push(card);
  const nextCount = (pending.counterCount ?? 1) + 1;
  const nextResponder = responderId === pending.actorId ? pending.counteredTargetId : pending.actorId;
  s.pending = { ...pending, card, counterCount: nextCount, counterResponseId: nextResponder };
  s.log.push(`${responder.name} countered Just Say No.`);
  return s;
}

/** Resolve the current Just Say No chain by accepting the latest counter. */
export function acceptJustSayNo(state: GameState, responderId: string): GameState {
  const s = copy(state);
  const pending = s.pending;
  if (!pending || pending.type !== 'counter' || !pending.countered) {
    throw new Error('There is no Just Say No response to accept.');
  }
  if (pending.counterResponseId !== responderId) throw new Error('It is not this player’s turn to respond.');
  const original = copy(pending.countered);
  const canceled = (pending.counterCount ?? 1) % 2 === 1;
  if (canceled && pending.counteredTargetId) {
    original.targetIds = original.targetIds.filter(id => id !== pending.counteredTargetId);
    if (original.type !== 'pay') s.discard.push(original.card);
  }
  s.pending = original.targetIds.length ? original : undefined;
  const responder = getPlayer(s, responderId);
  s.log.push(canceled
    ? `${responder.name} accepted Just Say No; that payment is canceled.`
    : `${responder.name} accepted the counter; the original action stands.`);
  return s;
}
