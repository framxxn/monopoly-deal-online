# Deal Table — Monopoly Deal

An independent fan-made browser implementation of the Monopoly Deal card game. It is not affiliated with or endorsed by Hasbro.

## Current implementation

- React + TypeScript client with a responsive dark card-table layout.
- Standard playable deck data: 106 playable cards, plus four reference cards in the physical 110-card pack.
- Named property cards for the classic US board sets, two-colour and multi-colour wild properties, Rent, money, action, House and Hotel cards.
- Turn engine: draw rules, three-play limit, banking, properties, set completion, wild reassignment, buildings, discard reshuffle and hand-size enforcement.
- Property actions: Sly Deal, Deal Breaker and Forced Deal, with a target response and Just Say No counter chain.
- Rent and Double the Rent, Debt Collector and It's My Birthday payment requests.
- Payments can use Bank cards and tabled properties; no cards may be paid from a hand, zero-value multi-colour wilds are not payment, no change is returned, and improvements move back to the Bank when their set rules are broken.
- Automated tests for deck composition, core turn rules, property actions, rent calculations, payments and Just Say No.

## Known gaps

This is still a local-play build, not the finished online game. It currently starts a two-player local table. Network rooms, private per-player hands, room codes/invites, reconnect, server-authoritative state, persistence, full online security and automated multi-client tests are not implemented yet. Some less common interactions and exact edition-specific card print details still need conformance review against the physical deck chosen for release.

## Run locally

```bash
npm install
npm run dev
```

## Verify

```bash
npm run build
npm test
```

## Artwork and trademarks

The card faces are rendered from game data and original interface styling. Do not add scans, logos, character art or other Hasbro artwork without permission. Use licensed or rights-cleared assets if exact official card artwork is required.
