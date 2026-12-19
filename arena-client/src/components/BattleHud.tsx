import React, { useEffect, useRef, useState } from 'react';
import {
  Shield,
  Swords,
  Volume2,
  VolumeX,
  Box,
  Copy,
  Check,
  LogOut,
  Wind,
} from 'lucide-react';
import type { CameraPreset, MonsterScreenOverlay } from '../game/ArenaScene.ts';
import { getSpeciesMotionProfile } from '../game/BakuganModels.ts';
import { BATTLE_CARDS, ELEMENT_COLORS, GATE_CARDS } from '../shared/catalog.ts';
import type {
  BattleRoomPublicState,
  ClientActionPayload,
  PlayerSeat,
  PrivatePlayerView,
} from '../shared/types.ts';
import { BattleCardItem } from './BattleCardItem.tsx';
import { ScreenThrowLayer } from './ScreenThrowLayer.tsx';

interface Props {
  state: BattleRoomPublicState;
  privateView: PrivatePlayerView;
  mySeat: PlayerSeat;
  muted: boolean;
  onToggleMute: () => void;
  onCameraPreset: (preset: CameraPreset) => void;
  onAimChange: (visible: boolean, mode: 'gate' | 'ball', aimX: number, aimZ: number) => void;
  onSendAction: (action: Omit<ClientActionPayload, 'actionId'>) => void;
  onOpenModelVault: () => void;
  onLeaveMatch: () => void;
  isFlying: boolean;
  onToggleFlight: () => void;
  toastMessage: string | null;
  registerOverlayUpdater: (
    fn: ((overlays: Record<PlayerSeat, MonsterScreenOverlay>) => void) | null,
  ) => void;
}

export const BattleHud: React.FC<Props> = ({
  state,
  privateView,
  mySeat,
  muted,
  onToggleMute,
  onCameraPreset,
  onAimChange,
  onSendAction,
  onOpenModelVault,
  onLeaveMatch,
  isFlying,
  onToggleFlight,
  toastMessage,
  registerOverlayUpdater,
}) => {
  const oppSeat: PlayerSeat = mySeat === 'p1' ? 'p2' : 'p1';
  const me = state.players[mySeat];
  const opp = state.players[oppSeat];

  const [selectedGateCardId, setSelectedGateCardId] = useState(
    me.selectedGateCardId || 'gate-pyrus-caldera',
  );
  const [inspectedCardId, setInspectedCardId] = useState<string | null>(null);
  const [pendingRecoverInstanceId, setPendingRecoverInstanceId] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const p1BarRef = useRef<HTMLDivElement>(null);
  const p2BarRef = useRef<HTMLDivElement>(null);
  const p1ModelId = state.players.p1.bakugan.modelSpeciesId || state.players.p1.bakugan.speciesId;
  const p2ModelId = state.players.p2.bakugan.modelSpeciesId || state.players.p2.bakugan.speciesId;
  const peakGPowerRef = useRef<{
    round: number;
    p1: number;
    p2: number;
    p1Model: string;
    p2Model: string;
  }>({
    round: state.roundNumber,
    p1: Math.max(1, state.players.p1.bakugan.baseGPower),
    p2: Math.max(1, state.players.p2.bakugan.baseGPower),
    p1Model: p1ModelId,
    p2Model: p2ModelId,
  });

  if (peakGPowerRef.current.round !== state.roundNumber) {
    peakGPowerRef.current = {
      round: state.roundNumber,
      p1: Math.max(1, state.players.p1.bakugan.currentGPower, state.players.p1.bakugan.baseGPower),
      p2: Math.max(1, state.players.p2.bakugan.currentGPower, state.players.p2.bakugan.baseGPower),
      p1Model: p1ModelId,
      p2Model: p2ModelId,
    };
  } else {
    if (peakGPowerRef.current.p1Model !== p1ModelId) {
      peakGPowerRef.current.p1Model = p1ModelId;
      peakGPowerRef.current.p1 = Math.max(
        1,
        state.players.p1.bakugan.currentGPower,
        state.players.p1.bakugan.baseGPower,
      );
    } else {
      peakGPowerRef.current.p1 = Math.max(
        peakGPowerRef.current.p1,
        state.players.p1.bakugan.currentGPower,
      );
    }
    if (peakGPowerRef.current.p2Model !== p2ModelId) {
      peakGPowerRef.current.p2Model = p2ModelId;
      peakGPowerRef.current.p2 = Math.max(
        1,
        state.players.p2.bakugan.currentGPower,
        state.players.p2.bakugan.baseGPower,
      );
    } else {
      peakGPowerRef.current.p2 = Math.max(
        peakGPowerRef.current.p2,
        state.players.p2.bakugan.currentGPower,
      );
    }
  }

  const p1Pct =
    state.players.p1.bakugan.state === 'OPENED'
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(
              (state.players.p1.bakugan.currentGPower /
                Math.max(1, peakGPowerRef.current.p1)) *
                100,
            ),
          ),
        )
      : state.players.p1.bakugan.state === 'DEFEATED'
        ? 0
        : 100;

  const p2Pct =
    state.players.p2.bakugan.state === 'OPENED'
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(
              (state.players.p2.bakugan.currentGPower /
                Math.max(1, peakGPowerRef.current.p2)) *
                100,
            ),
          ),
        )
      : state.players.p2.bakugan.state === 'DEFEATED'
        ? 0
        : 100;

  useEffect(() => {
    const updater = (overlays: Record<PlayerSeat, MonsterScreenOverlay>) => {
      const p1El = p1BarRef.current;
      if (p1El) {
        const o = overlays.p1;
        if (o && o.visible) {
          p1El.style.opacity = '1';
          p1El.style.transform = `translate3d(${o.x}px, ${o.y}px, 0) translate(-50%, -100%)`;
        } else {
          p1El.style.opacity = '0';
        }
      }

      const p2El = p2BarRef.current;
      if (p2El) {
        const o = overlays.p2;
        if (o && o.visible) {
          p2El.style.opacity = '1';
          p2El.style.transform = `translate3d(${o.x}px, ${o.y}px, 0) translate(-50%, -100%)`;
        } else {
          p2El.style.opacity = '0';
        }
      }
    };

    registerOverlayUpdater(updater);
    return () => registerOverlayUpdater(null);
  }, [registerOverlayUpdater]);

  const myPalette = ELEMENT_COLORS[me.bakugan.element];

  const isMyCombatTurn =
    state.phase === 'COMBAT_PHASE' && state.activeTurnSeat === mySeat;

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?joinRoom=${encodeURIComponent(state.roomId)}`
      : '';

  const copyInviteLink = () => {
    void navigator.clipboard.writeText(shareUrl);
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 1800);
  };

  const inspectedDef = inspectedCardId ? BATTLE_CARDS[inspectedCardId] : null;

  const phasePrompt = (() => {
    switch (state.phase) {
      case 'WAITING_FOR_PLAYERS':
        return `Room ${state.roomId} · Waiting for Player 2`;
      case 'GATE_CARD_PHASE':
        return me.hasThrownGateCard
          ? 'Gate Card set · Waiting for opponent'
          : 'Swipe screen to throw Gate Card';
      case 'BAKUGAN_THROW_PHASE':
        return me.hasThrownBakugan
          ? `Launching ${me.bakugan.name}...`
          : `Swipe screen to launch ${me.bakugan.name}`;
      case 'COMBAT_PHASE': {
        const extras: string[] = [];
        if (me.multiCardTurnUnlocked) extras.push('Multi-Card');
        if (me.bakugan.pendingExtraAttacks > 0) {
          extras.push(`${1 + me.bakugan.pendingExtraAttacks}x Atk`);
        }
        const suffix = extras.length > 0 ? ` · ${extras.join(' · ')}` : '';
        return isMyCombatTurn
          ? `Your Turn · ${me.bakugan.energy}E${suffix}`
          : `${opp.username}'s Turn`;
      }
      case 'ROUND_OVER':
        return `Round ${state.roundNumber} Complete`;
      case 'MATCH_OVER':
        return state.winnerSeat === mySeat
          ? `Victory · ${me.username}`
          : `Winner · ${opp.username}`;
      default:
        return 'Battle Active';
    }
  })();

  const canThrowGate = state.phase === 'GATE_CARD_PHASE' && !me.hasThrownGateCard;
  const canThrowBall = state.phase === 'BAKUGAN_THROW_PHASE' && !me.hasThrownBakugan;

  return (
    <>
      <ScreenThrowLayer
        active={canThrowGate || canThrowBall}
        mode={canThrowGate ? 'gate' : 'ball'}
        seat={mySeat}
        onAimChange={(vis, ax, az) =>
          onAimChange(vis, canThrowGate ? 'gate' : 'ball', ax, az)
        }
        onReleaseThrow={(ax, az, power) => {
          if (canThrowGate) {
            onSendAction({
              type: 'THROW_GATE_CARD',
              gateCardId: selectedGateCardId,
              aimX: ax,
              aimZ: az,
              power,
            });
          } else if (canThrowBall) {
            onSendAction({
              type: 'THROW_BAKUGAN',
              aimX: ax,
              aimZ: az,
              power,
            });
          }
        }}
      />

      {/* FLOATING LIGHTWEIGHT HEALTH PERCENTAGE BARS TRACKING EACH BAKUGAN */}
      <div
        ref={p1BarRef}
        style={{ opacity: 0 }}
        className="fixed top-0 left-0 z-10 pointer-events-none flex items-center gap-1.5 transition-opacity duration-150 will-change-transform"
      >
        <div className="w-16 sm:w-20 h-1.5 rounded-full bg-white/25 backdrop-blur-sm overflow-hidden shadow-[0_1px_6px_rgba(0,0,0,0.65)]">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${p1Pct}%`,
              backgroundColor:
                p1Pct > 50 ? '#34d399' : p1Pct > 25 ? '#fbbf24' : '#f87171',
            }}
          />
        </div>
        <span className="text-[11px] font-mono-num font-semibold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
          {p1Pct}%
        </span>
        {state.players.p1.bakugan.batShieldCount > 0 && (
          <span className="px-1.5 py-0.5 rounded bg-purple-600/80 border border-purple-300/60 text-[10px] font-mono-num font-bold text-white drop-shadow">
            {state.players.p1.bakugan.batShieldCount * 5} Bats ({state.players.p1.bakugan.batShieldCount})
          </span>
        )}
      </div>

      <div
        ref={p2BarRef}
        style={{ opacity: 0 }}
        className="fixed top-0 left-0 z-10 pointer-events-none flex items-center gap-1.5 transition-opacity duration-150 will-change-transform"
      >
        <div className="w-16 sm:w-20 h-1.5 rounded-full bg-white/25 backdrop-blur-sm overflow-hidden shadow-[0_1px_6px_rgba(0,0,0,0.65)]">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${p2Pct}%`,
              backgroundColor:
                p2Pct > 50 ? '#34d399' : p2Pct > 25 ? '#fbbf24' : '#f87171',
            }}
          />
        </div>
        <span className="text-[11px] font-mono-num font-semibold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
          {p2Pct}%
        </span>
        {state.players.p2.bakugan.batShieldCount > 0 && (
          <span className="px-1.5 py-0.5 rounded bg-purple-600/80 border border-purple-300/60 text-[10px] font-mono-num font-bold text-white drop-shadow">
            {state.players.p2.bakugan.batShieldCount * 5} Bats ({state.players.p2.bakugan.batShieldCount})
          </span>
        )}
      </div>

      {/* MINIMAL TOP CORNER CONTROLS (Health menu removed completely) */}
      <div className="fixed top-3 left-3 right-3 z-20 pointer-events-none flex items-start justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2 text-xs text-white/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
          <span className="font-display font-medium">{phasePrompt}</span>
          {state.phase === 'WAITING_FOR_PLAYERS' && !state.isPracticeBotMatch && (
            <button
              type="button"
              onClick={copyInviteLink}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/40 text-white text-[11px] font-medium whitespace-nowrap shrink-0"
            >
              {copiedInvite ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copiedInvite ? 'Copied' : 'Invite'}</span>
            </button>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 flex-wrap justify-end">
          {(['overview', 'throw', 'combat', 'cinematic'] as CameraPreset[]).map((cam) => (
            <button
              key={cam}
              type="button"
              onClick={() => onCameraPreset(cam)}
              className="hidden sm:inline-flex px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-[11px] text-white capitalize transition-colors whitespace-nowrap shrink-0"
            >
              {cam}
            </button>
          ))}
          {me.bakugan.state === 'OPENED' &&
            getSpeciesMotionProfile(me.bakugan.speciesId).canFly && (
            <button
              type="button"
              onClick={onToggleFlight}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg backdrop-blur-md border text-[11px] transition-colors whitespace-nowrap shrink-0 ${
                isFlying
                  ? 'bg-sky-400/30 border-sky-300/60 text-white'
                  : 'bg-white/15 hover:bg-white/25 border-white/25 text-white'
              }`}
            >
              <Wind className="w-3.5 h-3.5" />
              <span>{isFlying ? 'Land' : 'Fly'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenModelVault}
            className="p-2 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-white"
            title="Custom GLB/GLTF 3D Models"
          >
            <Box className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="p-2 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-white"
            title={muted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onLeaveMatch}
            className="p-2 rounded-lg bg-white/15 hover:bg-red-500/40 backdrop-blur-md border border-white/25 text-white"
            title="Leave Battle"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* FLOATING TOAST FEEDBACK */}
      {toastMessage && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3.5 py-1.5 rounded-lg bg-black/55 backdrop-blur-md border border-white/25 text-xs text-white shadow-lg whitespace-nowrap max-w-[90vw] truncate">
          {toastMessage}
        </div>
      )}

      {/* CENTER-BOTTOM FLOATING PHASE PROMPTS & PROMINENT BATTLE CARDS (No heavy dock container) */}
      {state.phase === 'GATE_CARD_PHASE' && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 pointer-events-auto flex items-center gap-2.5 max-w-[95vw] overflow-x-auto px-2 py-2">
          {Object.values(GATE_CARDS).map((gc) => {
            const active = gc.id === selectedGateCardId;
            const cPal = ELEMENT_COLORS[gc.element];
            return (
              <button
                key={gc.id}
                type="button"
                disabled={me.hasThrownGateCard}
                onClick={() => setSelectedGateCardId(gc.id)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-left whitespace-nowrap shrink-0 border transition-all min-h-[60px] shadow-[0_12px_24px_rgba(0,0,0,0.65)] ${
                  active
                    ? 'bg-white/25 backdrop-blur-md text-white border-white/60 -translate-y-1'
                    : 'bg-black/45 backdrop-blur-md text-slate-200 border-white/20 hover:bg-white/15'
                } ${me.hasThrownGateCard ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <img
                  src="/arena/assets/aistudio/13315098d401e8afc9d6608821964c81__1__03e349d9.jpg"
                  alt={gc.name}
                  className="w-8 h-11 rounded object-cover border border-white/30 shrink-0"
                />
                <div className="flex flex-col">
                  <span className="text-[11px] font-semibold" style={{ color: cPal.glow }}>
                    {gc.element} · +{gc.bonuses[gc.element]}G
                  </span>
                  <span className="text-xs font-display font-bold text-white mt-0.5">
                    {gc.name}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {state.phase === 'BAKUGAN_THROW_PHASE' && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-20 pointer-events-none text-center px-4">
          <span className="text-xs sm:text-sm font-display font-semibold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
            {me.hasThrownBakugan
              ? `${me.bakugan.name} rolling toward Gate Card...`
              : `Swipe anywhere on screen to launch ${me.bakugan.name}`}
          </span>
          <span
            className="ml-2 text-xs font-mono-num font-bold drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]"
            style={{ color: myPalette.glow }}
          >
            {me.bakugan.element}
          </span>
        </div>
      )}

      {state.phase === 'COMBAT_PHASE' && (
        <>
          {/* Recover Previously Played Card Picker (for Card Force) */}
          {pendingRecoverInstanceId && privateView.usedCards.length > 0 && (
            <div className="fixed bottom-[190px] sm:bottom-[215px] left-1/2 -translate-x-1/2 z-40 pointer-events-auto flex flex-col items-center gap-2 px-4 py-3 rounded-2xl bg-[#090e1a]/92 backdrop-blur-md border border-amber-400/50 shadow-2xl max-w-[94vw]">
              <div className="flex items-center justify-between gap-4 w-full">
                <span className="text-xs font-display font-bold text-amber-300">
                  Recover a Previously Played Card
                </span>
                <button
                  type="button"
                  onClick={() => setPendingRecoverInstanceId(null)}
                  className="text-[11px] text-slate-300 hover:text-white px-2 py-0.5 rounded bg-white/10"
                >
                  Cancel
                </button>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto max-w-full py-1">
                {Array.from(new Set(privateView.usedCards)).map((cid) => {
                  const cdef = BATTLE_CARDS[cid];
                  if (!cdef) return null;
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => {
                        onSendAction({
                          type: 'PLAY_BATTLE_CARD',
                          cardInstanceId: pendingRecoverInstanceId,
                          recoverCardId: cid,
                        });
                        setPendingRecoverInstanceId(null);
                      }}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/30 border border-white/30 text-left shrink-0 transition-colors"
                    >
                      {cdef.artworkUrl && (
                        <img
                          src={cdef.artworkUrl}
                          alt={cdef.name}
                          className="w-8 h-10 rounded object-cover border border-white/25 shrink-0"
                        />
                      )}
                      <div className="flex flex-col">
                        <span className="text-xs font-display font-bold text-white whitespace-nowrap">
                          {cdef.name}
                        </span>
                        <span className="text-[10px] text-slate-300 whitespace-nowrap">
                          {cdef.effectSummary}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Center-Bottom Prominent Cards (vanish when Maxus Dragonoid seals all cards) */}
          <div className="fixed bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 z-20 pointer-events-none flex flex-col items-center max-w-[96vw]">
            {me.cardsLocked ? (
              <div className="mb-2 px-4 py-2 rounded-xl bg-red-950/75 backdrop-blur-md border border-orange-400/50 text-xs font-display font-bold text-orange-200 shadow-xl">
                Maxus Dragonoid Active · All Cards Sealed
              </div>
            ) : (
              <>
                {inspectedDef && (
                  <div className="mb-2 px-3 py-1 rounded-lg bg-black/55 backdrop-blur-md border border-white/20 text-[11px] text-white/95 max-w-[88vw] sm:max-w-lg truncate shadow-lg">
                    <strong className="font-display">{inspectedDef.name}</strong> ·{' '}
                    {inspectedDef.description}
                  </div>
                )}

                <div className="pointer-events-auto flex items-end justify-center gap-1.5 sm:gap-2.5 overflow-x-auto max-w-full px-3 pt-6 pb-2">
                  {privateView.hand.map((inst, idx) => (
                    <BattleCardItem
                      key={inst.instanceId}
                      instance={inst}
                      cardIndex={idx}
                      totalCards={privateView.hand.length}
                      canPlay={isMyCombatTurn}
                      playerEnergy={me.bakugan.energy}
                      rareUsedCount={me.rareSpecialUsedCount}
                      usedCardsCount={privateView.usedCards.length}
                      lastDamageTaken={me.bakugan.lastDamageTaken}
                      cardsPlayedThisTurn={me.cardsPlayedThisTurn}
                      multiCardTurnUnlocked={me.multiCardTurnUnlocked}
                      speciesId={me.bakugan.speciesId}
                      onInspectCard={setInspectedCardId}
                      onPlayCard={(cardInstanceId) => {
                        const cardDef = BATTLE_CARDS[inst.cardId];
                        const uniqueUsed = Array.from(new Set(privateView.usedCards));
                        if (cardDef?.recoverPlayedCard && uniqueUsed.length > 1) {
                          setPendingRecoverInstanceId(cardInstanceId);
                          return;
                        }
                        onSendAction({
                          type: 'PLAY_BATTLE_CARD',
                          cardInstanceId,
                          recoverCardId:
                            cardDef?.recoverPlayedCard && uniqueUsed.length === 1
                              ? uniqueUsed[0]
                              : undefined,
                        });
                      }}
                    />
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Standalone Fixed Translucent White Attack & Defend Buttons (No 2-Button Container Menu) */}
          <button
            type="button"
            disabled={!isMyCombatTurn}
            onClick={() => onSendAction({ type: 'COMBAT_STRIKE' })}
            className={`fixed bottom-[174px] lg:bottom-6 right-4 lg:right-6 z-30 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-display font-bold backdrop-blur-md border transition-all min-h-[48px] whitespace-nowrap shadow-[0_8px_24px_rgba(0,0,0,0.3)] ${
              isMyCombatTurn
                ? 'bg-white/22 hover:bg-white/35 active:bg-white/45 border-white/50 text-white cursor-pointer'
                : 'bg-white/10 border-white/20 text-white/45 cursor-not-allowed'
            }`}
          >
            <Swords className="w-4 h-4" />
            <span>{me.bakugan.frozenTurns > 0 ? 'Thaw' : 'Attack'}</span>
          </button>

          <button
            type="button"
            disabled={!isMyCombatTurn}
            onClick={() => onSendAction({ type: 'COMBAT_DEFEND' })}
            className={`fixed bottom-[174px] lg:bottom-[84px] right-[128px] lg:right-6 z-30 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-display font-semibold backdrop-blur-md border transition-all min-h-[48px] whitespace-nowrap shadow-[0_8px_24px_rgba(0,0,0,0.3)] ${
              isMyCombatTurn
                ? 'bg-white/22 hover:bg-white/35 active:bg-white/45 border-white/50 text-white cursor-pointer'
                : 'bg-white/10 border-white/20 text-white/45 cursor-not-allowed'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>Defend</span>
          </button>
        </>
      )}

      {state.phase === 'ROUND_OVER' && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-20 pointer-events-auto flex items-center gap-4 px-5 py-3 rounded-2xl bg-black/55 backdrop-blur-md border border-white/25 shadow-2xl">
          <div className="text-xs sm:text-sm text-white">
            <span className="font-display font-bold">Round {state.roundNumber} Complete</span>
            <span className="ml-2 text-slate-300 font-mono-num">
              {me.roundsWon} - {opp.roundsWon}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSendAction({ type: 'NEXT_ROUND' })}
            className="px-4 py-2 rounded-xl bg-white/25 hover:bg-white/35 border border-white/45 text-white font-semibold text-xs sm:text-sm min-h-[44px] whitespace-nowrap"
          >
            Next Round
          </button>
        </div>
      )}

      {state.phase === 'MATCH_OVER' && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-20 pointer-events-auto flex items-center gap-4 px-5 py-3 rounded-2xl bg-black/55 backdrop-blur-md border border-white/25 shadow-2xl">
          <div className="text-xs sm:text-sm text-white">
            <span className="font-display font-bold">
              {state.winnerSeat === mySeat
                ? `Victory · ${me.username}`
                : `${opp.username} Wins`}
            </span>
            <span className="ml-2 text-slate-300 font-mono-num">
              {me.roundsWon} - {opp.roundsWon}
            </span>
          </div>
          <button
            type="button"
            onClick={onLeaveMatch}
            className="px-4 py-2 rounded-xl bg-white/25 hover:bg-white/35 border border-white/45 text-white font-semibold text-xs sm:text-sm min-h-[44px] whitespace-nowrap"
          >
            Return to Lobby
          </button>
        </div>
      )}

      {state.phase === 'WAITING_FOR_PLAYERS' && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-20 pointer-events-auto flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-black/50 backdrop-blur-md border border-white/25 shadow-xl">
          <span className="text-xs text-white">
            Room <strong className="font-mono-num">{state.roomId}</strong> · Waiting for Player 2
          </span>
          <button
            type="button"
            onClick={copyInviteLink}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/20 hover:bg-white/35 border border-white/40 text-white font-semibold text-xs min-h-[40px] whitespace-nowrap"
          >
            {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedInvite ? 'Copied!' : 'Copy Invite'}</span>
          </button>
        </div>
      )}
    </>
  );
};
