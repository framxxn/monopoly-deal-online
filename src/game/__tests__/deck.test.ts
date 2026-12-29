import { describe, expect, it } from 'vitest';
import { createDeck, deckComposition } from '../deck';
describe('standard deck data', () => {
 it('contains 106 playable cards (110 including four reference cards)', () => {
  expect(deckComposition().playable).toBe(106);
  expect(createDeck(() => 0.5)).toHaveLength(106);
 });
 it('has unique physical card instance ids', () => {
  const ids = createDeck().map(c => c.instanceId);
  expect(new Set(ids).size).toBe(ids.length);
 });
});
