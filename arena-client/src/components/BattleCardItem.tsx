import React, { useRef, useState } from 'react';
import { BATTLE_CARDS, ELEMENT_COLORS } from '../shared/catalog.ts';
import type { CardInstance } from '../shared/types.ts';
import { CardArtwork } from './CardArtwork.tsx';

interface Props {
  instance: CardInstance;
  cardIndex?: number;
  totalCards?: number;
  canPlay: boolean;
  playerEnergy: number;
  rareUsedCount: number;
  usedCardsCount?: number;
  lastDamageTaken?: number;
  cardsPlayedThisTurn?: number;
  multiCardTurnUnlocked?: boolean;
  speciesId: string;
  onPlayCard: (instanceId: string) => void;
  onInspectCard: (cardId: string | null) => void;
}

const RARITY_BORDER: Record<string, string> = {
  Common: 'border-slate-400/70',
  Rare: 'border-sky-400/90',
  Epic: 'border-purple-400/95',
  Legendary: 'border-amber-300',
};

export const BattleCardItem: React.FC<Props> = ({
  instance,
  cardIndex = 0,
  totalCards = 1,
  canPlay,
  playerEnergy,
  rareUsedCount,
  usedCardsCount = 0,
  lastDamageTaken = 0,
  cardsPlayedThisTurn = 0,
  multiCardTurnUnlocked = false,
  speciesId,
  onPlayCard,
  onInspectCard,
}) => {
  const def = BATTLE_CARDS[instance.cardId];
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [hovered, setHovered] = useState(false);
  const startPos = useRef<{ x: number; y: number } | null>(null);

  if (!def) return null;

  const palette = ELEMENT_COLORS[def.element];
  const enoughEnergy = playerEnergy >= def.energyCost;
  const limitReached = Boolean(def.matchLimit && rareUsedCount >= def.matchLimit);
  const wrongSpecies = Boolean(def.requiredSpeciesId && def.requiredSpeciesId !== speciesId);
  const noUsedCard = Boolean(def.recoverPlayedCard && usedCardsCount === 0);
  const noHitToReflect = Boolean(def.reflectLastDamage && lastDamageTaken <= 0);
  const turnLimitReached = Boolean(
    !def.allowMultiCardTurn && !multiCardTurnUnlocked && cardsPlayedThisTurn >= 1,
  );
  const playable =
    canPlay &&
    enoughEnergy &&
    !limitReached &&
    !wrongSpecies &&
    !noUsedCard &&
    !noHitToReflect &&
    !turnLimitReached;

  const centerOffset = cardIndex - (totalCards - 1) / 2;
  const idleRotate = centerOffset * 2.4;
  const idleLift = Math.abs(centerOffset) * 3;

  const handlePointerDown = (e: React.PointerEvent) => {
    onInspectCard(def.id);
    if (!playable) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    startPos.current = { x: e.clientX, y: e.clientY };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging || !startPos.current) return;
    setDragOffset({
      x: e.clientX - startPos.current.x,
      y: Math.min(20, e.clientY - startPos.current.y),
    });
  };

  const handlePointerUp = () => {
    if (!dragging) return;
    setDragging(false);
    if (dragOffset.y <= -64 && playable) {
      onPlayCard(instance.instanceId);
    }
    setDragOffset({ x: 0, y: 0 });
    startPos.current = null;
  };

  const transformStyle = dragging
    ? `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0) scale(1.08)`
    : hovered && playable
      ? 'translate3d(0, -18px, 0) scale(1.08) rotate(0deg)'
      : `translate3d(0, ${idleLift}px, 0) rotate(${idleRotate}deg)`;

  return (
    <div
      role="button"
      tabIndex={0}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={() => playable && onPlayCard(instance.instanceId)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && playable) {
          onPlayCard(instance.instanceId);
        }
      }}
      style={{
        transform: transformStyle,
        touchAction: 'none',
        zIndex: dragging ? 40 : hovered ? 30 : 10 + cardIndex,
        boxShadow: hovered && playable
          ? `0 22px 40px rgba(0,0,0,0.88), 0 0 26px ${palette.glow}55, inset 0 1px 0 rgba(255,255,255,0.4)`
          : '0 14px 30px rgba(0,0,0,0.82), inset 0 1px 0 rgba(255,255,255,0.28)',
      }}
      className={`group relative overflow-hidden flex flex-col justify-between w-[106px] sm:w-[132px] h-[154px] sm:h-[184px] rounded-xl border-2 p-2 select-none shrink-0 transition-transform duration-150 ring-1 ring-white/25 ${
        RARITY_BORDER[def.rarity]
      } ${
        playable
          ? 'bg-gradient-to-b from-[#1a2642] via-[#0d1424] to-[#060a14] cursor-grab active:cursor-grabbing'
          : 'bg-[#090e1a]/92 opacity-65 cursor-not-allowed'
      }`}
    >
      {/* Subtle holographic foil sweep */}
      <div
        className="pointer-events-none absolute inset-0 opacity-25 group-hover:opacity-45 transition-opacity"
        style={{
          background: `linear-gradient(125deg, transparent 22%, ${palette.glow}22 48%, rgba(255,255,255,0.16) 52%, transparent 74%)`,
        }}
      />

      {/* Top Row: Rarity + Energy Cost */}
      <div className="relative z-10 flex items-center justify-between gap-1 text-[10px] font-mono-num">
        <span
          className="font-bold tracking-tight truncate uppercase"
          style={{ color: palette.glow }}
        >
          {def.rarity}
        </span>
        <span className="px-1.5 py-0.5 rounded-md bg-slate-950/85 text-sky-200 font-bold border border-white/25 shadow-inner">
          {def.energyCost}E
        </span>
      </div>

      {/* Artwork Window */}
      <div
        className="relative z-10 w-full h-[62px] sm:h-[78px] rounded-lg overflow-hidden border my-1 shadow-[inset_0_1px_4px_rgba(0,0,0,0.8)]"
        style={{ borderColor: `${palette.glow}66` }}
      >
        <CardArtwork
          element={def.element}
          category={def.category}
          artworkUrl={def.artworkUrl}
          alt={def.name}
        />
      </div>

      {/* Name & Effect */}
      <div className="relative z-10 flex flex-col gap-0.5">
        <div className="text-[10px] sm:text-xs font-display font-bold text-white leading-tight truncate drop-shadow">
          {def.name}
        </div>
        <div
          className="text-[9px] sm:text-[10px] font-semibold leading-tight truncate font-mono-num"
          style={{ color: palette.glow }}
        >
          {def.effectSummary}
        </div>
      </div>

      {/* Quick Tap Throw Button */}
      <button
        type="button"
        disabled={!playable}
        onClick={(e) => {
          e.stopPropagation();
          if (playable) onPlayCard(instance.instanceId);
        }}
        className={`relative z-10 mt-1 w-full py-1 rounded-md text-[10px] font-bold tracking-wide transition-colors min-h-[24px] ${
          playable
            ? 'bg-white/20 hover:bg-white/35 text-white border border-white/45 shadow-sm'
            : 'bg-slate-800/75 text-slate-400 border border-slate-700/50'
        }`}
      >
        {wrongSpecies
          ? def.requiredSpeciesId === 'zephyr-falcon'
            ? 'Ingram Only'
            : def.requiredSpeciesId === 'darkus-percival'
              ? 'Percival Only'
              : 'Drago Only'
          : noUsedCard
            ? 'No Used Card'
            : noHitToReflect
              ? 'No Hit Taken'
              : limitReached
                ? 'Limit Used'
                : turnLimitReached
                  ? '1 Card / Turn'
                  : !enoughEnergy
                    ? 'Low Energy'
                    : dragging && dragOffset.y <= -64
                      ? 'Release'
                      : 'Cast'}
      </button>
    </div>
  );
};
