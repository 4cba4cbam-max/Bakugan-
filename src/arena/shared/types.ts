export type ElementType = 'Pyrus' | 'Aquos' | 'Haos' | 'Darkus' | 'Ventus' | 'Subterra';

export type CardRarity = 'Common' | 'Rare' | 'Epic' | 'Legendary';

export type BattleCardCategory =
  | 'ENERGY'
  | 'ATTACK_BOOST'
  | 'FREEZE'
  | 'ENERGY_DRAIN'
  | 'ELEMENTAL'
  | 'RARE_SPECIAL';

export interface BattleCardDef {
  id: string;
  name: string;
  category: BattleCardCategory;
  element: ElementType | 'Neutral';
  rarity: CardRarity;
  energyCost: number;
  description: string;
  effectSummary: string;
  powerDelta?: number;
  energyDelta?: number;
  drainAmount?: number;
  attackMultiplier?: number;
  freezeTurns?: number;
  setOpponentEnergyZero?: boolean;
  pyrusGlobalPowerDelta?: number;
  pyrusGlobalAttackMultiplier?: number;
  recoverPlayedCard?: boolean;
  opponentPowerDelta?: number;
  shieldTurns?: number;
  bonusStrikeDamage?: number;
  reflectLastDamage?: boolean;
  darkCycloneVfx?: boolean;
  allowMultiCardTurn?: boolean;
  destroyEnergyCards?: boolean;
  extraAttacks?: number;
  batShieldCount?: number;
  evolveModelSpeciesId?: string;
  evolvedName?: string;
  evolveBaseGPower?: number;
  evolveExactHP?: number;
  evolveAttackBonus?: number;
  clearAndLockCards?: boolean;
  maxusTransformVfx?: boolean;
  matchLimit?: number;
  requiredSpeciesId?: string;
  artworkUrl?: string;
}

export interface CardInstance {
  instanceId: string;
  cardId: string;
}

export interface BakuganSpecies {
  id: string;
  name: string;
  element: ElementType;
  baseGPower: number;
  maxEnergy: number;
  signatureAttack: string;
  title: string;
}

export interface GateCardDef {
  id: string;
  name: string;
  element: ElementType;
  bonuses: Record<ElementType, number>;
  description: string;
}

export type BattlePhase =
  | 'WAITING_FOR_PLAYERS'
  | 'GATE_CARD_PHASE'
  | 'BAKUGAN_THROW_PHASE'
  | 'TRANSFORMING'
  | 'COMBAT_PHASE'
  | 'ROUND_OVER'
  | 'MATCH_OVER';

export type PlayerSeat = 'p1' | 'p2';

export interface ThrownGateCardState {
  ownerSeat: PlayerSeat;
  cardId: string;
  name: string;
  element: ElementType;
  bonuses: Record<ElementType, number>;
  x: number;
  z: number;
  rotationY: number;
  thrownAt: number;
}

export interface BakuganFieldState {
  speciesId: string;
  modelSpeciesId?: string;
  name: string;
  element: ElementType;
  state: 'HAND' | 'ROLLING' | 'OPENED' | 'DEFEATED';
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  baseGPower: number;
  currentGPower: number;
  energy: number;
  maxEnergy: number;
  attackBoostMultiplier: number;
  evolvedAttackBonus?: number;
  frozenTurns: number;
  defending: boolean;
  persistentShieldTurns: number;
  bonusStrikeDamage: number;
  lastDamageTaken: number;
  batShieldCount: number;
  pendingExtraAttacks: number;
  comboCount: number;
  gateBonusApplied: number;
}

export interface PublicPlayerState {
  seat: PlayerSeat;
  playerId: string;
  username: string;
  connected: boolean;
  ready: boolean;
  roundsWon: number;
  handCount: number;
  deckCount: number;
  hasThrownGateCard: boolean;
  hasThrownBakugan: boolean;
  combatActionSubmitted: boolean;
  selectedGateCardId: string;
  bakugan: BakuganFieldState;
  rareSpecialUsedCount: number;
  cardsPlayedThisTurn: number;
  multiCardTurnUnlocked: boolean;
  cardsLocked?: boolean;
}

export interface PrivatePlayerView {
  seat: PlayerSeat;
  hand: CardInstance[];
  deckRemaining: number;
  collectionIds: string[];
  usedCards: string[];
}

export interface BattleLogEntry {
  id: string;
  timestamp: number;
  text: string;
  element?: ElementType | 'Neutral';
  type: 'system' | 'gate' | 'transform' | 'card' | 'combat' | 'victory';
}

export interface BattleRoomPublicState {
  roomId: string;
  roundNumber: number;
  turnNumber: number;
  activeTurnSeat: PlayerSeat;
  phase: BattlePhase;
  players: {
    p1: PublicPlayerState;
    p2: PublicPlayerState;
  };
  gateCards: ThrownGateCardState[];
  winnerSeat: PlayerSeat | null;
  winnerPlayerId: string | null;
  logs: BattleLogEntry[];
  isPracticeBotMatch: boolean;
  integrationMatch: boolean;
}

export interface BattleEventBroadcast {
  eventId: string;
  type:
    | 'GATE_THROWN'
    | 'BALL_THROWN'
    | 'BAKUGAN_TRANSFORM'
    | 'CARD_PLAYED'
    | 'COMBAT_ATTACK'
    | 'COMBAT_DEFEND'
    | 'FREEZE_APPLIED'
    | 'ENERGY_DRAINED'
    | 'ZERO_ENERGY_STRIKE'
    | 'ROUND_ENDED'
    | 'MATCH_ENDED';
  actorSeat: PlayerSeat;
  targetSeat?: PlayerSeat;
  element?: ElementType | 'Neutral';
  cardId?: string;
  cardName?: string;
  fromPos?: { x: number; y: number; z: number };
  toPos?: { x: number; y: number; z: number };
  velocity?: { vx: number; vy: number; vz: number };
  gPowerDelta?: number;
  energyDelta?: number;
  damageGPower?: number;
  hitCount?: number;
  batShieldDropped?: boolean;
  batShieldRemaining?: number;
  cycloneMode?: 'drain' | 'energy_wipe';
  evolvedModelSpeciesId?: string;
  maxusTransformVfx?: boolean;
  message: string;
}

export interface ClientActionPayload {
  actionId: string;
  type:
    | 'READY'
    | 'THROW_GATE_CARD'
    | 'THROW_BAKUGAN'
    | 'PLAY_BATTLE_CARD'
    | 'COMBAT_STRIKE'
    | 'COMBAT_DEFEND'
    | 'NEXT_ROUND';
  gateCardId?: string;
  aimX?: number;
  aimZ?: number;
  power?: number;
  spin?: number;
  cardInstanceId?: string;
  recoverCardId?: string;
}

export interface IntegrationPlayerInput {
  playerId: string;
  username: string;
  authToken: string;
  selectedBakugan: string;
  selectedCards?: string[];
}

export interface IntegrationSessionRequest {
  battleRoomId: string;
  callbackUrl?: string;
  player1: IntegrationPlayerInput;
  player2: IntegrationPlayerInput;
}

export interface BattleResultPayload {
  battleRoomId: string;
  completedAt: string;
  winner: {
    playerId: string;
    username: string;
    seat: PlayerSeat;
    roundsWon: number;
    finalGPower: number;
    finalEnergy: number;
  };
  loser: {
    playerId: string;
    username: string;
    seat: PlayerSeat;
    roundsWon: number;
    finalGPower: number;
    finalEnergy: number;
  };
  totalRounds: number;
  totalTurns: number;
  signature: string;
}
