import { describe, expect, it } from 'vitest';
import { createGame, getCompletedSets, rearrangeWild, placeBuilding, placeProperty, discardCard, playAction, forcedDeal, resolvePendingAction } from '../engine';
import { createDeck } from '../deck';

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
});
