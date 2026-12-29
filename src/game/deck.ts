import type { CardDef, Card, Suit } from './types';

// This is the 106-card playable composition; the physical 110-card pack also
// contains four quick-reference cards that are not shuffled into the deck.
const propertyGroups: { suit: Suit; names: string[]; value: number; rent: number[] }[] = [
  { suit: 'Brown', names: ['Mediterranean Avenue', 'Baltic Avenue'], value: 1, rent: [1, 2] },
  { suit: 'Light Blue', names: ['Oriental Avenue', 'Vermont Avenue', 'Connecticut Avenue'], value: 1, rent: [1, 2, 3] },
  { suit: 'Pink', names: ['St. Charles Place', 'States Avenue', 'Virginia Avenue'], value: 2, rent: [1, 2, 4] },
  { suit: 'Orange', names: ['St. James Place', 'Tennessee Avenue', 'New York Avenue'], value: 2, rent: [1, 3, 5] },
  { suit: 'Red', names: ['Kentucky Avenue', 'Indiana Avenue', 'Illinois Avenue'], value: 3, rent: [2, 3, 6] },
  { suit: 'Yellow', names: ['Atlantic Avenue', 'Ventnor Avenue', 'Marvin Gardens'], value: 3, rent: [2, 4, 6] },
  { suit: 'Green', names: ['Pacific Avenue', 'North Carolina Avenue', 'Pennsylvania Avenue'], value: 4, rent: [2, 4, 7] },
  { suit: 'Dark Blue', names: ['Park Place', 'Boardwalk'], value: 4, rent: [3, 8] },
  { suit: 'Railroad', names: ['Reading Railroad', 'Pennsylvania Railroad', 'B. & O. Railroad', 'Short Line Railroad'], value: 2, rent: [1, 2, 3, 4] },
  { suit: 'Utility', names: ['Electric Company', 'Water Works'], value: 2, rent: [1, 2] },
];

const propertyCards: CardDef[] = propertyGroups.flatMap(group => group.names.map(name => ({
  id: `property-${name.toLowerCase().replaceAll(/[^a-z]+/g, '-')}`,
  name,
  kind: 'property' as const,
  value: group.value,
  count: 1,
  suits: [group.suit],
  rent: group.rent,
  text: `${group.suit} property. Full set: ${group.names.length} card(s).`,
})));

const wildCards: CardDef[] = [
  { id: 'wild-light-blue-brown', name: 'Light Blue / Brown Wild', kind: 'wild', value: 1, count: 1, suits: ['Light Blue', 'Brown'], text: 'Wild property: choose a printed colour; may be rearranged on your turn.' },
  { id: 'wild-light-blue-railroad', name: 'Light Blue / Railroad Wild', kind: 'wild', value: 4, count: 1, suits: ['Light Blue', 'Railroad'], text: 'Wild property: choose a printed colour; may be rearranged on your turn.' },
  { id: 'wild-pink-orange', name: 'Pink / Orange Wild', kind: 'wild', value: 2, count: 2, suits: ['Pink', 'Orange'], text: 'Wild property: choose a printed colour; may be rearranged on your turn.' },
  { id: 'wild-red-yellow', name: 'Red / Yellow Wild', kind: 'wild', value: 3, count: 2, suits: ['Red', 'Yellow'], text: 'Wild property: choose a printed colour; may be rearranged on your turn.' },
  { id: 'wild-dark-blue-green', name: 'Dark Blue / Green Wild', kind: 'wild', value: 4, count: 1, suits: ['Dark Blue', 'Green'], text: 'Wild property: choose a printed colour; may be rearranged on your turn.' },
  { id: 'wild-green-railroad', name: 'Green / Railroad Wild', kind: 'wild', value: 4, count: 1, suits: ['Green', 'Railroad'], text: 'Wild property: choose a printed colour; may be rearranged on your turn.' },
  { id: 'wild-railroad-utility', name: 'Railroad / Utility Wild', kind: 'wild', value: 2, count: 1, suits: ['Railroad', 'Utility'], text: 'Wild property: choose a printed colour; may be rearranged on your turn.' },
  { id: 'wild-multicolour', name: 'Multi-colour Wild', kind: 'wild', value: 0, count: 2, suits: ['Brown', 'Light Blue', 'Pink', 'Orange', 'Red', 'Yellow', 'Green', 'Dark Blue', 'Railroad', 'Utility'], text: 'Every-colour wild property. Cannot be banked or used as payment.' },
];

const actionCards: CardDef[] = [
  { id: 'deal-breaker', name: 'Deal Breaker', kind: 'action', value: 5, count: 2, effect: 'deal-breaker', text: 'Steal a complete property set from an opponent.' },
  { id: 'forced-deal', name: 'Forced Deal', kind: 'action', value: 3, count: 3, effect: 'forced-deal', text: 'Swap one of your properties with an opponent’s eligible property.' },
  { id: 'sly-deal', name: 'Sly Deal', kind: 'action', value: 3, count: 3, effect: 'sly-deal', text: 'Steal one property from an opponent; not from a complete set.' },
  { id: 'just-say-no', name: 'Just Say No', kind: 'action', value: 4, count: 3, effect: 'just-say-no', text: 'Cancel an Action card played against you.' },
  { id: 'debt-collector', name: 'Debt Collector', kind: 'action', value: 3, count: 3, effect: 'debt-collector', text: 'One opponent owes you M5M.' },
  { id: 'birthday', name: 'It’s My Birthday', kind: 'action', value: 2, count: 3, effect: 'birthday', text: 'All opponents owe you M2M.' },
  { id: 'double-rent', name: 'Double The Rent', kind: 'action', value: 1, count: 2, effect: 'double-rent', text: 'Play with a Rent card to double rent.' },
  { id: 'house', name: 'House', kind: 'building', value: 3, count: 3, effect: 'house', text: 'Add to a complete non-Railroad/non-Utility set to increase rent.' },
  { id: 'hotel', name: 'Hotel', kind: 'building', value: 4, count: 2, effect: 'hotel', text: 'Add to a complete set that already has a House to increase rent.' },
  { id: 'pass-go', name: 'Pass Go', kind: 'action', value: 1, count: 10, effect: 'pass-go', text: 'Draw two extra cards. More than one may be played per turn.' },
];

const rentCards: CardDef[] = [
  { id: 'rent-brown-light-blue', name: 'Brown / Light Blue Rent', kind: 'rent', value: 1, count: 2, suits: ['Brown', 'Light Blue'], effect: 'rent', text: 'Charge all players rent for one listed colour.' },
  { id: 'rent-pink-orange', name: 'Pink / Orange Rent', kind: 'rent', value: 1, count: 2, suits: ['Pink', 'Orange'], effect: 'rent', text: 'Charge all players rent for one listed colour.' },
  { id: 'rent-red-yellow', name: 'Red / Yellow Rent', kind: 'rent', value: 1, count: 2, suits: ['Red', 'Yellow'], effect: 'rent', text: 'Charge all players rent for one listed colour.' },
  { id: 'rent-dark-blue-green', name: 'Dark Blue / Green Rent', kind: 'rent', value: 1, count: 2, suits: ['Dark Blue', 'Green'], effect: 'rent', text: 'Charge all players rent for one listed colour.' },
  { id: 'rent-railroad-utility', name: 'Railroad / Utility Rent', kind: 'rent', value: 1, count: 2, suits: ['Railroad', 'Utility'], effect: 'rent', text: 'Charge all players rent for one listed colour.' },
  { id: 'rent-multicolour', name: 'Multi-colour Rent', kind: 'rent', value: 3, count: 3, suits: ['Brown', 'Light Blue', 'Pink', 'Orange', 'Red', 'Yellow', 'Green', 'Dark Blue', 'Railroad', 'Utility'], effect: 'rent', text: 'Choose one opponent and charge rent for one colour.' },
];

const moneyCards: CardDef[] = [
  ...([{ value: 1, count: 6 }, { value: 2, count: 5 }, { value: 3, count: 3 }, { value: 4, count: 3 }, { value: 5, count: 2 }, { value: 10, count: 1 }] as const)
    .map(x => ({ id: `money-${x.value}`, name: `M${x.value}M`, kind: 'money' as const, value: x.value, count: x.count, text: `Bank as M${x.value}M or use to pay another player.` })),
];

export const CARD_DEFINITIONS: CardDef[] = [
  ...propertyCards, ...wildCards, ...actionCards, ...rentCards, ...moneyCards,
];
export const REFERENCE_CARD_COUNT = 4;

export function createDeck(random: () => number = Math.random): Card[] {
  const cards = CARD_DEFINITIONS.flatMap(definition =>
    Array.from({ length: definition.count }, (_, index) => ({
      ...definition,
      instanceId: `${definition.id}-${index + 1}`,
    })),
  );
  for (let index = cards.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [cards[index], cards[other]] = [cards[other], cards[index]];
  }
  return cards;
}

export function deckComposition() {
  const playable = CARD_DEFINITIONS.reduce((total, card) => total + card.count, 0);
  return {
    playable,
    referenceCards: REFERENCE_CARD_COUNT,
    total: playable + REFERENCE_CARD_COUNT,
    definitions: CARD_DEFINITIONS.length,
    byKind: Object.fromEntries(
      ['property', 'wild', 'money', 'rent', 'action', 'building'].map(kind => [
        kind,
        CARD_DEFINITIONS.filter(card => card.kind === kind).reduce((total, card) => total + card.count, 0),
      ]),
    ),
  };
}
