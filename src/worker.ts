import { GameRoom } from './game/room';
export { GameRoom };

interface AssetsBinding { fetch(request: Request): Promise<Response> }
interface RoomStub {
  createRoom(playerName: string): Promise<{ code: string; playerId: string; token: string; isHost: boolean }>;
  joinRoom(playerName: string): Promise<{ code: string; playerId: string; token: string; isHost: boolean }>;
  getPublicInfo(): Promise<unknown>;
  fetch(request: Request): Promise<Response>;
}
interface WorkerContext {
  exports: { GameRoom: { getByName(name: string): RoomStub } };
}
interface RequestBody { name?: unknown }

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function createRoomCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => alphabet[byte % alphabet.length]).join('');
}
function response(value: unknown, status = 200): Response {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
}
function errorResponse(error: unknown, status = 400): Response {
  return response({ error: error instanceof Error ? error.message : 'Request failed.' }, status);
}
async function readName(request: Request): Promise<string> {
  const body = await request.json() as RequestBody;
  if (typeof body.name !== 'string' || !body.name.trim()) throw new Error('Enter a player name.');
  return body.name.trim().slice(0, 18);
}

export default {
  async fetch(request: Request, env: { ASSETS: AssetsBinding }, ctx: WorkerContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.split('/').filter(Boolean);
    if (path[0] !== 'api' || path[1] !== 'rooms') {
      const asset = await env.ASSETS.fetch(request);
      const pathname = url.pathname;
      const contentType = pathname.endsWith('.js')
        ? 'text/javascript; charset=utf-8'
        : pathname.endsWith('.css')
          ? 'text/css; charset=utf-8'
          : undefined;
      if (asset.ok && contentType && pathname.startsWith('/assets/')) {
        const headers = new Headers(asset.headers);
        headers.set('Content-Type', contentType);
        headers.set('Content-Encoding', 'gzip');
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');
        return new Response(asset.body, { status: asset.status, statusText: asset.statusText, headers });
      }
      return asset;
    }

    if (path.length === 2 && request.method === 'POST') {
      try {
        const name = await readName(request);
        for (let attempt = 0; attempt < 5; attempt++) {
          const code = createRoomCode();
          try {
            const credentials = await ctx.exports.GameRoom.getByName(code).createRoom(name);
            return response(credentials, 201);
          } catch (error) {
            if (!(error instanceof Error) || error.message !== 'ROOM_CODE_TAKEN') throw error;
          }
        }
        return errorResponse(new Error('Could not reserve a room code. Try again.'), 503);
      } catch (error) {
        return errorResponse(error);
      }
    }

    const code = (path[2] ?? '').toUpperCase();
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) return errorResponse(new Error('Enter a valid six-character room code.'), 400);
    const room = ctx.exports.GameRoom.getByName(code);

    if (path.length === 4 && path[3] === 'join' && request.method === 'POST') {
      try {
        return response(await room.joinRoom(await readName(request)), 201);
      } catch (error) {
        return errorResponse(error);
      }
    }
    if (path.length === 4 && path[3] === 'info' && request.method === 'GET') {
      try {
        return response(await room.getPublicInfo());
      } catch (error) {
        return errorResponse(error, 404);
      }
    }
    if (path.length === 4 && path[3] === 'ws' && request.method === 'GET') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return errorResponse(new Error('This endpoint requires a WebSocket connection.'), 426);
      }
      return room.fetch(new Request(`https://room/ws${url.search}`, request));
    }
    return errorResponse(new Error('API route not found.'), 404);
  },
};
