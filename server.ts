import 'dotenv/config';
import express from 'express';
import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { BattleEngine } from './src/arena/server/battleEngine.ts';
import { registerArenaApiRoutes } from './src/arena/arenaApi.ts';
import { BAKUGAN_SHOP_MAP } from './src/game/shopCatalog.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

function resolveArenaUrl(): string {
  const raw = (process.env.BAKUGAN_ARENA_URL || '').trim().replace(/\/+$/, '');
  if (process.env.USE_EXTERNAL_BAKUGAN_ARENA === 'true' && /^https?:\/\//i.test(raw)) return raw;
  return `http://127.0.0.1:${PORT}`;
}

const BAKUGAN_ARENA_URL = resolveArenaUrl();

function getArenaIntegrationSecret(): string {
  const raw = (
    process.env.BAKUGAN_ARENA_API_SECRET ||
    process.env.INTEGRATION_API_SECRET ||
    ''
  ).trim();
  if (!raw || raw === 'MY_INTEGRATION_API_SECRET') return '';
  return raw;
}

function getArenaCallbackUrl(): string | undefined {
  const raw = (process.env.APP_URL || '').trim();
  if (!/^https?:\/\//i.test(raw) || raw.includes('MY_APP_URL')) return undefined;
  return `${raw.replace(/\/+$/, '')}/api/battle-result`;
}

interface StoredPlayer {
  uid: string;
  username: string;
  usernameLower: string;
  characterId: string;
  isGuest: boolean;
  level: number;
  xp: number;
  coins: number;
  posX: number;
  posZ: number;
  worldId: string;
  completedQuests: string[];
  activeQuests: string[];
  collectedItems: string[];
  discoveredWorlds: string[];
  questProgress: Record<string, number>;
  ownedCharacterIds?: string[];
  ownedBakuganIds?: string[];
  activeBakuganId?: string;
  usernameChangeUsed?: boolean;
  updatedAt: number;
}

interface StoredFriendRequest {
  id: string;
  fromUid: string;
  fromUsername: string;
  fromCharacterId: string;
  toUid: string;
  toUsername: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: number;
}

interface StoredFriendship {
  id: string;
  userA: string;
  userB: string;
  users: string[];
  createdAt: number;
}

interface StoredMessage {
  id: string;
  fromUid: string;
  fromUsername: string;
  toUid: string;
  text: string;
  kind: 'chat' | 'emote' | 'gift';
  createdAtMs: number;
}

interface PersistedData {
  players: Record<string, StoredPlayer>;
  friendRequests: Record<string, StoredFriendRequest>;
  friendships: Record<string, StoredFriendship>;
  messages: StoredMessage[];
}

const DATA_DIR = path.resolve(__dirname, '.data');
const DATA_FILE = path.join(DATA_DIR, 'world3d_state.json');

function loadStore(): PersistedData {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedData>;
      return {
        players: parsed.players || {},
        friendRequests: parsed.friendRequests || {},
        friendships: parsed.friendships || {},
        messages: parsed.messages || [],
      };
    }
  } catch {
    // ignore
  }
  return { players: {}, friendRequests: {}, friendships: {}, messages: [] };
}

let store: PersistedData = loadStore();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleFlushStore() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(DATA_FILE, JSON.stringify(store), 'utf-8');
    } catch (err) {
      console.error('Failed to flush store:', err);
    }
  }, 500);
}

interface LivePlayer {
  uid: string;
  username: string;
  characterId: string;
  selectedBakuganId?: string;
  isGuest: boolean;
  worldId: string;
  x: number;
  z: number;
  facing: number;
  moving: boolean;
  level: number;
  ws: WebSocket;
}

const VALID_SERVER_WORLDS = new Set([
  'lobby',
  'wind',
  'shadow',
  'fire',
  'light',
  'earth',
]);

function sanitizeServerWorldId(worldId?: unknown): string {
  return typeof worldId === 'string' && VALID_SERVER_WORLDS.has(worldId) ? worldId : 'lobby';
}

const CHARACTER_BAKUGAN_META = BAKUGAN_SHOP_MAP;
const VALID_BAKUGAN_IDS = new Set(Object.keys(BAKUGAN_SHOP_MAP));

function normalizeOwnedBakuganIds(raw: unknown): string[] {
  const values = Array.isArray(raw) ? raw : [];
  const normalized = values.map((id) => id === 'dragonoid' ? 'drago-ignis' : id);
  return Array.from(new Set(['drago-ignis', ...normalized.filter((id): id is string => typeof id === 'string' && VALID_BAKUGAN_IDS.has(id))]));
}

function normalizeActiveBakuganId(raw: unknown, owned: string[]): string {
  const id = raw === 'dragonoid' ? 'drago-ignis' : raw;
  return typeof id === 'string' && owned.includes(id) && VALID_BAKUGAN_IDS.has(id) ? id : 'drago-ignis';
}

function normalizeServerCharacterId(characterId?: string): string {
  return characterId === 'star_mage' ? 'star_mage' : 'dan_kuso';
}

function resolveLiveBakugan(characterId: string, selectedBakuganId?: string) {
  const requestedId = selectedBakuganId === 'dragonoid' ? 'drago-ignis' : selectedBakuganId;
  const safeId = requestedId && CHARACTER_BAKUGAN_META[requestedId] ? requestedId : 'drago-ignis';
  const meta = CHARACTER_BAKUGAN_META[safeId];
  return {
    canonicalCharacterId: normalizeServerCharacterId(characterId),
    selectedBakuganId: safeId,
    arenaBakuganId: meta.id,
    bakuganName: meta.nameEn,
    bakuganAttribute: meta.attribute,
  };
}

const ENCOUNTER_ENTER_RADIUS = 5.0;
const ENCOUNTER_EXIT_RADIUS = 6.0;
const ARENA_MATCH_TTL_MS = 30 * 60 * 1000;

interface SerializedEncounterPlayer {
  uid: string;
  username: string;
  characterId: string;
  selectedBakuganId: string;
  arenaBakuganId: string;
  bakuganName: string;
  bakuganAttribute: string;
  level: number;
}

interface ActiveArenaMatch {
  matchId: string;
  battleRoomId: string;
  pairKey: string;
  players: [SerializedEncounterPlayer, SerializedEncounterPlayer];
  createdAt: number;
  expiresAt: number;
  status: 'in_progress' | 'completed' | 'expired';
  activeUids: Set<string>;
  pollTimer: ReturnType<typeof setInterval> | null;
  checkingResult: boolean;
  spectatorUrl?: string | null;
}

interface RecentArenaMatch {
  matchId: string;
  battleRoomId: string;
  status: 'completed';
  players: [SerializedEncounterPlayer, SerializedEncounterPlayer];
  startedAt: number;
  completedAt: number;
  spectatorUrl?: string | null;
  result: Record<string, unknown>;
}

const livePlayers = new Map<string, LivePlayer>();
const socketToUid = new Map<WebSocket, string>();
const activeEncounterByUid = new Map<
  string,
  { pairKey: string; opponentUid: string; signature: string }
>();
const activePairsByKey = new Map<string, [string, string]>();
const battleApprovalsByPair = new Map<string, Set<string>>();
const battleLockByPair = new Map<
  string,
  { matchId: string; lockedAt: number; arenaReady: boolean }
>();
const activeArenaMatches = new Map<string, ActiveArenaMatch>();
const recentArenaMatches: RecentArenaMatch[] = [];
const playerActiveRoomByUid = new Map<string, string>();

function getArenaScreensStatePayload() {
  const activeMatches = Array.from(activeArenaMatches.values())
    .filter((m) => m.status === 'in_progress')
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((m) => ({
      matchId: m.matchId,
      battleRoomId: m.battleRoomId,
      status: 'in_progress' as const,
      players: m.players,
      startedAt: m.createdAt,
      spectatorUrl: m.spectatorUrl ?? null,
      result: null,
    }));

  return {
    activeMatches,
    recentMatches: recentArenaMatches.slice(0, 8),
    onlineCount: livePlayers.size,
  };
}

function broadcastArenaScreensState() {
  broadcast({
    type: 'arena:screens_state',
    ...getArenaScreensStatePayload(),
  });
}

function broadcast(payload: unknown, excludeUid?: string) {
  const msg = JSON.stringify(payload);
  for (const [uid, client] of livePlayers.entries()) {
    if (uid === excludeUid) continue;
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(msg);
    }
  }
}

function sendToUser(uid: string, payload: unknown) {
  const client = livePlayers.get(uid);
  if (client && client.ws.readyState === WebSocket.OPEN) {
    client.ws.send(JSON.stringify(payload));
  }
}

function serializeLivePlayer(p: LivePlayer) {
  return {
    uid: p.uid,
    username: p.username,
    characterId: normalizeServerCharacterId(p.characterId),
    isGuest: p.isGuest,
    worldId: p.worldId,
    x: p.x,
    z: p.z,
    facing: p.facing,
    moving: p.moving,
    level: p.level,
  };
}

function serializeEncounterPlayer(p: LivePlayer): SerializedEncounterPlayer {
  const bakugan = resolveLiveBakugan(p.characterId, p.selectedBakuganId);
  return {
    uid: p.uid,
    username: p.username,
    characterId: bakugan.canonicalCharacterId,
    selectedBakuganId: bakugan.selectedBakuganId,
    arenaBakuganId: bakugan.arenaBakuganId,
    bakuganName: bakugan.bakuganName,
    bakuganAttribute: bakugan.bakuganAttribute,
    level: p.level,
  };
}

function normalizeArenaLaunchUrl(rawUrl: unknown, token: unknown): string | null {
  if (typeof rawUrl === 'string' && rawUrl.trim()) {
    try {
      const parsed = new URL(rawUrl.trim(), BAKUGAN_ARENA_URL);
      // In integrated mode use a same-origin path so phones never try to open 127.0.0.1.
      if (process.env.USE_EXTERNAL_BAKUGAN_ARENA !== 'true' && (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '::1')) {
        return `${parsed.pathname}${parsed.search}${parsed.hash}`;
      }
      return parsed.toString();
    } catch {
      return null;
    }
  }
  if (typeof token === 'string' && token.trim()) {
    return process.env.USE_EXTERNAL_BAKUGAN_ARENA === 'true'
      ? `${BAKUGAN_ARENA_URL}/arena/?session=${encodeURIComponent(token.trim())}`
      : `/arena/?session=${encodeURIComponent(token.trim())}`;
  }
  return null;
}

function cleanupArenaMatch(match: ActiveArenaMatch, nextStatus: 'completed' | 'expired') {
  match.status = nextStatus;
  if (match.pollTimer) {
    clearInterval(match.pollTimer);
    match.pollTimer = null;
  }
  battleLockByPair.delete(match.pairKey);
  for (const p of match.players) {
    if (playerActiveRoomByUid.get(p.uid) === match.battleRoomId) {
      playerActiveRoomByUid.delete(p.uid);
    }
  }
  match.activeUids.clear();
  setTimeout(() => {
    activeArenaMatches.delete(match.battleRoomId);
  }, 60000);
}

async function fetchAndFinalizeArenaResult(battleRoomId: string): Promise<boolean> {
  const match = activeArenaMatches.get(battleRoomId);
  if (!match || match.status !== 'in_progress' || match.checkingResult) {
    return false;
  }

  if (Date.now() > match.expiresAt) {
    cleanupArenaMatch(match, 'expired');
    for (const p of match.players) {
      sendToUser(p.uid, {
        type: 'battle:arena_expired',
        matchId: match.matchId,
        battleRoomId: match.battleRoomId,
        errorAr: 'انتهت مدة جلسة القتال في الساحة. تمت إعادتكم إلى اللوبي.',
      });
    }
    recomputeLobbyEncounters();
    broadcastArenaScreensState();
    return false;
  }

  match.checkingResult = true;
  try {
    const secret = getArenaIntegrationSecret();
    if (!secret) {
      return false;
    }

    const resp = await fetch(
      `${BAKUGAN_ARENA_URL}/api/integration/sessions/${encodeURIComponent(battleRoomId)}/result`,
      {
        method: 'GET',
        headers: {
          'x-integration-key': secret,
        },
        signal: AbortSignal.timeout(8000),
      }
    );

    if (resp.status === 404 || resp.status === 410) {
      if (Date.now() - match.createdAt > 15000) {
        cleanupArenaMatch(match, 'expired');
        for (const p of match.players) {
          sendToUser(p.uid, {
            type: 'battle:arena_expired',
            matchId: match.matchId,
            battleRoomId: match.battleRoomId,
            errorAr: 'انتهت صلاحية غرفة القتال أو لم تعد متاحة على خادم الساحة.',
          });
        }
        recomputeLobbyEncounters();
      }
      return false;
    }

    if (!resp.ok) {
      return false;
    }

    const payload = (await resp.json()) as {
      completed?: boolean;
      result?: Record<string, unknown>;
    };

    if (!payload?.completed || !payload?.result) {
      return false;
    }

    const raw = payload.result;
    const [p1, p2] = match.players;
    const rawSeat = typeof raw.winnerSeat === 'string' ? raw.winnerSeat : null;
    const seatResolvedUid =
      rawSeat === 'player1' || rawSeat === 'p1'
        ? p1.uid
        : rawSeat === 'player2' || rawSeat === 'p2'
          ? p2.uid
          : null;
    const rawWinnerId =
      (typeof raw.winnerUid === 'string' && raw.winnerUid) ||
      (typeof raw.winnerPlayerId === 'string' && raw.winnerPlayerId) ||
      (typeof raw.winnerId === 'string' && raw.winnerId) ||
      seatResolvedUid;

    const winnerPlayer =
      rawWinnerId === p1.uid ? p1 : rawWinnerId === p2.uid ? p2 : null;
    const loserPlayer =
      winnerPlayer?.uid === p1.uid ? p2 : winnerPlayer?.uid === p2.uid ? p1 : null;

    const rawP1Obj = (raw.player1 || raw.p1) as Record<string, unknown> | undefined;
    const rawP2Obj = (raw.player2 || raw.p2) as Record<string, unknown> | undefined;

    const p1RoundsWon =
      typeof raw.p1RoundsWon === 'number'
        ? raw.p1RoundsWon
        : typeof raw.player1RoundsWon === 'number'
          ? raw.player1RoundsWon
          : typeof rawP1Obj?.roundsWon === 'number'
            ? rawP1Obj.roundsWon
            : undefined;
    const p2RoundsWon =
      typeof raw.p2RoundsWon === 'number'
        ? raw.p2RoundsWon
        : typeof raw.player2RoundsWon === 'number'
          ? raw.player2RoundsWon
          : typeof rawP2Obj?.roundsWon === 'number'
            ? rawP2Obj.roundsWon
            : undefined;

    const normalizedResult = {
      matchId: match.matchId,
      battleRoomId: match.battleRoomId,
      winnerUid: winnerPlayer?.uid || rawWinnerId || null,
      winnerUsername:
        winnerPlayer?.username ||
        (typeof raw.winnerUsername === 'string' ? raw.winnerUsername : null),
      winnerSeat: rawSeat,
      loserUid: loserPlayer?.uid || null,
      p1RoundsWon,
      p2RoundsWon,
      roundsPlayed: typeof raw.roundsPlayed === 'number' ? raw.roundsPlayed : undefined,
      completedAt: Date.now(),
      raw,
    };

    cleanupArenaMatch(match, 'completed');
    recentArenaMatches.unshift({
      matchId: match.matchId,
      battleRoomId: match.battleRoomId,
      status: 'completed',
      players: match.players,
      startedAt: match.createdAt,
      completedAt: normalizedResult.completedAt,
      spectatorUrl: match.spectatorUrl ?? null,
      result: normalizedResult,
    });
    if (recentArenaMatches.length > 10) {
      recentArenaMatches.length = 10;
    }
    for (const p of match.players) {
      sendToUser(p.uid, {
        type: 'battle:arena_result',
        matchId: match.matchId,
        battleRoomId: match.battleRoomId,
        players: match.players,
        result: normalizedResult,
      });
    }
    recomputeLobbyEncounters();
    broadcastArenaScreensState();
    return true;
  } catch {
    return false;
  } finally {
    match.checkingResult = false;
  }
}

function recomputeLobbyEncounters() {
  const lobbyPlayers = Array.from(livePlayers.values()).filter(
    (p) => p.worldId === 'lobby' && !playerActiveRoomByUid.has(p.uid)
  );
  const neighborsByUid = new Map<string, string[]>();

  for (const a of lobbyPlayers) {
    const prevOpp = activeEncounterByUid.get(a.uid)?.opponentUid;
    const nearby: string[] = [];
    for (const b of lobbyPlayers) {
      if (a.uid === b.uid) continue;
      const threshold = prevOpp === b.uid ? ENCOUNTER_EXIT_RADIUS : ENCOUNTER_ENTER_RADIUS;
      const dist = Math.hypot(a.x - b.x, a.z - b.z);
      if (dist <= threshold) {
        nearby.push(b.uid);
      }
    }
    neighborsByUid.set(a.uid, nearby);
  }

  const nextDesiredByUid = new Map<
    string,
    { pairKey: string; opponent: LivePlayer; signature: string }
  >();
  const nextPairsByKey = new Map<string, [string, string]>();

  for (const a of lobbyPlayers) {
    const aNeighbors = neighborsByUid.get(a.uid) || [];
    if (aNeighbors.length !== 1) continue;
    const bUid = aNeighbors[0];
    const bNeighbors = neighborsByUid.get(bUid) || [];
    if (bNeighbors.length !== 1 || bNeighbors[0] !== a.uid) continue;

    const b = livePlayers.get(bUid);
    if (!b) continue;
    const [u1, u2] = a.uid < b.uid ? [a.uid, b.uid] : [b.uid, a.uid];
    const pairKey = `${u1}__${u2}`;
    const bMeta = serializeEncounterPlayer(b);
    const sig = `${pairKey}|${bMeta.uid}|${bMeta.username}|${bMeta.characterId}|${bMeta.selectedBakuganId}|${bMeta.level}`;
    nextDesiredByUid.set(a.uid, { pairKey, opponent: b, signature: sig });
    nextPairsByKey.set(pairKey, [u1, u2]);
  }

  // Clear locks & approvals for pairs that are no longer active
  for (const oldPairKey of activePairsByKey.keys()) {
    if (!nextPairsByKey.has(oldPairKey)) {
      battleLockByPair.delete(oldPairKey);
      battleApprovalsByPair.delete(oldPairKey);
    }
  }
  activePairsByKey.clear();
  for (const [k, v] of nextPairsByKey.entries()) {
    activePairsByKey.set(k, v);
  }

  for (const [uid] of livePlayers.entries()) {
    const prev = activeEncounterByUid.get(uid);
    const desired = nextDesiredByUid.get(uid);

    if (!desired) {
      if (prev) {
        activeEncounterByUid.delete(uid);
        sendToUser(uid, { type: 'battle:encounter', active: false });
      }
      continue;
    }

    if (!prev || prev.signature !== desired.signature) {
      if (prev && prev.pairKey === desired.pairKey && prev.signature !== desired.signature) {
        battleApprovalsByPair.delete(desired.pairKey);
      }
      const approvals = battleApprovalsByPair.get(desired.pairKey);
      activeEncounterByUid.set(uid, {
        pairKey: desired.pairKey,
        opponentUid: desired.opponent.uid,
        signature: desired.signature,
      });
      sendToUser(uid, {
        type: 'battle:encounter',
        active: true,
        pairKey: desired.pairKey,
        opponent: serializeEncounterPlayer(desired.opponent),
        selfApproved: Boolean(approvals?.has(uid)),
        opponentApproved: Boolean(approvals?.has(desired.opponent.uid)),
      });
    }
  }
}

async function startServer() {
  const app = express();
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });
  app.use(express.json({ limit: '256kb' }));

  const arenaSigningSecret = getArenaIntegrationSecret() || process.env.ARENA_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');
  const arenaEngine = new BattleEngine(arenaSigningSecret);
  registerArenaApiRoutes(app, arenaEngine);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, onlineCount: livePlayers.size });
  });

  app.get('/api/arena/screens', (_req, res) => {
    res.json(getArenaScreensStatePayload());
  });

  app.get('/api/arena/solo-url', (req, res) => {
    const uid = String(req.query.uid || 'guest');
    const username = String(req.query.username || 'مغامر');
    const roomId = `SOLO-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const joinUrl = `/arena/?mode=solo&room=${encodeURIComponent(roomId)}&playerId=${encodeURIComponent(uid)}&username=${encodeURIComponent(username)}&selectedBakugan=drago-ignis`;
    res.json({ battleRoomId: roomId, joinUrl });
  });

  app.post('/api/guest/name', (req, res) => {
    const uid = typeof req.body?.uid === 'string' ? req.body.uid.slice(0, 128) : '';
    if (!/^guest_[a-z0-9_]+$/.test(uid)) { res.status(400).json({ error: 'Invalid uid' }); return; }
    if (store.players[uid]?.username) { res.json({ username: store.players[uid].username }); return; }
    const used = Object.values(store.players).map(p => /^User ([0-9]+)$/.exec(p.username)).filter(Boolean).map(m => Number(m![1]));
    const username = 'User ' + (Math.max(0, ...used) + 1);
    store.players[uid] = { uid, username, usernameLower: username.toLowerCase(), characterId: 'dan_kuso', isGuest: true, level: 1, xp: 0, coins: 50, posX: 1.5, posZ: 10.6, worldId: 'lobby', completedQuests: [], activeQuests: ['q_lobby_master'], collectedItems: [], discoveredWorlds: ['lobby'], questProgress: {}, updatedAt: Date.now() };
    scheduleFlushStore();
    res.json({ username });
  });

  app.post('/api/player/save', (req, res) => {
    const body = req.body as Partial<StoredPlayer>;
    if (!body || typeof body.uid !== 'string' || !body.uid.trim()) {
      res.status(400).json({ error: 'Invalid uid' });
      return;
    }
    const uid = body.uid.slice(0, 128);
    const existing = store.players[uid];
    // Once a player exists, only /api/player/rename may change the username.
    const username = existing?.username ||
      (typeof body.username === 'string' ? body.username.trim().slice(0, 24) : 'مغامر');
    const nextWorldId = sanitizeServerWorldId(body.worldId ?? existing?.worldId);
    // Ownership is server-authoritative: autosave may select owned items but cannot mint new ones.
    const ownedBakuganIds = normalizeOwnedBakuganIds(existing?.ownedBakuganIds);
    const activeBakuganId = normalizeActiveBakuganId(body.activeBakuganId ?? existing?.activeBakuganId, ownedBakuganIds);
    const updated: StoredPlayer = {
      uid,
      username,
      usernameLower: username.toLowerCase(),
      characterId: body.characterId === 'star_mage' ? 'star_mage' : (existing?.characterId === 'star_mage' ? 'star_mage' : 'dan_kuso'),
      isGuest: Boolean(body.isGuest ?? existing?.isGuest ?? true),
      level:
        typeof body.level === 'number'
          ? Math.max(1, Math.min(999, body.level))
          : existing?.level || 1,
      xp: typeof body.xp === 'number' ? Math.max(0, body.xp) : existing?.xp || 0,
      coins:
        typeof body.coins === 'number' ? Math.max(0, body.coins) : existing?.coins || 0,
      posX: typeof body.posX === 'number' ? body.posX : existing?.posX ?? 1.5,
      posZ: typeof body.posZ === 'number' ? body.posZ : existing?.posZ ?? 10.6,
      worldId: nextWorldId,
      completedQuests: Array.isArray(body.completedQuests)
        ? body.completedQuests.slice(0, 50)
        : existing?.completedQuests || [],
      activeQuests: Array.isArray(body.activeQuests)
        ? body.activeQuests.slice(0, 20)
        : existing?.activeQuests || ['q_lobby_master'],
      collectedItems: Array.isArray(body.collectedItems)
        ? body.collectedItems.slice(0, 150)
        : existing?.collectedItems || [],
      discoveredWorlds: Array.isArray(body.discoveredWorlds)
        ? Array.from(new Set(body.discoveredWorlds.map((w) => sanitizeServerWorldId(w)))).slice(0, 20)
        : existing?.discoveredWorlds || ['lobby'],
      questProgress:
        body.questProgress && typeof body.questProgress === 'object'
          ? body.questProgress
          : existing?.questProgress || {},
      ownedCharacterIds: Array.isArray(body.ownedCharacterIds) ? Array.from(new Set(body.ownedCharacterIds.filter((id) => id === 'dan_kuso' || id === 'star_mage'))).slice(0, 20) : existing?.ownedCharacterIds || ['dan_kuso'],
      ownedBakuganIds,
      activeBakuganId,
      usernameChangeUsed: Boolean(existing?.usernameChangeUsed || body.usernameChangeUsed),
      updatedAt: Date.now(),
    };
    store.players[uid] = updated;
    scheduleFlushStore();
    res.json({ ok: true, player: updated });
  });

  app.post('/api/store/purchase', (req, res) => {
    const uid = typeof req.body?.uid === 'string' ? req.body.uid.trim().slice(0, 128) : '';
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId.trim() : '';
    const item = BAKUGAN_SHOP_MAP[itemId];
    if (!uid || !item || item.price <= 0) { res.status(400).json({ error: 'عنصر المتجر غير صالح' }); return; }
    const player = store.players[uid];
    if (!player) { res.status(404).json({ error: 'الحساب غير موجود' }); return; }
    const owned = normalizeOwnedBakuganIds(player.ownedBakuganIds);
    if (owned.includes(itemId)) { res.status(409).json({ error: 'هذا الباكوغان موجود في خزانَتك بالفعل' }); return; }
    if (player.coins < item.price) { res.status(409).json({ error: 'رصيد العملات غير كافٍ' }); return; }
    player.coins -= item.price;
    player.ownedBakuganIds = [...owned, itemId];
    player.updatedAt = Date.now();
    scheduleFlushStore();
    res.json({ ok: true, player });
  });

  app.post('/api/player/rename', (req, res) => {
    const uid = typeof req.body?.uid === 'string' ? req.body.uid.trim().slice(0, 128) : '';
    const username = typeof req.body?.username === 'string' ? req.body.username.trim().normalize('NFC') : '';
    if (!uid || username.length < 3 || username.length > 20 || /[<>\u0000-\u001f]/u.test(username)) {
      res.status(400).json({ error: 'الاسم يجب أن يكون بين 3 و20 حرفاً' });
      return;
    }
    const player = store.players[uid];
    if (!player) { res.status(404).json({ error: 'الحساب غير موجود' }); return; }
    if (player.usernameChangeUsed) { res.status(409).json({ error: 'يمكن تغيير الاسم مرة واحدة فقط' }); return; }
    const usernameLower = username.toLocaleLowerCase();
    const duplicate = Object.values(store.players).some((p) => p.uid !== uid && p.usernameLower === usernameLower);
    if (duplicate) { res.status(409).json({ error: 'هذا الاسم مستخدم، اختر اسماً آخر' }); return; }
    player.username = username;
    player.usernameLower = usernameLower;
    player.usernameChangeUsed = true;
    player.updatedAt = Date.now();
    scheduleFlushStore();
    res.json({ ok: true, player });
  });

  app.get('/api/player/:uid', (req, res) => {
    const found = store.players[req.params.uid];
    if (!found) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    res.json({
      player: {
        ...found,
        characterId: found.characterId || 'dan_kuso',
        worldId: sanitizeServerWorldId(found.worldId),
      },
    });
  });

  app.get('/api/players/search', (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const resultsMap = new Map<
      string,
      {
        uid: string;
        username: string;
        characterId: string;
        level: number;
        worldId: string;
        online: boolean;
        posX: number;
        posZ: number;
      }
    >();

    for (const p of Object.values(store.players)) {
      if (!q || p.usernameLower.includes(q)) {
        const live = livePlayers.get(p.uid);
        resultsMap.set(p.uid, {
          uid: p.uid,
          username: live?.username || p.username,
          characterId: 'dan_kuso',
          level: live?.level || p.level,
          worldId: sanitizeServerWorldId(live?.worldId || p.worldId),
          online: Boolean(live),
          posX: live?.x ?? p.posX,
          posZ: live?.z ?? p.posZ,
        });
      }
    }
    for (const live of livePlayers.values()) {
      if (!q || live.username.toLowerCase().includes(q)) {
        resultsMap.set(live.uid, {
          uid: live.uid,
          username: live.username,
          characterId: 'dan_kuso',
          level: live.level,
          worldId: sanitizeServerWorldId(live.worldId),
          online: true,
          posX: live.x,
          posZ: live.z,
        });
      }
    }
    res.json({ players: Array.from(resultsMap.values()).slice(0, 25) });
  });

  app.get('/api/friends/:uid', (req, res) => {
    const uid = req.params.uid;
    const incomingRequests = Object.values(store.friendRequests).filter(
      (r) => r.toUid === uid && r.status === 'pending'
    );
    const outgoingRequests = Object.values(store.friendRequests).filter(
      (r) => r.fromUid === uid && r.status === 'pending'
    );
    const friendsList = Object.values(store.friendships)
      .filter((f) => f.users.includes(uid))
      .map((f) => {
        const otherUid = f.userA === uid ? f.userB : f.userA;
        const live = livePlayers.get(otherUid);
        const stored = store.players[otherUid];
        return {
          uid: otherUid,
          username: live?.username || stored?.username || 'مغامر',
          characterId: 'dan_kuso',
          level: live?.level || stored?.level || 1,
          worldId: sanitizeServerWorldId(live?.worldId || stored?.worldId),
          online: Boolean(live),
          posX: live?.x ?? stored?.posX ?? 0,
          posZ: live?.z ?? stored?.posZ ?? 14,
          friendshipId: f.id,
        };
      });
    const messages = store.messages
      .filter((m) => m.fromUid === uid || m.toUid === uid)
      .slice(-80);
    res.json({ incomingRequests, outgoingRequests, friends: friendsList, messages });
  });

  app.post('/api/friends/request', (req, res) => {
    const { fromUid, fromUsername, fromCharacterId, toUid, toUsername } = req.body as {
      fromUid: string;
      fromUsername: string;
      fromCharacterId: string;
      toUid: string;
      toUsername: string;
    };
    if (!fromUid || !toUid || fromUid === toUid) {
      res.status(400).json({ error: 'Invalid request' });
      return;
    }
    const id = `${fromUid}_${toUid}`;
    const existingReverse = store.friendRequests[`${toUid}_${fromUid}`];
    if (existingReverse && existingReverse.status === 'pending') {
      existingReverse.status = 'accepted';
      const [userA, userB] = fromUid < toUid ? [fromUid, toUid] : [toUid, fromUid];
      const fId = `${userA}_${userB}`;
      store.friendships[fId] = {
        id: fId,
        userA,
        userB,
        users: [userA, userB],
        createdAt: Date.now(),
      };
      scheduleFlushStore();
      sendToUser(toUid, { type: 'friend:notify', event: 'accepted', fromUid, fromUsername });
      res.json({ ok: true, autoAccepted: true });
      return;
    }
    const reqObj: StoredFriendRequest = {
      id,
      fromUid,
      fromUsername: (fromUsername || 'مغامر').slice(0, 24),
      fromCharacterId: fromCharacterId || 'dan_kuso',
      toUid,
      toUsername: (toUsername || 'مغامر').slice(0, 24),
      status: 'pending',
      createdAt: Date.now(),
    };
    store.friendRequests[id] = reqObj;
    scheduleFlushStore();
    sendToUser(toUid, { type: 'friend:notify', event: 'request', fromUid, fromUsername });
    res.json({ ok: true, request: reqObj });
  });

  app.post('/api/friends/respond', (req, res) => {
    const { requestId, action, actorUid } = req.body as {
      requestId: string;
      action: 'accepted' | 'declined';
      actorUid: string;
    };
    const item = store.friendRequests[requestId];
    if (!item || item.toUid !== actorUid || item.status !== 'pending') {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    item.status = action;
    if (action === 'accepted') {
      const [userA, userB] =
        item.fromUid < item.toUid ? [item.fromUid, item.toUid] : [item.toUid, item.fromUid];
      const fId = `${userA}_${userB}`;
      store.friendships[fId] = {
        id: fId,
        userA,
        userB,
        users: [userA, userB],
        createdAt: Date.now(),
      };
      sendToUser(item.fromUid, {
        type: 'friend:notify',
        event: 'accepted',
        fromUid: item.toUid,
        fromUsername: item.toUsername,
      });
    }
    scheduleFlushStore();
    res.json({ ok: true });
  });

  app.delete('/api/friends/:friendshipId', (req, res) => {
    delete store.friendships[req.params.friendshipId];
    scheduleFlushStore();
    res.json({ ok: true });
  });

  app.post('/api/friends/message', (req, res) => {
    const { fromUid, fromUsername, toUid, text, kind } = req.body as {
      fromUid: string;
      fromUsername: string;
      toUid: string;
      text: string;
      kind: 'chat' | 'emote' | 'gift';
    };
    if (!fromUid || !toUid || !text || !text.trim()) {
      res.status(400).json({ error: 'Invalid message' });
      return;
    }
    const msg: StoredMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      fromUid,
      fromUsername: (fromUsername || 'مغامر').slice(0, 24),
      toUid,
      text: text.trim().slice(0, 280),
      kind: kind || 'chat',
      createdAtMs: Date.now(),
    };
    store.messages.push(msg);
    if (store.messages.length > 500) {
      store.messages = store.messages.slice(-500);
    }
    scheduleFlushStore();
    sendToUser(toUid, { type: 'friend:message', message: msg });
    res.json({ ok: true, message: msg });
  });

  // Callback receiver for Bakugan 3D Battle Arena match completion
  app.post('/api/battle-result', async (req, res) => {
    const body = req.body as {
      battleRoomId?: string;
      roomId?: string;
    };
    const battleRoomId = String(body?.battleRoomId || body?.roomId || '').trim();
    if (!battleRoomId || !activeArenaMatches.has(battleRoomId)) {
      res.status(404).json({ error: 'Unknown battle room' });
      return;
    }
    const finalized = await fetchAndFinalizeArenaResult(battleRoomId);
    res.json({ ok: true, finalized });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  const arenaWss = new WebSocketServer({ server, path: '/arena-ws' });

  // Battle Arena sockets are isolated from the existing lobby socket channel.
  arenaWss.on('connection', (ws, req) => {
    const reqUrl = new URL(req.url || '/arena-ws', `http://${req.headers.host || 'localhost'}`);
    const sessionToken = reqUrl.searchParams.get('session') || '';
    const verified = arenaEngine.verifySessionToken(sessionToken);
    if (!verified) {
      ws.send(JSON.stringify({ type: 'AUTH_ERROR', message: 'Invalid or expired session.' }));
      ws.close(4001, 'Unauthorized');
      return;
    }
    const room = arenaEngine.attachSocket(verified.roomId, verified.seat, ws);
    if (!room) {
      ws.send(JSON.stringify({ type: 'AUTH_ERROR', message: 'Battle room does not exist.' }));
      ws.close(4004, 'Room Not Found');
      return;
    }
    const seat = verified.seat;
    const handleArenaMessage = (raw: any) => {
      try {
        arenaEngine.handleAction(verified.roomId, seat, JSON.parse(raw.toString()));
      } catch {
        ws.send(JSON.stringify({ type: 'ACTION_ERROR', message: 'Malformed action payload.' }));
      }
    };
    ws.on('message', handleArenaMessage);
    ws.on('close', () => arenaEngine.detachSocket(verified.roomId, seat, ws));
  });

  // Mobile WebViews and cellular networks can delay a pong briefly.
  // Allow multiple missed heartbeat windows before terminating a lobby socket.
  const missedHeartbeats = new WeakMap<WebSocket, number>();
  const wsHeartbeatTimer = setInterval(() => {
    for (const client of wss.clients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      const missed = missedHeartbeats.get(client) || 0;
      if (missed >= 3) {
        console.warn('[LOBBY_WS] terminating stale socket after missed heartbeats');
        client.terminate();
        missedHeartbeats.delete(client);
        continue;
      }
      missedHeartbeats.set(client, missed + 1);
      try {
        client.ping();
      } catch (error) {
        console.warn('[LOBBY_WS] heartbeat ping failed', error);
      }
    }
  }, 25000);

  wss.on('connection', (client) => {
    missedHeartbeats.set(client, 0);
    client.on('pong', () => missedHeartbeats.set(client, 0));
    client.on('close', () => missedHeartbeats.delete(client));
  });

  server.on('close', () => {
    clearInterval(wsHeartbeatTimer);
  });

  wss.on('connection', (ws, req) => {
    console.info('[LOBBY_WS] connected');
    const handshakeUrl = new URL(req.url || '/ws', `http://${req.headers.host || 'localhost'}`);
    const handshakeUid = (handshakeUrl.searchParams.get('uid') || '').slice(0, 128);
    const handshakeJoin = handshakeUid ? {
      type: 'player:join',
      uid: handshakeUid,
      username: (handshakeUrl.searchParams.get('username') || 'مغامر').slice(0, 24),
      characterId: handshakeUrl.searchParams.get('characterId') || 'dan_kuso',
      selectedBakuganId: handshakeUrl.searchParams.get('selectedBakuganId') || 'drago-ignis',
      isGuest: handshakeUrl.searchParams.get('isGuest') === 'true',
      worldId: handshakeUrl.searchParams.get('worldId') || 'lobby',
      x: Number(handshakeUrl.searchParams.get('x') || 1.5),
      z: Number(handshakeUrl.searchParams.get('z') || 10.6),
      facing: Number(handshakeUrl.searchParams.get('facing') || 0),
      level: Number(handshakeUrl.searchParams.get('level') || 1),
    } : null;
    aliveSockets.set(ws, true);
    ws.on('pong', () => {
      aliveSockets.set(ws, true);
    });

    const handleLobbyMessage = (raw: any) => {
      aliveSockets.set(ws, true);
      try {
        const data = JSON.parse(raw.toString()) as {
          type: string;
          uid?: string;
          username?: string;
          characterId?: string;
          selectedBakuganId?: string;
          isGuest?: boolean;
          worldId?: string;
          x?: number;
          z?: number;
          facing?: number;
          moving?: boolean;
          level?: number;
          emote?: string;
          inviteId?: string;
          toUid?: string;
          accepted?: boolean;
          targetWorldId?: string;
          itemId?: string;
          pairKey?: string;
          battleRoomId?: string;
        };

        if (data.type === 'ping') {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'pong' }));
          }
          return;
        }

        if (data.type === 'player:join' && data.uid) {
          console.info('[LOBBY_WS] join received', { uidSuffix: data.uid.slice(-6), worldId: data.worldId || 'lobby' });
          const existingPlayer = livePlayers.get(data.uid);
          const replacedExisting = Boolean(
            existingPlayer &&
              existingPlayer.ws !== ws &&
              existingPlayer.ws.readyState === WebSocket.OPEN
          );
          if (existingPlayer && existingPlayer.ws !== ws) {
            socketToUid.delete(existingPlayer.ws);
            if (existingPlayer.ws.readyState === WebSocket.OPEN) {
              try {
                existingPlayer.ws.send(
                  JSON.stringify({
                    type: 'session:duplicate_uid',
                    messageAr:
                      'تم فتح نفس الحساب من جهاز أو نافذة أخرى. للظهور كلاعبَين في اللوبي، استخدم حساباً مختلفاً أو الدخول كضيف على الجهاز الثاني.',
                  })
                );
                existingPlayer.ws.close(4001, 'duplicate_session');
              } catch {
                // ignore close errors on superseded socket
              }
            }
          }

          const safeWorld = sanitizeServerWorldId(data.worldId);
          const player: LivePlayer = {
            uid: data.uid,
            username: (data.username || 'مغامر').slice(0, 24),
            characterId: normalizeServerCharacterId(data.characterId),
            selectedBakuganId: (() => {
              const saved = store.players[data.uid!];
              const owned = normalizeOwnedBakuganIds(saved?.ownedBakuganIds);
              const requested = typeof data.selectedBakuganId === 'string' ? (data.selectedBakuganId === 'dragonoid' ? 'drago-ignis' : data.selectedBakuganId) : normalizeActiveBakuganId(saved?.activeBakuganId, owned);
              return owned.includes(requested) && Boolean(BAKUGAN_SHOP_MAP[requested]) ? requested : 'drago-ignis';
            })(),
            isGuest: Boolean(data.isGuest),
            worldId: safeWorld,
            x: typeof data.x === 'number' ? data.x : 1.5,
            z: typeof data.z === 'number' ? data.z : 10.6,
            facing: typeof data.facing === 'number' ? data.facing : 0,
            moving: false,
            level: typeof data.level === 'number' ? data.level : 1,
            ws,
          };
          livePlayers.set(player.uid, player);
          socketToUid.set(ws, player.uid);
          activeEncounterByUid.delete(player.uid);

          if (store.players[player.uid]) {
            store.players[player.uid].characterId = player.characterId;
            store.players[player.uid].username = player.username;
            store.players[player.uid].usernameLower = player.username.toLowerCase();
            scheduleFlushStore();
          }
          if (!store.players[player.uid]) {
            store.players[player.uid] = {
              uid: player.uid,
              username: player.username,
              usernameLower: player.username.toLowerCase(),
              characterId: player.characterId,
              ownedCharacterIds: ['dan_kuso'],
              ownedBakuganIds: ['drago-ignis'],
              activeBakuganId: 'drago-ignis',
              usernameChangeUsed: false,
              isGuest: player.isGuest,
              level: player.level,
              xp: 0,
              coins: 0,
              posX: player.x,
              posZ: player.z,
              worldId: player.worldId,
              completedQuests: [],
              activeQuests: ['q_lobby_master'],
              collectedItems: [],
              discoveredWorlds: ['lobby'],
              questProgress: {},
              updatedAt: Date.now(),
            };
            scheduleFlushStore();
          }

          const others = Array.from(livePlayers.values())
            .filter((p) => p.uid !== player.uid)
            .map(serializeLivePlayer);
          ws.send(JSON.stringify({ type: 'world:state', players: others }));
          console.info('[LOBBY_WS] world state sent', { uidSuffix: player.uid.slice(-6), otherPlayers: others.length });
          if (replacedExisting) {
            ws.send(
              JSON.stringify({
                type: 'session:replaced_previous',
                messageAr:
                  'تنبيه: هذا الحساب كان متصلاً من جهاز آخر وتم استبداله. للعب معاً في نفس العالم، ادخل بحساب كوكل آخر أو كضيف على الجهاز الثاني.',
              })
            );
          }
          broadcast({ type: 'player:joined', player: serializeLivePlayer(player) }, player.uid);
          recomputeLobbyEncounters();
          broadcastArenaScreensState();
          return;
        }

        const uid = socketToUid.get(ws);
        if (!uid) return;
        const player = livePlayers.get(uid);
        if (!player) return;

        if (data.type === 'player:move') {
          if (typeof data.x === 'number') player.x = data.x;
          if (typeof data.z === 'number') player.z = data.z;
          if (typeof data.worldId === 'string') player.worldId = data.worldId;
          if (typeof data.facing === 'number') player.facing = data.facing;
          if (typeof data.moving === 'boolean') player.moving = data.moving;
          if (typeof data.level === 'number') player.level = data.level;
          if (typeof data.characterId === 'string') player.characterId = data.characterId;
          if (typeof data.selectedBakuganId === 'string') {
            const owned = normalizeOwnedBakuganIds(store.players[uid]?.ownedBakuganIds);
            const selectedId = data.selectedBakuganId === 'dragonoid' ? 'drago-ignis' : data.selectedBakuganId;
            if (owned.includes(selectedId) && BAKUGAN_SHOP_MAP[selectedId]) {
              player.selectedBakuganId = selectedId;
              if (store.players[uid]) store.players[uid].activeBakuganId = selectedId;
              scheduleFlushStore();
            }
          }

          broadcast(
            {
              type: 'player:moved',
              uid: player.uid,
              x: player.x,
              z: player.z,
              worldId: player.worldId,
              facing: player.facing,
              moving: player.moving,
              level: player.level,
              characterId: player.characterId,
            },
            player.uid
          );
          recomputeLobbyEncounters();
        } else if (data.type === 'battle:fight_request' && typeof data.pairKey === 'string') {
          const pairKey = data.pairKey.slice(0, 260);
          const pair = activePairsByKey.get(pairKey);
          if (!pair || !pair.includes(player.uid)) {
            sendToUser(player.uid, {
              type: 'battle:fight_error',
              pairKey,
              errorAr: 'لم يعد الخصم قريباً منك في اللوبي.',
            });
            return;
          }
          const p1 = livePlayers.get(pair[0]);
          const p2 = livePlayers.get(pair[1]);
          if (
            !p1 ||
            !p2 ||
            p1.worldId !== 'lobby' ||
            p2.worldId !== 'lobby' ||
            playerActiveRoomByUid.has(p1.uid) ||
            playerActiveRoomByUid.has(p2.uid)
          ) {
            return;
          }

          // Deduplicate if session creation is already in flight or active
          const existingLock = battleLockByPair.get(pairKey);
          const nowMs = Date.now();
          if (existingLock && (existingLock.arenaReady || nowMs - existingLock.lockedAt < 10000)) {
            return;
          }

          // Require both players to approve by clicking FIGHT
          let approvals = battleApprovalsByPair.get(pairKey);
          if (!approvals) {
            approvals = new Set<string>();
            battleApprovalsByPair.set(pairKey, approvals);
          }
          approvals.add(player.uid);

          const p1Approved = approvals.has(p1.uid);
          const p2Approved = approvals.has(p2.uid);

          if (!p1Approved || !p2Approved) {
            sendToUser(p1.uid, {
              type: 'battle:fight_status',
              pairKey,
              selfApproved: p1Approved,
              opponentApproved: p2Approved,
              status: p1Approved ? 'waiting_opponent' : 'opponent_approved',
            });
            sendToUser(p2.uid, {
              type: 'battle:fight_status',
              pairKey,
              selfApproved: p2Approved,
              opponentApproved: p1Approved,
              status: p2Approved ? 'waiting_opponent' : 'opponent_approved',
            });
            return;
          }

          // Both players approved — lock immediately so only one Arena session can be created
          const integrationSecret = getArenaIntegrationSecret();
          if (!integrationSecret) {
            battleApprovalsByPair.delete(pairKey);
            sendToUser(p1.uid, {
              type: 'battle:fight_error',
              pairKey,
              errorAr:
                'مفتاح الربط السري لساحة القتال غير مُعدّ على الخادم (BAKUGAN_ARENA_API_SECRET). يرجى إضافته في إعدادات البيئة للاتصال بالساحة.',
            });
            sendToUser(p2.uid, {
              type: 'battle:fight_error',
              pairKey,
              errorAr:
                'مفتاح الربط السري لساحة القتال غير مُعدّ على الخادم (BAKUGAN_ARENA_API_SECRET). يرجى إضافته في إعدادات البيئة للاتصال بالساحة.',
            });
            return;
          }

          const matchId = `match_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;
          const battleRoomId = `LOBBY-${nowMs.toString(36).toUpperCase()}-${Math.random()
            .toString(36)
            .slice(2, 6)
            .toUpperCase()}`;

          battleApprovalsByPair.delete(pairKey);
          battleLockByPair.set(pairKey, {
            matchId,
            lockedAt: nowMs,
            arenaReady: false,
          });

          sendToUser(p1.uid, {
            type: 'battle:fight_status',
            pairKey,
            selfApproved: true,
            opponentApproved: true,
            status: 'starting',
          });
          sendToUser(p2.uid, {
            type: 'battle:fight_status',
            pairKey,
            selfApproved: true,
            opponentApproved: true,
            status: 'starting',
          });

          const p1Meta = serializeEncounterPlayer(p1);
          const p2Meta = serializeEncounterPlayer(p2);
          const p1AuthToken = crypto.randomBytes(24).toString('hex');
          const p2AuthToken = crypto.randomBytes(24).toString('hex');
          const callbackUrl = getArenaCallbackUrl();

          void (async () => {
            try {
              const body: Record<string, unknown> = {
                battleRoomId,
                player1: {
                  playerId: p1Meta.uid,
                  username: p1Meta.username,
                  authToken: p1AuthToken,
                  selectedBakugan: p1Meta.arenaBakuganId,
                },
                player2: {
                  playerId: p2Meta.uid,
                  username: p2Meta.username,
                  authToken: p2AuthToken,
                  selectedBakugan: p2Meta.arenaBakuganId,
                },
              };
              if (callbackUrl) {
                body.callbackUrl = callbackUrl;
              }

              const resp = await fetch(`${BAKUGAN_ARENA_URL}/api/integration/sessions`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'x-integration-key': integrationSecret,
                },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(10000),
              });

              const resData = (await resp.json().catch(() => ({}))) as {
                error?: string;
                battleRoomId?: string;
                player1LaunchUrl?: string;
                player2LaunchUrl?: string;
                player1SessionToken?: string;
                player2SessionToken?: string;
                spectatorLaunchUrl?: string;
                spectateUrl?: string;
              };

              if (!resp.ok) {
                battleLockByPair.delete(pairKey);
                const errDetail = resData?.error ? ` (${resData.error})` : ` (HTTP ${resp.status})`;
                const errMsg = `تعذر إنشاء جلسة ساحة القتال${errDetail}. بقي اللاعبان في اللوبي.`;
                sendToUser(p1.uid, { type: 'battle:fight_error', pairKey, errorAr: errMsg });
                sendToUser(p2.uid, { type: 'battle:fight_error', pairKey, errorAr: errMsg });
                return;
              }

              const confirmedRoomId = resData.battleRoomId || battleRoomId;
              const p1JoinUrl = normalizeArenaLaunchUrl(
                resData.player1LaunchUrl,
                resData.player1SessionToken
              );
              const p2JoinUrl = normalizeArenaLaunchUrl(
                resData.player2LaunchUrl,
                resData.player2SessionToken
              );
              const spectatorUrl = normalizeArenaLaunchUrl(
                resData.spectatorLaunchUrl || resData.spectateUrl,
                null
              );

              if (!p1JoinUrl || !p2JoinUrl) {
                battleLockByPair.delete(pairKey);
                const errMsg =
                  'استجابة ساحة القتال لم تتضمن روابط انضمام اللاعبين. بقي اللاعبان في اللوبي.';
                sendToUser(p1.uid, { type: 'battle:fight_error', pairKey, errorAr: errMsg });
                sendToUser(p2.uid, { type: 'battle:fight_error', pairKey, errorAr: errMsg });
                return;
              }

              if (!livePlayers.has(p1.uid) || !livePlayers.has(p2.uid)) {
                battleLockByPair.delete(pairKey);
                const errMsg = 'انقطع اتصال أحد اللاعبين قبل بدء المواجهة.';
                sendToUser(p1.uid, { type: 'battle:fight_error', pairKey, errorAr: errMsg });
                sendToUser(p2.uid, { type: 'battle:fight_error', pairKey, errorAr: errMsg });
                return;
              }

              battleLockByPair.set(pairKey, {
                matchId,
                lockedAt: nowMs,
                arenaReady: true,
              });

              const activeMatch: ActiveArenaMatch = {
                matchId,
                battleRoomId: confirmedRoomId,
                pairKey,
                players: [p1Meta, p2Meta],
                createdAt: nowMs,
                expiresAt: nowMs + ARENA_MATCH_TTL_MS,
                status: 'in_progress',
                activeUids: new Set([p1Meta.uid, p2Meta.uid]),
                pollTimer: null,
                checkingResult: false,
                spectatorUrl,
              };

              activeMatch.pollTimer = setInterval(() => {
                void fetchAndFinalizeArenaResult(confirmedRoomId);
              }, 3500);

              activeArenaMatches.set(confirmedRoomId, activeMatch);
              playerActiveRoomByUid.set(p1Meta.uid, confirmedRoomId);
              playerActiveRoomByUid.set(p2Meta.uid, confirmedRoomId);
              recomputeLobbyEncounters();
              broadcastArenaScreensState();

              // Send each player ONLY their own exclusive join URL
              sendToUser(p1Meta.uid, {
                type: 'battle:arena_session_ready',
                session: {
                  matchId,
                  battleRoomId: confirmedRoomId,
                  pairKey,
                  joinUrl: p1JoinUrl,
                  selfSeat: 'player1',
                  players: [p1Meta, p2Meta],
                },
              });
              sendToUser(p2Meta.uid, {
                type: 'battle:arena_session_ready',
                session: {
                  matchId,
                  battleRoomId: confirmedRoomId,
                  pairKey,
                  joinUrl: p2JoinUrl,
                  selfSeat: 'player2',
                  players: [p1Meta, p2Meta],
                },
              });
            } catch {
              battleLockByPair.delete(pairKey);
              const errMsg =
                'تعذر الوصول إلى خادم ساحة القتال (Bakugan 3D Battle Arena) أو انتهت مهلة الاتصال. بقي اللاعبان في اللوبي.';
              sendToUser(p1.uid, { type: 'battle:fight_error', pairKey, errorAr: errMsg });
              sendToUser(p2.uid, { type: 'battle:fight_error', pairKey, errorAr: errMsg });
            }
          })();
        } else if (data.type === 'center:solo_request') {
          const nowMs = Date.now();
          const p1Meta = serializeEncounterPlayer(player);
          const matchId = `solo_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;
          const battleRoomId = `SOLO-${nowMs.toString(36).toUpperCase()}-${Math.random()
            .toString(36)
            .slice(2, 6)
            .toUpperCase()}`;
          const soloFallbackUrl = `${BAKUGAN_ARENA_URL}/arena/?mode=solo&room=${encodeURIComponent(battleRoomId)}&playerId=${encodeURIComponent(p1Meta.uid)}&username=${encodeURIComponent(p1Meta.username)}&selectedBakugan=${encodeURIComponent(p1Meta.arenaBakuganId)}`;
          const integrationSecret = getArenaIntegrationSecret();
          const botMeta: SerializedEncounterPlayer = {
            uid: 'arena_ai_bot',
            username: 'منافس الساحة (AI)',
            characterId: 'dan_kuso',
            selectedBakuganId: 'drago-ignis',
            arenaBakuganId: 'shadow-reaper',
            bakuganName: 'هايدرانويد',
            bakuganAttribute: 'Darkus',
            level: p1Meta.level,
          };

          void (async () => {
            let joinUrl = soloFallbackUrl;
            let confirmedRoomId = battleRoomId;
            if (integrationSecret) {
              try {
                const body: Record<string, unknown> = {
                  battleRoomId,
                  mode: 'solo',
                  player1: {
                    playerId: p1Meta.uid,
                    username: p1Meta.username,
                    authToken: crypto.randomBytes(24).toString('hex'),
                    selectedBakugan: p1Meta.arenaBakuganId,
                  },
                  player2: {
                    playerId: botMeta.uid,
                    username: botMeta.username,
                    authToken: crypto.randomBytes(24).toString('hex'),
                    selectedBakugan: botMeta.arenaBakuganId,
                    isBot: true,
                  },
                };
                const callbackUrl = getArenaCallbackUrl();
                if (callbackUrl) body.callbackUrl = callbackUrl;
                const resp = await fetch(`${BAKUGAN_ARENA_URL}/api/integration/sessions`, {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'x-integration-key': integrationSecret,
                  },
                  body: JSON.stringify(body),
                  signal: AbortSignal.timeout(8000),
                });
                if (resp.ok) {
                  const resData = (await resp.json().catch(() => ({}))) as {
                    battleRoomId?: string;
                    player1LaunchUrl?: string;
                    player1SessionToken?: string;
                  };
                  const maybeUrl = normalizeArenaLaunchUrl(
                    resData.player1LaunchUrl,
                    resData.player1SessionToken
                  );
                  if (maybeUrl) {
                    joinUrl = maybeUrl;
                    confirmedRoomId = resData.battleRoomId || battleRoomId;
                  }
                }
              } catch {
                // fall back gracefully to direct Solo URL on external game
              }
            }

            sendToUser(player.uid, {
              type: 'battle:arena_session_ready',
              session: {
                matchId,
                battleRoomId: confirmedRoomId,
                pairKey: `solo__${player.uid}`,
                joinUrl,
                selfSeat: 'player1',
                players: [p1Meta, botMeta],
              },
            });
          })();
        } else if (data.type === 'battle:check_result' && typeof data.battleRoomId === 'string') {
          const roomId = data.battleRoomId.trim();
          const match = activeArenaMatches.get(roomId);
          if (match && match.players.some((p) => p.uid === player.uid)) {
            void fetchAndFinalizeArenaResult(roomId);
          }
        } else if (data.type === 'battle:leave_arena' && typeof data.battleRoomId === 'string') {
          const roomId = data.battleRoomId.trim();
          const match = activeArenaMatches.get(roomId);
          if (match && match.players.some((p) => p.uid === player.uid)) {
            void (async () => {
              const finalized = await fetchAndFinalizeArenaResult(roomId);
              if (!finalized && match.status === 'in_progress') {
                match.activeUids.delete(player.uid);
                if (playerActiveRoomByUid.get(player.uid) === roomId) {
                  playerActiveRoomByUid.delete(player.uid);
                }
                if (match.activeUids.size === 0) {
                  cleanupArenaMatch(match, 'expired');
                }
                recomputeLobbyEncounters();
                broadcastArenaScreensState();
              }
            })();
          }
        } else if (data.type === 'player:emote' && data.emote) {
          broadcast({
            type: 'player:emote',
            uid: player.uid,
            emote: String(data.emote).slice(0, 16),
          });
        } else if (data.type === 'game:invite' && data.toUid && data.inviteId) {
          sendToUser(data.toUid, {
            type: 'game:invite',
            inviteId: String(data.inviteId).slice(0, 64),
            fromUid: player.uid,
            fromUsername: player.username,
            fromCharacterId: 'dan_kuso',
            targetWorldId: 'lobby',
          });
        } else if (data.type === 'game:invite:response' && data.toUid && data.inviteId) {
          const accepted = Boolean(data.accepted);
          sendToUser(data.toUid, {
            type: 'game:invite:response',
            inviteId: String(data.inviteId).slice(0, 64),
            accepted,
            fromUid: player.uid,
            fromUsername: player.username,
            fromCharacterId: 'dan_kuso',
            targetWorldId: 'lobby',
          });

          if (accepted) {
            const p1 = livePlayers.get(data.toUid);
            const p2 = player;
            if (p1 && p2 && p1.uid !== p2.uid) {
              const nowMs = Date.now();
              const [u1, u2] = p1.uid < p2.uid ? [p1.uid, p2.uid] : [p2.uid, p1.uid];
              const pairKey = `${u1}__${u2}`;
              const matchId = `duo_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;
              const battleRoomId = `DUO-${nowMs.toString(36).toUpperCase()}-${Math.random()
                .toString(36)
                .slice(2, 6)
                .toUpperCase()}`;
              const p1Meta = serializeEncounterPlayer(p1);
              const p2Meta = serializeEncounterPlayer(p2);
              const integrationSecret = getArenaIntegrationSecret();

              void (async () => {
                let p1JoinUrl = `${BAKUGAN_ARENA_URL}/arena/?mode=duo&room=${encodeURIComponent(battleRoomId)}&seat=player1&playerId=${encodeURIComponent(p1Meta.uid)}&username=${encodeURIComponent(p1Meta.username)}&selectedBakugan=${encodeURIComponent(p1Meta.arenaBakuganId)}`;
                let p2JoinUrl = `${BAKUGAN_ARENA_URL}/arena/?mode=duo&room=${encodeURIComponent(battleRoomId)}&seat=player2&playerId=${encodeURIComponent(p2Meta.uid)}&username=${encodeURIComponent(p2Meta.username)}&selectedBakugan=${encodeURIComponent(p2Meta.arenaBakuganId)}`;
                let confirmedRoomId = battleRoomId;
                let spectatorUrl: string | null = null;

                if (integrationSecret) {
                  try {
                    const body: Record<string, unknown> = {
                      battleRoomId,
                      player1: {
                        playerId: p1Meta.uid,
                        username: p1Meta.username,
                        authToken: crypto.randomBytes(24).toString('hex'),
                        selectedBakugan: p1Meta.arenaBakuganId,
                      },
                      player2: {
                        playerId: p2Meta.uid,
                        username: p2Meta.username,
                        authToken: crypto.randomBytes(24).toString('hex'),
                        selectedBakugan: p2Meta.arenaBakuganId,
                      },
                    };
                    const callbackUrl = getArenaCallbackUrl();
                    if (callbackUrl) body.callbackUrl = callbackUrl;

                    const resp = await fetch(`${BAKUGAN_ARENA_URL}/api/integration/sessions`, {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        'x-integration-key': integrationSecret,
                      },
                      body: JSON.stringify(body),
                      signal: AbortSignal.timeout(10000),
                    });
                    if (resp.ok) {
                      const resData = (await resp.json().catch(() => ({}))) as {
                        battleRoomId?: string;
                        player1LaunchUrl?: string;
                        player2LaunchUrl?: string;
                        player1SessionToken?: string;
                        player2SessionToken?: string;
                        spectatorLaunchUrl?: string;
                        spectateUrl?: string;
                      };
                      const url1 = normalizeArenaLaunchUrl(resData.player1LaunchUrl, resData.player1SessionToken);
                      const url2 = normalizeArenaLaunchUrl(resData.player2LaunchUrl, resData.player2SessionToken);
                      if (url1 && url2) {
                        p1JoinUrl = url1;
                        p2JoinUrl = url2;
                        confirmedRoomId = resData.battleRoomId || battleRoomId;
                        spectatorUrl = normalizeArenaLaunchUrl(
                          resData.spectatorLaunchUrl || resData.spectateUrl,
                          null
                        );
                      }
                    }
                  } catch {
                    // fall back cleanly to direct Duo room launch URL
                  }
                }

                const activeMatch: ActiveArenaMatch = {
                  matchId,
                  battleRoomId: confirmedRoomId,
                  pairKey,
                  players: [p1Meta, p2Meta],
                  createdAt: nowMs,
                  expiresAt: nowMs + ARENA_MATCH_TTL_MS,
                  status: 'in_progress',
                  activeUids: new Set([p1Meta.uid, p2Meta.uid]),
                  pollTimer: null,
                  checkingResult: false,
                  spectatorUrl,
                };
                if (integrationSecret) {
                  activeMatch.pollTimer = setInterval(() => {
                    void fetchAndFinalizeArenaResult(confirmedRoomId);
                  }, 3500);
                }
                activeArenaMatches.set(confirmedRoomId, activeMatch);
                playerActiveRoomByUid.set(p1Meta.uid, confirmedRoomId);
                playerActiveRoomByUid.set(p2Meta.uid, confirmedRoomId);
                recomputeLobbyEncounters();
                broadcastArenaScreensState();

                sendToUser(p1Meta.uid, {
                  type: 'battle:arena_session_ready',
                  session: {
                    matchId,
                    battleRoomId: confirmedRoomId,
                    pairKey,
                    joinUrl: p1JoinUrl,
                    selfSeat: 'player1',
                    players: [p1Meta, p2Meta],
                  },
                });
                sendToUser(p2Meta.uid, {
                  type: 'battle:arena_session_ready',
                  session: {
                    matchId,
                    battleRoomId: confirmedRoomId,
                    pairKey,
                    joinUrl: p2JoinUrl,
                    selfSeat: 'player2',
                    players: [p1Meta, p2Meta],
                  },
                });
              })();
            }
          }
        }
      } catch {
        // ignore malformed frames
      }
    };

    // Process the handshake identity directly on the server. This is a safe
    // fallback for Android WebViews that complete the WS upgrade but fail to
    // deliver the first client data frame. A later player:join frame is
    // idempotent on this same socket.
    ws.on('message', handleLobbyMessage);
    if (handshakeJoin) {
      handleLobbyMessage(Buffer.from(JSON.stringify(handshakeJoin)));
    }
    ws.on('error', (error) => {
      console.error('[LOBBY_WS] socket error', { message: error.message });
    });

    ws.on('close', (code, reason) => {
      const uid = socketToUid.get(ws);
      console.warn('[LOBBY_WS] closed', { code, reason: reason.toString(), uidSuffix: uid ? uid.slice(-6) : null });
      socketToUid.delete(ws);
      if (uid) {
        const current = livePlayers.get(uid);
        if (current && current.ws === ws) {
          livePlayers.delete(uid);
          activeEncounterByUid.delete(uid);

          const activeRoomId = playerActiveRoomByUid.get(uid);
          if (activeRoomId) {
            playerActiveRoomByUid.delete(uid);
            const match = activeArenaMatches.get(activeRoomId);
            if (match && match.status === 'in_progress') {
              match.activeUids.delete(uid);
              const partner = match.players.find((p) => p.uid !== uid);
              if (partner) {
                sendToUser(partner.uid, {
                  type: 'battle:opponent_disconnected',
                  battleRoomId: activeRoomId,
                  username: current.username,
                });
              }
              void (async () => {
                const finalized = await fetchAndFinalizeArenaResult(activeRoomId);
                if (!finalized && match.status === 'in_progress' && match.activeUids.size === 0) {
                  cleanupArenaMatch(match, 'expired');
                  broadcastArenaScreensState();
                }
              })();
            }
          }

          broadcast({ type: 'player:left', uid });
          recomputeLobbyEncounters();
          broadcastArenaScreensState();
        }
      }
    });
  });

  // Serve the battle arena as an integrated route of the main game.
  const arenaDistDir = path.resolve(__dirname, IS_PROD ? 'dist/arena' : 'public/arena');
  app.use('/arena', express.static(arenaDistDir, {
    setHeaders: (res, filePath) => { if (filePath.endsWith('.glb')) res.setHeader('Content-Type', 'model/gltf-binary'); },
  }));
  app.get('/arena', (_req, res) => res.sendFile(path.join(arenaDistDir, 'index.html')));
  app.get('/arena/*', (_req, res) => res.sendFile(path.join(arenaDistDir, 'index.html')));

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true' ? { server } : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`3D Portal World Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
