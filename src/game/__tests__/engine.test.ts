import { describe, expect, it } from 'vitest';
import { bankCard, createGame, draw, endTurn } from '../engine';
describe('game engine foundations', () => {
 it('creates a two-player game and deals five cards each', () => {
  const game = createGame(['A', 'B'], () => 0.5);
  expect(game.players.map(p => p.hand.length)).toEqual([5, 5]);
  expect(game.deck.length).toBe(96);
 });
 it('rejects games outside the supported player count', () => {
  expect(() => createGame(['Solo'])).toThrow();
  expect(() => createGame(['A','B','C','D','E','F'])).toThrow();
 });
 it('rejects actions from a player who is not active', () => {
  const game = createGame(['A','B']);
  expect(() => draw(game, game.players[1].id)).toThrow(/not your turn/i);
 });
 it('allows a player to bank an eligible card and consumes one play', () => {
  const game = createGame(['A','B'], () => 0.5);
  const p = game.players[0];
  const card = p.hand.find(c => c.kind === 'money' || c.kind === 'action' || c.kind === 'rent' || c.kind === 'building');
  if (!card) throw new Error('Seeded hand has no bankable card');
  const next = bankCard(game, p.id, card.instanceId);
  expect(next.players[0].bank).toHaveLength(1);
  expect(next.playsThisTurn).toBe(1);
 });
 it('limits the turn to three plays', () => {
  const game = createGame(['A','B'], () => 0.5);
  let next = game;
  const playerId = next.players[0].id;
  for (let i=0;i<3;i++) {
   const card = next.players[0].hand.find(c => ['money','action','rent','building'].includes(c.kind));
   if (!card) throw new Error('Expected three bankable cards in seeded hand');
   next = bankCard(next, playerId, card.instanceId);
  }
  expect(() => bankCard(next, playerId, next.players[0].hand[0].instanceId)).toThrow(/three plays/i);
 });
});
