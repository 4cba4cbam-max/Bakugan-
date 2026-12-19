import crypto from 'node:crypto';
import type { WebSocket } from 'ws';
import {
  BAKUGAN_SPECIES,
  BATTLE_CARDS,
  GATE_CARDS,
  buildRandomizedDeck,
} from '../shared/catalog.ts';
import type {
  BakuganFieldState,
  BattleCardDef,
  BattleEventBroadcast,
  BattleLogEntry,
  BattleResultPayload,
  BattleRoomPublicState,
  CardInstance,
  ClientActionPayload,
  ElementType,
  IntegrationPlayerInput,
  PlayerSeat,
  PrivatePlayerView,
  PublicPlayerState,
  ThrownGateCardState,
} from '../shared/types.ts';

interface InternalPlayerData {
  seat: PlayerSeat;
  playerId: string;
  username: string;
  authTokenHash: string;
  connected: boolean;
  ready: boolean;
  roundsWon: number;
  selectedGateCardId: string;
  bakugan: BakuganFieldState;
  hand: CardInstance[];
  deck: CardInstance[];
  collectionIds: string[];
  usedCardIds: string[];
  rareSpecialUsedIds: Set<string>;
  rareSpecialUsedCount: number;
  hasThrownGateCard: boolean;
  hasThrownBakugan: boolean;
  combatActionSubmitted: boolean;
  lastActionType: 'STRIKE' | 'DEFEND' | null;
  cardsPlayedThisTurn: number;
  multiCardTurnUnlocked: boolean;
  cardsLocked: boolean;
}

export interface BattleRoom {
  roomId: string;
  createdAt: number;
  roundNumber: number;
  turnNumber: number;
  activeTurnSeat: PlayerSeat;
  phase: BattleRoomPublicState['phase'];
  players: {
    p1: InternalPlayerData;
    p2: InternalPlayerData;
  };
  gateCards: ThrownGateCardState[];
  winnerSeat: PlayerSeat | null;
  winnerPlayerId: string | null;
  logs: BattleLogEntry[];
  processedActionIds: Set<string>;
  sockets: {
    p1: Set<WebSocket>;
    p2: Set<WebSocket>;
  };
  isPracticeBotMatch: boolean;
  integrationMatch: boolean;
  callbackUrl?: string;
  finalResult?: BattleResultPayload;
  botTimer?: ReturnType<typeof setTimeout>;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function createDeckInstances(cardIds: string[]): CardInstance[] {
  return cardIds.map((cardId) => ({
    instanceId: crypto.randomUUID(),
    cardId,
  }));
}

function resolveSpecies(speciesOrElement?: string) {
  if (speciesOrElement && BAKUGAN_SPECIES[speciesOrElement]) {
    return BAKUGAN_SPECIES[speciesOrElement];
  }
  const byElem = Object.values(BAKUGAN_SPECIES).find(
    (s) => s.element.toLowerCase() === String(speciesOrElement ?? '').toLowerCase(),
  );
  return byElem ?? BAKUGAN_SPECIES['drago-ignis'];
}

function defaultGateForElement(element: ElementType): string {
  const found = Object.values(GATE_CARDS).find((g) => g.element === element);
  return found ? found.id : 'gate-pyrus-caldera';
}

function createPlayerData(
  seat: PlayerSeat,
  input: IntegrationPlayerInput,
): InternalPlayerData {
  const species = resolveSpecies(input.selectedBakugan);
  const collectionIds = buildRandomizedDeck(
    species.element,
    input.selectedCards,
    species.id,
  );
  const deck = createDeckInstances(collectionIds);
  const hand = deck.splice(0, 5);
  if (species.id === 'drago-ignis') {
    const dragoSignatureIds = [
      'special-drago-maxus',
      'special-drago-touch-fire',
      'special-drago-pyrus-2',
      'special-drago-card-force',
      'special-drago-meteor-strike',
      'special-drago-ascension',
    ];
    const nextHand: CardInstance[] = [];
    for (const sigId of dragoSignatureIds) {
      const hIdx = hand.findIndex((c) => c.cardId === sigId);
      if (hIdx !== -1) {
        nextHand.push(hand.splice(hIdx, 1)[0]);
      } else {
        const dIdx = deck.findIndex((c) => c.cardId === sigId);
        if (dIdx !== -1) {
          nextHand.push(deck.splice(dIdx, 1)[0]);
        } else {
          nextHand.push({ instanceId: crypto.randomUUID(), cardId: sigId });
        }
      }
    }
    deck.unshift(...hand);
    hand.splice(0, hand.length, ...nextHand);
  } else if (species.id === 'zephyr-falcon') {
    const ingramSignatureIds = [
      'special-ingram-sparks',
      'special-ingram-flash-shield',
      'special-ingram-master-shun',
      'special-ingram-counter-beam',
      'special-ingram-titanium-reflect',
    ];
    const nextHand: CardInstance[] = [];
    for (const sigId of ingramSignatureIds) {
      const hIdx = hand.findIndex((c) => c.cardId === sigId);
      if (hIdx !== -1) {
        nextHand.push(hand.splice(hIdx, 1)[0]);
      } else {
        const dIdx = deck.findIndex((c) => c.cardId === sigId);
        if (dIdx !== -1) {
          nextHand.push(deck.splice(dIdx, 1)[0]);
        } else {
          nextHand.push({ instanceId: crypto.randomUUID(), cardId: sigId });
        }
      }
    }
    deck.unshift(...hand);
    hand.splice(0, hand.length, ...nextHand);
  } else if (species.id === 'darkus-percival') {
    const percivalSignatureIds = [
      'special-percival-cyclone-drain',
      'special-percival-multi-card',
      'special-percival-energy-wipe',
      'special-percival-double-attack',
      'special-percival-bat-guard',
    ];
    const nextHand: CardInstance[] = [];
    for (const sigId of percivalSignatureIds) {
      const hIdx = hand.findIndex((c) => c.cardId === sigId);
      if (hIdx !== -1) {
        nextHand.push(hand.splice(hIdx, 1)[0]);
      } else {
        const dIdx = deck.findIndex((c) => c.cardId === sigId);
        if (dIdx !== -1) {
          nextHand.push(deck.splice(dIdx, 1)[0]);
        } else {
          nextHand.push({ instanceId: crypto.randomUUID(), cardId: sigId });
        }
      }
    }
    deck.unshift(...hand);
    hand.splice(0, hand.length, ...nextHand);
  }
  const zPos = seat === 'p1' ? 9.2 : -9.2;

  return {
    seat,
    playerId: input.playerId,
    username: input.username,
    authTokenHash: hashToken(input.authToken),
    connected: false,
    ready: true,
    roundsWon: 0,
    selectedGateCardId: defaultGateForElement(species.element),
    bakugan: {
      speciesId: species.id,
      name: species.name,
      element: species.element,
      state: 'HAND',
      x: 0,
      z: zPos,
      targetX: 0,
      targetZ: zPos,
      baseGPower: species.baseGPower,
      currentGPower: species.baseGPower,
      energy: species.maxEnergy,
      maxEnergy: species.maxEnergy,
      attackBoostMultiplier: 1,
      evolvedAttackBonus: 0,
      frozenTurns: 0,
      defending: false,
      persistentShieldTurns: 0,
      bonusStrikeDamage: 0,
      lastDamageTaken: 0,
      batShieldCount: 0,
      pendingExtraAttacks: 0,
      comboCount: 0,
      gateBonusApplied: 0,
    },
    hand,
    deck,
    collectionIds,
    usedCardIds: [],
    rareSpecialUsedIds: new Set<string>(),
    rareSpecialUsedCount: 0,
    hasThrownGateCard: false,
    hasThrownBakugan: false,
    combatActionSubmitted: false,
    lastActionType: null,
    cardsPlayedThisTurn: 0,
    multiCardTurnUnlocked: false,
    cardsLocked: false,
  };
}

export class BattleEngine {
  private rooms = new Map<string, BattleRoom>();
  private signingSecret: string;

  constructor(signingSecret: string) {
    this.signingSecret = signingSecret;
  }

  public getRoom(roomId: string): BattleRoom | undefined {
    return this.rooms.get(roomId);
  }

  public createOrReplaceIntegrationRoom(params: {
    roomId: string;
    player1: IntegrationPlayerInput;
    player2: IntegrationPlayerInput;
    callbackUrl?: string;
    isPracticeBotMatch?: boolean;
    integrationMatch?: boolean;
  }): BattleRoom {
    const existing = this.rooms.get(params.roomId);
    if (existing?.botTimer) {
      clearTimeout(existing.botTimer);
    }

    const p1 = createPlayerData('p1', params.player1);
    const p2 = createPlayerData('p2', params.player2);
    if (params.isPracticeBotMatch) {
      p2.connected = true;
    }

    const room: BattleRoom = {
      roomId: params.roomId,
      createdAt: Date.now(),
      roundNumber: 1,
      turnNumber: 1,
      activeTurnSeat: 'p1',
      phase: params.isPracticeBotMatch ? 'GATE_CARD_PHASE' : 'WAITING_FOR_PLAYERS',
      players: { p1, p2 },
      gateCards: [],
      winnerSeat: null,
      winnerPlayerId: null,
      logs: [
        {
          id: crypto.randomUUID(),
          timestamp: Date.now(),
          text: `Arena initialized: ${p1.username} (${p1.bakugan.name}) vs ${p2.username} (${p2.bakugan.name}).`,
          type: 'system',
        },
      ],
      processedActionIds: new Set<string>(),
      sockets: { p1: new Set(), p2: new Set() },
      isPracticeBotMatch: Boolean(params.isPracticeBotMatch),
      integrationMatch: Boolean(params.integrationMatch),
      callbackUrl: params.callbackUrl,
    };

    this.rooms.set(room.roomId, room);
    return room;
  }

  public assignSecondPlayer(roomId: string, input: IntegrationPlayerInput): BattleRoom | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    room.players.p2 = createPlayerData('p2', input);
    room.players.p2.connected = false;
    this.appendLog(
      room,
      `${input.username} joined the arena with ${room.players.p2.bakugan.name}!`,
      'system',
    );
    return room;
  }

  public signSessionToken(payload: {
    roomId: string;
    seat: PlayerSeat;
    playerId: string;
    username: string;
  }): string {
    const exp = Date.now() + 1000 * 60 * 60 * 4; // 4 hours
    const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.signingSecret)
      .update(body)
      .digest('base64url');
    return `${body}.${sig}`;
  }

  public verifySessionToken(token: string): {
    roomId: string;
    seat: PlayerSeat;
    playerId: string;
    username: string;
  } | null {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.signingSecret)
      .update(body)
      .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    try {
      const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
      if (!parsed.exp || Date.now() > parsed.exp) return null;
      return {
        roomId: parsed.roomId,
        seat: parsed.seat,
        playerId: parsed.playerId,
        username: parsed.username,
      };
    } catch {
      return null;
    }
  }

  public verifyPlayerAuthToken(
    roomId: string,
    playerId: string,
    rawToken: string,
  ): PlayerSeat | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    const incomingHash = Buffer.from(hashToken(rawToken));
    for (const seat of ['p1', 'p2'] as const) {
      const p = room.players[seat];
      if (p.playerId === playerId) {
        const storedHash = Buffer.from(p.authTokenHash);
        if (
          incomingHash.length === storedHash.length &&
          crypto.timingSafeEqual(incomingHash, storedHash)
        ) {
          return seat;
        }
      }
    }
    return null;
  }

  public attachSocket(roomId: string, seat: PlayerSeat, ws: WebSocket): BattleRoom | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    room.sockets[seat].add(ws);
    room.players[seat].connected = true;

    if (
      room.phase === 'WAITING_FOR_PLAYERS' &&
      room.players.p1.connected &&
      room.players.p2.connected
    ) {
      room.phase = 'GATE_CARD_PHASE';
      this.appendLog(room, 'Both brawlers connected. Throw your Gate Cards onto the arena!', 'system');
    }

    this.broadcastState(room);
    return room;
  }

  public detachSocket(roomId: string, seat: PlayerSeat, ws: WebSocket): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.sockets[seat].delete(ws);
    if (room.sockets[seat].size === 0 && !(seat === 'p2' && room.isPracticeBotMatch)) {
      room.players[seat].connected = false;
      this.broadcastState(room);
    }
  }

  public getPublicState(room: BattleRoom): BattleRoomPublicState {
    const toPublic = (p: InternalPlayerData): PublicPlayerState => ({
      seat: p.seat,
      playerId: p.playerId,
      username: p.username,
      connected: p.connected,
      ready: p.ready,
      roundsWon: p.roundsWon,
      handCount: p.hand.length,
      deckCount: p.deck.length,
      hasThrownGateCard: p.hasThrownGateCard,
      hasThrownBakugan: p.hasThrownBakugan,
      combatActionSubmitted: p.combatActionSubmitted,
      selectedGateCardId: p.selectedGateCardId,
      bakugan: { ...p.bakugan },
      rareSpecialUsedCount: p.rareSpecialUsedCount,
      cardsPlayedThisTurn: p.cardsPlayedThisTurn,
      multiCardTurnUnlocked: p.multiCardTurnUnlocked,
      cardsLocked: p.cardsLocked,
    });

    return {
      roomId: room.roomId,
      roundNumber: room.roundNumber,
      turnNumber: room.turnNumber,
      activeTurnSeat: room.activeTurnSeat,
      phase: room.phase,
      players: {
        p1: toPublic(room.players.p1),
        p2: toPublic(room.players.p2),
      },
      gateCards: room.gateCards,
      winnerSeat: room.winnerSeat,
      winnerPlayerId: room.winnerPlayerId,
      logs: room.logs.slice(-24),
      isPracticeBotMatch: room.isPracticeBotMatch,
      integrationMatch: room.integrationMatch,
    };
  }

  public getPrivateView(room: BattleRoom, seat: PlayerSeat): PrivatePlayerView {
    const p = room.players[seat];
    return {
      seat,
      hand: p.hand,
      deckRemaining: p.deck.length,
      collectionIds: p.collectionIds,
      usedCards: [...p.usedCardIds],
    };
  }

  private appendLog(
    room: BattleRoom,
    text: string,
    type: BattleLogEntry['type'],
    element?: ElementType | 'Neutral',
  ) {
    room.logs.push({
      id: crypto.randomUUID(),
      timestamp: Date.now(),
      text,
      type,
      element,
    });
    if (room.logs.length > 50) {
      room.logs.shift();
    }
  }

  private sendToSeat(room: BattleRoom, seat: PlayerSeat, payload: unknown) {
    const serialized = JSON.stringify(payload);
    for (const ws of room.sockets[seat]) {
      if (ws.readyState === 1) {
        ws.send(serialized);
      }
    }
  }

  public broadcastState(room: BattleRoom) {
    const publicState = this.getPublicState(room);
    for (const seat of ['p1', 'p2'] as const) {
      this.sendToSeat(room, seat, {
        type: 'ROOM_STATE',
        state: publicState,
        privateView: this.getPrivateView(room, seat),
      });
    }
  }

  private broadcastEvent(room: BattleRoom, event: BattleEventBroadcast) {
    for (const seat of ['p1', 'p2'] as const) {
      this.sendToSeat(room, seat, {
        type: 'BATTLE_EVENT',
        event,
      });
    }
  }

  private sendError(room: BattleRoom, seat: PlayerSeat, message: string) {
    this.sendToSeat(room, seat, {
      type: 'ACTION_ERROR',
      message,
    });
  }

  public handleAction(
    roomId: string,
    seat: PlayerSeat,
    action: ClientActionPayload,
  ): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    if (!action.actionId || room.processedActionIds.has(action.actionId)) {
      return; // Idempotent guard against duplicate actions
    }
    room.processedActionIds.add(action.actionId);

    const player = room.players[seat];
    const oppSeat: PlayerSeat = seat === 'p1' ? 'p2' : 'p1';
    const opponent = room.players[oppSeat];

    if (room.phase === 'MATCH_OVER') {
      this.sendError(room, seat, 'Match has already ended.');
      return;
    }

    switch (action.type) {
      case 'THROW_GATE_CARD': {
        if (room.phase !== 'GATE_CARD_PHASE') {
          this.sendError(room, seat, 'Not in Gate Card throwing phase.');
          return;
        }
        if (player.hasThrownGateCard) {
          this.sendError(room, seat, 'You have already thrown your Gate Card this round.');
          return;
        }
        const gateDef =
          (action.gateCardId && GATE_CARDS[action.gateCardId]) ||
          GATE_CARDS[player.selectedGateCardId] ||
          GATE_CARDS['gate-pyrus-caldera'];

        // Clamp arena landing coordinates safely inside the wide 32x32 center stage with generous monster separation
        const clampedX = Math.max(-5.5, Math.min(5.5, Number(action.aimX ?? (seat === 'p1' ? -1.8 : 1.8))));
        const defaultZ = seat === 'p1' ? 5.6 : -5.6;
        const clampedZ =
          seat === 'p1'
            ? Math.max(4.5, Math.min(8.4, Number(action.aimZ ?? defaultZ)))
            : Math.min(-4.5, Math.max(-8.4, Number(action.aimZ ?? defaultZ)));

        const thrownGate: ThrownGateCardState = {
          ownerSeat: seat,
          cardId: gateDef.id,
          name: gateDef.name,
          element: gateDef.element,
          bonuses: gateDef.bonuses,
          x: clampedX,
          z: clampedZ,
          rotationY: (Math.random() - 0.5) * 0.25,
          thrownAt: Date.now(),
        };

        player.selectedGateCardId = gateDef.id;
        player.hasThrownGateCard = true;
        room.gateCards.push(thrownGate);

        this.appendLog(
          room,
          `${player.username} threw Gate Card "${gateDef.name}" (${gateDef.element})!`,
          'gate',
          gateDef.element,
        );

        this.broadcastEvent(room, {
          eventId: crypto.randomUUID(),
          type: 'GATE_THROWN',
          actorSeat: seat,
          element: gateDef.element,
          cardId: gateDef.id,
          cardName: gateDef.name,
          fromPos: { x: 0, y: 1.4, z: seat === 'p1' ? 10.2 : -10.2 },
          toPos: { x: clampedX, y: 0.06, z: clampedZ },
          message: `${player.username} set ${gateDef.name}!`,
        });

        if (room.players.p1.hasThrownGateCard && room.players.p2.hasThrownGateCard) {
          room.phase = 'BAKUGAN_THROW_PHASE';
          this.appendLog(
            room,
            'Gate Cards locked! Drag back and release your Bakugan sphere to stand!',
            'system',
          );
        }

        this.broadcastState(room);
        this.maybeScheduleBotAction(room);
        break;
      }

      case 'THROW_BAKUGAN': {
        if (room.phase !== 'BAKUGAN_THROW_PHASE') {
          this.sendError(room, seat, 'Wait until both Gate Cards have landed.');
          return;
        }
        if (player.hasThrownBakugan) {
          this.sendError(room, seat, 'Your Bakugan is already on the battlefield.');
          return;
        }

        // Find player's own gate card or nearest gate card on the arena
        const ownGate =
          room.gateCards.find((g) => g.ownerSeat === seat) ??
          room.gateCards[0];
        const targetX = ownGate ? ownGate.x : 0;
        const targetZ = ownGate ? ownGate.z : seat === 'p1' ? 5.6 : -5.6;
        const startZ = seat === 'p1' ? 9.8 : -9.8;

        // Snap magnetically dead-center onto the Gate Card so the monster stands anchored on its card
        const finalX = targetX;
        const finalZ = targetZ;

        player.hasThrownBakugan = true;
        player.bakugan.state = 'ROLLING';
        player.bakugan.x = 0;
        player.bakugan.z = startZ;
        player.bakugan.targetX = finalX;
        player.bakugan.targetZ = finalZ;

        const gateBonus = ownGate ? ownGate.bonuses[player.bakugan.element] ?? 80 : 80;
        player.bakugan.gateBonusApplied = gateBonus;

        this.broadcastEvent(room, {
          eventId: crypto.randomUUID(),
          type: 'BALL_THROWN',
          actorSeat: seat,
          element: player.bakugan.element,
          fromPos: { x: 0, y: 0.45, z: startZ },
          toPos: { x: finalX, y: 0.36, z: finalZ },
          message: `${player.username} launched ${player.bakugan.name}!`,
        });

        this.broadcastState(room);

        // Server triggers authoritative transformation once roll reaches Gate Card (~1100ms)
        setTimeout(() => {
          const currentRoom = this.rooms.get(roomId);
          if (!currentRoom || currentRoom.phase === 'MATCH_OVER') return;
          const p = currentRoom.players[seat];
          if (p.bakugan.state !== 'ROLLING') return;

          p.bakugan.state = 'OPENED';
          p.bakugan.x = finalX;
          p.bakugan.z = finalZ;
          p.bakugan.currentGPower = p.bakugan.baseGPower + gateBonus;

          this.appendLog(
            currentRoom,
            `BAKUGAN STAND! ${p.bakugan.name} transformed (${p.bakugan.currentGPower}G, +${gateBonus}G Gate Bonus)!`,
            'transform',
            p.bakugan.element,
          );

          this.broadcastEvent(currentRoom, {
            eventId: crypto.randomUUID(),
            type: 'BAKUGAN_TRANSFORM',
            actorSeat: seat,
            element: p.bakugan.element,
            toPos: { x: finalX, y: 0, z: finalZ },
            gPowerDelta: gateBonus,
            message: `${p.bakugan.name} Stand! ${p.bakugan.currentGPower}G`,
          });

          if (
            currentRoom.players.p1.bakugan.state === 'OPENED' &&
            currentRoom.players.p2.bakugan.state === 'OPENED'
          ) {
            currentRoom.phase = 'COMBAT_PHASE';
            currentRoom.activeTurnSeat = 'p1';
            this.appendLog(
              currentRoom,
              'Both monsters are open! Throw Battle Cards or initiate Strike / Defense!',
              'combat',
            );
          }

          this.broadcastState(currentRoom);
          this.maybeScheduleBotAction(currentRoom);
        }, 1150);
        break;
      }

      case 'PLAY_BATTLE_CARD': {
        if (room.phase !== 'COMBAT_PHASE') {
          this.sendError(room, seat, 'Battle Cards can only be used after monsters transform.');
          return;
        }
        if (room.activeTurnSeat !== seat) {
          this.sendError(room, seat, "Wait for your turn to activate a Battle Card.");
          return;
        }
        if (player.cardsLocked) {
          this.sendError(room, seat, 'All cards were sealed by Maxus Dragonoid and cannot be used.');
          return;
        }
        if (!action.cardInstanceId) {
          this.sendError(room, seat, 'Missing card instance ID.');
          return;
        }

        // Strict server-side ownership validation
        const cardIndex = player.hand.findIndex(
          (c) => c.instanceId === action.cardInstanceId,
        );
        if (cardIndex === -1) {
          this.sendError(room, seat, 'Invalid card: not in your hand.');
          return;
        }

        const instance = player.hand[cardIndex];
        const cardDef = BATTLE_CARDS[instance.cardId];
        if (!cardDef) {
          this.sendError(room, seat, 'Unknown battle card definition.');
          return;
        }

        if (
          cardDef.requiredSpeciesId &&
          player.bakugan.speciesId !== cardDef.requiredSpeciesId
        ) {
          const reqName =
            BAKUGAN_SPECIES[cardDef.requiredSpeciesId]?.name ??
            cardDef.requiredSpeciesId;
          this.sendError(
            room,
            seat,
            `${cardDef.name} is exclusive to ${reqName} only.`,
          );
          return;
        }

        if (cardDef.matchLimit && player.rareSpecialUsedCount >= cardDef.matchLimit) {
          this.sendError(
            room,
            seat,
            `${cardDef.name} is balanced to ${cardDef.matchLimit} use per match.`,
          );
          return;
        }

        if (
          !cardDef.allowMultiCardTurn &&
          !player.multiCardTurnUnlocked &&
          player.cardsPlayedThisTurn >= 1
        ) {
          this.sendError(
            room,
            seat,
            'Only 1 Battle Card per turn unless Multi-Card ability is active.',
          );
          return;
        }

        if (player.bakugan.energy < cardDef.energyCost) {
          this.sendError(
            room,
            seat,
            `Not enough Energy (${cardDef.energyCost} required, ${player.bakugan.energy} available).`,
          );
          return;
        }

        let recoveredCardDef: BattleCardDef | undefined;
        if (cardDef.recoverPlayedCard) {
          if (player.usedCardIds.length === 0) {
            this.sendError(room, seat, 'No previously played card to recover yet.');
            return;
          }
          const targetRecoverId =
            action.recoverCardId && player.usedCardIds.includes(action.recoverCardId)
              ? action.recoverCardId
              : player.usedCardIds[player.usedCardIds.length - 1];
          recoveredCardDef = BATTLE_CARDS[targetRecoverId];
          if (!recoveredCardDef) {
            this.sendError(room, seat, 'Selected played card could not be recovered.');
            return;
          }
        }

        if (cardDef.reflectLastDamage && player.bakugan.lastDamageTaken <= 0) {
          this.sendError(room, seat, 'No enemy attack damage to reflect yet.');
          return;
        }

        // Spend energy & remove card from hand
        player.bakugan.energy = Math.max(0, player.bakugan.energy - cardDef.energyCost);
        player.hand.splice(cardIndex, 1);
        player.cardsPlayedThisTurn += 1;

        if (cardDef.recoverPlayedCard && recoveredCardDef) {
          const idxToRemove = player.usedCardIds.lastIndexOf(recoveredCardDef.id);
          if (idxToRemove !== -1) {
            player.usedCardIds.splice(idxToRemove, 1);
          }
          player.hand.push({
            instanceId: crypto.randomUUID(),
            cardId: recoveredCardDef.id,
          });
        } else {
          player.usedCardIds.push(cardDef.id);
          // Refill replacement card from randomized deck (recycle randomized pool if empty)
          if (player.deck.length === 0) {
            player.deck = createDeckInstances(
              buildRandomizedDeck(
                player.bakugan.element,
                undefined,
                player.bakugan.speciesId,
              ),
            );
          }
          const drawn = player.deck.shift();
          if (drawn) {
            player.hand.push(drawn);
          }
        }

        if (cardDef.allowMultiCardTurn) {
          player.multiCardTurnUnlocked = true;
          if (player.deck.length === 0) {
            player.deck = createDeckInstances(
              buildRandomizedDeck(
                player.bakugan.element,
                undefined,
                player.bakugan.speciesId,
              ),
            );
          }
          const bonusDraw = player.deck.shift();
          if (bonusDraw) {
            player.hand.push(bonusDraw);
          }
        }

        if (cardDef.matchLimit) {
          player.rareSpecialUsedIds.add(cardDef.id);
          player.rareSpecialUsedCount += 1;
        }

        // Apply card gameplay effects authoritatively
        let gDelta = cardDef.powerDelta ?? 0;
        let energyDelta = cardDef.energyDelta ?? 0;

        // Elemental resonance bonus when card matches monster's attribute
        if (
          cardDef.category === 'ELEMENTAL' &&
          cardDef.element === player.bakugan.element
        ) {
          gDelta += 60;
        }

        player.bakugan.currentGPower += gDelta;
        player.bakugan.energy = Math.min(
          player.bakugan.maxEnergy,
          player.bakugan.energy + energyDelta,
        );

        // Evolution / form-replacement effect (replaces existing monster with new HP & stronger attacks)
        if (cardDef.evolveModelSpeciesId) {
          player.bakugan.modelSpeciesId = cardDef.evolveModelSpeciesId;
          if (cardDef.evolvedName) {
            player.bakugan.name = cardDef.evolvedName;
          }
          if (cardDef.evolveExactHP !== undefined) {
            const exactHP = cardDef.evolveExactHP;
            gDelta += exactHP - player.bakugan.currentGPower;
            player.bakugan.baseGPower = exactHP;
            player.bakugan.currentGPower = exactHP;
          } else {
            const nextBaseHP = Math.max(
              player.bakugan.baseGPower,
              cardDef.evolveBaseGPower ?? 950,
            );
            const nextCurrentHP = Math.max(
              nextBaseHP + player.bakugan.gateBonusApplied,
              player.bakugan.currentGPower + 350,
            );
            gDelta += nextCurrentHP - player.bakugan.currentGPower;
            player.bakugan.baseGPower = nextBaseHP;
            player.bakugan.currentGPower = nextCurrentHP;
            player.bakugan.energy = player.bakugan.maxEnergy;
          }
          if (cardDef.evolveAttackBonus && cardDef.evolveAttackBonus > 0) {
            player.bakugan.evolvedAttackBonus =
              (player.bakugan.evolvedAttackBonus ?? 0) + cardDef.evolveAttackBonus;
          }
        }

        if (cardDef.clearAndLockCards) {
          player.hand = [];
          player.deck = [];
          player.cardsLocked = true;
          player.multiCardTurnUnlocked = false;
        }

        if (cardDef.attackMultiplier) {
          player.bakugan.attackBoostMultiplier = Math.max(
            player.bakugan.attackBoostMultiplier,
            cardDef.attackMultiplier,
          );
          player.bakugan.comboCount += 1;
        }

        // Affect every Pyrus Bakugan currently standing in the battle
        if (cardDef.pyrusGlobalPowerDelta && cardDef.pyrusGlobalPowerDelta > 0) {
          for (const s of ['p1', 'p2'] as const) {
            const participant = room.players[s];
            if (
              participant.bakugan.element === 'Pyrus' &&
              participant.bakugan.state !== 'DEFEATED'
            ) {
              participant.bakugan.currentGPower += cardDef.pyrusGlobalPowerDelta;
            }
          }
        }

        if (
          cardDef.pyrusGlobalAttackMultiplier &&
          cardDef.pyrusGlobalAttackMultiplier > 1
        ) {
          for (const s of ['p1', 'p2'] as const) {
            const participant = room.players[s];
            if (
              participant.bakugan.element === 'Pyrus' &&
              participant.bakugan.state !== 'DEFEATED'
            ) {
              participant.bakugan.attackBoostMultiplier = Math.max(
                participant.bakugan.attackBoostMultiplier,
                cardDef.pyrusGlobalAttackMultiplier,
              );
            }
          }
        }

        let directDamage = 0;
        let cardBatDropped = false;
        if (cardDef.opponentPowerDelta && cardDef.opponentPowerDelta < 0) {
          if (opponent.bakugan.batShieldCount > 0) {
            opponent.bakugan.batShieldCount -= 1;
            cardBatDropped = true;
            directDamage = 0;
          } else {
            const rawCardDamage = Math.abs(cardDef.opponentPowerDelta);
            const shieldMult = opponent.bakugan.defending ? 0.55 : 1.0;
            directDamage = Math.round(rawCardDamage * shieldMult);
            opponent.bakugan.currentGPower = Math.max(
              0,
              opponent.bakugan.currentGPower - directDamage,
            );
            opponent.bakugan.lastDamageTaken = directDamage;
            if (opponent.bakugan.persistentShieldTurns > 0) {
              opponent.bakugan.persistentShieldTurns -= 1;
              opponent.bakugan.defending = opponent.bakugan.persistentShieldTurns > 0;
            } else {
              opponent.bakugan.defending = false;
            }
          }
        }

        if (cardDef.reflectLastDamage && player.bakugan.lastDamageTaken > 0) {
          if (opponent.bakugan.batShieldCount > 0) {
            opponent.bakugan.batShieldCount -= 1;
            cardBatDropped = true;
          } else {
            const reflected = player.bakugan.lastDamageTaken;
            directDamage += reflected;
            opponent.bakugan.currentGPower = Math.max(
              0,
              opponent.bakugan.currentGPower - reflected,
            );
            opponent.bakugan.lastDamageTaken = reflected;
          }
          player.bakugan.lastDamageTaken = 0;
        }

        if (cardDef.shieldTurns && cardDef.shieldTurns > 0) {
          player.bakugan.persistentShieldTurns = Math.max(
            player.bakugan.persistentShieldTurns,
            cardDef.shieldTurns,
          );
          player.bakugan.defending = true;
        }

        if (cardDef.bonusStrikeDamage && cardDef.bonusStrikeDamage > 0) {
          player.bakugan.bonusStrikeDamage += cardDef.bonusStrikeDamage;
        }

        if (cardDef.extraAttacks && cardDef.extraAttacks > 0) {
          player.bakugan.pendingExtraAttacks += cardDef.extraAttacks;
        }

        if (cardDef.batShieldCount && cardDef.batShieldCount > 0) {
          player.bakugan.batShieldCount = cardDef.batShieldCount;
        }

        let eventType: BattleEventBroadcast['type'] = 'CARD_PLAYED';
        let destroyedEnergyCardsCount = 0;
        if (cardDef.destroyEnergyCards) {
          const beforeHand = opponent.hand.length;
          opponent.hand = opponent.hand.filter(
            (c) => BATTLE_CARDS[c.cardId]?.category !== 'ENERGY',
          );
          const beforeDeck = opponent.deck.length;
          opponent.deck = opponent.deck.filter(
            (c) => BATTLE_CARDS[c.cardId]?.category !== 'ENERGY',
          );
          destroyedEnergyCardsCount =
            beforeHand - opponent.hand.length + (beforeDeck - opponent.deck.length);
          opponent.bakugan.energy = 0;
          eventType = 'ZERO_ENERGY_STRIKE';
        }

        if (cardDef.freezeTurns && cardDef.freezeTurns > 0) {
          opponent.bakugan.frozenTurns += cardDef.freezeTurns;
          opponent.bakugan.currentGPower = Math.max(
            200,
            opponent.bakugan.currentGPower - (cardDef.id === 'freeze-absolute-zero' ? 110 : 60),
          );
          eventType = 'FREEZE_APPLIED';
        }

        if (cardDef.drainAmount && cardDef.drainAmount > 0) {
          const drained = Math.min(opponent.bakugan.energy, cardDef.drainAmount);
          opponent.bakugan.energy = Math.max(0, opponent.bakugan.energy - drained);
          eventType = 'ENERGY_DRAINED';
        }

        if (cardDef.setOpponentEnergyZero) {
          opponent.bakugan.energy = 0;
          eventType = 'ZERO_ENERGY_STRIKE';
        }

        const cycloneMode = cardDef.darkCycloneVfx
          ? cardDef.destroyEnergyCards
            ? 'energy_wipe'
            : 'drain'
          : undefined;

        const effectMsg = recoveredCardDef
          ? `${player.username} used Card Force and recovered ${recoveredCardDef.name}!`
          : cardDef.destroyEnergyCards
            ? `${player.username} unleashed ${cardDef.name}, destroying ${destroyedEnergyCardsCount} Energy Cards & draining enemy Energy to 0!`
            : cardBatDropped
              ? `${player.username} threw ${cardDef.name}, but a Shadow Bat intercepted the blow (${opponent.bakugan.batShieldCount} bats left)!`
              : `${player.username} threw ${cardDef.name} (${cardDef.effectSummary})!`;
        this.appendLog(room, effectMsg, 'card', cardDef.element);

        this.broadcastEvent(room, {
          eventId: crypto.randomUUID(),
          type: eventType,
          actorSeat: seat,
          targetSeat: oppSeat,
          element: cardDef.element,
          cardId: cardDef.id,
          cardName: cardDef.name,
          fromPos: { x: player.bakugan.x, y: 1.65, z: player.bakugan.z },
          toPos: { x: opponent.bakugan.x, y: 1.25, z: opponent.bakugan.z },
          gPowerDelta: gDelta,
          energyDelta,
          damageGPower: directDamage > 0 ? directDamage : undefined,
          batShieldDropped: cardBatDropped || undefined,
          batShieldRemaining: cardBatDropped ? opponent.bakugan.batShieldCount : undefined,
          cycloneMode,
          evolvedModelSpeciesId: cardDef.evolveModelSpeciesId,
          maxusTransformVfx: cardDef.maxusTransformVfx,
          message: effectMsg,
        });

        if (opponent.bakugan.currentGPower <= 0) {
          this.resolveRoundWinner(room, seat);
        }

        this.broadcastState(room);
        break;
      }

      case 'COMBAT_STRIKE':
      case 'COMBAT_DEFEND': {
        if (room.phase !== 'COMBAT_PHASE') {
          this.sendError(room, seat, 'Combat actions are only valid during combat.');
          return;
        }
        if (room.activeTurnSeat !== seat) {
          this.sendError(room, seat, 'Wait for your turn.');
          return;
        }

        // Handle frozen status
        if (player.bakugan.frozenTurns > 0 && action.type === 'COMBAT_STRIKE') {
          player.bakugan.frozenTurns -= 1;
          player.bakugan.defending = false;
          const freezeMsg = `${player.bakugan.name} is FROZEN and could not strike! Ice thaws this turn.`;
          this.appendLog(room, freezeMsg, 'combat', 'Aquos');
          this.broadcastEvent(room, {
            eventId: crypto.randomUUID(),
            type: 'COMBAT_DEFEND',
            actorSeat: seat,
            element: 'Aquos',
            message: freezeMsg,
          });
          this.advanceTurn(room, seat);
          this.broadcastState(room);
          this.maybeScheduleBotAction(room);
          return;
        }

        if (action.type === 'COMBAT_DEFEND') {
          player.bakugan.defending = true;
          player.bakugan.energy = Math.min(
            player.bakugan.maxEnergy,
            player.bakugan.energy + 15,
          );
          player.bakugan.currentGPower += 50;
          const msg = `${player.bakugan.name} raises an ${player.bakugan.element} Shield (+50G, +15 Energy)!`;
          this.appendLog(room, msg, 'combat', player.bakugan.element);
          this.broadcastEvent(room, {
            eventId: crypto.randomUUID(),
            type: 'COMBAT_DEFEND',
            actorSeat: seat,
            element: player.bakugan.element,
            toPos: { x: player.bakugan.x, y: 0.9, z: player.bakugan.z },
            gPowerDelta: 50,
            energyDelta: 15,
            message: msg,
          });
          this.advanceTurn(room, seat);
          this.broadcastState(room);
          this.maybeScheduleBotAction(room);
          return;
        }

        // COMBAT_STRIKE (supports Twin Strike double attacks & Shadow Bat interception)
        player.bakugan.defending = player.bakugan.persistentShieldTurns > 0;
        const species = BAKUGAN_SPECIES[player.bakugan.speciesId];
        const totalStrikes = Math.min(3, 1 + player.bakugan.pendingExtraAttacks);
        player.bakugan.pendingExtraAttacks = 0;

        let totalDamageDealt = 0;
        let totalEnergyDrained = 0;
        let batDroppedCount = 0;
        let actualHits = 0;

        for (let hitIdx = 0; hitIdx < totalStrikes; hitIdx++) {
          if (opponent.bakugan.currentGPower <= 0) break;
          actualHits += 1;

          if (opponent.bakugan.batShieldCount > 0) {
            opponent.bakugan.batShieldCount -= 1;
            batDroppedCount += 1;
            continue;
          }

          const baseStrike =
            120 +
            Math.round(player.bakugan.currentGPower * 0.14) +
            (player.bakugan.evolvedAttackBonus ?? 0);
          const mult = hitIdx === 0 ? player.bakugan.attackBoostMultiplier : 1;
          const flatBonus = hitIdx === 0 ? player.bakugan.bonusStrikeDamage : 0;
          const boosted = Math.round(baseStrike * mult) + flatBonus;
          const defenseReduction = opponent.bakugan.defending ? 0.55 : 1.0;
          const hitDamage = Math.round(boosted * defenseReduction);
          const hitEnergyDamage = opponent.bakugan.defending ? 12 : 24;

          opponent.bakugan.currentGPower = Math.max(
            0,
            opponent.bakugan.currentGPower - hitDamage,
          );
          opponent.bakugan.lastDamageTaken = hitDamage;
          opponent.bakugan.energy = Math.max(0, opponent.bakugan.energy - hitEnergyDamage);
          totalDamageDealt += hitDamage;
          totalEnergyDrained += hitEnergyDamage;

          if (opponent.bakugan.persistentShieldTurns > 0) {
            opponent.bakugan.persistentShieldTurns -= 1;
            opponent.bakugan.defending = opponent.bakugan.persistentShieldTurns > 0;
          } else {
            opponent.bakugan.defending = false;
          }
        }

        player.bakugan.attackBoostMultiplier = 1;
        player.bakugan.bonusStrikeDamage = 0;
        player.bakugan.comboCount = 0;

        const atkMsg =
          batDroppedCount > 0 && totalDamageDealt === 0
            ? `Shadow Bat fell blocking ${player.bakugan.name}'s attack! 0 damage (${opponent.bakugan.batShieldCount} bats left)`
            : actualHits > 1
              ? `${player.bakugan.name} unleashes Twin Strike (${actualHits}x) for -${totalDamageDealt}G!`
              : `${player.bakugan.name} unleashes ${species?.signatureAttack ?? 'Elemental Strike'} for -${totalDamageDealt}G!`;
        this.appendLog(room, atkMsg, 'combat', player.bakugan.element);

        this.broadcastEvent(room, {
          eventId: crypto.randomUUID(),
          type: 'COMBAT_ATTACK',
          actorSeat: seat,
          targetSeat: oppSeat,
          element: player.bakugan.element,
          fromPos: { x: player.bakugan.x, y: 1.0, z: player.bakugan.z },
          toPos: { x: opponent.bakugan.x, y: 1.0, z: opponent.bakugan.z },
          damageGPower: totalDamageDealt,
          energyDelta: -totalEnergyDrained,
          hitCount: actualHits,
          batShieldDropped: batDroppedCount > 0 || undefined,
          batShieldRemaining: opponent.bakugan.batShieldCount,
          message: atkMsg,
        });

        // Check round end condition
        if (opponent.bakugan.currentGPower <= 0) {
          this.resolveRoundWinner(room, seat);
        } else {
          this.advanceTurn(room, seat);
        }

        this.broadcastState(room);
        this.maybeScheduleBotAction(room);
        break;
      }

      case 'NEXT_ROUND': {
        if (room.phase !== 'ROUND_OVER') return;
        this.startNextRound(room);
        this.broadcastState(room);
        this.maybeScheduleBotAction(room);
        break;
      }
    }
  }

  private advanceTurn(room: BattleRoom, justActedSeat: PlayerSeat) {
    room.turnNumber += 1;
    room.activeTurnSeat = justActedSeat === 'p1' ? 'p2' : 'p1';
    for (const s of ['p1', 'p2'] as const) {
      room.players[s].cardsPlayedThisTurn = 0;
      room.players[s].multiCardTurnUnlocked = false;
    }
  }

  private resolveRoundWinner(room: BattleRoom, winnerSeat: PlayerSeat) {
    const winner = room.players[winnerSeat];
    const loserSeat: PlayerSeat = winnerSeat === 'p1' ? 'p2' : 'p1';
    const loser = room.players[loserSeat];
    winner.roundsWon += 1;
    loser.bakugan.state = 'DEFEATED';
    loser.bakugan.defending = false;
    loser.bakugan.frozenTurns = 0;

    this.appendLog(
      room,
      `${winner.username} wins Round ${room.roundNumber} with ${winner.bakugan.name}!`,
      'victory',
      winner.bakugan.element,
    );

    if (winner.roundsWon >= 2 || room.roundNumber >= 3) {
      room.phase = 'MATCH_OVER';
      room.winnerSeat = winnerSeat;
      room.winnerPlayerId = winner.playerId;

      const payloadWithoutSig = {
        battleRoomId: room.roomId,
        completedAt: new Date().toISOString(),
        winner: {
          playerId: winner.playerId,
          username: winner.username,
          seat: winnerSeat,
          roundsWon: winner.roundsWon,
          finalGPower: winner.bakugan.currentGPower,
          finalEnergy: winner.bakugan.energy,
        },
        loser: {
          playerId: loser.playerId,
          username: loser.username,
          seat: loserSeat,
          roundsWon: loser.roundsWon,
          finalGPower: loser.bakugan.currentGPower,
          finalEnergy: loser.bakugan.energy,
        },
        totalRounds: room.roundNumber,
        totalTurns: room.turnNumber,
      };

      const signature = crypto
        .createHmac('sha256', this.signingSecret)
        .update(JSON.stringify(payloadWithoutSig))
        .digest('hex');

      room.finalResult = { ...payloadWithoutSig, signature };

      this.broadcastEvent(room, {
        eventId: crypto.randomUUID(),
        type: 'MATCH_ENDED',
        actorSeat: winnerSeat,
        targetSeat: loserSeat,
        element: winner.bakugan.element,
        message: `VICTORY! ${winner.username} wins the Bakugan Battle!`,
      });

      void this.dispatchIntegrationCallback(room);
    } else {
      room.phase = 'ROUND_OVER';
      this.broadcastEvent(room, {
        eventId: crypto.randomUUID(),
        type: 'ROUND_ENDED',
        actorSeat: winnerSeat,
        targetSeat: loserSeat,
        element: winner.bakugan.element,
        message: `${winner.username} claims Round ${room.roundNumber}!`,
      });
    }
  }

  private startNextRound(room: BattleRoom) {
    room.roundNumber += 1;
    room.turnNumber = 1;
    room.activeTurnSeat = room.roundNumber % 2 === 1 ? 'p1' : 'p2';
    room.phase = 'GATE_CARD_PHASE';
    room.gateCards = [];

    for (const seat of ['p1', 'p2'] as const) {
      const p = room.players[seat];
      const zPos = seat === 'p1' ? 9.2 : -9.2;
      p.hasThrownGateCard = false;
      p.hasThrownBakugan = false;
      const species = BAKUGAN_SPECIES[p.bakugan.speciesId];
      p.bakugan.state = 'HAND';
      p.bakugan.modelSpeciesId = undefined;
      p.bakugan.name = species?.name ?? p.bakugan.name;
      p.bakugan.baseGPower = species?.baseGPower ?? p.bakugan.baseGPower;
      p.bakugan.x = 0;
      p.bakugan.z = zPos;
      p.bakugan.targetX = 0;
      p.bakugan.targetZ = zPos;
      p.bakugan.currentGPower = p.bakugan.baseGPower;
      p.bakugan.energy = p.bakugan.maxEnergy;
      p.bakugan.attackBoostMultiplier = 1;
      p.bakugan.evolvedAttackBonus = 0;
      p.bakugan.frozenTurns = 0;
      p.bakugan.defending = false;
      p.bakugan.persistentShieldTurns = 0;
      p.bakugan.bonusStrikeDamage = 0;
      p.bakugan.lastDamageTaken = 0;
      p.bakugan.batShieldCount = 0;
      p.bakugan.pendingExtraAttacks = 0;
      p.bakugan.gateBonusApplied = 0;
      p.cardsPlayedThisTurn = 0;
      p.multiCardTurnUnlocked = false;
      if (p.cardsLocked) {
        p.cardsLocked = false;
        const rebuilt = createDeckInstances(
          buildRandomizedDeck(
            p.bakugan.element,
            p.collectionIds,
            p.bakugan.speciesId,
          ),
        );
        p.hand = rebuilt.splice(0, 5);
        p.deck = rebuilt;
      }
    }

    this.appendLog(
      room,
      `Round ${room.roundNumber} initiated! Throw your Gate Cards.`,
      'system',
    );
  }

  private maybeScheduleBotAction(room: BattleRoom) {
    if (!room.isPracticeBotMatch || room.phase === 'MATCH_OVER') return;
    if (room.botTimer) clearTimeout(room.botTimer);

    const p2 = room.players.p2;

    if (room.phase === 'GATE_CARD_PHASE' && !p2.hasThrownGateCard) {
      room.botTimer = setTimeout(() => {
        this.handleAction(room.roomId, 'p2', {
          actionId: crypto.randomUUID(),
          type: 'THROW_GATE_CARD',
          gateCardId: p2.selectedGateCardId,
          aimX: (Math.random() - 0.5) * 3.6,
          aimZ: -5.6,
        });
      }, 900);
      return;
    }

    if (room.phase === 'BAKUGAN_THROW_PHASE' && !p2.hasThrownBakugan) {
      room.botTimer = setTimeout(() => {
        this.handleAction(room.roomId, 'p2', {
          actionId: crypto.randomUUID(),
          type: 'THROW_BAKUGAN',
          aimX: 0,
          aimZ: -5.6,
        });
      }, 1000);
      return;
    }

    if (room.phase === 'COMBAT_PHASE' && room.activeTurnSeat === 'p2') {
      room.botTimer = setTimeout(() => {
        const current = this.rooms.get(room.roomId);
        if (!current || current.phase !== 'COMBAT_PHASE' || current.activeTurnSeat !== 'p2') {
          return;
        }
        // Bot plays an affordable card ~55% of turns, then strikes or defends
        const affordable = p2.cardsLocked
          ? undefined
          : p2.hand.find((inst) => {
              const def = BATTLE_CARDS[inst.cardId];
              if (!def) return false;
              if (def.matchLimit && p2.rareSpecialUsedCount >= def.matchLimit) return false;
              return p2.bakugan.energy >= def.energyCost;
            });

        if (affordable && Math.random() < 0.6) {
          this.handleAction(room.roomId, 'p2', {
            actionId: crypto.randomUUID(),
            type: 'PLAY_BATTLE_CARD',
            cardInstanceId: affordable.instanceId,
          });
        }

        setTimeout(() => {
          const r2 = this.rooms.get(room.roomId);
          if (!r2 || r2.phase !== 'COMBAT_PHASE' || r2.activeTurnSeat !== 'p2') return;
          const shouldDefend = p2.bakugan.energy < 20 && Math.random() < 0.35;
          this.handleAction(room.roomId, 'p2', {
            actionId: crypto.randomUUID(),
            type: shouldDefend ? 'COMBAT_DEFEND' : 'COMBAT_STRIKE',
          });
        }, 850);
      }, 1150);
    }
  }

  private async dispatchIntegrationCallback(room: BattleRoom) {
    if (!room.callbackUrl || !room.finalResult) return;
    try {
      await fetch(room.callbackUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Bakugan-Signature': room.finalResult.signature,
        },
        body: JSON.stringify(room.finalResult),
      });
    } catch (err) {
      console.error('Callback webhook delivery failed:', err);
    }
  }
}
