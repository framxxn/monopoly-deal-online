import { describe, expect, it } from 'vitest';
import { createGame } from '../engine';
import { createDeck } from '../deck';
import { acceptJustSayNo, calculateRent, payPending, playJustSayNo, startPaymentAction, startRent } from '../transactions';
import type { Card, Suit } from '../types';

const byEffect = (kind: string, effect?: string) =>
  createDeck(() => 0.31).find(c => c.kind === kind && (!effect || c.effect === effect))!;
const property = (suit: Suit, id: string): Card => ({
  ...byEffect('property'), instanceId: id, kind: 'property', name: suit,
  suits: [suit], assignedSuit: suit,
});

describe('rent and payment transactions', () => {
  it('calculates rent from the number of properties in a set', () => {
    const game = createGame(['A', 'B']);
    const owner = game.players[0];
    owner.properties = [property('Brown', 'brown-1'), property('Brown', 'brown-2')];
    expect(calculateRent(game, owner.id, 'Brown')).toBe(2);
  });

  it('adds House and Hotel rent to a completed eligible set', () => {
    const game = createGame(['A', 'B']);
    const owner = game.players[0];
    owner.properties = [
      property('Brown', 'brown-1'), property('Brown', 'brown-2'),
      { ...byEffect('building', 'house'), instanceId: 'house', assignedSuit: 'Brown' },
      { ...byEffect('building', 'hotel'), instanceId: 'hotel', assignedSuit: 'Brown' },
    ];
    expect(calculateRent(game, owner.id, 'Brown')).toBe(9);
  });

  it('starts a two-colour Rent action against every opponent and applies doubles', () => {
    const game = createGame(['A', 'B', 'C']);
    const actor = game.players[0];
    game.hasDrawn = true;
    actor.properties = [property('Brown', 'brown-1'), property('Brown', 'brown-2')];
    const rent = { ...createDeck(() => 0.31).find(c => c.kind === 'rent' && c.suits?.length === 2 && c.suits.includes('Brown'))! };
    rent.instanceId = 'rent-hand';
    const double = { ...byEffect('action', 'double-rent'), instanceId: 'double-hand' };
    actor.hand = [rent, double];
    const next = startRent(game, actor.id, rent.instanceId, 'Brown', undefined, [double.instanceId]);
    expect(next.pending?.targetIds).toEqual([game.players[1].id, game.players[2].id]);
    expect(next.pending?.amount).toBe(4);
    expect(next.playsThisTurn).toBe(2);
  });

  it('starts birthday payment requests for all other players', () => {
    const game = createGame(['A', 'B', 'C']);
    const actor = game.players[0];
    game.hasDrawn = true;
    const birthday = { ...byEffect('action', 'birthday'), instanceId: 'birthday-hand' };
    actor.hand = [birthday];
    const next = startPaymentAction(game, actor.id, birthday.instanceId);
    expect(next.pending?.amount).toBe(2);
    expect(next.pending?.targetIds).toHaveLength(2);
  });

  it('transfers bank cards and properties without giving change', () => {
    const game = createGame(['A', 'B']);
    const actor = game.players[0], payer = game.players[1];
    const request = { ...byEffect('action', 'debt-collector'), instanceId: 'debt' };
    game.pending = { type: 'pay', actorId: actor.id, targetIds: [payer.id], card: request, amount: 5 };
    payer.bank = [{ ...byEffect('money'), instanceId: 'money-5', value: 5 }];
    payer.properties = [property('Brown', 'brown-payment')];
    const next = payPending(game, payer.id, ['money-5']);
    expect(next.players[0].bank.some(c => c.instanceId === 'money-5')).toBe(true);
    expect(next.players[1].properties).toHaveLength(1);
    expect(next.pending).toBeUndefined();
  });

  it('requires all assets when the payer cannot cover the debt', () => {
    const game = createGame(['A', 'B']);
    const actor = game.players[0], payer = game.players[1];
    game.pending = { type: 'pay', actorId: actor.id, targetIds: [payer.id], card: byEffect('action', 'birthday'), amount: 5 };
    payer.bank = [{ ...byEffect('money'), instanceId: 'only-2', value: 2 }];
    expect(() => payPending(game, payer.id, [])).toThrow(/every asset/i);
    const next = payPending(game, payer.id, ['only-2']);
    expect(next.players[0].bank.some(c => c.instanceId === 'only-2')).toBe(true);
  });

  it('never lets a payer settle a debt with cards still in hand', () => {
    const game = createGame(['A', 'B']);
    const actor = game.players[0], payer = game.players[1];
    game.pending = { type: 'pay', actorId: actor.id, targetIds: [payer.id], card: byEffect('action', 'birthday'), amount: 2 };
    payer.hand = [{ ...byEffect('money'), instanceId: 'hand-card' }];
    expect(() => payPending(game, payer.id, ['hand-card'])).toThrow(/never your hand/i);
  });
});

describe('Just Say No response chains', () => {
  it('cancels only the responding player’s rent payment', () => {
    const game = createGame(['A', 'B', 'C']);
    const [actor, first, second] = game.players;
    game.pending = { type: 'pay', actorId: actor.id, targetIds: [first.id, second.id], card: byEffect('rent'), amount: 4 };
    const no = { ...byEffect('action', 'just-say-no'), instanceId: 'no-first' };
    first.hand = [no];
    const counter = playJustSayNo(game, first.id, no.instanceId);
    expect(counter.pending?.type).toBe('counter');
    const resolved = acceptJustSayNo(counter, actor.id);
    expect(resolved.pending?.targetIds).toEqual([second.id]);
  });

  it('allows the action player to counter Just Say No and keep the payment active', () => {
    const game = createGame(['A', 'B']);
    const [actor, target] = game.players;
    game.pending = { type: 'pay', actorId: actor.id, targetIds: [target.id], card: byEffect('action', 'birthday'), amount: 2 };
    const firstNo = { ...byEffect('action', 'just-say-no'), instanceId: 'no-target' };
    const secondNo = { ...byEffect('action', 'just-say-no'), instanceId: 'no-actor' };
    target.hand = [firstNo];
    actor.hand = [secondNo];
    const firstCounter = playJustSayNo(game, target.id, firstNo.instanceId);
    const secondCounter = playJustSayNo(firstCounter, actor.id, secondNo.instanceId);
    const resolved = acceptJustSayNo(secondCounter, target.id);
    expect(resolved.pending?.type).toBe('pay');
    expect(resolved.pending?.targetIds).toEqual([target.id]);
  });
});

describe('Just Say No against property actions', () => {
  it('cancels a pending Sly Deal after the target counters it', () => {
    const game = createGame(['A', 'B']);
    const [actor, target] = game.players;
    const sly = { ...byEffect('action', 'sly-deal'), instanceId: 'pending-sly' };
    game.pending = { type: 'steal', actorId: actor.id, targetIds: [target.id], card: sly, selectedPropertyIds: ['property-id'] };
    const no = { ...byEffect('action', 'just-say-no'), instanceId: 'target-no' };
    target.hand = [no];
    const counter = playJustSayNo(game, target.id, no.instanceId);
    const resolved = acceptJustSayNo(counter, actor.id);
    expect(resolved.pending).toBeUndefined();
    expect(resolved.discard.some(c => c.instanceId === sly.instanceId)).toBe(true);
  });

  it('returns a Hotel to the payer Bank if its House is paid away', () => {
    const game = createGame(['A', 'B']);
    const actor = game.players[0], payer = game.players[1];
    const request = { ...byEffect('action', 'debt-collector'), instanceId: 'debt-house' };
    const house = { ...byEffect('building', 'house'), instanceId: 'paid-house', assignedSuit: 'Brown' as Suit };
    const hotel = { ...byEffect('building', 'hotel'), instanceId: 'kept-hotel', assignedSuit: 'Brown' as Suit };
    payer.properties = [
      property('Brown', 'paid-brown-a'), property('Brown', 'paid-brown-b'), house, hotel,
    ];
    game.pending = { type: 'pay', actorId: actor.id, targetIds: [payer.id], card: request, amount: 3 };
    const next = payPending(game, payer.id, ['paid-house']);
    expect(next.players[0].bank.some(c => c.instanceId === 'paid-house')).toBe(true);
    expect(next.players[1].properties.some(c => c.instanceId === 'kept-hotel')).toBe(false);
    expect(next.players[1].bank.some(c => c.instanceId === 'kept-hotel')).toBe(true);
  });
});
