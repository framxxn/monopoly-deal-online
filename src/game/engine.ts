import { createDeck } from './deck';
import type { Card, GameState, Player, Suit } from './types';

const SET_SIZE:Record<Suit,number>={Brown:2,'Light Blue':3,Pink:3,Orange:3,Red:3,Yellow:3,Green:3,'Dark Blue':2,Railroad:4,Utility:2};
const uid=()=>Math.random().toString(36).slice(2,10);
export function createGame(names:string[], random:()=>number=Math.random):GameState{
 if(names.length<2||names.length>5) throw new Error('A game needs 2–5 players.');
 const deck=createDeck(random); const players:Player[]=names.map((name)=>({id:uid(),name:name.trim()||'Player',hand:[],bank:[],properties:[],connected:true}));
 players.forEach(p=>p.hand.push(...deck.splice(0,5)));
 return {id:uid(),players,deck,discard:[],currentPlayer:0,turn:1,playsThisTurn:0,hasDrawn:false,phase:'playing',log:['Game started. Each player received five cards.']};
}
export function draw(state:GameState,playerId:string,count=2):GameState{
 const s=clone(state);assertTurn(s,playerId);if(s.hasDrawn)throw new Error('You have already drawn this turn.');let n=count;
 if(s.players[s.currentPlayer].hand.length===0)n=5;
 for(let i=0;i<n;i++){if(!s.deck.length){if(!s.discard.length)break;s.deck=s.discard.splice(0);shuffle(s.deck);}
 const c=s.deck.pop();if(c)s.players[s.currentPlayer].hand.push(c);}
 s.hasDrawn=true;s.log.push(`${s.players[s.currentPlayer].name} drew ${n} card(s).`);return s;
}
export function bankCard(state:GameState,playerId:string,cardId:string):GameState{
 const s=clone(state);assertTurn(s,playerId);assertHasDrawn(s);assertPlayAvailable(s);const p=current(s);const c=take(p.hand,cardId);if(c.kind==='wild'&&c.value===0)throw new Error('A multicolour wild property cannot be banked.');if(!['money','action','rent','building','wild'].includes(c.kind))throw new Error('This card cannot be banked.');p.bank.push(c);consumePlay(s);s.log.push(`${p.name} banked ${c.name}.`);return finishIfNeeded(s);
}
export function placeProperty(state:GameState,playerId:string,cardId:string,suit?:Suit):GameState{
 const s=clone(state);assertTurn(s,playerId);assertHasDrawn(s);assertPlayAvailable(s);const p=current(s);const c=take(p.hand,cardId);if(!['property','wild'].includes(c.kind))throw new Error('Only property cards can be placed here.');if(c.kind==='wild'&&!suit)throw new Error('Choose a colour for this wild property.');if(suit&&c.suits&&!c.suits.includes(suit))throw new Error('That wild card cannot represent this colour.');if(c.kind==='wild')c.assignedSuit=suit;p.properties.push(c);consumePlay(s);s.log.push(`${p.name} placed ${c.name}${suit?` as ${suit}`:''}.`);return finishIfNeeded(s);
}
export function endTurn(state:GameState,playerId:string):GameState{
 const s=clone(state);assertTurn(s,playerId);assertHasDrawn(s);if(s.playsThisTurn>3)throw new Error('Turn play limit exceeded.');const p=current(s);if(p.hand.length>7){throw new Error(`Discard ${p.hand.length-7} card(s) before ending your turn.`);}s.currentPlayer=(s.currentPlayer+1)%s.players.length;s.turn++;s.playsThisTurn=0;s.hasDrawn=false;s.log.push(`${p.name} ended their turn.`);return s;
}
export function payFromBank(state:GameState,payerId:string,recipientId:string,amount:number,cardIds:string[]):GameState{
 const s=clone(state);const payer=player(s,payerId),recipient=player(s,recipientId);if(payerId===recipientId)throw new Error('Cannot pay yourself.');const chosen=cardIds.map(id=>payer.bank.find(c=>c.instanceId===id)).filter(Boolean) as Card[];if(new Set(cardIds).size!==cardIds.length||chosen.length!==cardIds.length)throw new Error('Invalid payment selection.');if(chosen.reduce((n,c)=>n+c.value,0)<amount)throw new Error('Selected bank cards do not cover the payment.');for(const c of chosen){payer.bank=payer.bank.filter(x=>x.instanceId!==c.instanceId);recipient.bank.push(c);}s.log.push(`${payer.name} paid ${recipient.name} ${chosen.reduce((n,c)=>n+c.value,0)}M.`);return s;
}
export function getCompletedSets(p:Player){const groups=new Map<Suit,Card[]>();for(const c of p.properties){const suit=c.assignedSuit??(c.kind==='wild'?undefined:c.suits?.[0]);if(suit)groups.set(suit,[...(groups.get(suit)||[]),c]);}return [...groups.entries()].filter(([s,c])=>c.length>=SET_SIZE[s]).map(([s])=>s);}
export function winner(state:GameState):Player|undefined{return state.players.find(p=>new Set(getCompletedSets(p)).size>=3);}
function finishIfNeeded(s:GameState){const w=winner(s);if(w){s.phase='finished';s.winnerId=w.id;s.log.push(`${w.name} wins with three different complete property sets!`);}return s;}
function current(s:GameState){return s.players[s.currentPlayer];}
function player(s:GameState,id:string){const p=s.players.find(x=>x.id===id);if(!p)throw new Error('Player not found.');return p;}
function assertTurn(s:GameState,id:string){if(s.phase!=='playing')throw new Error('Game is not active.');if(current(s).id!==id)throw new Error('It is not your turn.');}
function assertHasDrawn(s:GameState){if(!s.hasDrawn)throw new Error('Draw before playing cards.');}\nfunction assertPlayAvailable(s:GameState){if(s.playsThisTurn>=3)throw new Error('You have used all three plays this turn.');}
function consumePlay(s:GameState){s.playsThisTurn++;}
function take(hand:Card[],id:string){const i=hand.findIndex(c=>c.instanceId===id);if(i<0)throw new Error('Card is not in your hand.');return hand.splice(i,1)[0];}
function clone<T>(x:T):T{return structuredClone(x);}
function shuffle<T>(a:T[]){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}}
