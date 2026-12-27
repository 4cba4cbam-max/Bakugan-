export type CharacterId = 'dan_kuso' | 'star_mage';

export type WorldId =
  | 'lobby'
  | 'wind'
  | 'shadow'
  | 'fire'
  | 'light'
  | 'earth'
  | 'hidden';

export interface CharacterDef {
  id: CharacterId;
  nameAr: string;
  titleAr: string;
  perkAr: string;
  loreAr: string;
  imageUrl: string;
  cloakColor: number;
  armorColor: number;
  accentColor: number;
  hairColor: number;
  speedBonus: number;
  xpMultiplier: number;
  coinMultiplier: number;
}

export interface PortalDef {
  id: string;
  targetWorldId: WorldId;
  labelAr: string;
  subtitleAr: string;
  x: number;
  z: number;
  rotationY: number;
  color: number;
  emissive: number;
  spawnX?: number;
  spawnZ?: number;
  scale?: number;
  triggerRadius?: number;
  /** Keep the portal hidden until the player enters this reveal radius. */
  revealRadius?: number;
}

export interface RoomBoundsZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface NpcDef {
  id: string;
  nameAr: string;
  roleAr: string;
  worldId: WorldId;
  x: number;
  z: number;
  cloakColor: number;
  accentColor: number;
  greetingAr: string;
  questIds: string[];
}

export interface WorldCollectibleDef {
  id: string;
  kind: 'wind_orb' | 'shadow_rune' | 'flame_core' | 'sun_prism' | 'earth_jade' | 'horizon_relic';
  labelAr: string;
  questId: string;
  x: number;
  z: number;
  color: number;
}

export interface WorldPropDef {
  id: string;
  kind:
    | 'fountain'
    | 'pillar'
    | 'brazier'
    | 'tree'
    | 'pine'
    | 'palm'
    | 'crystal'
    | 'obelisk'
    | 'wind_mill'
    | 'lava_pool'
    | 'water_pool'
    | 'cottage'
    | 'gate_pad'
    | 'bakugan_core'
    | 'rock';
  x: number;
  z: number;
  scale?: number;
  radius: number;
  solid: boolean;
  color?: number;
}

export interface QuestDef {
  id: string;
  worldId: WorldId;
  titleAr: string;
  descriptionAr: string;
  categoryLabelAr: string;
  giverNpcId: string;
  turnInNpcId: string;
  targetType: 'collect_item' | 'discover_worlds' | 'npc_talk';
  targetCount: number;
  rewardXp: number;
  rewardCoins: number;
  guideX: number;
  guideZ: number;
}

export interface RealmDefinition {
  id: WorldId;
  nameAr: string;
  subtitleAr: string;
  skyColor: number;
  fogColor: number;
  fogDensity: number;
  groundPrimary: string;
  groundSecondary: string;
  groundAccent: string;
  keyLightColor: number;
  keyLightIntensity: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
  hemiIntensity: number;
  radius: number;
  roomBoundsZones?: RoomBoundsZone[];
  indoorCamera?: { dist: number; height: number };
  spawnX: number;
  spawnZ: number;
  portals: PortalDef[];
  npcs: NpcDef[];
  collectibles: WorldCollectibleDef[];
  props: WorldPropDef[];
  particleColor: number;
  worldModelUrl?: string;
  worldMtlUrl?: string;
  worldModelScale?: number;
  worldModelOffset?: { x: number; y: number; z: number };
  hideBorderRing?: boolean;
  centerpieceModel?: {
    url: string;
    targetSize?: number;
    x?: number;
    y?: number;
    z?: number;
    rotationY?: number;
  };
  reservedCenterZone?: {
    radius: number;
    scale?: number;
    labelAr?: string;
    subtitleAr?: string;
    hydranoidChamber?: boolean;
  };
  battleScreens?: BattleScreenDef[];
}

export interface BattleScreenDef {
  id: string;
  labelAr: string;
  x: number;
  z: number;
  rotationY: number;
  width: number;
  height: number;
  elevationY: number;
  archClearance?: boolean;
  wallMounted?: boolean;
  matchSlot: number;
}

export interface PlayerProfile {
  uid: string;
  username: string;
  usernameLower: string;
  characterId: CharacterId;
  isGuest: boolean;
  level: number;
  xp: number;
  coins: number;
  posX: number;
  posZ: number;
  worldId: WorldId;
  online: boolean;
  /** Player-owned collection, persisted with the account. */
  ownedCharacterIds?: CharacterId[];
  ownedBakuganIds?: string[];
  activeBakuganId?: string;
  usernameChangeUsed?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlayerSave {
  uid: string;
  completedQuests: string[];
  activeQuests: string[];
  collectedItems: string[];
  discoveredWorlds: WorldId[];
  questProgress: Record<string, number>;
  updatedAt?: unknown;
}

export interface RemotePlayer {
  uid: string;
  username: string;
  characterId: CharacterId;
  isGuest: boolean;
  worldId: WorldId;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  facing: number;
  moving: boolean;
  level: number;
  emote?: string;
  emoteAt?: number;
}

export interface FriendRequestRecord {
  id: string;
  fromUid: string;
  fromUsername: string;
  fromCharacterId: CharacterId;
  toUid: string;
  toUsername: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt?: unknown;
}

export interface FriendRecord {
  uid: string;
  username: string;
  characterId: CharacterId;
  level: number;
  worldId: WorldId;
  online: boolean;
  posX: number;
  posZ: number;
  friendshipId: string;
}

export interface FriendMessageRecord {
  id: string;
  fromUid: string;
  fromUsername: string;
  toUid: string;
  text: string;
  kind: 'chat' | 'emote' | 'gift';
  createdAtMs: number;
}

export interface GameInvitePayload {
  inviteId: string;
  fromUid: string;
  fromUsername: string;
  fromCharacterId: CharacterId;
  targetWorldId: WorldId;
}

export interface BattleEncounterPlayer {
  uid: string;
  username: string;
  characterId: CharacterId;
  selectedBakuganId: string;
  arenaBakuganId: string;
  bakuganName: string;
  bakuganAttribute: string;
  level: number;
}

export interface BattleEncounterState {
  pairKey: string;
  opponent: BattleEncounterPlayer;
  status: 'available' | 'waiting_opponent' | 'opponent_approved' | 'starting';
  selfApproved?: boolean;
  opponentApproved?: boolean;
}

export interface BattleMatchLaunchPayload {
  matchId: string;
  battleRoomId: string;
  pairKey: string;
  initiatedByUid: string;
  initiatedByUsername: string;
  createdAt: number;
  players: [BattleEncounterPlayer, BattleEncounterPlayer];
}

export interface ArenaActiveSession {
  matchId: string;
  battleRoomId: string;
  pairKey: string;
  joinUrl: string;
  selfSeat: 'player1' | 'player2';
  players: [BattleEncounterPlayer, BattleEncounterPlayer];
}

export interface ArenaBattleResult {
  matchId: string;
  battleRoomId: string;
  winnerUid?: string | null;
  winnerUsername?: string | null;
  winnerSeat?: string | null;
  loserUid?: string | null;
  p1RoundsWon?: number;
  p2RoundsWon?: number;
  roundsPlayed?: number;
  completedAt?: number;
  raw?: Record<string, unknown>;
}

export interface ArenaScreenMatchSummary {
  matchId: string;
  battleRoomId: string;
  status: 'in_progress' | 'completed';
  players: [BattleEncounterPlayer, BattleEncounterPlayer];
  startedAt: number;
  completedAt?: number;
  spectatorUrl?: string | null;
  result?: ArenaBattleResult | null;
}

export interface ArenaScreensStatePayload {
  activeMatches: ArenaScreenMatchSummary[];
  recentMatches: ArenaScreenMatchSummary[];
  onlineCount: number;
}
