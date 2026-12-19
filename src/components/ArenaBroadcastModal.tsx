import React, { useEffect, useState } from 'react';
import { MonitorPlay, RefreshCw, Swords, Trophy, X } from 'lucide-react';
import { CHARACTER_MAP, normalizeCharacterId } from '../game/characters';
import {
  ArenaScreenMatchSummary,
  ArenaScreensStatePayload,
  BattleScreenDef,
} from '../types/game';

interface ArenaBroadcastModalProps {
  open: boolean;
  screen: BattleScreenDef | null;
  screensState: ArenaScreensStatePayload;
  onRefresh: () => void;
  onClose: () => void;
}

function formatTimer(startedAt: number, nowMs: number): string {
  const sec = Math.max(0, Math.floor((nowMs - startedAt) / 1000));
  const mm = Math.floor(sec / 60)
    .toString()
    .padStart(2, '0');
  const ss = (sec % 60).toString().padStart(2, '0');
  return `${mm}:${ss}`;
}

export const ArenaBroadcastModal: React.FC<ArenaBroadcastModalProps> = ({
  open,
  screen,
  screensState,
  onRefresh,
  onClose,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [spectateMatch, setSpectateMatch] = useState<ArenaScreenMatchSummary | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!open) {
      setSpectateMatch(null);
      return;
    }
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [open]);

  if (!open) return null;

  const { activeMatches, recentMatches, onlineCount } = screensState;

  const handleManualRefresh = () => {
    setRefreshing(true);
    onRefresh();
    setTimeout(() => setRefreshing(false), 600);
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-3 sm:p-5"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-amber-400/35 bg-slate-950 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/35">
              <MonitorPlay className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold text-white sm:text-lg">
                {screen ? screen.labelAr : 'شاشات بث نزالات الساحة'}
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="font-mono-nums">{activeMatches.length} نزال مباشر</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-nums">{recentMatches.length} نتائج أخيرة</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-nums">{onlineCount} متصل في العالم</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleManualRefresh}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold whitespace-nowrap text-slate-200 transition hover:border-amber-400/50 hover:text-amber-300"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>تحديث البث</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold whitespace-nowrap text-slate-200 transition hover:border-rose-400/50 hover:text-white"
              aria-label="إغلاق"
            >
              <X className="h-4 w-4" />
              <span>إغلاق</span>
            </button>
          </div>
        </div>

        {/* Embedded Spectator Frame when Arena provides a spectatorUrl */}
        {spectateMatch?.spectatorUrl && (
          <div className="flex flex-col border-b border-slate-800 bg-black">
            <div className="flex items-center justify-between bg-slate-900 px-4 py-2 text-xs">
              <span className="font-bold text-amber-300">
                بث مباشر: {spectateMatch.players[0].username} × {spectateMatch.players[1].username}
              </span>
              <button
                type="button"
                onClick={() => setSpectateMatch(null)}
                className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-bold whitespace-nowrap text-slate-200 hover:bg-slate-700"
              >
                إغلاق المشغل
              </button>
            </div>
            <iframe
              src={spectateMatch.spectatorUrl}
              title={`Spectate ${spectateMatch.battleRoomId}`}
              className="h-72 w-full border-0 sm:h-96"
              allow="autoplay; fullscreen"
            />
          </div>
        )}

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* Active Matches */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-rose-300">
                النزالات الجارية الآن في ساحة القتال
              </h3>
              <span className="font-mono-nums text-xs text-slate-400">
                {activeMatches.length > 0 ? `${activeMatches.length} غرفة نشطة` : 'لا يوجد نزال جارٍ'}
              </span>
            </div>

            {activeMatches.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs leading-relaxed text-slate-300">
                لا توجد مواجهات قتال جارية حالياً. عندما يلتقي لاعبان في اللوبي ويضغطان على زر
                FIGHT وتبدأ المواجهة في ساحة القتال، سيظهر البث الحي على هذه الشاشات العملاقة فوراً.
              </div>
            ) : (
              <div className="space-y-3">
                {activeMatches.map((m) => {
                  const [p1, p2] = m.players;
                  const c1 = CHARACTER_MAP[normalizeCharacterId(p1.characterId)];
                  const c2 = CHARACTER_MAP[normalizeCharacterId(p2.characterId)];
                  return (
                    <div
                      key={m.battleRoomId}
                      className="rounded-xl border border-rose-500/40 bg-slate-900/85 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5 text-xs">
                        <span className="font-mono-nums font-bold text-rose-300">
                          مباشر · غرفة {m.battleRoomId}
                        </span>
                        <span className="font-mono-nums font-bold text-amber-300">
                          المدة: {formatTimer(m.startedAt, nowMs)}
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-1 items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={c1.imageUrl}
                            alt={p1.username}
                            className="h-11 w-11 shrink-0 rounded-lg object-cover ring-1 ring-white/15"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-white">
                              {p1.username}
                            </div>
                            <div className="truncate text-xs text-slate-300">
                              {p1.bakuganName} · {p1.bakuganAttribute}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-center">
                          <span className="font-display flex items-center gap-1 text-sm font-black text-amber-400">
                            <Swords className="h-4 w-4" />
                            VS
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5 sm:flex-row-reverse sm:text-left">
                          <img
                            src={c2.imageUrl}
                            alt={p2.username}
                            className="h-11 w-11 shrink-0 rounded-lg object-cover ring-1 ring-white/15"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-white">
                              {p2.username}
                            </div>
                            <div className="truncate text-xs text-slate-300">
                              {p2.bakuganName} · {p2.bakuganAttribute}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5">
                        <span className="text-xs text-slate-400">
                          {m.spectatorUrl
                            ? 'يتوفر رابط بث مباشر من ساحة القتال.'
                            : 'المواجهة جارية الآن — يتم تحديث الشاشات تلقائياً عند حسم النتيجة.'}
                        </span>
                        {m.spectatorUrl && (
                          <button
                            type="button"
                            onClick={() => setSpectateMatch(m)}
                            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold whitespace-nowrap text-white transition hover:bg-rose-500"
                          >
                            مشاهدة البث المباشر
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recent Completed Matches */}
          <section className="border-t border-slate-800 pt-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-emerald-300">
                أحدث نتائج النزالات المكتملة
              </h3>
              <span className="font-mono-nums text-xs text-slate-400">
                {recentMatches.length} نتائج مسجلة
              </span>
            </div>

            {recentMatches.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 text-xs text-slate-400">
                لم تكتمل أي مواجهة في هذه الجلسة بعد.
              </div>
            ) : (
              <div className="space-y-2.5">
                {recentMatches.map((m) => {
                  const [p1, p2] = m.players;
                  const p1Won = m.result?.winnerUid === p1.uid;
                  const p2Won = m.result?.winnerUid === p2.uid;
                  const hasRounds =
                    typeof m.result?.p1RoundsWon === 'number' &&
                    typeof m.result?.p2RoundsWon === 'number';
                  return (
                    <div
                      key={m.matchId}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/75 px-4 py-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 font-bold text-white">
                          <span className={p1Won ? 'text-emerald-300' : ''}>{p1.username}</span>
                          <span className="text-slate-500">×</span>
                          <span className={p2Won ? 'text-emerald-300' : ''}>{p2.username}</span>
                          {hasRounds && (
                            <span className="font-mono-nums text-amber-300">
                              ({m.result?.p1RoundsWon} - {m.result?.p2RoundsWon})
                            </span>
                          )}
                        </div>
                        <div className="text-slate-400">
                          {p1.bakuganName} ضد {p2.bakuganName} · غرفة {m.battleRoomId}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 font-bold whitespace-nowrap text-emerald-300">
                        <Trophy className="h-4 w-4 shrink-0 text-amber-400" />
                        <span>
                          {m.result?.winnerUsername
                            ? `الفائز: ${m.result.winnerUsername}`
                            : 'مواجهة مكتملة'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
