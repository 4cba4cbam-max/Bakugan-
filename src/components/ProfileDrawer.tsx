import React from 'react';
import { LogOut, ShieldCheck, Volume2, VolumeX, X, Compass } from 'lucide-react';
import { CHARACTER_MAP, normalizeCharacterId } from '../game/characters';
import { REALMS } from '../game/worlds/worldRegistry';
import { PlayerProfile, PlayerSave } from '../types/game';

interface ProfileDrawerProps {
  open: boolean;
  profile: PlayerProfile;
  save: PlayerSave;
  lastSavedAt: string | null;
  muted: boolean;
  anonymousDisabledHint?: boolean;
  linkingGoogle: boolean;
  onToggleMute: () => void;
  onLinkGoogle: () => void;
  onReturnToLobby: () => void;
  onLogout: () => void;
  onClose: () => void;
}

export const ProfileDrawer: React.FC<ProfileDrawerProps> = ({
  open,
  profile,
  save,
  lastSavedAt,
  muted,
  anonymousDisabledHint,
  linkingGoogle,
  onToggleMute,
  onLinkGoogle,
  onReturnToLobby,
  onLogout,
  onClose,
}) => {
  if (!open) return null;

  const char = CHARACTER_MAP[normalizeCharacterId(profile.characterId)];
  const totalRealms = Object.keys(REALMS).length;
  const currentRealm = REALMS[profile.worldId];

  return (
    <div dir="rtl" className="fixed inset-0 z-40 flex justify-start bg-slate-950/60 p-3 sm:p-5">
      <div className="flex h-full w-full max-w-sm flex-col rounded-2xl border border-amber-400/25 bg-slate-900 p-4 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h2 className="font-display text-lg font-bold text-white">الملف والحفظ التلقائي</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label="إغلاق الملف"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          <img
            src={char.imageUrl}
            alt={char.nameAr}
            className="h-14 w-14 rounded-xl object-cover ring-2 ring-amber-400/40"
          />
          <div>
            <div className="font-display text-base font-bold text-white">{profile.username}</div>
            <div className="text-xs text-amber-300">
              {char.nameAr} · {char.titleAr}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              {profile.isGuest ? 'حساب ضيف (كوست)' : 'مرتبط بحساب كوكل'}
            </div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="text-slate-400">المستوى والخبرة</div>
            <div className="font-mono-nums mt-1 text-sm font-bold text-white">
              Lv.{profile.level} · {profile.xp} XP
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="text-slate-400">العملات والعوالم</div>
            <div className="font-mono-nums mt-1 text-sm font-bold text-amber-300">
              {profile.coins} عملة · {save.discoveredWorlds.length}/{totalRealms}
            </div>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
          <div className="text-slate-400">الموقع الحالي</div>
          <div className="mt-1 font-bold text-emerald-300">
            {currentRealm?.nameAr || 'اللوبي الأساسي'}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            آخر حفظ تلقائي: {lastSavedAt || 'جارٍ التزامن...'}
          </div>
        </div>

        {profile.worldId !== 'lobby' && (
          <button
            type="button"
            onClick={() => {
              onReturnToLobby();
              onClose();
            }}
            className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25"
          >
            <Compass className="h-4 w-4" />
            العودة السريعة إلى اللوبي الأساسي
          </button>
        )}

        {profile.isGuest && (
          <div className="mt-3 rounded-xl border border-sky-500/30 bg-sky-950/30 p-3 text-xs">
            <p className="text-slate-200">
              اربط حساب الضيف بحساب كوكل لحفظ تقدمك عبر الأجهزة بشكل دائم.
            </p>
            <button
              type="button"
              disabled={linkingGoogle}
              onClick={onLinkGoogle}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-white px-3 py-2 text-xs font-bold text-slate-900 transition hover:bg-slate-100 disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4 text-amber-600" />
              {linkingGoogle ? 'جارٍ الربط...' : 'ربط الحساب بكوكل الآن'}
            </button>
            {anonymousDisabledHint && (
              <p className="mt-2 text-[11px] text-slate-400">
                ملاحظة: تسجيل الضيف السحابي عبر Firebase يحتاج تفعيل Anonymous Sign-in من وحدة تحكم Firebase؛ تقدمك محفوظ تلقائياً على الخادم حالياً.
              </p>
            )}
          </div>
        )}

        <div className="mt-auto space-y-2 pt-4">
          <button
            type="button"
            onClick={onToggleMute}
            className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <span>المؤثرات الصوتية</span>
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-950/40 px-4 py-2.5 text-xs font-bold text-rose-200 transition hover:bg-rose-900/50"
          >
            <LogOut className="h-4 w-4" />
            تسجيل الخروج
          </button>
        </div>
      </div>
    </div>
  );
};
