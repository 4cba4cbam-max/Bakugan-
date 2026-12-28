import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  LogOut,
  MonitorPlay,
  RefreshCw,
  ScrollText,
  Store,
  Backpack,
  Settings,
  Swords,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { ArenaBroadcastModal } from './components/ArenaBroadcastModal';
import { CenterGameModal } from './components/CenterGameModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FriendsDrawer } from './components/FriendsDrawer';
import { LoginScreen } from './components/LoginScreen';
import { NpcDialogueBubble } from './components/NpcDialogueBubble';
import { ProfileDrawer } from './components/ProfileDrawer';
import { QuestsDrawer } from './components/QuestsDrawer';
import { World3DViewport } from './components/World3DViewport';
import { OpeningScreen } from './components/OpeningScreen';
import { CHARACTER_MAP, normalizeCharacterId, characterForGoogleAccount } from './game/characters';
import { QUEST_MAP, REALMS } from './game/worlds/worldRegistry';
import { BAKUGAN_SHOP_ITEMS } from './game/shopCatalog';
import { getArenaOrigin, getBakuganForCharacter } from './services/arenaBridge';
import {
  autoSaveProgress,
  changeUsernameOnce,
  purchaseBakuganOnce,
  fetchServerFriendsState,
  linkGuestToGoogle,
  LoadedSession,
  loginAsGuest,
  loginWithGoogle,
  logoutSession,
  PersistenceMode,
  removeFriendAction,
  respondFriendRequestAction,
  searchPlayersByUsername,
  sendFriendMessageAction,
  sendFriendRequestAction,
  subscribeFirestoreSocial,
} from './services/gamePersistence';
import {
  ArenaActiveSession,
  ArenaBattleResult,
  ArenaScreensStatePayload,
  BattleEncounterPlayer,
  BattleEncounterState,
  BattleScreenDef,
  CharacterId,
  FriendMessageRecord,
  FriendRecord,
  FriendRequestRecord,
  GameInvitePayload,
  NpcDef,
  PlayerProfile,
  PlayerSave,
  PortalDef,
  RemotePlayer,
  WorldCollectibleDef,
  WorldId,
} from './types/game';
import { auth } from './firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { soundEngine } from './utils/sound';
import { GAME_SERVER_WS_URL, serverApiUrl, ensureGameServerAvailable } from './services/serverUrl';

function computeLevelFromXp(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(xp / 100)) + 1);
}

export default function App() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [usernameDraft, setUsernameDraft] = useState('');
  const [renameBusy, setRenameBusy] = useState(false);
  const [purchaseBusyId, setPurchaseBusyId] = useState<string | null>(null);
  const [quality, setQuality] = useState<'low' | 'high'>(() => {
    try { return localStorage.getItem('bak-quality') === 'low' ? 'low' : 'high'; } catch { return 'high'; }
  });
  const [openingVisible, setOpeningVisible] = useState(true);
  const finishOpening = useCallback(() => setOpeningVisible(false), []);
  const [networkOnline, setNetworkOnline] = useState(
    () => typeof navigator === 'undefined' || navigator.onLine
  );
  const [worldServerReady, setWorldServerReady] = useState(false);
  const [hasOpenedWorld, setHasOpenedWorld] = useState(false);

  useEffect(() => {
    const handleOnline = () => setNetworkOnline(true);
    const handleOffline = () => {
      setNetworkOnline(false);
      setWorldServerReady(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [mode, setMode] = useState<PersistenceMode>('server_guest');
  const [anonymousHint, setAnonymousHint] = useState(false);

  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [save, setSave] = useState<PlayerSave | null>(null);
  const [spawnPos, setSpawnPos] = useState<{ x: number; z: number; seq: number }>({
    x: 1.5,
    z: 10.6,
    seq: 0,
  });

  const [remotePlayers, setRemotePlayers] = useState<RemotePlayer[]>([]);
  const [nearNpc, setNearNpc] = useState<NpcDef | null>(null);
  const [trackedQuestId, setTrackedQuestId] = useState<string | null>('q_lobby_master');

  const [questsOpen, setQuestsOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestRecord[]>([]);
  const [messages, setMessages] = useState<FriendMessageRecord[]>([]);

  const [toast, setToast] = useState<string | null>(null);
  const [portalBanner, setPortalBanner] = useState<{
    title: string;
    subtitle: string;
  } | null>(null);
  const [localEmote, setLocalEmote] = useState<{ text: string; expiresAt: number } | null>(null);
  const [nearCenter, setNearCenter] = useState(false);
  const [centerDismissed, setCenterDismissed] = useState(false);
  const [pendingInviteTo, setPendingInviteTo] = useState<{
    inviteId: string;
    toUid: string;
    toUsername: string;
  } | null>(null);
  const [incomingInvite, setIncomingInvite] = useState<GameInvitePayload | null>(null);
  const [battleEncounter, setBattleEncounter] = useState<BattleEncounterState | null>(null);
  const [arenaError, setArenaError] = useState<string | null>(null);
  const [fightBusy, setFightBusy] = useState(false);
  const [activeArenaSession, setActiveArenaSession] = useState<ArenaActiveSession | null>(null);
  const [arenaOpponentNotice, setArenaOpponentNotice] = useState<string | null>(null);
  const [checkingArenaResult, setCheckingArenaResult] = useState(false);
  const [arenaResultModal, setArenaResultModal] = useState<{
    matchId: string;
    battleRoomId: string;
    result: ArenaBattleResult;
    players: BattleEncounterPlayer[];
  } | null>(null);
  const [arenaScreensState, setArenaScreensState] = useState<ArenaScreensStatePayload>({
    activeMatches: [],
    recentMatches: [],
    onlineCount: 1,
  });
  const [nearBattleScreen, setNearBattleScreen] = useState<BattleScreenDef | null>(null);
  const [broadcastModalScreen, setBroadcastModalScreen] = useState<BattleScreenDef | null>(null);
  const [broadcastModalOpen, setBroadcastModalOpen] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const fightTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);
  const profileRef = useRef<PlayerProfile | null>(null);
  const saveRef = useRef<PlayerSave | null>(null);
  const modeRef = useRef<PersistenceMode>(mode);
  const pendingInviteRef = useRef<{ inviteId: string; toUid: string; toUsername: string } | null>(
    null
  );
  profileRef.current = profile;
  saveRef.current = save;
  modeRef.current = mode;
  pendingInviteRef.current = pendingInviteTo;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!portalBanner) return;
    const t = setTimeout(() => setPortalBanner(null), 2600);
    return () => clearTimeout(t);
  }, [portalBanner]);

  const applySession = useCallback((session: LoadedSession) => {
    const validWorldId: WorldId = 'lobby';
    const accountCharacter = characterForGoogleAccount(session.mode === 'firebase' && auth.currentUser?.uid === session.profile.uid ? auth.currentUser : null);
    const activeCharacter = accountCharacter === 'star_mage' ? 'star_mage' : normalizeCharacterId(session.profile.characterId);
    const normalizedProfile: PlayerProfile =
      validWorldId === session.profile.worldId
        ? { ...session.profile, characterId: activeCharacter }
        : {
            ...session.profile,
            characterId: activeCharacter,
            worldId: 'lobby',
            posX: REALMS.lobby.spawnX,
            posZ: REALMS.lobby.spawnZ,
          };
    try { localStorage.setItem('bak-session-v1', JSON.stringify({ ...session, profile: normalizedProfile })); } catch { /* storage unavailable */ }
    setMode(session.mode);
    setProfile(normalizedProfile);
    setSave(session.save);
    setAnonymousHint(Boolean(session.anonymousDisabledHint));
    setSpawnPos((prev) => ({
      x: normalizedProfile.posX,
      z: normalizedProfile.posZ,
      seq: prev.seq + 1,
    }));
    const realm = REALMS[normalizedProfile.worldId];
    if (realm) {
      setPortalBanner({ title: realm.nameAr, subtitle: realm.subtitleAr });
    }
    setLastSavedAt(
      new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
    );
  }, []);

  useEffect(() => {
    let live = true;
    const unsub = onAuthStateChanged(auth, (user) => {
      if (!live) return;
      try {
        const raw = localStorage.getItem('bak-session-v1');
        if (!raw) return;
        const session = JSON.parse(raw) as LoadedSession;
        if (!session.profile?.uid || !session.save) return;
        if (session.mode === 'firebase' && user?.uid !== session.profile.uid) return;
        if (session.mode !== 'firebase' && session.mode !== 'server_guest') return;
        applySession(session);
      } catch { /* invalid or unavailable local cache */ }
    });
    return () => { live = false; unsub(); };
  }, [applySession]);

  const handleGoogleLogin = async (username: string, characterId: CharacterId) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await ensureGameServerAvailable();
      const session = await loginWithGoogle(username, characterId);
      applySession(session);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? `تعذر تسجيل الدخول عبر كوكل: ${err.message}`
          : 'تعذر تسجيل الدخول عبر كوكل'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGuestLogin = async (username: string, characterId: CharacterId) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await ensureGameServerAvailable();
      const session = await loginAsGuest(username, characterId);
      applySession(session);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'تعذر الدخول كضيف، يرجى المحاولة مرة أخرى'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  // Trigger immediate save
  const commitSaveNow = useCallback(
    async (nextProfile: PlayerProfile, nextSave: PlayerSave) => {
      dirtyRef.current = false;
      try { localStorage.setItem('bak-session-v1', JSON.stringify({ mode: modeRef.current, profile: nextProfile, save: nextSave })); } catch { /* storage unavailable */ }
      await autoSaveProgress(modeRef.current, nextProfile, nextSave);
      setLastSavedAt(
        new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
      );
    },
    []
  );

  const handleRename = async () => {
    const current = profileRef.current;
    const name = usernameDraft.trim();
    if (!current || renameBusy) return;
    if (current.usernameChangeUsed) { showToast('استخدمت فرصة تغيير الاسم مسبقاً'); return; }
    setRenameBusy(true);
    try {
      const updated = await changeUsernameOnce(modeRef.current, current, name);
      profileRef.current = updated;
      setProfile(updated);
      const currentSave = saveRef.current;
      if (currentSave) await commitSaveNow(updated, currentSave);
      setUsernameDraft('');
      showToast('تم تغيير الاسم بنجاح');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'تعذر تغيير الاسم');
    } finally {
      setRenameBusy(false);
    }
  };

  const handlePurchaseBakugan = async (itemId: string) => {
    const current = profileRef.current;
    if (!current || purchaseBusyId) return;
    setPurchaseBusyId(itemId);
    try {
      const updated = await purchaseBakuganOnce(modeRef.current, current, itemId);
      profileRef.current = updated;
      setProfile(updated);
      const currentSave = saveRef.current;
      if (currentSave) await commitSaveNow(updated, currentSave);
      const item = BAKUGAN_SHOP_ITEMS.find((entry) => entry.id === itemId);
      showToast(`تم اقتناء ${item?.nameAr || 'الباكوغان'} وإضافته إلى الخزانة`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'تعذر إتمام الشراء');
    } finally {
      setPurchaseBusyId(null);
    }
  };

  const handleSelectBakugan = async (itemId: string) => {
    const current = profileRef.current;
    if (!current || !(current.ownedBakuganIds || ['drago-ignis']).includes(itemId)) {
      showToast('هذا الباكوغان غير موجود في خزانَتك');
      return;
    }
    const updated = { ...current, activeBakuganId: itemId };
    profileRef.current = updated;
    setProfile(updated);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'player:move', selectedBakuganId: itemId }));
    }
    const currentSave = saveRef.current;
    if (currentSave) await commitSaveNow(updated, currentSave);
    const item = BAKUGAN_SHOP_ITEMS.find((entry) => entry.id === itemId);
    showToast(`تم تفعيل ${item?.nameAr || 'الباكوغان'} للمواجهة`);
  };

  // Periodic Auto-Save every 4 seconds if dirty
  useEffect(() => {
    if (!profile || !save) return;
    const interval = setInterval(() => {
      if (dirtyRef.current && profileRef.current && saveRef.current) {
        void commitSaveNow(profileRef.current, saveRef.current);
      }
    }, 4000);
    return () => clearInterval(interval);
  }, [profile?.uid, commitSaveNow]);

  // Refresh social state from Express API
  const refreshServerSocial = useCallback(async (uid: string) => {
    try {
      const data = await fetchServerFriendsState(uid);
      setFriends((prev) => {
        const byUid = new Map(prev.map((f) => [f.uid, f]));
        data.friends.forEach((f) => byUid.set(f.uid, f));
        return Array.from(byUid.values());
      });
      setIncomingRequests(data.incomingRequests);
      setMessages((prev) => {
        const byId = new Map(prev.map((m) => [m.id, m]));
        data.messages.forEach((m) => byId.set(m.id, m));
        return Array.from(byId.values()).sort((a, b) => a.createdAtMs - b.createdAtMs);
      });
    } catch {
      // ignore
    }
  }, []);

  // Refresh giant battle screens broadcast state from server REST endpoint
  const refreshArenaScreens = useCallback(async () => {
    try {
      const res = await fetch(serverApiUrl('/api/arena/screens'));
      if (!res.ok) return;
      const data = (await res.json()) as Partial<ArenaScreensStatePayload>;
      setArenaScreensState({
        activeMatches: Array.isArray(data.activeMatches) ? data.activeMatches : [],
        recentMatches: Array.isArray(data.recentMatches) ? data.recentMatches : [],
        onlineCount: typeof data.onlineCount === 'number' ? data.onlineCount : 1,
      });
    } catch {
      // ignore transient network errors
    }
  }, []);

  // Connect WebSocket for live 3D multiplayer + friend notifications (with auto-reconnect & keepalive)
  useEffect(() => {
    if (!profile) return;

    let disposed = false;
    let replacedByOtherDevice = false;
    let reconnectAttempt = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let joinRetryTimer: ReturnType<typeof setInterval> | null = null;
    let stableConnectionTimer: ReturnType<typeof setTimeout> | null = null;
    let activeWs: WebSocket | null = null;
    // Never trap the player on the connection screen: open the world after a short
    // grace period while the socket keeps retrying in the background.
    let firstWorldStateTimer: ReturnType<typeof setTimeout> | null = null;

    const connectWs = () => {
      if (disposed || replacedByOtherDevice) return;
      const currentProfile = profileRef.current;
      if (!currentProfile) return;
      const joinUrl = new URL(GAME_SERVER_WS_URL);
      joinUrl.searchParams.set('uid', currentProfile.uid);
      joinUrl.searchParams.set('username', currentProfile.username || 'مغامر');
      joinUrl.searchParams.set('characterId', currentProfile.characterId || 'dan_kuso');
      joinUrl.searchParams.set('selectedBakuganId', currentProfile.activeBakuganId || getBakuganForCharacter(currentProfile.characterId).bakuganId);
      joinUrl.searchParams.set('isGuest', String(Boolean(currentProfile.isGuest)));
      joinUrl.searchParams.set('worldId', currentProfile.worldId || 'lobby');
      joinUrl.searchParams.set('x', String(currentProfile.posX ?? 1.5));
      joinUrl.searchParams.set('z', String(currentProfile.posZ ?? 10.6));
      joinUrl.searchParams.set('facing', String(Math.PI));
      joinUrl.searchParams.set('level', String(currentProfile.level || 1));
      const ws = new WebSocket(joinUrl.toString());
      activeWs = ws;
      wsRef.current = ws;

      ws.onopen = () => {
        setWorldServerReady(false);
        if (stableConnectionTimer) clearTimeout(stableConnectionTimer);
        stableConnectionTimer = setTimeout(() => { reconnectAttempt = 0; }, 30000);
        const current = profileRef.current;
        if (!current) return;
        const joinPacket = JSON.stringify({
          type: 'player:join',
          uid: current.uid,
          username: current.username,
          characterId: current.characterId,
          selectedBakuganId: current.activeBakuganId || getBakuganForCharacter(current.characterId).bakuganId,
          isGuest: current.isGuest,
          worldId: current.worldId,
          x: current.posX,
          z: current.posZ,
          facing: Math.PI,
          level: current.level,
        });
        const sendJoinPacket = () => {
          if (ws.readyState === WebSocket.OPEN) ws.send(joinPacket);
        };
        sendJoinPacket();
        // Send one join per socket; retrying join frames caused duplicate registration churn.

        if (pingTimer) clearInterval(pingTimer);
        pingTimer = setInterval(() => {
          if (ws.readyState !== WebSocket.OPEN) return;
          // Keep the application-level heartbeat comfortably inside mobile
          // proxy idle windows, without growing an unbounded send queue.
          if (ws.bufferedAmount > 64 * 1024) return;
          try {
            ws.send(JSON.stringify({ type: 'ping', sentAt: Date.now() }));
          } catch (error) {
            console.warn('[LOBBY_WS] heartbeat send failed', error);
          }
        }, 15000);
      };

      ws.onerror = () => {
        console.warn('[LOBBY_WS] client socket error', { readyState: ws.readyState });
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data as string) as {
            type: string;
            players?: RemotePlayer[] | BattleEncounterPlayer[];
            player?: RemotePlayer;
            uid?: string;
            x?: number;
            z?: number;
            worldId?: WorldId;
            facing?: number;
            moving?: boolean;
            level?: number;
            characterId?: CharacterId;
            emote?: string;
            fromUid?: string;
            fromUsername?: string;
            fromCharacterId?: CharacterId;
            event?: string;
            message?: FriendMessageRecord;
            inviteId?: string;
            accepted?: boolean;
            targetWorldId?: WorldId;
            itemId?: string;
            active?: boolean;
            pairKey?: string;
            opponent?: BattleEncounterPlayer;
            selfApproved?: boolean;
            opponentApproved?: boolean;
            status?: 'available' | 'waiting_opponent' | 'opponent_approved' | 'starting';
            errorAr?: string;
            messageAr?: string;
            session?: ArenaActiveSession;
            matchId?: string;
            battleRoomId?: string;
            result?: ArenaBattleResult;
            username?: string;
            activeMatches?: ArenaScreensStatePayload['activeMatches'];
            recentMatches?: ArenaScreensStatePayload['recentMatches'];
            onlineCount?: number;
          };

          if (msg.type === 'pong') {
            return;
          }
          if (msg.type === 'arena:screens_state') {
            setArenaScreensState({
              activeMatches: Array.isArray(msg.activeMatches) ? msg.activeMatches : [],
              recentMatches: Array.isArray(msg.recentMatches) ? msg.recentMatches : [],
              onlineCount: typeof msg.onlineCount === 'number' ? msg.onlineCount : 1,
            });
            return;
          }
          if (msg.type === 'session:duplicate_uid') {
            replacedByOtherDevice = true;
            if (msg.messageAr) {
              showToast(msg.messageAr);
            }
            return;
          }
          if (msg.type === 'session:replaced_previous') {
            if (msg.messageAr) {
              showToast(msg.messageAr);
            }
            return;
          }

        if (msg.type === 'world:state' && Array.isArray(msg.players)) {
          if (joinRetryTimer) {
            clearInterval(joinRetryTimer);
            joinRetryTimer = null;
          }
          setWorldServerReady(true);
          setHasOpenedWorld(true);
          if (firstWorldStateTimer) { clearTimeout(firstWorldStateTimer); firstWorldStateTimer = null; }
          setRemotePlayers(
            (msg.players as RemotePlayer[]).map((p) => ({
              ...p,
              targetX: p.x,
              targetZ: p.z,
            }))
          );
        } else if (msg.type === 'player:joined' && msg.player) {
          const joined = msg.player;
          setRemotePlayers((prev) => [
            ...prev.filter((p) => p.uid !== joined.uid),
            { ...joined, targetX: joined.x, targetZ: joined.z },
          ]);
        } else if (msg.type === 'player:moved' && msg.uid) {
          setRemotePlayers((prev) =>
            prev.map((p) =>
              p.uid === msg.uid
                ? {
                    ...p,
                    x: msg.x ?? p.x,
                    z: msg.z ?? p.z,
                    worldId: msg.worldId ?? p.worldId,
                    facing: msg.facing ?? p.facing,
                    moving: Boolean(msg.moving),
                    level: msg.level ?? p.level,
                    characterId: msg.characterId ?? p.characterId,
                  }
                : p
            )
          );
        } else if (msg.type === 'player:left' && msg.uid) {
          setRemotePlayers((prev) => prev.filter((p) => p.uid !== msg.uid));
        } else if (msg.type === 'player:emote' && msg.uid && msg.emote) {
          if (msg.uid === profile.uid) {
            setLocalEmote({ text: msg.emote, expiresAt: Date.now() + 3000 });
          } else {
            setRemotePlayers((prev) =>
              prev.map((p) =>
                p.uid === msg.uid ? { ...p, emote: msg.emote, emoteAt: Date.now() } : p
              )
            );
          }
        } else if (msg.type === 'friend:notify') {
          soundEngine.playNotify();
          showToast(
            msg.event === 'accepted'
              ? `قبل ${msg.fromUsername || 'لاعب'} طلب صداقتك!`
              : `لديك طلب صداقة جديد من ${msg.fromUsername || 'لاعب'}`
          );
          void refreshServerSocial(profile.uid);
        } else if (msg.type === 'friend:message' && msg.message) {
          soundEngine.playNotify();
          setMessages((prev) => [...prev, msg.message!]);
          if (msg.message.kind === 'gift') {
            setProfile((prev) => {
              if (!prev) return prev;
              const updated = { ...prev, coins: prev.coins + 20 };
              dirtyRef.current = true;
              return updated;
            });
            showToast(`استلمت 20 عملة هدية من ${msg.message.fromUsername}!`);
          } else {
            showToast(`رسالة من ${msg.message.fromUsername}: ${msg.message.text}`);
          }
        } else if (msg.type === 'game:invite' && msg.inviteId && msg.fromUid) {
          soundEngine.playNotify();
          setIncomingInvite({
            inviteId: msg.inviteId,
            fromUid: msg.fromUid,
            fromUsername: msg.fromUsername || 'صديق',
            fromCharacterId: 'dan_kuso',
            targetWorldId: 'lobby',
          });
        } else if (msg.type === 'game:invite:response' && msg.inviteId) {
          const pending = pendingInviteRef.current;
          if (pending && pending.inviteId === msg.inviteId) {
            setPendingInviteTo(null);
            if (msg.accepted && msg.fromUid) {
              setCenterDismissed(true);
              showToast(`قبل ${msg.fromUsername || pending.toUsername} اللعب الزوجي! جاري فتح الساحة...`);
            } else {
              showToast(`اعتذر ${msg.fromUsername || pending.toUsername} عن اللعب الزوجي حالياً`);
            }
          }
        } else if (msg.type === 'battle:encounter') {
          if (msg.active && msg.pairKey && msg.opponent) {
            const selfApp = Boolean(msg.selfApproved);
            const oppApp = Boolean(msg.opponentApproved);
            const derivedStatus = selfApp
              ? 'waiting_opponent'
              : oppApp
                ? 'opponent_approved'
                : 'available';
            setBattleEncounter({
              pairKey: msg.pairKey,
              opponent: msg.opponent,
              status: derivedStatus,
              selfApproved: selfApp,
              opponentApproved: oppApp,
            });
            setFightBusy(false);
          } else {
            if (fightTimeoutRef.current) {
              clearTimeout(fightTimeoutRef.current);
              fightTimeoutRef.current = null;
            }
            setBattleEncounter(null);
            setArenaError(null);
            setFightBusy(false);
          }
        } else if (msg.type === 'battle:fight_status' && msg.pairKey) {
          if (fightTimeoutRef.current) {
            clearTimeout(fightTimeoutRef.current);
            fightTimeoutRef.current = null;
          }
          const selfApp = Boolean(msg.selfApproved);
          const oppApp = Boolean(msg.opponentApproved);
          const nextStatus =
            msg.status ||
            (selfApp && oppApp
              ? 'starting'
              : selfApp
                ? 'waiting_opponent'
                : oppApp
                  ? 'opponent_approved'
                  : 'available');
          setFightBusy(nextStatus === 'starting');
          setArenaError(null);
          setBattleEncounter((prev) =>
            prev && prev.pairKey === msg.pairKey
              ? {
                  ...prev,
                  status: nextStatus,
                  selfApproved: selfApp,
                  opponentApproved: oppApp,
                }
              : prev
          );
        } else if (msg.type === 'battle:fight_error') {
          if (fightTimeoutRef.current) {
            clearTimeout(fightTimeoutRef.current);
            fightTimeoutRef.current = null;
          }
          setFightBusy(false);
          setBattleEncounter((prev) =>
            prev
              ? {
                  ...prev,
                  status: 'available',
                  selfApproved: false,
                  opponentApproved: false,
                }
              : prev
          );
          setArenaError(
            msg.errorAr || 'تعذر بدء جلسة ساحة القتال. بقي اللاعبان في اللوبي.'
          );
        } else if (msg.type === 'battle:arena_session_ready' && msg.session) {
          if (fightTimeoutRef.current) {
            clearTimeout(fightTimeoutRef.current);
            fightTimeoutRef.current = null;
          }
          setFightBusy(false);
          setCheckingArenaResult(false);
          setArenaError(null);
          setArenaOpponentNotice(null);
          setArenaResultModal(null);
          setBattleEncounter(null);
          setActiveArenaSession(msg.session);
        } else if (msg.type === 'battle:arena_result' && msg.result) {
          if (fightTimeoutRef.current) {
            clearTimeout(fightTimeoutRef.current);
            fightTimeoutRef.current = null;
          }
          setFightBusy(false);
          setCheckingArenaResult(false);
          setActiveArenaSession(null);
          setArenaOpponentNotice(null);
          setArenaError(null);
          soundEngine.playQuestComplete();
          setArenaResultModal({
            matchId: msg.matchId || msg.result.matchId,
            battleRoomId: msg.battleRoomId || msg.result.battleRoomId,
            result: msg.result,
            players: Array.isArray(msg.players)
              ? (msg.players as BattleEncounterPlayer[])
              : [],
          });
        } else if (msg.type === 'battle:arena_expired') {
          if (fightTimeoutRef.current) {
            clearTimeout(fightTimeoutRef.current);
            fightTimeoutRef.current = null;
          }
          setFightBusy(false);
          setCheckingArenaResult(false);
          setActiveArenaSession(null);
          setArenaOpponentNotice(null);
          const expiredMsg =
            msg.errorAr || 'انتهت مدة جلسة ساحة القتال. تمت إعادتكم إلى اللوبي.';
          setArenaError(expiredMsg);
          showToast(expiredMsg);
        } else if (msg.type === 'battle:opponent_disconnected') {
          const disconnectMsg = msg.username
            ? `غادر الخصم ${msg.username} جلسة ساحة القتال. يمكنك تحديث النتيجة أو العودة للوبي.`
            : 'غادر الخصم جلسة ساحة القتال. يمكنك تحديث النتيجة أو العودة للوبي.';
          setArenaOpponentNotice(disconnectMsg);
          showToast(disconnectMsg);
        }
      } catch {
        // ignore malformed WS frames
      }
    };

      ws.onclose = (ev) => {
        console.warn('[LOBBY_WS] client socket closed', { code: ev.code, reason: ev.reason, wasClean: ev.wasClean });
        setWorldServerReady(false);
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        if (joinRetryTimer) {
          clearInterval(joinRetryTimer);
          joinRetryTimer = null;
        }
        if (stableConnectionTimer) { clearTimeout(stableConnectionTimer); stableConnectionTimer = null; }
        if (fightTimeoutRef.current) {
          clearTimeout(fightTimeoutRef.current);
          fightTimeoutRef.current = null;
        }
        setBattleEncounter(null);
        setArenaError(null);
        setFightBusy(false);
        setCheckingArenaResult(false);

        if (ev.code === 4001) {
          replacedByOtherDevice = true;
        }
        if (!disposed && !replacedByOtherDevice && wsRef.current === ws) {
          const delay = Math.min(20000, Math.round(2000 * Math.pow(1.7, reconnectAttempt)));
          reconnectAttempt += 1;
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connectWs();
          }, delay);
        }
      };
    };

    connectWs();
    firstWorldStateTimer = setTimeout(() => {
      if (!disposed) setHasOpenedWorld(true);
    }, 8000);

    return () => {
      disposed = true;
      if (firstWorldStateTimer) { clearTimeout(firstWorldStateTimer); firstWorldStateTimer = null; }
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      if (joinRetryTimer) {
        clearInterval(joinRetryTimer);
        joinRetryTimer = null;
      }
      if (stableConnectionTimer) { clearTimeout(stableConnectionTimer); stableConnectionTimer = null; }
      if (fightTimeoutRef.current) {
        clearTimeout(fightTimeoutRef.current);
        fightTimeoutRef.current = null;
      }
      if (activeWs) {
        activeWs.close();
      }
      wsRef.current = null;
      setBattleEncounter(null);
      setArenaError(null);
      setFightBusy(false);
      setCheckingArenaResult(false);
      setActiveArenaSession(null);
    };
  }, [profile?.uid, refreshServerSocial, showToast]);

  // Listen for Arena iframe completion postMessage and verify via server
  useEffect(() => {
    if (!activeArenaSession) return;
    const expectedOrigin = getArenaOrigin(activeArenaSession.joinUrl);

    const onWindowMessage = (event: MessageEvent) => {
      if (expectedOrigin && event.origin !== expectedOrigin) return;
      const payload = event.data as { type?: string } | null;
      if (!payload || typeof payload !== 'object') return;
      if (payload.type === 'BAKUGAN_BATTLE_RESULT') {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          setCheckingArenaResult(true);
          wsRef.current.send(
            JSON.stringify({
              type: 'battle:check_result',
              battleRoomId: activeArenaSession.battleRoomId,
            })
          );
        }
      }
    };

    window.addEventListener('message', onWindowMessage);
    return () => window.removeEventListener('message', onWindowMessage);
  }, [activeArenaSession]);

  // Subscribe to social state (Firestore + periodic server poll)
  useEffect(() => {
    if (!profile) return;
    void refreshServerSocial(profile.uid);
    const poll = setInterval(() => void refreshServerSocial(profile.uid), 12000);

    let unsubFirestore = () => {};
    if (mode === 'firebase') {
      unsubFirestore = subscribeFirestoreSocial(profile.uid, (update) => {
        if (update.incomingRequests) setIncomingRequests(update.incomingRequests);
        if (update.friends) setFriends(update.friends);
        if (update.messages) {
          setMessages((prev) => {
            const byId = new Map(prev.map((m) => [m.id, m]));
            update.messages!.forEach((m) => byId.set(m.id, m));
            return Array.from(byId.values()).sort((a, b) => a.createdAtMs - b.createdAtMs);
          });
        }
      });
    }

    return () => {
      clearInterval(poll);
      unsubFirestore();
    };
  }, [profile?.uid, mode, refreshServerSocial]);

  const travelToWorld = useCallback(
    (
      targetWorldId: WorldId,
      targetX?: number,
      targetZ?: number
    ) => {
      const p = profileRef.current;
      const s = saveRef.current;
      if (!p || !s) return;

      if (targetWorldId !== 'lobby') return;
      const realm = REALMS.lobby;

      const nextX = typeof targetX === 'number' ? targetX : realm.spawnX;
      const nextZ = typeof targetZ === 'number' ? targetZ : realm.spawnZ;

      soundEngine.playPortal();
      setNearNpc(null);
      setNearCenter(false);
      setCenterDismissed(false);
      setNearBattleScreen(null);

      const discovered = s.discoveredWorlds.includes(targetWorldId)
        ? s.discoveredWorlds
        : [...s.discoveredWorlds, targetWorldId];
      let nextProfile: PlayerProfile = {
        ...p,
        worldId: targetWorldId,
        posX: nextX,
        posZ: nextZ,
      };
      let nextSave: PlayerSave = {
        ...s,
        discoveredWorlds: discovered,
      };

      const lobbyMasterQuest = QUEST_MAP['q_lobby_master'];
      if (
        lobbyMasterQuest &&
        !s.completedQuests.includes('q_lobby_master') &&
        discovered.length >= lobbyMasterQuest.targetCount
      ) {
        const charDef = CHARACTER_MAP.dan_kuso;
        const qXp = Math.round(lobbyMasterQuest.rewardXp * charDef.xpMultiplier);
        const qCoins = Math.round(lobbyMasterQuest.rewardCoins * charDef.coinMultiplier);
        const totalXp = nextProfile.xp + qXp;
        nextProfile = {
          ...nextProfile,
          xp: totalXp,
          level: computeLevelFromXp(totalXp),
          coins: nextProfile.coins + qCoins,
        };
        nextSave = {
          ...nextSave,
          completedQuests: [...nextSave.completedQuests, 'q_lobby_master'],
          activeQuests: nextSave.activeQuests.filter((id) => id !== 'q_lobby_master'),
        };
        soundEngine.playQuestComplete();
        showToast(`أتممت "${lobbyMasterQuest.titleAr}"! +${qXp} خبرة · +${qCoins} عملة`);
      }

      setProfile(nextProfile);
      setSave(nextSave);
      setSpawnPos((prev) => ({ x: nextX, z: nextZ, seq: prev.seq + 1 }));
      setPortalBanner({ title: realm.nameAr, subtitle: realm.subtitleAr });

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'player:move',
            worldId: targetWorldId,
            x: nextX,
            z: nextZ,
            facing: Math.PI,
            moving: false,
          })
        );
      }

      void commitSaveNow(nextProfile, nextSave);
    },
    [commitSaveNow, showToast]
  );

  const handleStartSoloLinkedGame = useCallback(async () => {
    const p = profileRef.current;
    if (!p) return;
    setCenterDismissed(true);
    setPendingInviteTo(null);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'center:solo_request' }));
      return;
    }
    try {
      const resp = await fetch(
        serverApiUrl(`/api/arena/solo-url?uid=${encodeURIComponent(p.uid)}&username=${encodeURIComponent(p.username)}`)
      );
      if (resp.ok) {
        const data = (await resp.json()) as { battleRoomId: string; joinUrl: string };
        const pMeta: BattleEncounterPlayer = {
          uid: p.uid,
          username: p.username,
          characterId: 'dan_kuso',
          selectedBakuganId: getBakuganForCharacter(p.characterId, p.activeBakuganId).bakuganId,
          arenaBakuganId: getBakuganForCharacter(p.characterId, p.activeBakuganId).arenaBakuganId,
          bakuganName: getBakuganForCharacter(p.characterId, p.activeBakuganId).bakuganName,
          bakuganAttribute: getBakuganForCharacter(p.characterId, p.activeBakuganId).bakuganAttribute,
          level: p.level,
        };
        const botMeta: BattleEncounterPlayer = {
          uid: 'arena_ai_bot',
          username: 'منافس الساحة (AI)',
          characterId: 'dan_kuso',
          selectedBakuganId: 'shadow-reaper',
          arenaBakuganId: 'shadow-reaper',
          bakuganName: 'هايدرانويد',
          bakuganAttribute: 'Darkus',
          level: p.level,
        };
        setActiveArenaSession({
          matchId: `solo_${Date.now()}`,
          battleRoomId: data.battleRoomId,
          pairKey: `solo__${p.uid}`,
          joinUrl: data.joinUrl,
          selfSeat: 'player1',
          players: [pMeta, botMeta],
        });
      }
    } catch {
      showToast('تعذر الاتصال بساحة القتال حالياً');
    }
  }, [showToast]);

  const handleInviteFriendToLinkedGame = useCallback(
    (candidate: { uid: string; username: string }) => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        showToast('الاتصال بالخادم غير جاهز حالياً');
        return;
      }
      const inviteId = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setPendingInviteTo({
        inviteId,
        toUid: candidate.uid,
        toUsername: candidate.username,
      });
      wsRef.current.send(
        JSON.stringify({
          type: 'game:invite',
          inviteId,
          toUid: candidate.uid,
          targetWorldId: 'lobby',
        })
      );
      showToast(`تم إرسال دعوة اللعب الزوجي إلى ${candidate.username}`);
    },
    [showToast]
  );

  const handleRespondIncomingInvite = useCallback(
    (accepted: boolean) => {
      const inv = incomingInvite;
      if (!inv) return;
      setIncomingInvite(null);
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'game:invite:response',
            inviteId: inv.inviteId,
            toUid: inv.fromUid,
            accepted,
            targetWorldId: 'lobby',
          })
        );
      }
      if (accepted) {
        showToast(`جاري فتح ساحة القتال للعب الزوجي مع ${inv.fromUsername}...`);
      }
    },
    [incomingInvite, showToast]
  );

  const handleEnterPortal = useCallback(
    (portal: PortalDef) => {
      travelToWorld(portal.targetWorldId, portal.spawnX, portal.spawnZ);
    },
    [travelToWorld]
  );

  const handleCollectItem = useCallback(
    (item: WorldCollectibleDef) => {
      const p = profileRef.current;
      const s = saveRef.current;
      if (!p || !s) return;
      if (s.collectedItems.includes(item.id)) return;

      soundEngine.playCollect();
      const charDef = CHARACTER_MAP.dan_kuso;
      const gainXp = Math.round(25 * charDef.xpMultiplier);
      const gainCoins = Math.round(18 * charDef.coinMultiplier);
      showToast(`التقطت ${item.labelAr} (+${gainXp} XP · +${gainCoins} عملة)`);

      const nextXp = p.xp + gainXp;
      let nextProfile: PlayerProfile = {
        ...p,
        xp: nextXp,
        level: computeLevelFromXp(nextXp),
        coins: p.coins + gainCoins,
      };

      const alreadySavedItem = s.collectedItems.includes(item.id);
      const nextProgress = { ...s.questProgress };
      if (!alreadySavedItem) {
        nextProgress[item.questId] = (nextProgress[item.questId] || 0) + 1;
      }
      const nextActive = s.activeQuests.includes(item.questId)
        ? s.activeQuests
        : [...s.activeQuests, item.questId];

      let nextSave: PlayerSave = {
        ...s,
        collectedItems: alreadySavedItem ? s.collectedItems : [...s.collectedItems, item.id],
        questProgress: nextProgress,
        activeQuests: nextActive,
      };

      const quest = QUEST_MAP[item.questId];
      const questJustCompleted =
        Boolean(quest) &&
        !nextSave.completedQuests.includes(item.questId) &&
        (nextProgress[item.questId] || 0) >= (quest?.targetCount || 999);

      if (questJustCompleted && quest) {
        soundEngine.playQuestComplete();
        const qXp = Math.round(quest.rewardXp * charDef.xpMultiplier);
        const qCoins = Math.round(quest.rewardCoins * charDef.coinMultiplier);
        const totalXp = nextProfile.xp + qXp;
        nextProfile = {
          ...nextProfile,
          xp: totalXp,
          level: computeLevelFromXp(totalXp),
          coins: nextProfile.coins + qCoins,
        };
        nextSave = {
          ...nextSave,
          completedQuests: [...nextSave.completedQuests, item.questId],
          activeQuests: nextSave.activeQuests.filter((id) => id !== item.questId),
        };
        setTrackedQuestId((prev) => (prev === item.questId ? null : prev));
        showToast(`أتممت "${quest.titleAr}"! +${qXp} خبرة · +${qCoins} عملة`);
        void commitSaveNow(nextProfile, nextSave);
      } else {
        dirtyRef.current = true;
      }

      setProfile(nextProfile);
      setSave(nextSave);
    },
    [commitSaveNow, showToast]
  );

  const handleAcceptQuest = useCallback(
    (questId: string) => {
      const s = saveRef.current;
      if (!s || s.activeQuests.includes(questId) || s.completedQuests.includes(questId)) return;
      const nextSave: PlayerSave = {
        ...s,
        activeQuests: [...s.activeQuests, questId],
      };
      setSave(nextSave);
      setTrackedQuestId(questId);
      dirtyRef.current = true;
      showToast(`تم تفعيل مهمة: ${QUEST_MAP[questId]?.titleAr || ''}`);
    },
    [showToast]
  );

  const handleCompleteQuest = useCallback(
    (questId: string) => {
      const p = profileRef.current;
      const s = saveRef.current;
      const q = QUEST_MAP[questId];
      if (!p || !s || !q || s.completedQuests.includes(questId)) return;

      soundEngine.playQuestComplete();
      const charDef = CHARACTER_MAP[normalizeCharacterId(p.characterId)];
      const gainXp = Math.round(q.rewardXp * charDef.xpMultiplier);
      const gainCoins = Math.round(q.rewardCoins * charDef.coinMultiplier);
      const nextXp = p.xp + gainXp;

      const nextProfile: PlayerProfile = {
        ...p,
        xp: nextXp,
        level: computeLevelFromXp(nextXp),
        coins: p.coins + gainCoins,
      };
      const nextSave: PlayerSave = {
        ...s,
        completedQuests: [...s.completedQuests, questId],
        activeQuests: s.activeQuests.filter((id) => id !== questId),
      };

      setProfile(nextProfile);
      setSave(nextSave);
      if (trackedQuestId === questId) setTrackedQuestId(null);
      showToast(`أتممت "${q.titleAr}"! +${gainXp} خبرة · +${gainCoins} عملة`);
      void commitSaveNow(nextProfile, nextSave);
    },
    [commitSaveNow, showToast, trackedQuestId]
  );

  const handleMoveBroadcast = useCallback(
    (x: number, z: number, facing: number, moving: boolean) => {
      const p = profileRef.current;
      if (!p || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
      wsRef.current.send(
        JSON.stringify({
          type: 'player:move',
          worldId: p.worldId,
          x,
          z,
          facing,
          moving,
          level: p.level,
          characterId: p.characterId,
          selectedBakuganId: getBakuganForCharacter(p.characterId, p.activeBakuganId).bakuganId,
        })
      );
    },
    []
  );

  const handleTriggerFight = useCallback(() => {
    if (
      !battleEncounter ||
      fightBusy ||
      battleEncounter.selfApproved ||
      activeArenaSession
    ) {
      return;
    }
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setArenaError('الاتصال بالخادم غير متاح حالياً. بقي اللاعبان في اللوبي.');
      return;
    }
    setArenaError(null);
    setFightBusy(true);
    wsRef.current.send(
      JSON.stringify({
        type: 'battle:fight_request',
        pairKey: battleEncounter.pairKey,
      })
    );
    if (fightTimeoutRef.current) {
      clearTimeout(fightTimeoutRef.current);
    }
    fightTimeoutRef.current = setTimeout(() => {
      fightTimeoutRef.current = null;
      setFightBusy(false);
    }, 12000);
  }, [battleEncounter, fightBusy, activeArenaSession]);

  const handleCheckArenaResult = useCallback(() => {
    if (!activeArenaSession) return;
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      showToast('الاتصال بخادم اللوبي غير متاح حالياً.');
      return;
    }
    setCheckingArenaResult(true);
    wsRef.current.send(
      JSON.stringify({
        type: 'battle:check_result',
        battleRoomId: activeArenaSession.battleRoomId,
      })
    );
    setTimeout(() => {
      setCheckingArenaResult(false);
    }, 3000);
  }, [activeArenaSession, showToast]);

  const handleLeaveArena = useCallback(() => {
    if (!activeArenaSession) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'battle:leave_arena',
          battleRoomId: activeArenaSession.battleRoomId,
        })
      );
    }
    setCheckingArenaResult(false);
    setArenaOpponentNotice(null);
    setActiveArenaSession(null);
  }, [activeArenaSession]);

  const handlePositionCommit = useCallback((x: number, z: number) => {
    setProfile((prev) => {
      if (!prev) return prev;
      dirtyRef.current = true;
      return { ...prev, posX: x, posZ: z };
    });
  }, []);

  const handleLinkGoogle = async () => {
    if (!profile || !save) return;
    setLinkingGoogle(true);
    try {
      const linked = await linkGuestToGoogle(mode, profile, save);
      setMode(linked.mode);
      setProfile(linked.profile);
      setSave(linked.save);
      setAnonymousHint(false);
      showToast('تم ربط حسابك بحساب كوكل وحفظ تقدمك سحابياً!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر ربط الحساب بكوكل');
    } finally {
      setLinkingGoogle(false);
    }
  };

  const handleLogout = async () => {
    if (!profile || !save) return;
    await commitSaveNow(profile, save);
    try { localStorage.removeItem('bak-session-v1'); } catch { /* storage unavailable */ }
    await logoutSession(mode, profile.uid);
    setSettingsOpen(false);
    wsRef.current?.close();
    setActiveArenaSession(null);
    setArenaResultModal(null);
    setBattleEncounter(null);
    setArenaError(null);
    setNearBattleScreen(null);
    setBroadcastModalOpen(false);
    setBroadcastModalScreen(null);
    setProfile(null);
    setSave(null);
    setProfileOpen(false);
    setFriendsOpen(false);
    setQuestsOpen(false);
  };

  if (!networkOnline) {
    return (
      <main dir="rtl" className="fixed inset-0 flex flex-col items-center justify-center gap-4 bg-slate-950 px-6 text-center text-white">
        <div className="text-3xl font-black tracking-widest">BAKUGAN</div>
        <div className="text-lg font-bold">الاتصال بالإنترنت مطلوب</div>
        <p className="max-w-sm text-sm leading-7 text-slate-300">لا يمكن فتح اللعبة أو العالم دون اتصال. اتصل بالإنترنت ثم أعد المحاولة.</p>
        <button type="button" onClick={() => window.location.reload()} className="rounded-xl bg-white px-6 py-3 font-bold text-slate-950">إعادة المحاولة</button>
      </main>
    );
  }

  if (openingVisible) {
    return <OpeningScreen onComplete={finishOpening} />;
  }

  if (profile && !worldServerReady && !hasOpenedWorld) {
    return (
      <main dir="rtl" className="fixed inset-0 flex flex-col items-center justify-center gap-4 bg-slate-950 px-6 text-center text-white">
        <div className="text-3xl font-black tracking-widest">BAKUGAN</div>
        <div className="text-lg font-bold">جارٍ الاتصال بخادم اللعبة...</div>
        <p className="max-w-sm text-sm leading-7 text-slate-300">لن يفتح العالم حتى ينجح الاتصال ومزامنة بيانات اللاعبين.</p>
        <div className="h-1.5 w-48 overflow-hidden rounded-full bg-white/20"><div className="h-full w-1/2 animate-pulse rounded-full bg-white" /></div>
      </main>
    );
  }

  if (!profile || !save) {
    return (
      <ErrorBoundary>
        <LoginScreen
          loading={authLoading}
          errorMsg={authError}
          onGoogleLogin={handleGoogleLogin}
          onGuestLogin={handleGuestLogin}
        />
      </ErrorBoundary>
    );
  }

  const hero = CHARACTER_MAP.dan_kuso;
  const currentRealm = REALMS[profile.worldId];

  return (
    <ErrorBoundary>
      <div dir="rtl" className="relative h-screen w-screen overflow-hidden bg-slate-950">
        {profile && hasOpenedWorld && !worldServerReady && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/35 backdrop-blur-[1px] text-white pointer-events-auto">
            <div className="flex flex-col items-center gap-1.5 rounded-xl bg-slate-950/20 px-4 py-3">
              <RefreshCw size={15} strokeWidth={1.5} className="animate-spin opacity-60" />
              <span className="text-xs font-light tracking-wide text-white/65">إعادة الاتصال</span>
            </div>
          </div>
        )}
        {/* Full-screen 3D World Viewport — Zero movement buttons */}
        <div className="fixed top-3 left-3 z-40 flex items-center gap-3 rounded-full border border-white/10 bg-slate-950/35 px-3 py-2 text-white/90 backdrop-blur-md" dir="rtl">
          <button aria-label="المتجر" title="المتجر" className="flex items-center gap-1.5 text-xs font-medium text-white/90" onClick={() => setShopOpen(true)}><Store size={15} strokeWidth={1.7}/><span>المتجر</span></button>
          <span className="h-4 w-px bg-white/20"/>
          <button aria-label="الخزانة" title="الخزانة" className="flex items-center gap-1.5 text-xs font-medium text-white/90" onClick={() => setVaultOpen(true)}><Backpack size={15} strokeWidth={1.7}/><span>الخزانة</span></button>
          <span className="h-4 w-px bg-white/20"/>
          <button aria-label="الإعدادات" title="الإعدادات" className="flex items-center gap-1.5 text-xs font-medium text-white/90" onClick={() => { setUsernameDraft(profile.username); setSettingsOpen(true); }}><Settings size={15} strokeWidth={1.7}/><span>الإعدادات</span></button>
        </div>
        {settingsOpen && <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-slate-900 p-5 text-white space-y-4 shadow-2xl">
            <div className="flex items-center justify-between"><h2 className="text-lg font-bold">الإعدادات</h2><button aria-label="إغلاق" onClick={() => setSettingsOpen(false)}><X size={18}/></button></div>
            <div><p className="mb-2 text-sm text-white/70">جودة الرسومات</p>
            {(['low','high'] as const).map(q => <button key={q} className="rounded-lg bg-slate-700 px-3 py-2 ml-2 text-sm" onClick={() => { setQuality(q); try { localStorage.setItem('bak-quality', q); } catch {} }}>{q === 'low' ? 'أداء' : 'عالية'} {quality === q ? '✓' : ''}</button>)}</div>
            <div className="space-y-2 border-t border-white/10 pt-3">
              <p className="text-sm font-semibold">تغيير اسم اللاعب</p>
              {profile.usernameChangeUsed ? <p className="text-xs text-amber-200/80">تم استخدام فرصة تغيير الاسم. لا يمكن تغييره مرة أخرى.</p> : <>
                <input value={usernameDraft} onChange={(e) => setUsernameDraft(e.target.value)} maxLength={20} minLength={3} placeholder="اسم جديد (3 إلى 20 حرفاً)" className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-white/40"/>
                <button disabled={renameBusy || usernameDraft.trim().length < 3 || usernameDraft.trim() === profile.username} onClick={() => void handleRename()} className="w-full rounded-lg bg-white/15 px-3 py-2 text-sm font-semibold disabled:opacity-40">{renameBusy ? 'جارٍ الحفظ...' : 'تأكيد تغيير الاسم (مرة واحدة)'}</button>
                <p className="text-[11px] text-white/45">يُرفض الاسم إذا كان مستخدماً من لاعب آخر.</p>
              </>}
            </div>
            <button className="w-full rounded-lg bg-red-700/90 px-3 py-2 text-sm" onClick={() => void handleLogout()}>تسجيل الخروج</button>
            <button className="w-full text-sm text-white/60" onClick={() => setSettingsOpen(false)}>إغلاق</button>
          </div>
        </div>}
        {shopOpen && <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-5 text-white shadow-2xl">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">المتجر</h2><button onClick={() => setShopOpen(false)}><X size={18}/></button></div>
            <p className="mb-4 text-xs text-white/60">رصيد العملات: {profile.coins} 🪙</p>
            <section className="mb-4 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <h3 className="mb-1 text-sm font-bold">الشخصيات</h3>
              <p className="text-xs leading-6 text-white/55">دان كوسو متاح افتراضياً. لا توجد حالياً نماذج بشرية أخرى مكتملة بالعظام والحركات حتى نعرضها للبيع.</p>
            </section>
            <section className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <h3 className="mb-3 text-sm font-bold">اقتناء باكوغان</h3>
              <div className="space-y-2">
                {BAKUGAN_SHOP_ITEMS.filter((item) => item.id !== 'drago-ignis').map((item) => {
                  const owned = (profile.ownedBakuganIds || ['drago-ignis']).includes(item.id);
                  return <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/20 p-3">
                    <div className="min-w-0"><p className="text-sm font-semibold">{item.nameAr}</p><p className="text-[11px] text-white/50">{item.nameEn} · {item.attribute}</p></div>
                    {owned ? <span className="shrink-0 text-xs text-emerald-300">مملوك</span> : <button disabled={purchaseBusyId !== null || profile.coins < item.price} onClick={() => void handlePurchaseBakugan(item.id)} className="shrink-0 rounded-lg bg-white/15 px-3 py-2 text-xs font-semibold disabled:opacity-40">{purchaseBusyId === item.id ? 'جارٍ الشراء...' : `اقتناء · ${item.price} 🪙`}</button>}
                  </div>;
                })}
              </div>
            </section>
            <button className="mt-4 w-full rounded-lg bg-white/10 px-3 py-2 text-sm" onClick={() => setShopOpen(false)}>إغلاق</button>
          </div>
        </div>}
        {vaultOpen && <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-5 text-white shadow-2xl">
            <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">الخزانة</h2><button onClick={() => setVaultOpen(false)}><X size={18}/></button></div>
            <section className="mb-4">
              <h3 className="mb-2 text-sm font-bold text-white/75">الشخصيات المملوكة</h3>
              {(profile.ownedCharacterIds || ['dan_kuso']).includes('dan_kuso') ? <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] p-3"><div className="flex items-center gap-3"><img src="/assets/bakugan/brawler_0.jpg" alt="دان كوسو" className="h-12 w-12 rounded-lg object-cover"/><div><p className="text-sm font-semibold">دان كوسو</p><p className="text-[11px] text-emerald-300">مملوك · الشخصية الحالية</p></div></div><span className="text-xs text-white/50">مفعّل</span></div> : <p className="text-xs text-white/45">لا توجد شخصيات بعد.</p>}
            </section>
            <section>
              <h3 className="mb-2 text-sm font-bold text-white/75">الباكوغان المملوكة</h3>
              <div className="space-y-2">
                {BAKUGAN_SHOP_ITEMS.filter((item) => (profile.ownedBakuganIds || ['drago-ignis']).includes(item.id)).map((item) => {
                  const active = (profile.activeBakuganId || 'drago-ignis') === item.id;
                  return <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3">
                    <div className="min-w-0"><p className="text-sm font-semibold">{item.nameAr}</p><p className="text-[11px] text-white/50">{item.nameEn} · {item.attribute}</p></div>
                    {active ? <span className="shrink-0 text-xs text-emerald-300">مفعّل</span> : <button onClick={() => void handleSelectBakugan(item.id)} className="shrink-0 rounded-lg bg-white/15 px-3 py-2 text-xs">تفعيل</button>}
                  </div>;
                })}
              </div>
            </section>
            <p className="mt-4 text-[11px] leading-5 text-white/40">اختيار الباكوغان هنا يحدّث شريكك في المواجهة القادمة.</p>
            <button className="mt-4 w-full rounded-lg bg-white/10 px-3 py-2 text-sm" onClick={() => setVaultOpen(false)}>إغلاق</button>
          </div>
        </div>}
        <World3DViewport
          graphicsQuality={quality}
          worldId={profile.worldId}
          characterId={profile.characterId}
          username={profile.username}
          spawnPos={spawnPos}
          collectedItems={save.collectedItems}
          remotePlayers={remotePlayers}
          localEmote={localEmote}
          trackedQuestId={trackedQuestId}
          soloMode={false}
          arenaScreensState={arenaScreensState}
          onEnterPortal={handleEnterPortal}
          onCollectItem={handleCollectItem}
          onNearNpcChange={setNearNpc}
          onNearCenterChange={(near) => {
            setNearCenter(near);
            if (!near) setCenterDismissed(false);
          }}
          onNearBattleScreenChange={setNearBattleScreen}
          onSelectBattleScreen={(screen) => {
            setBroadcastModalScreen(screen);
            setBroadcastModalOpen(true);
            void refreshArenaScreens();
          }}
          onMoveBroadcast={handleMoveBroadcast}
          onPositionCommit={handlePositionCommit}
        />

        {/* Incoming Duo Arena Invite Banner */}
        {incomingInvite && (
          <div className="pointer-events-auto fixed top-20 left-1/2 z-40 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-2xl border border-sky-400/50 bg-slate-950/95 p-3.5 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-sky-400" />
                <div>
                  <div className="text-xs font-extrabold text-white">
                    دعوة لعب زوجي من {incomingInvite.fromUsername}
                  </div>
                  <div className="text-[11px] text-slate-300">
                    يدعوك لمواجهة ثنائية في ساحة القتال
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleRespondIncomingInvite(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="رفض"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-2.5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handleRespondIncomingInvite(false)}
                className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700"
              >
                رفض
              </button>
              <button
                type="button"
                onClick={() => handleRespondIncomingInvite(true)}
                className="flex items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
              >
                <Check className="h-3.5 w-3.5" />
                قبول والانضمام
              </button>
            </div>
          </div>
        )}

        {/* Transient Realm Entry Banner */}
        {portalBanner && (
          <div className="pointer-events-none fixed top-20 left-1/2 z-20 -translate-x-1/2 rounded-2xl border border-amber-400/40 bg-slate-950/90 px-5 py-2.5 text-center shadow-2xl">
            <div className="font-display text-base font-extrabold text-amber-300 sm:text-lg">
              {portalBanner.title}
            </div>
            <div className="text-xs text-slate-300">{portalBanner.subtitle}</div>
          </div>
        )}

        {/* Toast Notification */}
        {toast && (
          <div className="pointer-events-none fixed top-20 right-4 z-30 max-w-xs rounded-xl border border-emerald-400/40 bg-slate-950/90 px-3.5 py-2 text-xs font-semibold text-emerald-200 shadow-xl">
            {toast}
          </div>
        )}

        {/* Center-of-World Game Mode Launcher (Solo vs Play with Friend) */}
        <CenterGameModal
          open={profile.worldId === 'lobby' && nearCenter && !centerDismissed && !nearNpc}
          friends={friends}
          remotePlayers={remotePlayers}
          pendingInviteTo={pendingInviteTo}
          onStartSolo={handleStartSoloLinkedGame}
          onInvitePlayer={handleInviteFriendToLinkedGame}
          onCancelInvite={() => setPendingInviteTo(null)}
          onClose={() => setCenterDismissed(true)}
        />

        {/* Giant Battle Screen Proximity Action */}
        {profile.worldId === 'lobby' &&
          nearBattleScreen &&
          !activeArenaSession &&
          !battleEncounter &&
          !nearNpc &&
          !(nearCenter && !centerDismissed) &&
          !broadcastModalOpen && (
            <div className="pointer-events-auto fixed bottom-6 left-1/2 z-30 -translate-x-1/2">
              <button
                type="button"
                onClick={() => {
                  setBroadcastModalScreen(nearBattleScreen);
                  setBroadcastModalOpen(true);
                  void refreshArenaScreens();
                }}
                className="flex items-center gap-2.5 rounded-2xl border border-amber-400/50 bg-slate-950/95 px-4 py-2.5 text-xs font-bold whitespace-nowrap text-amber-200 shadow-2xl transition hover:border-amber-300 hover:bg-slate-900"
              >
                <MonitorPlay className="h-4 w-4 text-amber-400" />
                <span>مشاهدة النزالات · {nearBattleScreen.labelAr}</span>
                {arenaScreensState.activeMatches.length > 0 && (
                  <span className="font-mono-nums rounded-md bg-rose-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                    {arenaScreensState.activeMatches.length} مباشر
                  </span>
                )}
              </button>
            </div>
          )}

        {/* Giant Stadium Screens Broadcast Modal */}
        <ArenaBroadcastModal
          open={broadcastModalOpen}
          screen={broadcastModalScreen}
          screensState={arenaScreensState}
          onRefresh={refreshArenaScreens}
          onClose={() => setBroadcastModalOpen(false)}
        />

        {/* Automatic Synchronized FIGHT Button (when exactly 2 players meet in Lobby) */}
        {profile.worldId === 'lobby' && battleEncounter && !activeArenaSession && (
          <div
            className={`pointer-events-auto fixed left-1/2 z-30 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-2xl border border-rose-500/60 bg-slate-950/95 p-3 shadow-2xl transition-all ${
              nearCenter && !centerDismissed && !nearNpc ? 'bottom-48' : 'bottom-6'
            }`}
          >
            <div className="flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="font-display truncate text-xs font-extrabold text-amber-300">
                  مواجهة قريبة مع {battleEncounter.opponent.username}
                </div>
                <div className="truncate text-[11px] text-slate-300">
                  {getBakuganForCharacter(profile.characterId).bakuganName} ×{' '}
                  {battleEncounter.opponent.bakuganName}
                </div>
                {battleEncounter.status === 'opponent_approved' && (
                  <div className="mt-0.5 truncate text-[11px] font-bold text-emerald-300">
                    وافق {battleEncounter.opponent.username} · اضغط FIGHT للبدء
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={fightBusy || Boolean(battleEncounter.selfApproved)}
                onClick={handleTriggerFight}
                className="flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-amber-500 px-4 py-2 font-display text-xs font-black tracking-wide text-white shadow-lg transition hover:from-rose-500 hover:to-amber-400 active:scale-95 disabled:opacity-60"
              >
                <Swords className="h-4 w-4" />
                <span>
                  {battleEncounter.status === 'starting' || fightBusy
                    ? 'جاري التحضير...'
                    : battleEncounter.selfApproved
                      ? 'بانتظار الخصم...'
                      : 'FIGHT'}
                </span>
              </button>
            </div>

            {arenaError && (
              <div className="mt-2.5 flex items-start justify-between gap-2 rounded-xl border border-rose-400/40 bg-rose-950/60 px-2.5 py-2 text-[11px] leading-relaxed text-rose-200">
                <span>{arenaError}</span>
                <button
                  type="button"
                  onClick={() => setArenaError(null)}
                  className="shrink-0 rounded p-0.5 text-rose-300 hover:bg-rose-900/60 hover:text-white"
                  aria-label="إغلاق التنبيه"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Active Bakugan 3D Battle Arena Session Overlay */}
        {activeArenaSession && (
          <div className="fixed inset-0 z-50 flex flex-col bg-slate-950">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/35 bg-slate-950 px-3 py-2.5 sm:px-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <Swords className="h-4 w-4 shrink-0 text-amber-400" />
                <div className="min-w-0">
                  <div className="font-display truncate text-xs font-extrabold text-amber-300 sm:text-sm">
                    {activeArenaSession.players[0]?.username} × {activeArenaSession.players[1]?.username}
                  </div>
                  <div className="font-mono-nums truncate text-[11px] text-slate-400">
                    غرفة الساحة: {activeArenaSession.battleRoomId}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={checkingArenaResult}
                  onClick={handleCheckArenaResult}
                  className="flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-slate-900 px-3 py-1.5 text-xs font-bold text-amber-200 transition hover:border-amber-400 hover:bg-slate-800 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${checkingArenaResult ? 'animate-spin' : ''}`} />
                  <span>{checkingArenaResult ? 'جاري التحقق...' : 'تحديث النتيجة'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleLeaveArena}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-200 transition hover:border-rose-400/60 hover:text-rose-200"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>العودة إلى اللوبي</span>
                </button>
              </div>
            </div>

            {arenaOpponentNotice && (
              <div className="flex items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-950/70 px-4 py-2 text-xs text-amber-200">
                <span>{arenaOpponentNotice}</span>
                <button
                  type="button"
                  onClick={() => setArenaOpponentNotice(null)}
                  className="rounded p-0.5 text-amber-300 hover:bg-amber-900/60"
                  aria-label="إغلاق"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <iframe
              src={activeArenaSession.joinUrl}
              title="Bakugan 3D Battle Arena"
              className="h-full w-full flex-1 border-0 bg-black"
              allow="autoplay; fullscreen"
            />
          </div>
        )}

        {/* Real Arena Match Result Modal */}
        {arenaResultModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4">
            <div className="w-full max-w-md rounded-2xl border border-amber-400/50 bg-slate-950 p-5 shadow-2xl">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40">
                    <Trophy className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-extrabold text-amber-300">
                      نتيجة المواجهة
                    </h3>
                    <div className="font-mono-nums text-[11px] text-slate-400">
                      {arenaResultModal.battleRoomId}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setArenaResultModal(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                  aria-label="إغلاق"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 rounded-xl border border-emerald-400/35 bg-emerald-950/40 px-4 py-3 text-center">
                {arenaResultModal.result.winnerUsername ? (
                  <>
                    <div className="text-xs font-semibold text-emerald-300">الفائز في الساحة</div>
                    <div className="font-display mt-0.5 text-lg font-black text-white">
                      {arenaResultModal.result.winnerUsername}
                    </div>
                  </>
                ) : (
                  <div className="font-display text-sm font-bold text-white">
                    انتهت المواجهة في ساحة القتال
                  </div>
                )}
              </div>

              {arenaResultModal.players.length === 2 && (
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  {arenaResultModal.players.map((pl, idx) => {
                    const isWinner =
                      Boolean(arenaResultModal.result.winnerUid) &&
                      arenaResultModal.result.winnerUid === pl.uid;
                    const rounds =
                      idx === 0
                        ? arenaResultModal.result.p1RoundsWon
                        : arenaResultModal.result.p2RoundsWon;
                    return (
                      <div
                        key={pl.uid}
                        className={`rounded-xl border p-3 ${
                          isWinner
                            ? 'border-amber-400/60 bg-amber-950/30'
                            : 'border-slate-800 bg-slate-900/80'
                        }`}
                      >
                        <div className="truncate text-xs font-bold text-white">{pl.username}</div>
                        <div className="truncate text-[11px] text-slate-300">{pl.bakuganName}</div>
                        {typeof rounds === 'number' && (
                          <div className="font-mono-nums mt-1.5 text-xs font-extrabold text-amber-300">
                            الجولات: {rounds}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => setArenaResultModal(null)}
                className="mt-4 w-full rounded-xl bg-amber-500 px-4 py-2.5 font-display text-xs font-extrabold text-slate-950 transition hover:bg-amber-400"
              >
                العودة إلى اللوبي
              </button>
            </div>
          </div>
        )}

        {/* Contextual NPC Dialogue */}
        <NpcDialogueBubble
          npc={nearNpc}
          save={save}
          onAcceptQuest={handleAcceptQuest}
          onCompleteQuest={handleCompleteQuest}
          onClose={() => setNearNpc(null)}
        />

        {/* Drawers */}
        <QuestsDrawer
          open={questsOpen}
          currentWorldId={profile.worldId}
          save={save}
          trackedQuestId={trackedQuestId}
          onSelectTrack={setTrackedQuestId}
          onAcceptQuest={handleAcceptQuest}
          onClose={() => setQuestsOpen(false)}
        />

        <FriendsDrawer
          open={friendsOpen}
          selfProfile={profile}
          friends={friends}
          incomingRequests={incomingRequests}
          messages={messages}
          onSearchPlayers={(q) => searchPlayersByUsername(mode, q, profile.uid)}
          onSendRequest={async (p) => {
            await sendFriendRequestAction(mode, profile, p);
            showToast(`تم إرسال طلب صداقة إلى ${p.username}`);
          }}
          onRespondRequest={async (req, action) => {
            await respondFriendRequestAction(mode, req, action, profile.uid);
            await refreshServerSocial(profile.uid);
            showToast(action === 'accepted' ? 'تمت إضافة الصديق بنجاح' : 'تم رفض الطلب');
          }}
          onRemoveFriend={async (fId) => {
            await removeFriendAction(mode, fId);
            await refreshServerSocial(profile.uid);
          }}
          onSendMessage={async (toUid, text, kind) => {
            if (kind === 'gift') {
              if (profile.coins < 20) return;
              setProfile((prev) => {
                if (!prev) return prev;
                dirtyRef.current = true;
                return { ...prev, coins: prev.coins - 20 };
              });
            }
            await sendFriendMessageAction(mode, profile, toUid, text, kind);
            if (kind === 'emote' && wsRef.current?.readyState === WebSocket.OPEN) {
              wsRef.current.send(JSON.stringify({ type: 'player:emote', emote: text }));
            }
            await refreshServerSocial(profile.uid);
          }}
          onTeleportToFriend={(friend) => {
            setFriendsOpen(false);
            travelToWorld(friend.worldId, friend.posX, friend.posZ + 2);
            showToast(`انتقلت إلى ${friend.username} في ${REALMS[friend.worldId]?.nameAr || ''}`);
          }}
          onClose={() => setFriendsOpen(false)}
        />

        <ProfileDrawer
          open={profileOpen}
          profile={profile}
          save={save}
          lastSavedAt={lastSavedAt}
          muted={muted}
          anonymousDisabledHint={anonymousHint}
          linkingGoogle={linkingGoogle}
          onToggleMute={() => {
            const next = !muted;
            soundEngine.muted = next;
            setMuted(next);
          }}
          onLinkGoogle={handleLinkGoogle}
          onReturnToLobby={() => travelToWorld('lobby')}
          onLogout={handleLogout}
          onClose={() => setProfileOpen(false)}
        />
      </div>
    </ErrorBoundary>
  );
}
