import { describe, expect, it } from 'vitest';
import { bankCard, createGame, draw, endTurn } from '../engine';
import { createDeck } from '../deck';

describe('game engine foundations', () => {
 it('creates a two-player game and deals five cards each', () => {
  const game = createGame(['A', 'B'], () => 0.5);
  expect(game.players.map(p => p.hand.length)).toEqual([5, 5]);
  expect(game.deck.length).toBe(96);
  expect(game.hasDrawn).toBe(false);
 });
 it('rejects games outside the supported player count', () => {
  expect(() => createGame(['Solo'])).toThrow();
  expect(() => createGame(['A','B','C','D','E','F'])).toThrow();
 });
 it('rejects actions from a player who is not active', () => {
  const game = createGame(['A','B']);
  expect(() => draw(game, game.players[1].id)).toThrow(/not your turn/i);
 });
 it('allows exactly one draw at the start of a turn', () => {
  const game = createGame(['A','B']);
  const next = draw(game, game.players[0].id);
  expect(next.players[0].hand).toHaveLength(7);
  expect(next.hasDrawn).toBe(true);
  expect(() => draw(next, next.players[0].id)).toThrow(/already drawn/i);
 });
 it('allows a player to bank an eligible card after drawing', () => {
  const game = createGame(['A', 'B']);
  const drawn = draw(game, game.players[0].id);
  const p = drawn.players[0];
  const card = p.hand.find(c => ['money','action','rent','building'].includes(c.kind)) ?? createDeck().find(c => c.kind === 'money')!;
  if (!p.hand.some(c => c.instanceId === card.instanceId)) p.hand.push(card);
  const next = bankCard(drawn, p.id, card.instanceId);
  expect(next.players[0].bank).toHaveLength(1);
  expect(next.playsThisTurn).toBe(1);
 });
 it('limits the turn to three plays', () => {
  const game = createGame(['A','B']);
  let next = draw(game, game.players[0].id);
  const playerId = next.players[0].id;
  next.players[0].hand = createDeck().filter(c => c.kind === 'money').slice(0,3);
  for (let i=0;i<3;i++) {
   const card = next.players[0].hand[0];
   next = bankCard(next, playerId, card.instanceId);
  }
  expect(() => bankCard(next, playerId, next.players[0].hand[0]?.instanceId ?? 'missing')).toThrow(/three plays/i);
 });
 it('does not allow ending a turn before drawing', () => {
  const game = createGame(['A','B']);
  expect(() => endTurn(game, game.players[0].id)).toThrow(/draw before/i);
 });
});
