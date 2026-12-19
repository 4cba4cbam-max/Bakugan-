import React from 'react';
import { CheckCircle2, ScrollText, X } from 'lucide-react';
import { QUEST_MAP } from '../game/worlds/worldRegistry';
import { NpcDef, PlayerSave } from '../types/game';

interface NpcDialogueBubbleProps {
  npc: NpcDef | null;
  save: PlayerSave;
  onAcceptQuest: (questId: string) => void;
  onCompleteQuest: (questId: string) => void;
  onClose: () => void;
}

export const NpcDialogueBubble: React.FC<NpcDialogueBubbleProps> = ({
  npc,
  save,
  onAcceptQuest,
  onCompleteQuest,
  onClose,
}) => {
  if (!npc) return null;

  return (
    <div
      dir="rtl"
      className="pointer-events-auto fixed bottom-5 left-1/2 z-30 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 rounded-2xl border border-amber-400/40 bg-slate-950/95 p-4 text-slate-100 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-display text-base font-bold text-amber-300">{npc.nameAr}</span>
            <span className="text-xs text-slate-400">· {npc.roleAr}</span>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-200">{npc.greetingAr}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          aria-label="إغلاق الحوار"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {npc.questIds.length > 0 && (
        <div className="mt-3 space-y-2 border-t border-slate-800 pt-3">
          {npc.questIds.map((qId) => {
            const q = QUEST_MAP[qId];
            if (!q) return null;

            const isCompleted = save.completedQuests.includes(q.id);
            const isActive = save.activeQuests.includes(q.id);

            let progress = 0;
            if (q.targetType === 'discover_worlds') {
              progress = save.discoveredWorlds.length;
            } else if (q.targetType === 'npc_talk') {
              progress = 1;
            } else {
              progress = save.questProgress[q.id] || 0;
            }

            const isReady = isActive && progress >= q.targetCount;

            return (
              <div
                key={q.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <ScrollText className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span className="truncate">{q.titleAr}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {q.descriptionAr} ({Math.min(progress, q.targetCount)}/{q.targetCount}) · +{q.rewardXp} خبرة · +{q.rewardCoins} عملة
                  </div>
                </div>

                {isCompleted ? (
                  <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    مكتملة
                  </span>
                ) : isReady ? (
                  <button
                    type="button"
                    onClick={() => onCompleteQuest(q.id)}
                    className="shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                  >
                    تسليم المكافأة
                  </button>
                ) : isActive ? (
                  <span className="shrink-0 text-xs font-semibold text-amber-300">قيد التنفيذ</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onAcceptQuest(q.id)}
                    className="shrink-0 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
                  >
                    قبول المهمة
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
