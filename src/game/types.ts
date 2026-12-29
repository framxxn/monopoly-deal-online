export type Suit = 'Brown'|'Light Blue'|'Pink'|'Orange'|'Red'|'Yellow'|'Green'|'Dark Blue'|'Railroad'|'Utility';
export type CardKind = 'property'|'wild'|'money'|'rent'|'action'|'building'|'reference';
export type Effect = 'deal-breaker'|'sly-deal'|'forced-deal'|'debt-collector'|'birthday'|'pass-go'|'just-say-no'|'double-rent'|'house'|'hotel'|'rent';
export interface CardDef { id:string; name:string; kind:CardKind; value:number; count:number; suits?:Suit[]; effect?:Effect; rent?:number[]; text:string; }
export interface Card extends CardDef { instanceId:string; assignedSuit?:Suit; }
export interface Player { id:string; name:string; hand:Card[]; handCount?:number; bank:Card[]; properties:Card[]; connected:boolean; }
export interface GameState { id:string; players:Player[]; deck:Card[]; deckCount?:number; discard:Card[]; currentPlayer:number; turn:number; playsThisTurn:number; hasDrawn:boolean; phase:'lobby'|'playing'|'finished'; winnerId?:string; pending?:PendingAction; log:string[]; }
export interface PendingAction { type:'steal'|'swap'|'pay'|'rent'|'counter'|'deal-breaker'|'birthday'|'debt'; actorId:string; targetIds:string[]; card:Card; amount?:number; selectedPropertyIds?:string[]; countered?:PendingAction; counterResponseId?:string; counteredTargetId?:string; counterCount?:number; }
