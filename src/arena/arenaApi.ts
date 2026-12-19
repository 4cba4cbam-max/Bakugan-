import crypto from 'node:crypto';
import net from 'node:net';
import type { Express, Request } from 'express';
import { BattleEngine } from './server/battleEngine.ts';
import type { IntegrationSessionRequest } from './shared/types.ts';

const INTEGRATION_SECRET = process.env.BAKUGAN_ARENA_API_SECRET?.trim() || process.env.INTEGRATION_API_SECRET?.trim() || '';

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower.endsWith('.local') || lower === 'metadata.google.internal') return true;
  if (net.isIP(lower)) {
    const parts = lower.split('.').map(Number);
    if (parts.length === 4 && (parts[0] === 10 || parts[0] === 127 || parts[0] === 0 || (parts[0] === 169 && parts[1] === 254) || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 192 && parts[1] === 168))) return true;
    if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) return true;
  }
  return false;
}

function validateSafeCallbackUrl(rawUrl?: string): { valid: boolean; reason?: string } {
  if (!rawUrl) return { valid: true };
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return { valid: false, reason: 'Callback URL must use http or https.' };
    if (isPrivateOrLoopbackHost(parsed.hostname)) return { valid: false, reason: 'Callback URL cannot target loopback or private network addresses.' };
    return { valid: true };
  } catch { return { valid: false, reason: 'Invalid callback URL format.' }; }
}

function verifyIntegrationCaller(req: Request): boolean {
  if (!INTEGRATION_SECRET) return true;
  const headerKey = req.header('x-integration-key') || req.header('authorization')?.replace(/^Bearer\s+/i, '') || '';
  const a = Buffer.from(headerKey), b = Buffer.from(INTEGRATION_SECRET);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function buildAppBaseUrl(req: Request): string {
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') return process.env.APP_URL.replace(/\/$/, '');
  const proto = req.header('x-forwarded-proto') || req.protocol || 'http';
  const host = req.header('x-forwarded-host') || req.header('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

export function registerArenaApiRoutes(app: Express, engine: BattleEngine): void {
  app.post('/api/integration/sessions', (req, res) => {
    if (!verifyIntegrationCaller(req)) { res.status(401).json({ error: 'Unauthorized integration caller.' }); return; }
    const body = req.body as Partial<IntegrationSessionRequest>;
    if (!body || typeof body.battleRoomId !== 'string' || !body.battleRoomId.trim() || !body.player1?.playerId || !body.player1?.username || !body.player1?.authToken || !body.player2?.playerId || !body.player2?.username || !body.player2?.authToken) {
      res.status(400).json({ error: 'Invalid payload. Required: battleRoomId, player1{playerId, username, authToken, selectedBakugan}, player2{...}.' }); return;
    }
    const cbCheck = validateSafeCallbackUrl(body.callbackUrl);
    if (!cbCheck.valid) { res.status(400).json({ error: cbCheck.reason }); return; }
    const roomId = body.battleRoomId.trim().slice(0, 64);
    const isPracticeBotMatch = (body as any).mode === 'solo' || (body as any).isPracticeBotMatch === true || (body.player2 as any)?.isBot === true;
    const room = engine.createOrReplaceIntegrationRoom({ roomId, player1: body.player1, player2: body.player2, callbackUrl: body.callbackUrl, integrationMatch: true, isPracticeBotMatch });
    const p1SessionToken = engine.signSessionToken({ roomId: room.roomId, seat: 'p1', playerId: body.player1.playerId, username: body.player1.username });
    const p2SessionToken = engine.signSessionToken({ roomId: room.roomId, seat: 'p2', playerId: body.player2.playerId, username: body.player2.username });
    const baseUrl = buildAppBaseUrl(req);
    res.status(201).json({ battleRoomId: room.roomId, status: 'READY', player1LaunchUrl: `${baseUrl}/arena/?roomId=${encodeURIComponent(room.roomId)}&session=${encodeURIComponent(p1SessionToken)}`, player2LaunchUrl: `${baseUrl}/arena/?roomId=${encodeURIComponent(room.roomId)}&session=${encodeURIComponent(p2SessionToken)}`, player1SessionToken: p1SessionToken, player2SessionToken: p2SessionToken, resultEndpoint: `${baseUrl}/api/integration/sessions/${encodeURIComponent(room.roomId)}/result` });
  });

  app.post('/api/integration/verify-token', (req, res) => {
    const { roomId, playerId, authToken, session } = req.body ?? {};
    if (typeof session === 'string' && session.length > 0) {
      const verified = engine.verifySessionToken(session);
      if (!verified) { res.status(401).json({ error: 'Invalid or expired session token.' }); return; }
      const room = engine.getRoom(verified.roomId);
      if (!room) { res.status(404).json({ error: 'Battle room not found.' }); return; }
      res.json({ authenticated: true, roomId: verified.roomId, seat: verified.seat, playerId: verified.playerId, username: verified.username, sessionToken: session }); return;
    }
    if (typeof roomId !== 'string' || typeof playerId !== 'string' || typeof authToken !== 'string') { res.status(400).json({ error: 'Missing roomId, playerId, or authToken.' }); return; }
    const seat = engine.verifyPlayerAuthToken(roomId, playerId, authToken);
    if (!seat) { res.status(401).json({ error: 'Player authentication failed.' }); return; }
    const room = engine.getRoom(roomId)!; const player = room.players[seat];
    const sessionToken = engine.signSessionToken({ roomId, seat, playerId: player.playerId, username: player.username });
    res.json({ authenticated: true, roomId, seat, playerId: player.playerId, username: player.username, sessionToken });
  });

  app.get('/api/integration/sessions/:roomId/result', (req, res) => {
    const room = engine.getRoom(req.params.roomId);
    if (!room) { res.status(404).json({ error: 'Battle room not found.' }); return; }
    if (room.phase !== 'MATCH_OVER' || !room.finalResult) { res.json({ battleRoomId: room.roomId, completed: false, phase: room.phase, roundNumber: room.roundNumber }); return; }
    res.json({ completed: true, result: room.finalResult });
  });

  app.post('/api/rooms/create', (req, res) => {
    const { username, selectedBakugan, mode, opponentBakugan }: { username?: string; selectedBakugan?: string; mode?: 'multiplayer' | 'practice'; opponentBakugan?: string } = req.body ?? {};
    const cleanName = (username || 'Brawler 1').trim().slice(0, 24);
    const roomId = `BKG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const p1Id = `usr-${crypto.randomUUID().slice(0, 8)}`;
    const p2Id = mode === 'practice' ? 'server-tactician' : `pending-${crypto.randomUUID().slice(0, 8)}`;
    const p1Token = crypto.randomBytes(16).toString('hex'), p2Token = crypto.randomBytes(16).toString('hex');
    const room = engine.createOrReplaceIntegrationRoom({ roomId, player1: { playerId: p1Id, username: cleanName, authToken: p1Token, selectedBakugan: selectedBakugan || 'drago-ignis' }, player2: { playerId: p2Id, username: mode === 'practice' ? 'Arena Tactician' : 'Waiting Opponent...', authToken: p2Token, selectedBakugan: opponentBakugan || 'shadow-reaper' }, isPracticeBotMatch: mode === 'practice', integrationMatch: false });
    const sessionToken = engine.signSessionToken({ roomId: room.roomId, seat: 'p1', playerId: p1Id, username: cleanName });
    res.status(201).json({ roomId: room.roomId, seat: 'p1', playerId: p1Id, username: cleanName, sessionToken, isPracticeBotMatch: room.isPracticeBotMatch });
  });

  app.get('/api/rooms/:roomId', (req, res) => {
    const id = req.params.roomId.trim(); const room = engine.getRoom(id.toUpperCase()) || engine.getRoom(id);
    if (!room) { res.status(404).json({ error: 'Room not found.' }); return; }
    res.json({ roomId: room.roomId, phase: room.phase, p1Username: room.players.p1.username, p1Connected: room.players.p1.connected, p2Occupied: !room.players.p2.playerId.startsWith('pending-'), p2Connected: room.players.p2.connected, isPracticeBotMatch: room.isPracticeBotMatch });
  });

  app.post('/api/rooms/join', (req, res) => {
    const { roomId, username, selectedBakugan } = req.body ?? {}; const lookupId = String(roomId || '').trim();
    const room = engine.getRoom(lookupId) || engine.getRoom(lookupId.toUpperCase());
    if (!room) { res.status(404).json({ error: 'Battle room not found.' }); return; }
    if (room.isPracticeBotMatch) { res.status(400).json({ error: 'Practice room does not accept a second human player.' }); return; }
    if (!room.players.p2.playerId.startsWith('pending-') && room.players.p2.connected) { res.status(409).json({ error: 'Room already has two active players.' }); return; }
    const cleanName = String(username || 'Brawler 2').trim().slice(0, 24); const p2Id = `usr-${crypto.randomUUID().slice(0, 8)}`;
    engine.assignSecondPlayer(room.roomId, { playerId: p2Id, username: cleanName, authToken: crypto.randomBytes(16).toString('hex'), selectedBakugan: selectedBakugan || 'hydra-tide' });
    const sessionToken = engine.signSessionToken({ roomId: room.roomId, seat: 'p2', playerId: p2Id, username: cleanName });
    engine.broadcastState(room);
    res.json({ roomId: room.roomId, seat: 'p2', playerId: p2Id, username: cleanName, sessionToken });
  });
}
