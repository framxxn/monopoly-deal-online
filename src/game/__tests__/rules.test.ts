import { describe, expect, it } from 'vitest';
import { createGame, getCompletedSets, rearrangeWild, placeBuilding, placeProperty, discardCard, playAction, forcedDeal, startForcedDeal, resolvePendingAction } from '../engine';
import { createDeck } from '../deck';
import type { Suit } from '../types';

const card = (kind: string, effect?: string) => createDeck(() => 0.3).find(c => c.kind === kind && (!effect || c.effect === effect))!;

describe('property and action rules', () => {
  it('only counts property and wild cards toward a complete set', () => {
    const game = createGame(['A', 'B']);
    const p = game.players[0];
    p.properties = [
      { ...card('property'), instanceId: 'brown-a', suits: ['Brown'], assignedSuit: 'Brown' },
      { ...card('property'), instanceId: 'brown-b', suits: ['Brown'], assignedSuit: 'Brown' },
      { ...card('building', 'house'), instanceId: 'house', assignedSuit: 'Brown' },
    ];
    expect(getCompletedSets(p)).toContain('Brown');
  });

  it('allows wild properties to be reassigned without losing their legal colours', () => {
    const game = createGame(['A', 'B']);
    const wild = { ...card('wild'), instanceId: 'wild-test', suits: ['Brown', 'Light Blue'] as const, assignedSuit: 'Brown' };
    game.players[0].properties.push(wild as any);
    const next = rearrangeWild(game, game.players[0].id, 'wild-test', 'Light Blue');
    expect(next.players[0].properties[0].assignedSuit).toBe('Light Blue');
    expect(next.players[0].properties[0].suits).toEqual(['Brown', 'Light Blue']);
  });

  it('requires a complete eligible set before placing a house', () => {
    const game = createGame(['A', 'B']);
    const p = game.players[0];
    p.properties = [
      { ...card('property'), instanceId: 'brown-a', suits: ['Brown'], assignedSuit: 'Brown' },
      { ...card('property'), instanceId: 'brown-b', suits: ['Brown'], assignedSuit: 'Brown' },
    ];
    p.hand = [{ ...card('building', 'house'), instanceId: 'house-hand' }];
    game.hasDrawn = true;
    const next = placeBuilding(game, p.id, 'house-hand', 'Brown');
    expect(next.players[0].properties.some(c => c.kind === 'building')).toBe(true);
  });

  it('requires a full hand discard down to seven before ending', () => {
    const game = createGame(['A', 'B']);
    const p = game.players[0];
    game.hasDrawn = true;
    p.hand = createDeck().slice(0, 8);
    const next = discardCard(game, p.id, p.hand[0].instanceId);
    expect(next.players[0].hand).toHaveLength(7);
    expect(next.deck[0].instanceId).toBe(p.hand[0].instanceId);
  });

  it('does not allow a Deal Breaker to steal an incomplete set', () => {
    const game = createGame(['A', 'B']);
    const actor = game.players[0], target = game.players[1];
    game.hasDrawn = true;
    actor.hand = [{ ...card('action', 'deal-breaker'), instanceId: 'deal-breaker-test' }];
    target.properties = [{ ...card('property'), instanceId: 'target-brown', suits: ['Brown'], assignedSuit: 'Brown' }];
    expect(() => playAction(game, actor.id, 'deal-breaker-test', target.id, 'target-brown')).toThrow(/complete property set/i);
  });

  it('swaps eligible properties with Forced Deal', () => {
    const game = createGame(['A', 'B']);
    const actor = game.players[0], target = game.players[1];
    game.hasDrawn = true;
    actor.properties = [{ ...card('property'), instanceId: 'own', suits: ['Brown'], assignedSuit: 'Brown' }];
    target.properties = [{ ...card('property'), instanceId: 'theirs', suits: ['Pink'], assignedSuit: 'Pink' }];
    const next = forcedDeal(game, actor.id, 'own', target.id, 'theirs');
    expect(next.players[0].properties.some(c => c.instanceId === 'theirs')).toBe(true);
    expect(next.players[1].properties.some(c => c.instanceId === 'own')).toBe(true);
  });

  it('holds Sly Deal for the target response before transferring the property', () => {
    const game = createGame(['A', 'B']);
    const actor = game.players[0], target = game.players[1];
    game.hasDrawn = true;
    actor.hand = [{ ...card('action', 'sly-deal'), instanceId: 'sly-test' }];
    target.properties = [{ ...card('property'), instanceId: 'target-brown', suits: ['Brown'], assignedSuit: 'Brown' }];
    const pending = playAction(game, actor.id, 'sly-test', target.id, 'target-brown');
    expect(pending.pending?.type).toBe('steal');
    const resolved = resolvePendingAction(pending, target.id);
    expect(resolved.players[0].properties.some(c => c.instanceId === 'target-brown')).toBe(true);
  });

  it('moves a House with a complete set when Deal Breaker steals that set', () => {
    const game = createGame(['A', 'B']);
    const actor = game.players[0], target = game.players[1];
    game.hasDrawn = true;
    actor.hand = [{ ...card('action', 'deal-breaker'), instanceId: 'breaker-test' }];
    target.properties = [
      { ...card('property'), instanceId: 'brown-a', suits: ['Brown'], assignedSuit: 'Brown' },
      { ...card('property'), instanceId: 'brown-b', suits: ['Brown'], assignedSuit: 'Brown' },
      { ...card('building', 'house'), instanceId: 'brown-house', assignedSuit: 'Brown' },
    ];
    const pending = playAction(game, actor.id, 'breaker-test', target.id, 'brown-a');
    const resolved = resolvePendingAction(pending, target.id);
    expect(resolved.players[0].properties.some(c => c.instanceId === 'brown-house')).toBe(true);
    expect(resolved.players[1].properties).toHaveLength(0);
  });

  it('does not allow a property set to exceed its printed size', () => {
    const game = createGame(['A', 'B']);
    const actor = game.players[0];
    game.hasDrawn = true;
    actor.properties = [
      { ...card('property'), instanceId: 'brown-a', suits: ['Brown'], assignedSuit: 'Brown' },
      { ...card('property'), instanceId: 'brown-b', suits: ['Brown'], assignedSuit: 'Brown' },
    ];
    actor.hand = [{ ...card('wild'), instanceId: 'wild-third', suits: ['Brown', 'Light Blue'] as const } as any];
    expect(() => placeProperty(game, actor.id, 'wild-third', 'Brown')).toThrow(/already full/i);
  });

  it('resolves Forced Deal only after the opponent accepts it', () => {
    const game = createGame(['A', 'B']);
    const actor = game.players[0], target = game.players[1];
    game.hasDrawn = true;
    actor.hand = [{ ...card('action', 'forced-deal'), instanceId: 'forced-card' }];
    actor.properties = [{ ...card('property'), instanceId: 'own-property', suits: ['Brown'], assignedSuit: 'Brown' }];
    target.properties = [{ ...card('property'), instanceId: 'their-property', suits: ['Pink'], assignedSuit: 'Pink' }];
    const pending = startForcedDeal(game, actor.id, 'forced-card', 'own-property', target.id, 'their-property');
    expect(pending.pending?.type).toBe('swap');
    const next = resolvePendingAction(pending, target.id);
    expect(next.players[0].properties.some(c => c.instanceId === 'their-property')).toBe(true);
    expect(next.players[1].properties.some(c => c.instanceId === 'own-property')).toBe(true);
  });

  it('moves a House to the Bank when moving a wild property breaks its set', () => {
    const game = createGame(['A', 'B']);
    const owner = game.players[0];
    owner.properties = [
      { ...card('property'), instanceId: 'brown-property', suits: ['Brown'], assignedSuit: 'Brown' },
      { ...card('wild'), instanceId: 'brown-wild', suits: ['Brown', 'Light Blue'], assignedSuit: 'Brown' },
      { ...card('building', 'house'), instanceId: 'brown-house', assignedSuit: 'Brown' },
    ];
    const next = rearrangeWild(game, owner.id, 'brown-wild', 'Light Blue');
    expect(next.players[0].properties.some(c => c.instanceId === 'brown-house')).toBe(false);
    expect(next.players[0].bank.some(c => c.instanceId === 'brown-house')).toBe(true);
  });

  it('does not allow two every-colour wilds to complete a property set alone', () => {
    const game = createGame(['A', 'B']);
    const owner = game.players[0];
    const allColours: Suit[] = ['Brown', 'Light Blue', 'Pink', 'Orange', 'Red', 'Yellow', 'Green', 'Dark Blue', 'Railroad', 'Utility'];
    owner.properties = [
      { ...card('wild'), instanceId: 'rainbow-one', suits: allColours, assignedSuit: 'Brown' },
      { ...card('wild'), instanceId: 'rainbow-two', suits: allColours, assignedSuit: 'Brown' },
    ];
    expect(getCompletedSets(owner)).not.toContain('Brown');
  });
});
