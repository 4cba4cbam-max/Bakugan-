import React from 'react';
import { CheckCircle2, Compass, ScrollText, X } from 'lucide-react';
import { ALL_QUESTS, REALMS } from '../game/worlds/worldRegistry';
import { PlayerSave, WorldId } from '../types/game';

interface QuestsDrawerProps {
  open: boolean;
  currentWorldId: WorldId;
  save: PlayerSave;
  trackedQuestId: string | null;
  onSelectTrack: (questId: string | null) => void;
  onAcceptQuest: (questId: string) => void;
  onClose: () => void;
}

export const QuestsDrawer: React.FC<QuestsDrawerProps> = ({
  open,
  currentWorldId,
  save,
  trackedQuestId,
  onSelectTrack,
  onAcceptQuest,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div dir="rtl" className="fixed inset-0 z-40 flex justify-end bg-slate-950/60 p-3 sm:p-5">
      <div className="flex h-full w-full max-w-md flex-col rounded-2xl border border-amber-400/25 bg-slate-900 p-4 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <ScrollText className="h-5 w-5 text-amber-400" />
            <h2 className="font-display text-lg font-bold text-white">سجل المهام والعوالم</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label="إغلاق سجل المهام"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pl-1">
          {ALL_QUESTS.map((q) => {
            const isCompleted = save.completedQuests.includes(q.id);
            const isActive = save.activeQuests.includes(q.id);
            const isTracked = trackedQuestId === q.id;
            const realm = REALMS[q.worldId];

            let progress = 0;
            if (q.targetType === 'discover_worlds') {
              progress = save.discoveredWorlds.length;
            } else if (q.targetType === 'npc_talk') {
              progress = isCompleted ? 1 : 0;
            } else {
              progress = save.questProgress[q.id] || 0;
            }

            return (
              <div
                key={q.id}
                className={`rounded-xl border p-3 transition ${
                  isCompleted
                    ? 'border-emerald-500/30 bg-emerald-950/20'
                    : isTracked
                      ? 'border-amber-400/60 bg-amber-500/10'
                      : 'border-slate-800 bg-slate-950/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-white">
                        {q.titleAr}
                      </span>
                      <span className="text-[11px] font-semibold text-amber-300">
                        · {realm?.nameAr || q.categoryLabelAr}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">
                      {q.descriptionAr}
                    </p>
                  </div>
                  {isCompleted && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />}
                </div>

                <div className="mt-2.5 flex items-center justify-between text-xs">
                  <span className="font-mono-nums text-slate-400">
                    التقدم: {Math.min(progress, q.targetCount)} / {q.targetCount} · +{q.rewardXp} XP · +{q.rewardCoins} عملة
                  </span>

                  <div className="flex items-center gap-2">
                    {!isCompleted && !isActive && (
                      <button
                        type="button"
                        onClick={() => onAcceptQuest(q.id)}
                        className="rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-bold text-slate-950 hover:bg-amber-400"
                      >
                        تفعيل
                      </button>
                    )}
                    {!isCompleted && isActive && q.worldId === currentWorldId && (
                      <button
                        type="button"
                        onClick={() => onSelectTrack(isTracked ? null : q.id)}
                        className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                          isTracked
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        <Compass className="h-3.5 w-3.5" />
                        {isTracked ? 'متتبعة' : 'توجيه'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
