import {
  linkWithPopup,
  signInAnonymously,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { serverApiUrl } from './serverUrl';
import { BAKUGAN_SHOP_MAP } from '../game/shopCatalog';
import { normalizeCharacterId, characterForGoogleAccount } from '../game/characters';
import {
  CharacterId,
  FriendMessageRecord,
  FriendRecord,
  FriendRequestRecord,
  PlayerProfile,
  PlayerSave,
  WorldId,
} from '../types/game';

export type PersistenceMode = 'firebase' | 'server_guest';

export interface LoadedSession {
  mode: PersistenceMode;
  profile: PlayerProfile;
  save: PlayerSave;
  anonymousDisabledHint?: boolean;
}

const LOCAL_GUEST_KEY = 'world3d_guest_session_v1';

const VALID_WORLD_IDS: ReadonlySet<string> = new Set([
  'lobby',
  'wind',
  'shadow',
  'fire',
  'light',
  'earth',
  'hidden',
]);

function sanitizeWorldId(raw: unknown): WorldId {
  return typeof raw === 'string' && VALID_WORLD_IDS.has(raw) ? (raw as WorldId) : 'lobby';
}

function normalizeOwnedBakuganIds(raw: unknown): string[] {
  const ids = Array.isArray(raw)
    ? raw.map((id) => id === 'dragonoid' ? 'drago-ignis' : id).filter((id): id is string => typeof id === 'string' && Boolean(BAKUGAN_SHOP_MAP[id]))
    : [];
  return Array.from(new Set(['drago-ignis', ...ids]));
}

function normalizeActiveBakuganId(raw: unknown, owned: string[]): string {
  const id = raw === 'dragonoid' ? 'drago-ignis' : raw;
  return typeof id === 'string' && owned.includes(id) ? id : 'drago-ignis';
}

function createDefaultProfile(
  uid: string,
  username: string,
  _characterId: CharacterId,
  isGuest: boolean
): PlayerProfile {
  const cleanName = username.trim().slice(0, 24) || 'مغامر';
  const spawnOffsetX = Number((1.5 + (Math.random() - 0.5) * 2.4).toFixed(2));
  return {
    uid,
    username: cleanName,
    usernameLower: cleanName.toLowerCase(),
    characterId: 'dan_kuso',
    isGuest,
    level: 1,
    xp: 0,
    coins: 50,
    posX: spawnOffsetX,
    posZ: 10.6,
    worldId: 'lobby',
    online: true,
    ownedCharacterIds: ['dan_kuso'],
    ownedBakuganIds: ['drago-ignis'],
    activeBakuganId: 'drago-ignis',
    usernameChangeUsed: false,
  };
}

function createDefaultSave(uid: string): PlayerSave {
  return {
    uid,
    completedQuests: [],
    activeQuests: ['q_lobby_master'],
    collectedItems: [],
    discoveredWorlds: ['lobby'],
    questProgress: {},
  };
}

async function syncToServerApi(profile: PlayerProfile, save: PlayerSave): Promise<void> {
  try {
    await fetch(serverApiUrl('/api/player/save'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uid: profile.uid,
        username: profile.username,
        characterId: profile.characterId,
        isGuest: profile.isGuest,
        level: profile.level,
        xp: profile.xp,
        coins: profile.coins,
        posX: profile.posX,
        posZ: profile.posZ,
        worldId: profile.worldId,
        completedQuests: save.completedQuests,
        activeQuests: save.activeQuests,
        collectedItems: save.collectedItems,
        discoveredWorlds: save.discoveredWorlds,
        questProgress: save.questProgress,
        ownedCharacterIds: profile.ownedCharacterIds || ['dan_kuso'],
        ownedBakuganIds: normalizeOwnedBakuganIds(profile.ownedBakuganIds),
        activeBakuganId: normalizeActiveBakuganId(profile.activeBakuganId, normalizeOwnedBakuganIds(profile.ownedBakuganIds)),
        usernameChangeUsed: Boolean(profile.usernameChangeUsed),
      }),
    });
  } catch {
    // Non-fatal network backup failure
  }
}

async function upsertFirebaseAccount(
  uid: string,
  username: string,
  characterId: CharacterId,
  isGuest: boolean
): Promise<{ profile: PlayerProfile; save: PlayerSave }> {
  const playerRef = doc(db, 'players', uid);
  const saveRef = doc(db, 'playerSaves', uid);
  let cleanName = username.trim().slice(0, 24) || 'مغامر';

  let existingProfile: PlayerProfile | null = null;
  let existingSave: PlayerSave | null = null;

  try {
    const [pSnap, sSnap] = await Promise.all([getDoc(playerRef), getDoc(saveRef)]);
    if (pSnap.exists()) {
      existingProfile = pSnap.data() as PlayerProfile;
    }
    if (sSnap.exists()) {
      existingSave = sSnap.data() as PlayerSave;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `players/${uid}`);
  }

  if (isGuest) {
    if (existingProfile?.username) {
      cleanName = existingProfile.username;
    } else {
      const counterRef = doc(db, 'counters', 'guestNames');
      const number = await runTransaction(db, async (tx) => {
        const snap = await tx.get(counterRef);
        const next = (snap.exists() ? Number(snap.data().last || 0) : 0) + 1;
        tx.set(counterRef, { last: next });
        return next;
      });
      cleanName = 'User ' + number;
    }
  }
  if (existingProfile?.usernameChangeUsed && existingProfile.username) cleanName = existingProfile.username;
  const safeWorldId = sanitizeWorldId(existingProfile?.worldId);
  const ownedBakuganIds = normalizeOwnedBakuganIds(existingProfile?.ownedBakuganIds);
  const activeBakuganId = normalizeActiveBakuganId(existingProfile?.activeBakuganId, ownedBakuganIds);
  const accountCharacter = characterForGoogleAccount(isGuest ? null : auth.currentUser);
  const activeCharacter = accountCharacter === 'star_mage' ? 'star_mage' : normalizeCharacterId(existingProfile?.characterId);
  const profile: PlayerProfile = existingProfile
    ? {
        ...existingProfile,
        username: cleanName,
        usernameLower: cleanName.toLowerCase(),
        characterId: activeCharacter,
        isGuest,
        online: true,
        ownedCharacterIds: existingProfile.ownedCharacterIds || ['dan_kuso'],
        ownedBakuganIds,
        activeBakuganId,
        usernameChangeUsed: Boolean(existingProfile.usernameChangeUsed),
        worldId: safeWorldId,
        posX:
          safeWorldId === existingProfile.worldId && typeof existingProfile.posX === 'number'
            ? existingProfile.posX
            : 1.5,
        posZ:
          safeWorldId === existingProfile.worldId && typeof existingProfile.posZ === 'number'
            ? existingProfile.posZ
            : 10.6,
      }
    : { ...createDefaultProfile(uid, cleanName, 'dan_kuso', isGuest), characterId: activeCharacter };

  const rawDiscovered = Array.isArray(existingSave?.discoveredWorlds)
    ? Array.from(new Set(existingSave.discoveredWorlds.map((w) => sanitizeWorldId(w))))
    : [];

  const save: PlayerSave = existingSave
    ? {
        uid,
        completedQuests: existingSave.completedQuests || [],
        activeQuests:
          existingSave.activeQuests && existingSave.activeQuests.length > 0
            ? existingSave.activeQuests
            : ['q_lobby_master'],
        collectedItems: existingSave.collectedItems || [],
        discoveredWorlds: rawDiscovered.length > 0 ? rawDiscovered : ['lobby'],
        questProgress: existingSave.questProgress || {},
      }
    : createDefaultSave(uid);

  try {
    if (!existingProfile) {
      await setDoc(playerRef, {
        uid: profile.uid,
        username: profile.username,
        usernameLower: profile.usernameLower,
        characterId: profile.characterId,
        isGuest: profile.isGuest,
        level: profile.level,
        xp: profile.xp,
        coins: profile.coins,
        posX: profile.posX,
        posZ: profile.posZ,
        worldId: profile.worldId,
        online: true,
        ownedCharacterIds: profile.ownedCharacterIds || ['dan_kuso'],
        ownedBakuganIds: profile.ownedBakuganIds || ['drago-ignis'],
        activeBakuganId: profile.activeBakuganId || 'drago-ignis',
        usernameChangeUsed: Boolean(profile.usernameChangeUsed),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(playerRef, {
        username: profile.username,
        usernameLower: profile.usernameLower,
        characterId: profile.characterId,
        isGuest: profile.isGuest,
        level: profile.level,
        xp: profile.xp,
        coins: profile.coins,
        posX: profile.posX,
        posZ: profile.posZ,
        worldId: profile.worldId,
        online: true,
        ownedCharacterIds: profile.ownedCharacterIds || ['dan_kuso'],
        ownedBakuganIds: profile.ownedBakuganIds || ['drago-ignis'],
        activeBakuganId: profile.activeBakuganId || 'drago-ignis',
        usernameChangeUsed: Boolean(profile.usernameChangeUsed),
        updatedAt: serverTimestamp(),
      });
    }

    if (!existingSave) {
      await setDoc(saveRef, {
        uid: save.uid,
        completedQuests: save.completedQuests,
        activeQuests: save.activeQuests,
        collectedItems: save.collectedItems,
        discoveredWorlds: save.discoveredWorlds,
        questProgress: save.questProgress,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `players/${uid}`);
  }

  await syncToServerApi(profile, save);
  return { profile, save };
}

export async function loginWithGoogle(
  username: string,
  characterId: CharacterId
): Promise<LoadedSession> {
  const result = await signInWithPopup(auth, googleProvider);
  const { profile, save } = await upsertFirebaseAccount(
    result.user.uid,
    result.user.displayName?.trim() || 'Player',
    characterId,
    false
  );
  return { mode: 'firebase', profile, save };
}

export async function loginAsGuest(
  username: string,
  characterId: CharacterId
): Promise<LoadedSession> {
  try {
    const result = await signInAnonymously(auth);
    const { profile, save } = await upsertFirebaseAccount(
      result.user.uid,
      '',
      characterId,
      true
    );
    return { mode: 'firebase', profile, save };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const isAnonDisabled =
      code.includes('operation-not-allowed') ||
      code.includes('admin-restricted-operation') ||
      code.includes('unauthorized-domain');

    let guestUid = '';
    try {
      const savedRaw = localStorage.getItem(LOCAL_GUEST_KEY);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw) as { uid?: string };
        if (parsed.uid) guestUid = parsed.uid;
      }
    } catch {
      // ignore storage errors
    }

    if (!guestUid) {
      guestUid = `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    }

    // Android APK has no Express API server. Keep guest identity local when
    // Firebase anonymous auth is unavailable instead of calling /api routes.
    let guestName = '';
    let guestRenameUsed = false;
    try {
      const saved = JSON.parse(localStorage.getItem(LOCAL_GUEST_KEY) || '{}') as { username?: string; usernameChangeUsed?: boolean };
      guestName = saved.username || '';
      guestRenameUsed = Boolean(saved.usernameChangeUsed);
    } catch {
      // ignore invalid local guest data
    }
    if (!guestName) {
      const guestNumber = Math.floor(1000 + Math.random() * 9000);
      guestName = 'User ' + guestNumber;
    }
    let profile = createDefaultProfile(guestUid, guestName, characterId, true);
    profile.usernameChangeUsed = guestRenameUsed;
    let save = createDefaultSave(guestUid);

    try {
      const res = await fetch(serverApiUrl(`/api/player/${encodeURIComponent(guestUid)}`));
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = (await res.json()) as {
          player?: {
            characterId?: string;
            level: number;
            xp: number;
            coins: number;
            posX: number;
            posZ: number;
            worldId: WorldId;
            completedQuests: string[];
            activeQuests: string[];
            collectedItems: string[];
            discoveredWorlds: WorldId[];
            questProgress: Record<string, number>;
          };
        };
        if (data.player) {
          const safeWorld = sanitizeWorldId(data.player.worldId);
          const safeDiscovered = Array.isArray(data.player.discoveredWorlds)
            ? Array.from(new Set(data.player.discoveredWorlds.map((w) => sanitizeWorldId(w))))
            : [];
          profile = {
            ...profile,
            level: data.player.level || 1,
            xp: data.player.xp || 0,
            coins: data.player.coins || 50,
            posX:
              safeWorld === data.player.worldId && typeof data.player.posX === 'number'
                ? data.player.posX
                : 1.5,
            posZ:
              safeWorld === data.player.worldId && typeof data.player.posZ === 'number'
                ? data.player.posZ
                : 10.6,
            worldId: safeWorld,
            characterId: normalizeCharacterId((data.player as any).characterId),
            ownedCharacterIds: Array.isArray((data.player as any).ownedCharacterIds) ? (data.player as any).ownedCharacterIds : ['dan_kuso'],
            ownedBakuganIds: normalizeOwnedBakuganIds((data.player as any).ownedBakuganIds),
            activeBakuganId: normalizeActiveBakuganId((data.player as any).activeBakuganId, normalizeOwnedBakuganIds((data.player as any).ownedBakuganIds)),
            usernameChangeUsed: Boolean((data.player as any).usernameChangeUsed),
          };
          save = {
            uid: guestUid,
            completedQuests: data.player.completedQuests || [],
            activeQuests:
              data.player.activeQuests && data.player.activeQuests.length > 0
                ? data.player.activeQuests
                : ['q_lobby_master'],
            collectedItems: data.player.collectedItems || [],
            discoveredWorlds: safeDiscovered.length > 0 ? safeDiscovered : ['lobby'],
            questProgress: data.player.questProgress || {},
          };
        }
      }
    } catch {
      // fallback to defaults
    }

    try {
      localStorage.setItem(LOCAL_GUEST_KEY, JSON.stringify({ uid: guestUid, username: guestName }));
    } catch {
      // ignore
    }

    await syncToServerApi(profile, save);
    return {
      mode: 'server_guest',
      profile,
      save,
      anonymousDisabledHint: isAnonDisabled,
    };
  }
}

export async function linkGuestToGoogle(
  currentMode: PersistenceMode,
  currentProfile: PlayerProfile,
  currentSave: PlayerSave
): Promise<LoadedSession> {
  if (currentMode === 'firebase' && auth.currentUser?.isAnonymous) {
    try {
      const linked = await linkWithPopup(auth.currentUser, googleProvider);
      const updatedProfile: PlayerProfile = {
        ...currentProfile,
        uid: linked.user.uid,
        isGuest: false,
      };
      await updateDoc(doc(db, 'players', linked.user.uid), {
        isGuest: false,
        updatedAt: serverTimestamp(),
      });
      await syncToServerApi(updatedProfile, currentSave);
      return { mode: 'firebase', profile: updatedProfile, save: currentSave };
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (!code.includes('credential-already-in-use')) {
        throw err;
      }
      const signed = await signInWithPopup(auth, googleProvider);
      const { profile, save } = await upsertFirebaseAccount(
        signed.user.uid,
        currentProfile.username,
        currentProfile.characterId,
        false
      );
      return { mode: 'firebase', profile, save };
    }
  }

  const res = await signInWithPopup(auth, googleProvider);
  const uid = res.user.uid;
  const migratedProfile: PlayerProfile = {
    ...currentProfile,
    uid,
    isGuest: false,
    online: true,
  };
  const migratedSave: PlayerSave = {
    ...currentSave,
    uid,
  };

  await setDoc(doc(db, 'players', uid), {
    uid,
    username: migratedProfile.username,
    usernameLower: migratedProfile.usernameLower,
    characterId: migratedProfile.characterId,
    isGuest: false,
    level: migratedProfile.level,
    xp: migratedProfile.xp,
    coins: migratedProfile.coins,
    posX: Math.round(migratedProfile.posX),
    posZ: Math.round(migratedProfile.posZ),
    worldId: migratedProfile.worldId,
    online: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await setDoc(doc(db, 'playerSaves', uid), {
    uid,
    completedQuests: migratedSave.completedQuests,
    activeQuests: migratedSave.activeQuests,
    collectedItems: migratedSave.collectedItems,
    discoveredWorlds: migratedSave.discoveredWorlds,
    questProgress: migratedSave.questProgress,
    updatedAt: serverTimestamp(),
  });
  await syncToServerApi(migratedProfile, migratedSave);
  return { mode: 'firebase', profile: migratedProfile, save: migratedSave };
}

export async function autoSaveProgress(
  mode: PersistenceMode,
  profile: PlayerProfile,
  save: PlayerSave
): Promise<void> {
  const safeProfile: PlayerProfile = {
    ...profile,
    posX: Number(profile.posX.toFixed(2)),
    posZ: Number(profile.posZ.toFixed(2)),
  };

  await syncToServerApi(safeProfile, save);

  if (mode === 'firebase' && auth.currentUser) {
    try {
      await Promise.all([
        updateDoc(doc(db, 'players', safeProfile.uid), {
          username: safeProfile.username,
          usernameLower: safeProfile.usernameLower,
          characterId: safeProfile.characterId,
          isGuest: safeProfile.isGuest,
          level: safeProfile.level,
          xp: safeProfile.xp,
          coins: safeProfile.coins,
          posX: safeProfile.posX,
          posZ: safeProfile.posZ,
          worldId: safeProfile.worldId,
          online: true,
          ownedCharacterIds: safeProfile.ownedCharacterIds || ['dan_kuso'],
          ownedBakuganIds: normalizeOwnedBakuganIds(safeProfile.ownedBakuganIds),
          activeBakuganId: normalizeActiveBakuganId(safeProfile.activeBakuganId, normalizeOwnedBakuganIds(safeProfile.ownedBakuganIds)),
          usernameChangeUsed: Boolean(safeProfile.usernameChangeUsed),
          updatedAt: serverTimestamp(),
        }),
        updateDoc(doc(db, 'playerSaves', safeProfile.uid), {
          completedQuests: save.completedQuests,
          activeQuests: save.activeQuests,
          collectedItems: save.collectedItems,
          discoveredWorlds: save.discoveredWorlds,
          questProgress: save.questProgress,
          updatedAt: serverTimestamp(),
        }),
      ]);
    } catch {
      // ignore transient offline autosave error
    }
  }
}

export async function logoutSession(mode: PersistenceMode, uid: string): Promise<void> {
  if (mode === 'firebase' && auth.currentUser) {
    try {
      await updateDoc(doc(db, 'players', uid), {
        online: false,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore
    }
    await signOut(auth);
  }
}

export async function searchPlayersByUsername(
  mode: PersistenceMode,
  searchTerm: string,
  selfUid: string
): Promise<
  Array<{
    uid: string;
    username: string;
    characterId: CharacterId;
    level: number;
    worldId: WorldId;
    online: boolean;
    posX: number;
    posZ: number;
  }>
> {
  const lower = searchTerm.trim().toLowerCase();
  const merged = new Map<
    string,
    {
      uid: string;
      username: string;
      characterId: CharacterId;
      level: number;
      worldId: WorldId;
      online: boolean;
      posX: number;
      posZ: number;
    }
  >();

  try {
    const res = await fetch(serverApiUrl(`/api/players/search?q=${encodeURIComponent(lower)}`));
    if (res.ok) {
      const data = (await res.json()) as {
        players?: Array<{
          uid: string;
          username: string;
          characterId: CharacterId;
          level: number;
          worldId: WorldId;
          online: boolean;
          posX: number;
          posZ: number;
        }>;
      };
      for (const p of data.players || []) {
        if (p.uid !== selfUid) merged.set(p.uid, p);
      }
    }
  } catch {
    // ignore
  }

  if (mode === 'firebase' && auth.currentUser) {
    try {
      const q = lower
        ? query(
            collection(db, 'players'),
            where('usernameLower', '>=', lower),
            where('usernameLower', '<=', lower + '\uf8ff'),
            limit(20)
          )
        : query(collection(db, 'players'), where('online', '==', true), limit(20));
      const snap = await getDocs(q);
      snap.forEach((docSnap) => {
        const d = docSnap.data() as PlayerProfile;
        if (d.uid !== selfUid) {
          const prev = merged.get(d.uid);
          merged.set(d.uid, {
            uid: d.uid,
            username: d.username,
            characterId: normalizeCharacterId(d.characterId),
            level: d.level || 1,
            worldId: (d.worldId || 'lobby') as WorldId,
            online: Boolean(prev?.online || d.online),
            posX: prev?.posX ?? d.posX ?? 0,
            posZ: prev?.posZ ?? d.posZ ?? 14,
          });
        }
      });
    } catch {
      // ignore
    }
  }

  return Array.from(merged.values());
}

export async function sendFriendRequestAction(
  mode: PersistenceMode,
  fromProfile: PlayerProfile,
  toPlayer: { uid: string; username: string }
): Promise<void> {
  await fetch(serverApiUrl('/api/friends/request'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fromUid: fromProfile.uid,
      fromUsername: fromProfile.username,
      fromCharacterId: fromProfile.characterId,
      toUid: toPlayer.uid,
      toUsername: toPlayer.username,
    }),
  });

  if (mode === 'firebase' && auth.currentUser) {
    const reqId = `${fromProfile.uid}_${toPlayer.uid}`;
    try {
      await setDoc(doc(db, 'friendRequests', reqId), {
        fromUid: fromProfile.uid,
        fromUsername: fromProfile.username,
        fromCharacterId: fromProfile.characterId,
        toUid: toPlayer.uid,
        toUsername: toPlayer.username,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // target may be server_guest without Firestore player doc
    }
  }
}

export async function respondFriendRequestAction(
  mode: PersistenceMode,
  request: FriendRequestRecord,
  action: 'accepted' | 'declined',
  actorUid: string
): Promise<void> {
  await fetch(serverApiUrl('/api/friends/respond'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: request.id, action, actorUid }),
  });

  if (mode === 'firebase' && auth.currentUser) {
    try {
      const reqRef = doc(db, 'friendRequests', request.id);
      if (action === 'accepted') {
        const [userA, userB] =
          request.fromUid < request.toUid
            ? [request.fromUid, request.toUid]
            : [request.toUid, request.fromUid];
        const fId = `${userA}_${userB}`;
        const batch = writeBatch(db);
        batch.update(reqRef, {
          status: 'accepted',
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'friendships', fId), {
          userA,
          userB,
          users: [userA, userB],
          initiatedBy: request.fromUid,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      } else {
        await updateDoc(reqRef, {
          status: 'declined',
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // ignore if request originated solely on server_guest API
    }
  }
}

export async function removeFriendAction(
  mode: PersistenceMode,
  friendshipId: string
): Promise<void> {
  await fetch(`/api/friends/${encodeURIComponent(friendshipId)}`, { method: 'DELETE' });
  if (mode === 'firebase' && auth.currentUser) {
    try {
      await deleteDoc(doc(db, 'friendships', friendshipId));
    } catch {
      // ignore
    }
  }
}

export async function sendFriendMessageAction(
  mode: PersistenceMode,
  fromProfile: PlayerProfile,
  toUid: string,
  text: string,
  kind: 'chat' | 'emote' | 'gift'
): Promise<void> {
  await fetch(serverApiUrl('/api/friends/message'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fromUid: fromProfile.uid,
      fromUsername: fromProfile.username,
      toUid,
      text,
      kind,
    }),
  });

  if (mode === 'firebase' && auth.currentUser) {
    try {
      const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await setDoc(doc(db, 'friendMessages', msgId), {
        fromUid: fromProfile.uid,
        fromUsername: fromProfile.username,
        toUid,
        text: text.trim().slice(0, 280),
        kind,
        createdAt: serverTimestamp(),
      });
    } catch {
      // ignore if friendship exists only in server store
    }
  }
}

export async function fetchServerFriendsState(uid: string): Promise<{
  incomingRequests: FriendRequestRecord[];
  outgoingRequests: FriendRequestRecord[];
  friends: FriendRecord[];
  messages: FriendMessageRecord[];
}> {
  const res = await fetch(serverApiUrl(`/api/friends/${encodeURIComponent(uid)}`));
  if (!res.ok) {
    return { incomingRequests: [], outgoingRequests: [], friends: [], messages: [] };
  }
  return (await res.json()) as {
    incomingRequests: FriendRequestRecord[];
    outgoingRequests: FriendRequestRecord[];
    friends: FriendRecord[];
    messages: FriendMessageRecord[];
  };
}

export function subscribeFirestoreSocial(
  uid: string,
  onUpdate: (data: {
    incomingRequests?: FriendRequestRecord[];
    friends?: FriendRecord[];
    messages?: FriendMessageRecord[];
  }) => void
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];

  const reqQuery = query(
    collection(db, 'friendRequests'),
    where('toUid', '==', uid),
    where('status', '==', 'pending')
  );
  unsubs.push(
    onSnapshot(
      reqQuery,
      (snap) => {
        const list: FriendRequestRecord[] = [];
        snap.forEach((d) => {
          list.push({ id: d.id, ...(d.data() as Omit<FriendRequestRecord, 'id'>) });
        });
        onUpdate({ incomingRequests: list });
      },
      () => {}
    )
  );

  const fsQuery = query(collection(db, 'friendships'), where('users', 'array-contains', uid));
  unsubs.push(
    onSnapshot(
      fsQuery,
      async (snap) => {
        const friendRecords: FriendRecord[] = [];
        for (const docSnap of snap.docs) {
          const data = docSnap.data() as { userA: string; userB: string };
          const otherUid = data.userA === uid ? data.userB : data.userA;
          try {
            const pSnap = await getDoc(doc(db, 'players', otherUid));
            if (pSnap.exists()) {
              const p = pSnap.data() as PlayerProfile;
              friendRecords.push({
                uid: p.uid,
                username: p.username,
                characterId: p.characterId,
                level: p.level || 1,
                worldId: (p.worldId || 'lobby') as WorldId,
                online: Boolean(p.online),
                posX: p.posX ?? 0,
                posZ: p.posZ ?? 14,
                friendshipId: docSnap.id,
              });
            }
          } catch {
            // ignore
          }
        }
        onUpdate({ friends: friendRecords });
      },
      () => {}
    )
  );

  const inMsgQuery = query(
    collection(db, 'friendMessages'),
    where('toUid', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(40)
  );
  const outMsgQuery = query(
    collection(db, 'friendMessages'),
    where('fromUid', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(40)
  );

  let inMsgs: FriendMessageRecord[] = [];
  let outMsgs: FriendMessageRecord[] = [];

  const emitMsgs = () => {
    const combined = [...inMsgs, ...outMsgs].sort((a, b) => a.createdAtMs - b.createdAtMs);
    onUpdate({ messages: combined });
  };

  unsubs.push(
    onSnapshot(
      inMsgQuery,
      (snap) => {
        inMsgs = snap.docs.map((d) => {
          const raw = d.data() as {
            fromUid: string;
            fromUsername: string;
            toUid: string;
            text: string;
            kind: 'chat' | 'emote' | 'gift';
            createdAt?: { toMillis?: () => number };
          };
          return {
            id: d.id,
            fromUid: raw.fromUid,
            fromUsername: raw.fromUsername,
            toUid: raw.toUid,
            text: raw.text,
            kind: raw.kind,
            createdAtMs: raw.createdAt?.toMillis ? raw.createdAt.toMillis() : Date.now(),
          };
        });
        emitMsgs();
      },
      () => {}
    )
  );

  unsubs.push(
    onSnapshot(
      outMsgQuery,
      (snap) => {
        outMsgs = snap.docs.map((d) => {
          const raw = d.data() as {
            fromUid: string;
            fromUsername: string;
            toUid: string;
            text: string;
            kind: 'chat' | 'emote' | 'gift';
            createdAt?: { toMillis?: () => number };
          };
          return {
            id: d.id,
            fromUid: raw.fromUid,
            fromUsername: raw.fromUsername,
            toUid: raw.toUid,
            text: raw.text,
            kind: raw.kind,
            createdAtMs: raw.createdAt?.toMillis ? raw.createdAt.toMillis() : Date.now(),
          };
        });
        emitMsgs();
      },
      () => {}
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}


/** Rename through the authoritative server endpoint; the server enforces uniqueness and the one-time limit. */
export async function changeUsernameOnce(
  mode: PersistenceMode,
  profile: PlayerProfile,
  nextUsername: string
): Promise<PlayerProfile> {
  const cleanName = nextUsername.trim().normalize('NFC');
  const usernameLower = cleanName.toLocaleLowerCase();
  if (mode === 'firebase' && auth.currentUser) {
    const matches = await getDocs(query(collection(db, 'players'), where('usernameLower', '==', usernameLower), limit(2)));
    if (matches.docs.some((match) => match.id !== profile.uid)) {
      throw new Error('هذا الاسم مستخدم، اختر اسماً آخر');
    }
  }
  const response = await fetch(serverApiUrl('/api/player/rename'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: profile.uid, username: cleanName }),
  });
  const payload = await response.json().catch(() => ({})) as { error?: string; player?: { username?: string; usernameChangeUsed?: boolean } };
  if (!response.ok || !payload.player?.username) {
    throw new Error(payload.error || 'تعذر تغيير الاسم');
  }
  const updated = { ...profile, username: payload.player.username, usernameLower: payload.player.username.toLowerCase(), usernameChangeUsed: true };
  if (mode === 'server_guest') {
    try { localStorage.setItem(LOCAL_GUEST_KEY, JSON.stringify({ uid: profile.uid, username: updated.username, usernameChangeUsed: true })); } catch { /* local persistence is best effort */ }
  }
  if (mode === 'firebase' && auth.currentUser) {
    await updateDoc(doc(db, 'players', profile.uid), {
      username: updated.username,
      usernameLower: updated.usernameLower,
      usernameChangeUsed: true,
      updatedAt: serverTimestamp(),
    });
  }
  return updated;
}


/** Purchase a real, server-catalogued Bakugan. The server owns the price and coin deduction. */
export async function purchaseBakuganOnce(
  mode: PersistenceMode,
  profile: PlayerProfile,
  itemId: string
): Promise<PlayerProfile> {
  const response = await fetch(serverApiUrl('/api/store/purchase'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: profile.uid, itemId }),
  });
  const payload = await response.json().catch(() => ({})) as {
    error?: string;
    player?: { coins?: number; ownedBakuganIds?: string[]; activeBakuganId?: string };
  };
  if (!response.ok || !payload.player) throw new Error(payload.error || 'تعذر إتمام عملية الشراء');
  const updated: PlayerProfile = {
    ...profile,
    coins: typeof payload.player.coins === 'number' ? payload.player.coins : profile.coins,
    ownedBakuganIds: Array.isArray(payload.player.ownedBakuganIds) ? payload.player.ownedBakuganIds : profile.ownedBakuganIds || ['drago-ignis'],
    activeBakuganId: payload.player.activeBakuganId || profile.activeBakuganId || 'drago-ignis',
  };
  if (mode === 'firebase' && auth.currentUser) {
    await updateDoc(doc(db, 'players', profile.uid), {
      coins: updated.coins,
      ownedBakuganIds: updated.ownedBakuganIds,
      activeBakuganId: updated.activeBakuganId,
      updatedAt: serverTimestamp(),
    });
  }
  return updated;
}
