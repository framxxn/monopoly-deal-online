import { DurableObject } from "cloudflare:workers";
// src/game/deck.ts
var propertyCards = [
	{
		suit: "Brown",
		names: ["Mediterranean Avenue", "Baltic Avenue"],
		value: 1,
		rent: [1, 2]
	},
	{
		suit: "Light Blue",
		names: [
			"Oriental Avenue",
			"Vermont Avenue",
			"Connecticut Avenue"
		],
		value: 1,
		rent: [
			1,
			2,
			3
		]
	},
	{
		suit: "Pink",
		names: [
			"St. Charles Place",
			"States Avenue",
			"Virginia Avenue"
		],
		value: 2,
		rent: [
			1,
			2,
			4
		]
	},
	{
		suit: "Orange",
		names: [
			"St. James Place",
			"Tennessee Avenue",
			"New York Avenue"
		],
		value: 2,
		rent: [
			1,
			3,
			5
		]
	},
	{
		suit: "Red",
		names: [
			"Kentucky Avenue",
			"Indiana Avenue",
			"Illinois Avenue"
		],
		value: 3,
		rent: [
			2,
			3,
			6
		]
	},
	{
		suit: "Yellow",
		names: [
			"Atlantic Avenue",
			"Ventnor Avenue",
			"Marvin Gardens"
		],
		value: 3,
		rent: [
			2,
			4,
			6
		]
	},
	{
		suit: "Green",
		names: [
			"Pacific Avenue",
			"North Carolina Avenue",
			"Pennsylvania Avenue"
		],
		value: 4,
		rent: [
			2,
			4,
			7
		]
	},
	{
		suit: "Dark Blue",
		names: ["Park Place", "Boardwalk"],
		value: 4,
		rent: [3, 8]
	},
	{
		suit: "Railroad",
		names: [
			"Reading Railroad",
			"Pennsylvania Railroad",
			"B. & O. Railroad",
			"Short Line Railroad"
		],
		value: 2,
		rent: [
			1,
			2,
			3,
			4
		]
	},
	{
		suit: "Utility",
		names: ["Electric Company", "Water Works"],
		value: 2,
		rent: [1, 2]
	}
].flatMap((group) => group.names.map((name) => ({
	id: `property-${name.toLowerCase().replaceAll(/[^a-z]+/g, "-")}`,
	name,
	kind: "property",
	value: group.value,
	count: 1,
	suits: [group.suit],
	rent: group.rent,
	text: `${group.suit} property. Full set: ${group.names.length} card(s).`
})));
var wildCards = [
	{
		id: "wild-light-blue-brown",
		name: "Light Blue / Brown Wild",
		kind: "wild",
		value: 1,
		count: 1,
		suits: ["Light Blue", "Brown"],
		text: "Wild property: choose a printed colour; may be rearranged on your turn."
	},
	{
		id: "wild-light-blue-railroad",
		name: "Light Blue / Railroad Wild",
		kind: "wild",
		value: 4,
		count: 1,
		suits: ["Light Blue", "Railroad"],
		text: "Wild property: choose a printed colour; may be rearranged on your turn."
	},
	{
		id: "wild-pink-orange",
		name: "Pink / Orange Wild",
		kind: "wild",
		value: 2,
		count: 2,
		suits: ["Pink", "Orange"],
		text: "Wild property: choose a printed colour; may be rearranged on your turn."
	},
	{
		id: "wild-red-yellow",
		name: "Red / Yellow Wild",
		kind: "wild",
		value: 3,
		count: 2,
		suits: ["Red", "Yellow"],
		text: "Wild property: choose a printed colour; may be rearranged on your turn."
	},
	{
		id: "wild-dark-blue-green",
		name: "Dark Blue / Green Wild",
		kind: "wild",
		value: 4,
		count: 1,
		suits: ["Dark Blue", "Green"],
		text: "Wild property: choose a printed colour; may be rearranged on your turn."
	},
	{
		id: "wild-green-railroad",
		name: "Green / Railroad Wild",
		kind: "wild",
		value: 4,
		count: 1,
		suits: ["Green", "Railroad"],
		text: "Wild property: choose a printed colour; may be rearranged on your turn."
	},
	{
		id: "wild-railroad-utility",
		name: "Railroad / Utility Wild",
		kind: "wild",
		value: 2,
		count: 1,
		suits: ["Railroad", "Utility"],
		text: "Wild property: choose a printed colour; may be rearranged on your turn."
	},
	{
		id: "wild-multicolour",
		name: "Multi-colour Wild",
		kind: "wild",
		value: 0,
		count: 2,
		suits: [
			"Brown",
			"Light Blue",
			"Pink",
			"Orange",
			"Red",
			"Yellow",
			"Green",
			"Dark Blue",
			"Railroad",
			"Utility"
		],
		text: "Every-colour wild property. Cannot be banked or used as payment."
	}
];
var actionCards = [
	{
		id: "deal-breaker",
		name: "Deal Breaker",
		kind: "action",
		value: 5,
		count: 2,
		effect: "deal-breaker",
		text: "Steal a complete property set from an opponent."
	},
	{
		id: "forced-deal",
		name: "Forced Deal",
		kind: "action",
		value: 3,
		count: 3,
		effect: "forced-deal",
		text: "Swap one of your properties with an opponent’s eligible property."
	},
	{
		id: "sly-deal",
		name: "Sly Deal",
		kind: "action",
		value: 3,
		count: 3,
		effect: "sly-deal",
		text: "Steal one property from an opponent; not from a complete set."
	},
	{
		id: "just-say-no",
		name: "Just Say No",
		kind: "action",
		value: 4,
		count: 3,
		effect: "just-say-no",
		text: "Cancel an Action card played against you."
	},
	{
		id: "debt-collector",
		name: "Debt Collector",
		kind: "action",
		value: 3,
		count: 3,
		effect: "debt-collector",
		text: "One opponent owes you M5M."
	},
	{
		id: "birthday",
		name: "It’s My Birthday",
		kind: "action",
		value: 2,
		count: 3,
		effect: "birthday",
		text: "All opponents owe you M2M."
	},
	{
		id: "double-rent",
		name: "Double The Rent",
		kind: "action",
		value: 1,
		count: 2,
		effect: "double-rent",
		text: "Play with a Rent card to double rent."
	},
	{
		id: "house",
		name: "House",
		kind: "building",
		value: 3,
		count: 3,
		effect: "house",
		text: "Add to a complete non-Railroad/non-Utility set to increase rent."
	},
	{
		id: "hotel",
		name: "Hotel",
		kind: "building",
		value: 4,
		count: 2,
		effect: "hotel",
		text: "Add to a complete set that already has a House to increase rent."
	},
	{
		id: "pass-go",
		name: "Pass Go",
		kind: "action",
		value: 1,
		count: 10,
		effect: "pass-go",
		text: "Draw two extra cards. More than one may be played per turn."
	}
];
var rentCards = [
	{
		id: "rent-brown-light-blue",
		name: "Brown / Light Blue Rent",
		kind: "rent",
		value: 1,
		count: 2,
		suits: ["Brown", "Light Blue"],
		effect: "rent",
		text: "Charge all players rent for one listed colour."
	},
	{
		id: "rent-pink-orange",
		name: "Pink / Orange Rent",
		kind: "rent",
		value: 1,
		count: 2,
		suits: ["Pink", "Orange"],
		effect: "rent",
		text: "Charge all players rent for one listed colour."
	},
	{
		id: "rent-red-yellow",
		name: "Red / Yellow Rent",
		kind: "rent",
		value: 1,
		count: 2,
		suits: ["Red", "Yellow"],
		effect: "rent",
		text: "Charge all players rent for one listed colour."
	},
	{
		id: "rent-dark-blue-green",
		name: "Dark Blue / Green Rent",
		kind: "rent",
		value: 1,
		count: 2,
		suits: ["Dark Blue", "Green"],
		effect: "rent",
		text: "Charge all players rent for one listed colour."
	},
	{
		id: "rent-railroad-utility",
		name: "Railroad / Utility Rent",
		kind: "rent",
		value: 1,
		count: 2,
		suits: ["Railroad", "Utility"],
		effect: "rent",
		text: "Charge all players rent for one listed colour."
	},
	{
		id: "rent-multicolour",
		name: "Multi-colour Rent",
		kind: "rent",
		value: 3,
		count: 3,
		suits: [
			"Brown",
			"Light Blue",
			"Pink",
			"Orange",
			"Red",
			"Yellow",
			"Green",
			"Dark Blue",
			"Railroad",
			"Utility"
		],
		effect: "rent",
		text: "Choose one opponent and charge rent for one colour."
	}
];
var moneyCards = [...[
	{
		value: 1,
		count: 6
	},
	{
		value: 2,
		count: 5
	},
	{
		value: 3,
		count: 3
	},
	{
		value: 4,
		count: 3
	},
	{
		value: 5,
		count: 2
	},
	{
		value: 10,
		count: 1
	}
].map((x) => ({
	id: `money-${x.value}`,
	name: `M${x.value}M`,
	kind: "money",
	value: x.value,
	count: x.count,
	text: `Bank as M${x.value}M or use to pay another player.`
}))];
var CARD_DEFINITIONS = [
	...propertyCards,
	...wildCards,
	...actionCards,
	...rentCards,
	...moneyCards
];
function createDeck(random = Math.random) {
	const cards = CARD_DEFINITIONS.flatMap((definition) => Array.from({ length: definition.count }, (_, index) => ({
		...definition,
		instanceId: `${definition.id}-${index + 1}`
	})));
	for (let index = cards.length - 1; index > 0; index--) {
		const other = Math.floor(random() * (index + 1));
		[cards[index], cards[other]] = [cards[other], cards[index]];
	}
	return cards;
}
// src/game/engine.ts
var SET_SIZE$1 = {
	Brown: 2,
	"Light Blue": 3,
	Pink: 3,
	Orange: 3,
	Red: 3,
	Yellow: 3,
	Green: 3,
	"Dark Blue": 2,
	Railroad: 4,
	Utility: 2
};
var uid = () => Math.random().toString(36).slice(2, 10);
var clone = (value) => structuredClone(value);
var current = (s) => s.players[s.currentPlayer];
var player = (s, id) => {
	const found = s.players.find((p) => p.id === id);
	if (!found) throw new Error("Player not found.");
	return found;
};
var assertTurn = (s, id) => {
	if (s.phase !== "playing") throw new Error("Game is not active.");
	if (current(s).id !== id) throw new Error("It is not your turn.");
};
var assertDrawn = (s) => {
	if (!s.hasDrawn) throw new Error("Draw before playing cards.");
};
var assertPlay = (s) => {
	if (s.playsThisTurn >= 3) throw new Error("You have used all three plays this turn.");
};
var consumePlay = (s) => {
	s.playsThisTurn += 1;
};
var take$1 = (hand, id) => {
	const index = hand.findIndex((c) => c.instanceId === id);
	if (index < 0) throw new Error("Card is not in your hand.");
	return hand.splice(index, 1)[0];
};
var shuffle = (items) => {
	for (let i = items.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[items[i], items[j]] = [items[j], items[i]];
	}
};
function drawInto(s, p, count) {
	for (let i = 0; i < count; i++) {
		if (!s.deck.length && s.discard.length) {
			s.deck = s.discard.splice(0);
			shuffle(s.deck);
		}
		const card = s.deck.pop();
		if (!card) break;
		p.hand.push(card);
	}
}
function finishIfNeeded(s) {
	const w = winner(s);
	if (w) {
		s.phase = "finished";
		s.winnerId = w.id;
		s.log.push(`${w.name} wins with three different complete property sets!`);
	}
	return s;
}
function setForCard(card) {
	return card.assignedSuit ?? (card.kind === "wild" ? void 0 : card.suits?.[0]);
}
function cardsInSet$1(p, suit) {
	return p.properties.filter((c) => (c.kind === "property" || c.kind === "wild") && setForCard(c) === suit);
}
function isEveryColorWild$1(card) {
	return card.kind === "wild" && (card.suits?.length ?? 0) >= 10;
}
function isCompleteSet$1(p, suit) {
	const cards = cardsInSet$1(p, suit);
	return cards.length >= SET_SIZE$1[suit] && cards.some((card) => !isEveryColorWild$1(card));
}
function createGame(names, random = Math.random) {
	if (names.length < 2 || names.length > 5) throw new Error("A game needs 2–5 players.");
	const deck = createDeck(random);
	const players = names.map((name) => ({
		id: uid(),
		name: name.trim() || "Player",
		hand: [],
		bank: [],
		properties: [],
		connected: true
	}));
	players.forEach((p) => p.hand.push(...deck.splice(0, 5)));
	return {
		id: uid(),
		players,
		deck,
		discard: [],
		currentPlayer: 0,
		turn: 1,
		playsThisTurn: 0,
		hasDrawn: false,
		phase: "playing",
		log: ["Game started. Each player received five cards."]
	};
}
function draw(state, playerId) {
	const s = clone(state);
	assertTurn(s, playerId);
	if (s.hasDrawn) throw new Error("You have already drawn this turn.");
	const p = current(s);
	const count = p.hand.length === 0 ? 5 : 2;
	const before = p.hand.length;
	drawInto(s, p, count);
	s.hasDrawn = true;
	s.log.push(`${p.name} drew ${p.hand.length - before} card(s).`);
	return s;
}
function bankCard(state, playerId, cardId) {
	const s = clone(state);
	assertTurn(s, playerId);
	assertDrawn(s);
	assertPlay(s);
	const p = current(s);
	const card = take$1(p.hand, cardId);
	if (card.kind === "wild" && card.value === 0) throw new Error("A multicolour wild property cannot be banked.");
	if (![
		"money",
		"action",
		"rent",
		"building",
		"wild"
	].includes(card.kind)) throw new Error("This card cannot be banked.");
	p.bank.push(card);
	consumePlay(s);
	s.log.push(`${p.name} banked ${card.name}.`);
	return finishIfNeeded(s);
}
function placeProperty(state, playerId, cardId, suit) {
	const s = clone(state);
	assertTurn(s, playerId);
	assertDrawn(s);
	assertPlay(s);
	const p = current(s);
	const card = take$1(p.hand, cardId);
	if (!["property", "wild"].includes(card.kind)) throw new Error("Only property cards can be placed here.");
	if (card.kind === "wild" && !suit) throw new Error("Choose a colour for this wild property.");
	if (suit && card.suits && !card.suits.includes(suit)) throw new Error("That wild card cannot represent this colour.");
	if (card.kind === "property") card.assignedSuit = card.suits?.[0];
	else card.assignedSuit = suit;
	const assignedSuit = card.assignedSuit;
	if (assignedSuit && cardsInSet$1(p, assignedSuit).length >= SET_SIZE$1[assignedSuit]) throw new Error(`The ${assignedSuit} set is already full.`);
	p.properties.push(card);
	consumePlay(s);
	s.log.push(`${p.name} placed ${card.name}${card.assignedSuit ? ` as ${card.assignedSuit}` : ""}.`);
	return finishIfNeeded(s);
}
function rearrangeWild(state, playerId, cardId, suit) {
	const s = clone(state);
	assertTurn(s, playerId);
	const card = current(s).properties.find((c) => c.instanceId === cardId);
	if (!card || card.kind !== "wild") throw new Error("Choose a wild property in your collection.");
	if (!card.suits?.includes(suit)) throw new Error("That wild card cannot represent this colour.");
	if (cardsInSet$1(current(s), suit).filter((c) => c.instanceId !== cardId).length >= SET_SIZE$1[suit]) throw new Error(`The ${suit} set is already full.`);
	const oldSuit = card.assignedSuit;
	const oldWasComplete = oldSuit ? isCompleteSet$1(current(s), oldSuit) : false;
	card.assignedSuit = suit;
	if (oldSuit && oldSuit !== suit && oldWasComplete && !isCompleteSet$1(current(s), oldSuit)) {
		const improvements = current(s).properties.filter((c) => c.kind === "building" && c.assignedSuit === oldSuit);
		current(s).properties = current(s).properties.filter((c) => !improvements.includes(c));
		current(s).bank.push(...improvements);
		if (improvements.length) s.log.push(`The ${oldSuit} set was broken; its improvements moved to the Bank.`);
	}
	s.log.push(`${current(s).name} moved a wild property to ${suit}.`);
	return finishIfNeeded(s);
}
function placeBuilding(state, playerId, cardId, suit) {
	const s = clone(state);
	assertTurn(s, playerId);
	assertDrawn(s);
	assertPlay(s);
	const p = current(s);
	const card = take$1(p.hand, cardId);
	if (card.kind !== "building" || !["house", "hotel"].includes(card.effect ?? "")) throw new Error("Choose a House or Hotel card.");
	if (suit === "Railroad" || suit === "Utility") throw new Error("Buildings cannot be placed on Railroad or Utility sets.");
	if (!getCompletedSets(p).includes(suit)) throw new Error("You need a complete property set before adding a building.");
	const existing = p.properties.filter((c) => c.kind === "building" && c.assignedSuit === suit);
	if (card.effect === "house" && existing.some((c) => c.effect === "house" || c.effect === "hotel")) throw new Error("This set already has a house.");
	if (card.effect === "hotel" && !existing.some((c) => c.effect === "house")) throw new Error("A hotel requires a house in that set.");
	if (card.effect === "hotel" && existing.some((c) => c.effect === "hotel")) throw new Error("This set already has a hotel.");
	card.assignedSuit = suit;
	p.properties.push(card);
	consumePlay(s);
	s.log.push(`${p.name} added a ${card.name} to the ${suit} set.`);
	return s;
}
function playAction(state, playerId, cardId, targetId, targetPropertyId) {
	const s = clone(state);
	assertTurn(s, playerId);
	assertDrawn(s);
	assertPlay(s);
	const actor = current(s);
	const card = take$1(actor.hand, cardId);
	if (card.kind !== "action" || !card.effect) throw new Error("Choose an action card.");
	const effect = card.effect;
	if (effect === "just-say-no" || effect === "double-rent") throw new Error("This card must be used as a reaction or with a Rent card.");
	if (effect === "pass-go") {
		s.discard.push(card);
		drawInto(s, actor, 2);
		consumePlay(s);
		s.log.push(`${actor.name} played Pass Go and drew two cards.`);
		return s;
	}
	if (effect === "birthday" || effect === "debt-collector") throw new Error("Use the payment-action flow for Birthday and Debt Collector.");
	if (effect === "forced-deal") throw new Error("Use the Forced Deal swap flow.");
	if (effect === "deal-breaker" || effect === "sly-deal") {
		if (!targetId || targetId === actor.id) throw new Error("Choose an opponent.");
		if (!targetPropertyId) throw new Error("Choose a target property.");
		const target = player(s, targetId);
		const chosen = target.properties.find((c) => c.instanceId === targetPropertyId);
		if (!chosen || !["property", "wild"].includes(chosen.kind)) throw new Error("Target property not found.");
		const suit = setForCard(chosen);
		if (effect === "deal-breaker") {
			if (!suit || !isCompleteSet$1(target, suit)) throw new Error("Deal Breaker requires a complete property set.");
		} else if (suit && isCompleteSet$1(target, suit)) throw new Error("Sly Deal cannot take a card from a complete set.");
		consumePlay(s);
		s.pending = {
			type: effect === "deal-breaker" ? "deal-breaker" : "steal",
			actorId: actor.id,
			targetIds: [target.id],
			card,
			selectedPropertyIds: [targetPropertyId]
		};
		s.log.push(`${actor.name} played ${card.name}; ${target.name} may respond.`);
		return s;
	}
	throw new Error("Unsupported action card.");
}
function startForcedDeal(state, actorId, cardId, ownPropertyId, targetId, targetPropertyId) {
	const s = clone(state);
	assertTurn(s, actorId);
	assertDrawn(s);
	assertPlay(s);
	if (actorId === targetId) throw new Error("Choose another player.");
	const actor = current(s);
	const card = take$1(actor.hand, cardId);
	if (card.effect !== "forced-deal") throw new Error("Choose a Forced Deal card.");
	const target = player(s, targetId);
	const own = actor.properties.find((c) => c.instanceId === ownPropertyId);
	const theirs = target.properties.find((c) => c.instanceId === targetPropertyId);
	if (!own || !theirs || !["property", "wild"].includes(own.kind) || !["property", "wild"].includes(theirs.kind)) throw new Error("Choose two property cards to swap.");
	for (const [owner, propertyCard] of [[actor, own], [target, theirs]]) {
		const suit = setForCard(propertyCard);
		if (suit && isCompleteSet$1(owner, suit)) throw new Error("Forced Deal cannot take a card from a complete set.");
	}
	consumePlay(s);
	s.pending = {
		type: "swap",
		actorId,
		targetIds: [targetId],
		card,
		selectedPropertyIds: [ownPropertyId, targetPropertyId]
	};
	s.log.push(`${actor.name} played Forced Deal; ${target.name} may respond.`);
	return s;
}
function resolvePendingAction(state, responderId) {
	const s = clone(state);
	const pending = s.pending;
	if (!pending || ![
		"steal",
		"deal-breaker",
		"swap"
	].includes(pending.type) || !pending.targetIds.includes(responderId)) throw new Error("This player has no pending property action to resolve.");
	const actor = player(s, pending.actorId);
	const target = player(s, responderId);
	const ids = pending.selectedPropertyIds ?? [];
	if (pending.type === "swap") {
		const own = actor.properties.find((c) => c.instanceId === ids[0]);
		const theirs = target.properties.find((c) => c.instanceId === ids[1]);
		if (!own || !theirs) throw new Error("A selected property is no longer available.");
		for (const [owner, propertyCard] of [[actor, own], [target, theirs]]) {
			const suit = setForCard(propertyCard);
			if (suit && isCompleteSet$1(owner, suit)) throw new Error("Forced Deal cannot take a card from a complete set.");
		}
		actor.properties = actor.properties.filter((c) => c.instanceId !== own.instanceId);
		target.properties = target.properties.filter((c) => c.instanceId !== theirs.instanceId);
		actor.properties.push(theirs);
		target.properties.push(own);
	} else {
		const chosen = target.properties.find((c) => c.instanceId === ids[0]);
		if (!chosen) throw new Error("The selected target property is no longer available.");
		const suit = setForCard(chosen);
		if (!suit) throw new Error("The target wild property has no assigned colour.");
		if (pending.type === "steal") {
			if (isCompleteSet$1(target, suit)) throw new Error("Sly Deal cannot take a card from a complete set.");
			target.properties = target.properties.filter((c) => c.instanceId !== chosen.instanceId);
			actor.properties.push(chosen);
		} else {
			if (!isCompleteSet$1(target, suit)) throw new Error("Deal Breaker requires a complete property set.");
			const stolen = target.properties.filter((c) => (c.kind === "property" || c.kind === "wild") && setForCard(c) === suit || c.kind === "building" && c.assignedSuit === suit);
			target.properties = target.properties.filter((c) => !stolen.includes(c));
			actor.properties.push(...stolen);
		}
	}
	s.discard.push(pending.card);
	s.pending = void 0;
	s.log.push(`${actor.name} resolved ${pending.card.name} against ${target.name}.`);
	return finishIfNeeded(s);
}
function endTurn(state, playerId) {
	const s = clone(state);
	assertTurn(s, playerId);
	assertDrawn(s);
	const p = current(s);
	if (p.hand.length > 7) throw new Error(`Discard ${p.hand.length - 7} card(s) before ending your turn.`);
	s.currentPlayer = (s.currentPlayer + 1) % s.players.length;
	s.turn += 1;
	s.playsThisTurn = 0;
	s.hasDrawn = false;
	s.log.push(`${p.name} ended their turn.`);
	return s;
}
function discardCard(state, playerId, cardId) {
	const s = clone(state);
	assertTurn(s, playerId);
	assertDrawn(s);
	const p = current(s);
	if (p.hand.length <= 7) throw new Error("You only discard at the end of a turn when you have more than seven cards.");
	const card = take$1(p.hand, cardId);
	s.deck.unshift(card);
	s.log.push(`${p.name} placed ${card.name} at the bottom of the draw pile.`);
	return s;
}
function getCompletedSets(p) {
	return Object.keys(SET_SIZE$1).filter((suit) => isCompleteSet$1(p, suit));
}
function winner(state) {
	return state.players.find((p) => new Set(getCompletedSets(p)).size >= 3);
}
// src/game/transactions.ts
var SET_SIZE = {
	Brown: 2,
	"Light Blue": 3,
	Pink: 3,
	Orange: 3,
	Red: 3,
	Yellow: 3,
	Green: 3,
	"Dark Blue": 2,
	Railroad: 4,
	Utility: 2
};
var RENT_VALUES = {
	Brown: [1, 2],
	"Light Blue": [
		1,
		2,
		3
	],
	Pink: [
		1,
		2,
		4
	],
	Orange: [
		1,
		3,
		5
	],
	Red: [
		2,
		3,
		6
	],
	Yellow: [
		2,
		4,
		6
	],
	Green: [
		2,
		4,
		7
	],
	"Dark Blue": [3, 8],
	Railroad: [
		1,
		2,
		3,
		4
	],
	Utility: [1, 2]
};
var copy = (value) => structuredClone(value);
var getPlayer = (state, id) => {
	const found = state.players.find((p) => p.id === id);
	if (!found) throw new Error("Player not found.");
	return found;
};
var activePlayer = (state) => state.players[state.currentPlayer];
var cardsInSet = (p, suit) => p.properties.filter((c) => (c.kind === "property" || c.kind === "wild") && (c.assignedSuit ?? (c.kind === "property" ? c.suits?.[0] : void 0)) === suit);
var isEveryColorWild = (card) => card.kind === "wild" && (card.suits?.length ?? 0) >= 10;
var isCompleteSet = (p, suit) => {
	const cards = cardsInSet(p, suit);
	return cards.length >= SET_SIZE[suit] && cards.some((card) => !isEveryColorWild(card));
};
var winCheck = (state) => {
	const winner = state.players.find((p) => {
		const sets = Object.keys(SET_SIZE).filter((s) => isCompleteSet(p, s));
		return new Set(sets).size >= 3;
	});
	if (winner) {
		state.phase = "finished";
		state.winnerId = winner.id;
		state.pending = void 0;
		state.log.push(`${winner.name} wins with three different complete property sets!`);
	}
	return state;
};
var take = (hand, id) => {
	const index = hand.findIndex((c) => c.instanceId === id);
	if (index < 0) throw new Error("Card is not in your hand.");
	return hand.splice(index, 1)[0];
};
function assertCanPlay(state, playerId, count) {
	if (state.phase !== "playing") throw new Error("Game is not active.");
	if (activePlayer(state).id !== playerId) throw new Error("It is not your turn.");
	if (!state.hasDrawn) throw new Error("Draw before playing cards.");
	if (state.playsThisTurn + count > 3) throw new Error("You have used all three plays this turn.");
}
function requirePendingPayer(state, payerId) {
	const pending = state.pending;
	if (!pending || pending.type !== "pay" || !pending.targetIds.includes(payerId)) throw new Error("This player does not currently owe a payment.");
	return pending;
}
/** Calculate the rent for one property colour, including any attached House and Hotel. */
function calculateRent(state, ownerId, suit) {
	const owner = getPlayer(state, ownerId);
	const count = cardsInSet(owner, suit).length;
	if (!count) return 0;
	const base = RENT_VALUES[suit][Math.min(count, RENT_VALUES[suit].length) - 1];
	const complete = isCompleteSet(owner, suit);
	const buildings = owner.properties.filter((c) => c.kind === "building" && c.assignedSuit === suit);
	return base + (complete && buildings.some((c) => c.effect === "house") ? 3 : 0) + (complete && buildings.some((c) => c.effect === "hotel") ? 4 : 0);
}
/**
* Play a Rent card. Two-colour Rent cards charge every opponent; the multicolour
* Rent card targets exactly one opponent. Double the Rent cards each use one play.
*/
function startRent(state, actorId, rentCardId, suit, targetId, doubleRentCardIds = []) {
	const s = copy(state);
	assertCanPlay(s, actorId, 1 + doubleRentCardIds.length);
	if (new Set(doubleRentCardIds).size !== doubleRentCardIds.length || doubleRentCardIds.includes(rentCardId)) throw new Error("Invalid Double the Rent selection.");
	if (doubleRentCardIds.length > 2) throw new Error("You can play at most two Double the Rent cards with one Rent card.");
	const actor = activePlayer(s);
	const rentCard = actor.hand.find((c) => c.instanceId === rentCardId);
	if (!rentCard || rentCard.kind !== "rent") throw new Error("Choose a Rent card from your hand.");
	if (!rentCard.suits?.includes(suit)) throw new Error("That Rent card cannot charge this colour.");
	if (doubleRentCardIds.map((id) => actor.hand.find((c) => c.instanceId === id)).some((c) => !c || c.effect !== "double-rent")) throw new Error("Choose valid Double the Rent cards.");
	const opponents = s.players.filter((p) => p.id !== actorId);
	const isMulticolour = (rentCard.suits?.length ?? 0) > 2;
	if (isMulticolour && (!targetId || !opponents.some((p) => p.id === targetId))) throw new Error("Choose one opponent for the multicolour Rent card.");
	if (!isMulticolour && targetId) throw new Error("Two-colour Rent cards charge all opponents.");
	const amount = calculateRent(s, actorId, suit) * 2 ** doubleRentCardIds.length;
	if (amount <= 0) throw new Error(`You do not own any ${suit} properties to charge rent on.`);
	take(actor.hand, rentCardId);
	s.discard.push(rentCard);
	for (const id of doubleRentCardIds) s.discard.push(take(actor.hand, id));
	s.playsThisTurn += 1 + doubleRentCardIds.length;
	s.pending = {
		type: "pay",
		actorId,
		targetIds: isMulticolour ? [targetId] : opponents.map((p) => p.id),
		card: rentCard,
		amount
	};
	s.log.push(`${actor.name} charged ${amount}M rent on ${suit}.`);
	return s;
}
/** Start Debt Collector (M5) or It's My Birthday (M2) payment requests. */
function startPaymentAction(state, actorId, cardId, targetId) {
	const s = copy(state);
	assertCanPlay(s, actorId, 1);
	const actor = activePlayer(s);
	const card = actor.hand.find((c) => c.instanceId === cardId);
	if (!card || card.kind !== "action" || !["birthday", "debt-collector"].includes(card.effect ?? "")) throw new Error("Choose Debt Collector or It’s My Birthday.");
	const opponents = s.players.filter((p) => p.id !== actorId);
	let targetIds;
	let amount;
	if (card.effect === "birthday") {
		targetIds = opponents.map((p) => p.id);
		amount = 2;
	} else {
		if (!targetId || !opponents.some((p) => p.id === targetId)) throw new Error("Choose one opponent.");
		targetIds = [targetId];
		amount = 5;
	}
	take(actor.hand, cardId);
	s.discard.push(card);
	s.playsThisTurn += 1;
	s.pending = {
		type: "pay",
		actorId,
		targetIds,
		card,
		amount
	};
	s.log.push(`${actor.name} played ${card.name}; ${targetIds.length} player(s) owe ${amount}M each.`);
	return s;
}
/**
* Resolve the current payment using only cards already on the table.
* No change is ever returned. If the payer cannot cover the amount, they must
* give every asset they have in front of them.
*/
function payPending(state, payerId, cardIds) {
	const s = copy(state);
	const pending = requirePendingPayer(s, payerId);
	const recipient = getPlayer(s, pending.actorId);
	const payer = getPlayer(s, payerId);
	if (payerId === recipient.id) throw new Error("A player cannot pay themselves.");
	if (new Set(cardIds).size !== cardIds.length) throw new Error("A card can only be selected once.");
	const available = [...payer.bank, ...payer.properties].filter((card) => card.value > 0);
	const chosen = cardIds.map((id) => available.find((c) => c.instanceId === id));
	if (chosen.some((c) => !c)) throw new Error("Payments can only use cards in your Bank or property collection, never your hand.");
	const cards = chosen;
	const total = cards.reduce((sum, c) => sum + c.value, 0);
	const allAssetsValue = available.reduce((sum, c) => sum + c.value, 0);
	if (total < (pending.amount ?? 0) && cardIds.length !== available.length) throw new Error("Choose cards covering the debt, or give every asset you have if you cannot cover it.");
	const selected = new Set(cardIds);
	const propertyCountsBefore = /* @__PURE__ */ new Map();
	const buildingSuits = /* @__PURE__ */ new Set();
	for (const card of cards) {
		if (card.kind === "property" || card.kind === "wild") {
			const suit = card.assignedSuit ?? (card.kind === "property" ? card.suits?.[0] : void 0);
			if (suit) propertyCountsBefore.set(suit, isCompleteSet(payer, suit));
		}
		if (card.kind === "building" && card.assignedSuit) buildingSuits.add(card.assignedSuit);
	}
	payer.bank = payer.bank.filter((c) => !selected.has(c.instanceId));
	payer.properties = payer.properties.filter((c) => !selected.has(c.instanceId));
	for (const card of cards) if (card.kind === "property" || card.kind === "wild") recipient.properties.push(card);
	else recipient.bank.push(card);
	for (const [suit, wasComplete] of propertyCountsBefore) if (wasComplete && !isCompleteSet(payer, suit)) buildingSuits.add(suit);
	for (const suit of buildingSuits) {
		const hasHouse = payer.properties.some((c) => c.kind === "building" && c.effect === "house" && c.assignedSuit === suit);
		const invalidImprovements = payer.properties.filter((c) => c.kind === "building" && c.assignedSuit === suit && (cardsInSet(payer, suit).length < SET_SIZE[suit] || c.effect === "hotel" && !hasHouse));
		payer.properties = payer.properties.filter((c) => !invalidImprovements.includes(c));
		payer.bank.push(...invalidImprovements);
	}
	const owing = pending.targetIds.filter((id) => id !== payerId);
	s.pending = owing.length ? {
		...pending,
		targetIds: owing
	} : void 0;
	s.log.push(`${payer.name} paid ${recipient.name} ${total}M in cards.${total < (pending.amount ?? 0) ? " (All available assets.)" : ""}`);
	if (allAssetsValue === 0) s.log.push(`${payer.name} had no assets available to pay.`);
	return winCheck(s);
}
/** Play Just Say No against the current payment request or the latest counter. */
function playJustSayNo(state, responderId, cardId) {
	const s = copy(state);
	const pending = s.pending;
	if (!pending) throw new Error("There is no action to counter.");
	const responder = getPlayer(s, responderId);
	const card = responder.hand.find((c) => c.instanceId === cardId);
	if (!card || card.effect !== "just-say-no") throw new Error("Choose a Just Say No card from this player’s hand.");
	if (pending.type !== "counter") {
		if (!pending.targetIds.includes(responderId)) throw new Error("Only a player affected by this action can counter it.");
		take(responder.hand, cardId);
		s.discard.push(card);
		s.pending = {
			type: "counter",
			actorId: pending.actorId,
			targetIds: [pending.actorId],
			card,
			amount: pending.amount,
			countered: pending,
			counteredTargetId: responderId,
			counterResponseId: pending.actorId,
			counterCount: 1
		};
		s.log.push(`${responder.name} played Just Say No against ${pending.card.name}.`);
		return s;
	}
	if (!pending.countered || pending.counterResponseId !== responderId) throw new Error("It is not this player’s turn to respond to Just Say No.");
	take(responder.hand, cardId);
	s.discard.push(card);
	const nextCount = (pending.counterCount ?? 1) + 1;
	const nextResponder = responderId === pending.actorId ? pending.counteredTargetId : pending.actorId;
	s.pending = {
		...pending,
		card,
		counterCount: nextCount,
		counterResponseId: nextResponder
	};
	s.log.push(`${responder.name} countered Just Say No.`);
	return s;
}
/** Resolve the current Just Say No chain by accepting the latest counter. */
function acceptJustSayNo(state, responderId) {
	const s = copy(state);
	const pending = s.pending;
	if (!pending || pending.type !== "counter" || !pending.countered) throw new Error("There is no Just Say No response to accept.");
	if (pending.counterResponseId !== responderId) throw new Error("It is not this player’s turn to respond.");
	const original = copy(pending.countered);
	const canceled = (pending.counterCount ?? 1) % 2 === 1;
	if (canceled && pending.counteredTargetId) {
		original.targetIds = original.targetIds.filter((id) => id !== pending.counteredTargetId);
		if (original.type !== "pay") s.discard.push(original.card);
	}
	s.pending = original.targetIds.length ? original : void 0;
	const responder = getPlayer(s, responderId);
	s.log.push(canceled ? `${responder.name} accepted Just Say No; that payment is canceled.` : `${responder.name} accepted the counter; the original action stands.`);
	return s;
}
// src/game/room.ts
var json = (value) => JSON.stringify(value);
var cleanName = (value) => value.trim().replace(/[<>\u0000-\u001f]/g, "").slice(0, 18) || "Player";
async function hashToken(token) {
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
	return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
function secureEqual(a, b) {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}
function newToken() {
	return `${crypto.randomUUID().replaceAll("-", "")}${crypto.randomUUID().replaceAll("-", "")}`;
}
function requireText(value, field) {
	if (typeof value !== "string" || !value.trim()) throw new Error(`A valid ${field} is required.`);
	return value;
}
function requireSuit(value) {
	if (typeof value !== "string" || ![
		"Brown",
		"Light Blue",
		"Pink",
		"Orange",
		"Red",
		"Yellow",
		"Green",
		"Dark Blue",
		"Railroad",
		"Utility"
	].includes(value)) throw new Error("Choose a valid property colour.");
	return value;
}
function stringArray(value, field) {
	if (!Array.isArray(value) || value.some((v) => typeof v !== "string")) throw new Error(`Choose valid ${field}.`);
	return value;
}
var GameRoom = class extends DurableObject {
	constructor(ctx, env) {
		super(ctx, env);
		ctx.blockConcurrencyWhile(async () => {
			ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          payload TEXT NOT NULL
        )
      `);
		});
	}
	readRoom() {
		const rows = this.ctx.storage.sql.exec("SELECT payload FROM room_state WHERE id = 1").toArray();
		return rows.length ? JSON.parse(rows[0].payload) : null;
	}
	saveRoom(room) {
		this.ctx.storage.sql.exec("INSERT INTO room_state (id, payload) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload", json(room));
	}
	async authenticatedPlayer(playerId, token) {
		const room = this.readRoom();
		if (!room) throw new Error("This game room does not exist.");
		const player = room.players.find((p) => p.id === playerId);
		if (!player || !secureEqual(player.tokenHash, await hashToken(token))) throw new Error("Your room invitation is invalid. Rejoin with the correct player link.");
		return player;
	}
	async createRoom(playerName) {
		if (this.readRoom()) throw new Error("ROOM_CODE_TAKEN");
		const token = newToken();
		const player = {
			id: crypto.randomUUID(),
			name: cleanName(playerName),
			tokenHash: await hashToken(token),
			isHost: true,
			connected: false
		};
		const room = {
			code: this.ctx.id.name ?? "",
			hostId: player.id,
			phase: "lobby",
			players: [player],
			createdAt: Date.now()
		};
		this.saveRoom(room);
		return {
			code: room.code,
			playerId: player.id,
			token,
			isHost: true
		};
	}
	async joinRoom(playerName) {
		const room = this.readRoom();
		if (!room) throw new Error("This room was not found. Check the code.");
		if (room.phase !== "lobby" || room.game) throw new Error("This game has already started.");
		if (room.players.length >= 5) throw new Error("This room is full (maximum five players).");
		const token = newToken();
		const player = {
			id: crypto.randomUUID(),
			name: cleanName(playerName),
			tokenHash: await hashToken(token),
			isHost: false,
			connected: false
		};
		room.players.push(player);
		this.saveRoom(room);
		return {
			code: room.code,
			playerId: player.id,
			token,
			isHost: false
		};
	}
	getPublicInfo() {
		const room = this.readRoom();
		if (!room) throw new Error("This game room does not exist.");
		return {
			code: room.code,
			hostId: room.hostId,
			phase: room.phase,
			createdAt: room.createdAt,
			players: room.players.map(({ id, name, isHost, connected }) => ({
				id,
				name,
				isHost,
				connected
			})),
			gameStarted: !!room.game
		};
	}
	async startGame(playerId, token) {
		const player = await this.authenticatedPlayer(playerId, token);
		const room = this.readRoom();
		if (!player.isHost) throw new Error("Only the room host can start the game.");
		if (room.players.length < 2) throw new Error("Invite at least one friend before starting.");
		if (room.game) throw new Error("This game has already started.");
		const state = createGame(room.players.map((p) => p.name));
		state.players = state.players.map((p, index) => ({
			...p,
			id: room.players[index].id
		}));
		room.game = state;
		room.phase = "playing";
		this.saveRoom(room);
		return this.snapshotFor(playerId, room);
	}
	snapshotFor(playerId, suppliedRoom) {
		const room = suppliedRoom ?? this.readRoom();
		if (!room) throw new Error("This game room does not exist.");
		const game = room.game ? {
			...room.game,
			deck: [],
			deckCount: room.game.deck.length,
			players: room.game.players.map((p) => ({
				...p,
				hand: p.id === playerId ? p.hand : [],
				handCount: p.hand.length
			}))
		} : null;
		return {
			type: "snapshot",
			selfPlayerId: playerId,
			room: {
				code: room.code,
				phase: room.phase,
				hostId: room.hostId,
				players: room.players.map(({ id, name, isHost, connected }) => ({
					id,
					name,
					isHost,
					connected
				}))
			},
			game
		};
	}
	async setConnected(playerId, connected) {
		const room = this.readRoom();
		if (!room) return;
		const player = room.players.find((p) => p.id === playerId);
		if (!player) return;
		player.connected = connected;
		if (room.game) {
			const gamePlayer = room.game.players.find((p) => p.id === playerId);
			if (gamePlayer) gamePlayer.connected = connected;
		}
		this.saveRoom(room);
		this.broadcast(room);
	}
	broadcast(room) {
		const current = room ?? this.readRoom();
		if (!current) return;
		for (const ws of this.ctx.getWebSockets()) try {
			const attachment = ws.deserializeAttachment();
			if (attachment?.playerId && ws.readyState === WebSocket.OPEN) ws.send(json(this.snapshotFor(attachment.playerId, current)));
		} catch {}
	}
	async fetch(request) {
		const url = new URL(request.url);
		if (url.pathname !== "/ws" || request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response("Not found", { status: 404 });
		const playerId = url.searchParams.get("playerId") ?? "";
		const token = url.searchParams.get("token") ?? "";
		try {
			await this.authenticatedPlayer(playerId, token);
		} catch {
			return new Response("Unauthorized", { status: 401 });
		}
		const pair = new WebSocketPair();
		const [client, server] = Object.values(pair);
		this.ctx.acceptWebSocket(server);
		server.serializeAttachment({ playerId });
		for (const oldSocket of this.ctx.getWebSockets()) if (oldSocket !== server) {
			if (oldSocket.deserializeAttachment()?.playerId === playerId) oldSocket.close(4001, "Reconnected elsewhere");
		}
		await this.setConnected(playerId, true);
		server.send(json(this.snapshotFor(playerId)));
		return new Response(null, {
			status: 101,
			webSocket: client
		});
	}
	async webSocketMessage(ws, message) {
		const attachment = ws.deserializeAttachment();
		if (!attachment?.playerId || typeof message !== "string") return;
		try {
			const command = JSON.parse(message);
			const token = typeof command.token === "string" ? command.token : "";
			await this.authenticatedPlayer(attachment.playerId, token);
			if (command.type === "start-game") await this.startGame(attachment.playerId, token);
			else if (command.type === "action") {
				const room = this.readRoom();
				if (!room?.game) throw new Error("The host has not started this game yet.");
				room.game = this.applyAction(room.game, attachment.playerId, command);
				room.phase = room.game.phase;
				this.saveRoom(room);
			} else throw new Error("Unknown game command.");
			this.broadcast();
		} catch (error) {
			ws.send(json({
				type: "error",
				message: error instanceof Error ? error.message : "That move could not be completed."
			}));
		}
	}
	applyAction(state, playerId, command) {
		const action = requireText(command.action, "action");
		const cardId = typeof command.cardId === "string" ? command.cardId : "";
		switch (action) {
			case "draw": return draw(state, playerId);
			case "bank": return bankCard(state, playerId, requireText(cardId, "card"));
			case "place-property": return placeProperty(state, playerId, requireText(cardId, "card"), command.suit === void 0 ? void 0 : requireSuit(command.suit));
			case "rearrange-wild": return rearrangeWild(state, playerId, requireText(cardId, "wild card"), requireSuit(command.suit));
			case "place-building": return placeBuilding(state, playerId, requireText(cardId, "building card"), requireSuit(command.suit));
			case "play-action": return playAction(state, playerId, requireText(cardId, "action card"), typeof command.targetId === "string" ? command.targetId : void 0, typeof command.targetPropertyId === "string" ? command.targetPropertyId : void 0);
			case "forced-deal": return startForcedDeal(state, playerId, requireText(cardId, "Forced Deal card"), requireText(command.ownPropertyId, "your property"), requireText(command.targetId, "opponent"), requireText(command.targetPropertyId, "opponent property"));
			case "resolve-action": return resolvePendingAction(state, playerId);
			case "discard": return discardCard(state, playerId, requireText(cardId, "card"));
			case "rent": return startRent(state, playerId, requireText(cardId, "Rent card"), requireSuit(command.suit), typeof command.targetId === "string" ? command.targetId : void 0, stringArray(command.doubleRentCardIds ?? [], "Double the Rent cards"));
			case "payment-action": return startPaymentAction(state, playerId, requireText(cardId, "action card"), typeof command.targetId === "string" ? command.targetId : void 0);
			case "pay": return payPending(state, playerId, stringArray(command.cardIds, "payment cards"));
			case "just-say-no": return playJustSayNo(state, playerId, requireText(cardId, "Just Say No card"));
			case "accept-counter": return acceptJustSayNo(state, playerId);
			case "end-turn": return endTurn(state, playerId);
			default: throw new Error("That game action is not supported.");
		}
	}
	async updatePresenceAfterSocketEnd(ws) {
		const playerId = ws.deserializeAttachment()?.playerId;
		if (!playerId) return;
		if (!this.ctx.getWebSockets().some((other) => {
			if (other === ws || other.readyState !== WebSocket.OPEN) return false;
			return other.deserializeAttachment()?.playerId === playerId;
		})) await this.setConnected(playerId, false);
	}
	async webSocketClose(ws, code, reason) {
		ws.close(code, reason);
		await this.updatePresenceAfterSocketEnd(ws);
	}
	async webSocketError(ws) {
		await this.updatePresenceAfterSocketEnd(ws);
	}
};
// src/worker.ts
var alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function createRoomCode() {
	const bytes = /* @__PURE__ */ new Uint8Array(6);
	crypto.getRandomValues(bytes);
	return Array.from(bytes, (byte) => alphabet[byte % 32]).join("");
}
function response(value, status = 200) {
	return Response.json(value, {
		status,
		headers: { "Cache-Control": "no-store" }
	});
}
function errorResponse(error, status = 400) {
	return response({ error: error instanceof Error ? error.message : "Request failed." }, status);
}
async function readName(request) {
	const body = await request.json();
	if (typeof body.name !== "string" || !body.name.trim()) throw new Error("Enter a player name.");
	return body.name.trim().slice(0, 18);
}
// \0virtual:cloudflare/worker-entry
var worker_entry_default = { async fetch(request, env, ctx) {
	const url = new URL(request.url);
	const path = url.pathname.split("/").filter(Boolean);
	if (path[0] !== "api" || path[1] !== "rooms") {
		const asset = await env.ASSETS.fetch(request);
		const pathname = url.pathname;
		const contentType = pathname.endsWith(".js") ? "text/javascript; charset=utf-8" : pathname.endsWith(".css") ? "text/css; charset=utf-8" : void 0;
		if (asset.ok && contentType && pathname.startsWith("/assets/")) {
			const headers = new Headers(asset.headers);
			headers.set("Content-Type", contentType);
			headers.set("Content-Encoding", "gzip");
			headers.set("Cache-Control", "public, max-age=31536000, immutable");
			return new Response(asset.body, {
				status: asset.status,
				statusText: asset.statusText,
				headers
			});
		}
		return asset;
	}
	if (path.length === 2 && request.method === "POST") try {
		const name = await readName(request);
		for (let attempt = 0; attempt < 5; attempt++) {
			const code = createRoomCode();
			try {
				return response(await ctx.exports.GameRoom.getByName(code).createRoom(name), 201);
			} catch (error) {
				if (!(error instanceof Error) || error.message !== "ROOM_CODE_TAKEN") throw error;
			}
		}
		return errorResponse(/* @__PURE__ */ new Error("Could not reserve a room code. Try again."), 503);
	} catch (error) {
		return errorResponse(error);
	}
	const code = (path[2] ?? "").toUpperCase();
	if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) return errorResponse(/* @__PURE__ */ new Error("Enter a valid six-character room code."), 400);
	const room = ctx.exports.GameRoom.getByName(code);
	if (path.length === 4 && path[3] === "join" && request.method === "POST") try {
		return response(await room.joinRoom(await readName(request)), 201);
	} catch (error) {
		return errorResponse(error);
	}
	if (path.length === 4 && path[3] === "info" && request.method === "GET") try {
		return response(await room.getPublicInfo());
	} catch (error) {
		return errorResponse(error, 404);
	}
	if (path.length === 4 && path[3] === "ws" && request.method === "GET") {
		if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return errorResponse(/* @__PURE__ */ new Error("This endpoint requires a WebSocket connection."), 426);
		return room.fetch(new Request(`https://room/ws${url.search}`, request));
	}
	return errorResponse(/* @__PURE__ */ new Error("API route not found."), 404);
} };
export { GameRoom, worker_entry_default as default };

//# sourceMappingURL=index.js.map