import { DurableObject } from 'cloudflare:workers';
import {
  createGame, draw, bankCard, placeProperty, endTurn, rearrangeWild,
  placeBuilding, playAction, startForcedDeal, resolvePendingAction, discardCard,
} from './engine';
import {
  startRent, startPaymentAction, payPending, playJustSayNo, acceptJustSayNo,
} from './transactions';
import type { Card, GameState, Suit } from './types';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}
interface RoomPlayer {
  id: string;
  name: string;
  tokenHash: string;
  isHost: boolean;
  connected: boolean;
}
interface RoomRecord {
  code: string;
  hostId: string;
  phase: 'lobby' | 'playing' | 'finished';
  players: RoomPlayer[];
  game?: GameState;
  createdAt: number;
}
interface Credentials {
  code: string;
  playerId: string;
  token: string;
  isHost: boolean;
}
interface PublicPlayer {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
}
interface RoomSnapshot {
  type: 'snapshot';
  selfPlayerId: string;
  room: { code: string; phase: RoomRecord['phase']; hostId: string; players: PublicPlayer[] };
  game: (Omit<GameState, 'players'> & { players: Array<Omit<GameState['players'][number], 'hand'> & { hand: Card[]; handCount: number }> }) | null;
}
interface SocketAttachment { playerId: string }
type Command = Record<string, unknown>;

const json = (value: unknown) => JSON.stringify(value);
const cleanName = (value: string) => value.trim().replace(/[<>\u0000-\u001f]/g, '').slice(0, 18) || 'Player';

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}
function secureEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function newToken(): string {
  return `${crypto.randomUUID().replaceAll('-', '')}${crypto.randomUUID().replaceAll('-', '')}`;
}
function requireText(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`A valid ${field} is required.`);
  return value;
}
function requireSuit(value: unknown): Suit {
  const suits: Suit[] = ['Brown', 'Light Blue', 'Pink', 'Orange', 'Red', 'Yellow', 'Green', 'Dark Blue', 'Railroad', 'Utility'];
  if (typeof value !== 'string' || !suits.includes(value as Suit)) throw new Error('Choose a valid property colour.');
  return value as Suit;
}
function stringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.some(v => typeof v !== 'string')) throw new Error(`Choose valid ${field}.`);
  return value as string[];
}

export class GameRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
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

  private readRoom(): RoomRecord | null {
    const rows = this.ctx.storage.sql.exec<{ payload: string }>(
      'SELECT payload FROM room_state WHERE id = 1',
    ).toArray();
    return rows.length ? JSON.parse(rows[0].payload) as RoomRecord : null;
  }

  private saveRoom(room: RoomRecord): void {
    this.ctx.storage.sql.exec(
      'INSERT INTO room_state (id, payload) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload',
      json(room),
    );
  }

  private async authenticatedPlayer(playerId: string, token: string): Promise<RoomPlayer> {
    const room = this.readRoom();
    if (!room) throw new Error('This game room does not exist.');
    const player = room.players.find(p => p.id === playerId);
    if (!player || !secureEqual(player.tokenHash, await hashToken(token))) {
      throw new Error('Your room invitation is invalid. Rejoin with the correct player link.');
    }
    return player;
  }

  async createRoom(playerName: string): Promise<Credentials> {
    if (this.readRoom()) throw new Error('ROOM_CODE_TAKEN');
    const token = newToken();
    const player: RoomPlayer = {
      id: crypto.randomUUID(), name: cleanName(playerName),
      tokenHash: await hashToken(token), isHost: true, connected: false,
    };
    const room: RoomRecord = {
      code: this.ctx.id.name ?? '', hostId: player.id, phase: 'lobby',
      players: [player], createdAt: Date.now(),
    };
    this.saveRoom(room);
    return { code: room.code, playerId: player.id, token, isHost: true };
  }

  async joinRoom(playerName: string): Promise<Credentials> {
    const room = this.readRoom();
    if (!room) throw new Error('This room was not found. Check the code.');
    if (room.phase !== 'lobby' || room.game) throw new Error('This game has already started.');
    if (room.players.length >= 5) throw new Error('This room is full (maximum five players).');
    const token = newToken();
    const player: RoomPlayer = {
      id: crypto.randomUUID(), name: cleanName(playerName),
      tokenHash: await hashToken(token), isHost: false, connected: false,
    };
    room.players.push(player);
    this.saveRoom(room);
    return { code: room.code, playerId: player.id, token, isHost: false };
  }

  getPublicInfo(): Omit<RoomRecord, 'players' | 'game'> & { players: PublicPlayer[]; gameStarted: boolean } {
    const room = this.readRoom();
    if (!room) throw new Error('This game room does not exist.');
    return {
      code: room.code, hostId: room.hostId, phase: room.phase, createdAt: room.createdAt,
      players: room.players.map(({ id, name, isHost, connected }) => ({ id, name, isHost, connected })),
      gameStarted: !!room.game,
    };
  }

  async startGame(playerId: string, token: string): Promise<RoomSnapshot> {
    const player = await this.authenticatedPlayer(playerId, token);
    const room = this.readRoom()!;
    if (!player.isHost) throw new Error('Only the room host can start the game.');
    if (room.players.length < 2) throw new Error('Invite at least one friend before starting.');
    if (room.game) throw new Error('This game has already started.');
    const state = createGame(room.players.map(p => p.name));
    state.players = state.players.map((p, index) => ({ ...p, id: room.players[index].id }));
    room.game = state;
    room.phase = 'playing';
    this.saveRoom(room);
    return this.snapshotFor(playerId, room);
  }

  private snapshotFor(playerId: string, suppliedRoom?: RoomRecord): RoomSnapshot {
    const room = suppliedRoom ?? this.readRoom();
    if (!room) throw new Error('This game room does not exist.');
    const game = room.game ? {
      ...room.game,
      deck: [],
      deckCount: room.game.deck.length,
      players: room.game.players.map(p => ({
        ...p,
        hand: p.id === playerId ? p.hand : [],
        handCount: p.hand.length,
      })),
    } : null;
    return {
      type: 'snapshot', selfPlayerId: playerId,
      room: {
        code: room.code, phase: room.phase, hostId: room.hostId,
        players: room.players.map(({ id, name, isHost, connected }) => ({ id, name, isHost, connected })),
      },
      game,
    };
  }

  private async setConnected(playerId: string, connected: boolean): Promise<void> {
    const room = this.readRoom();
    if (!room) return;
    const player = room.players.find(p => p.id === playerId);
    if (!player) return;
    player.connected = connected;
    if (room.game) {
      const gamePlayer = room.game.players.find(p => p.id === playerId);
      if (gamePlayer) gamePlayer.connected = connected;
    }
    this.saveRoom(room);
    this.broadcast(room);
  }

  private broadcast(room?: RoomRecord): void {
    const current = room ?? this.readRoom();
    if (!current) return;
    for (const ws of this.ctx.getWebSockets()) {
      try {
        const attachment = ws.deserializeAttachment() as SocketAttachment | null;
        if (attachment?.playerId && ws.readyState === WebSocket.OPEN) {
          ws.send(json(this.snapshotFor(attachment.playerId, current)));
        }
      } catch {
        // A closing socket is ignored; its close callback updates presence.
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== '/ws' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Not found', { status: 404 });
    }
    const playerId = url.searchParams.get('playerId') ?? '';
    const token = url.searchParams.get('token') ?? '';
    try {
      await this.authenticatedPlayer(playerId, token);
    } catch {
      return new Response('Unauthorized', { status: 401 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId } satisfies SocketAttachment);
    for (const oldSocket of this.ctx.getWebSockets()) {
      if (oldSocket !== server) {
        const oldAttachment = oldSocket.deserializeAttachment() as SocketAttachment | null;
        if (oldAttachment?.playerId === playerId) oldSocket.close(4001, 'Reconnected elsewhere');
      }
    }
    await this.setConnected(playerId, true);
    server.send(json(this.snapshotFor(playerId)));
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const attachment = ws.deserializeAttachment() as SocketAttachment | null;
    if (!attachment?.playerId || typeof message !== 'string') return;
    try {
      const command = JSON.parse(message) as Command;
      const token = typeof command.token === 'string' ? command.token : '';
      await this.authenticatedPlayer(attachment.playerId, token);
      if (command.type === 'start-game') {
        await this.startGame(attachment.playerId, token);
      } else if (command.type === 'action') {
        const room = this.readRoom();
        if (!room?.game) throw new Error('The host has not started this game yet.');
        room.game = this.applyAction(room.game, attachment.playerId, command);
        room.phase = room.game.phase;
        this.saveRoom(room);
      } else {
        throw new Error('Unknown game command.');
      }
      this.broadcast();
    } catch (error) {
      ws.send(json({ type: 'error', message: error instanceof Error ? error.message : 'That move could not be completed.' }));
    }
  }

  private applyAction(state: GameState, playerId: string, command: Command): GameState {
    const action = requireText(command.action, 'action');
    const cardId = typeof command.cardId === 'string' ? command.cardId : '';
    switch (action) {
      case 'draw': return draw(state, playerId);
      case 'bank': return bankCard(state, playerId, requireText(cardId, 'card'));
      case 'place-property': return placeProperty(state, playerId, requireText(cardId, 'card'), command.suit === undefined ? undefined : requireSuit(command.suit));
      case 'rearrange-wild': return rearrangeWild(state, playerId, requireText(cardId, 'wild card'), requireSuit(command.suit));
      case 'place-building': return placeBuilding(state, playerId, requireText(cardId, 'building card'), requireSuit(command.suit));
      case 'play-action': return playAction(state, playerId, requireText(cardId, 'action card'), typeof command.targetId === 'string' ? command.targetId : undefined, typeof command.targetPropertyId === 'string' ? command.targetPropertyId : undefined);
      case 'forced-deal': return startForcedDeal(state, playerId, requireText(cardId, 'Forced Deal card'), requireText(command.ownPropertyId, 'your property'), requireText(command.targetId, 'opponent'), requireText(command.targetPropertyId, 'opponent property'));
      case 'resolve-action': return resolvePendingAction(state, playerId);
      case 'discard': return discardCard(state, playerId, requireText(cardId, 'card'));
      case 'rent': return startRent(state, playerId, requireText(cardId, 'Rent card'), requireSuit(command.suit), typeof command.targetId === 'string' ? command.targetId : undefined, stringArray(command.doubleRentCardIds ?? [], 'Double the Rent cards'));
      case 'payment-action': return startPaymentAction(state, playerId, requireText(cardId, 'action card'), typeof command.targetId === 'string' ? command.targetId : undefined);
      case 'pay': return payPending(state, playerId, stringArray(command.cardIds, 'payment cards'));
      case 'just-say-no': return playJustSayNo(state, playerId, requireText(cardId, 'Just Say No card'));
      case 'accept-counter': return acceptJustSayNo(state, playerId);
      case 'end-turn': return endTurn(state, playerId);
      default: throw new Error('That game action is not supported.');
    }
  }

  private async updatePresenceAfterSocketEnd(ws: WebSocket): Promise<void> {
    const attachment = ws.deserializeAttachment() as SocketAttachment | null;
    const playerId = attachment?.playerId;
    if (!playerId) return;

    // A reconnect may close the old socket after the new one is already open.
    // Do not mark the player offline while another authenticated socket is live.
    const anotherLiveSocket = this.ctx.getWebSockets().some(other => {
      if (other === ws || other.readyState !== WebSocket.OPEN) return false;
      const otherAttachment = other.deserializeAttachment() as SocketAttachment | null;
      return otherAttachment?.playerId === playerId;
    });
    if (!anotherLiveSocket) await this.setConnected(playerId, false);
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    ws.close(code, reason);
    await this.updatePresenceAfterSocketEnd(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.updatePresenceAfterSocketEnd(ws);
  }
}
