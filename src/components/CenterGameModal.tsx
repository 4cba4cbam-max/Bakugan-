import React, { useState } from 'react';
import { Loader2, Swords, User, Users, X } from 'lucide-react';
import { CHARACTER_MAP } from '../game/characters';
import { CharacterId, FriendRecord, RemotePlayer } from '../types/game';

interface OnlineCandidate {
  uid: string;
  username: string;
  characterId: CharacterId;
  level: number;
  isFriend: boolean;
}

interface CenterGameModalProps {
  open: boolean;
  friends: FriendRecord[];
  remotePlayers: RemotePlayer[];
  pendingInviteTo: { inviteId: string; toUid: string; toUsername: string } | null;
  onStartSolo: () => void;
  onInvitePlayer: (candidate: OnlineCandidate) => void;
  onCancelInvite: () => void;
  onClose: () => void;
}

export const CenterGameModal: React.FC<CenterGameModalProps> = ({
  open,
  friends,
  remotePlayers,
  pendingInviteTo,
  onStartSolo,
  onInvitePlayer,
  onCancelInvite,
  onClose,
}) => {
  const [view, setView] = useState<'choice' | 'friends'>('choice');

  if (!open) return null;

  const friendUidSet = new Set(friends.map((f) => f.uid));
  const remoteByUid = new Map(remotePlayers.map((rp) => [rp.uid, rp]));

  const onlineCandidates: OnlineCandidate[] = [];
  const seen = new Set<string>();

  for (const f of friends) {
    const live = remoteByUid.get(f.uid);
    if (f.online || live) {
      seen.add(f.uid);
      onlineCandidates.push({
        uid: f.uid,
        username: live?.username || f.username,
        characterId: 'dan_kuso',
        level: live?.level || f.level,
        isFriend: true,
      });
    }
  }

  for (const rp of remotePlayers) {
    if (seen.has(rp.uid)) continue;
    seen.add(rp.uid);
    onlineCandidates.push({
      uid: rp.uid,
      username: rp.username,
      characterId: 'dan_kuso',
      level: rp.level,
      isFriend: friendUidSet.has(rp.uid),
    });
  }

  const danMeta = CHARACTER_MAP.dan_kuso;

  return (
    <div
      dir="rtl"
      className="pointer-events-auto fixed bottom-5 left-1/2 z-30 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-2xl border border-amber-400/45 bg-slate-950/95 p-4 text-slate-100 shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
            <Swords className="h-5 w-5" />
          </div>
          <div>
            <div className="font-display text-base font-extrabold text-amber-300">
              منتصف الساحة · بوابة القتال
            </div>
            <div className="text-xs text-slate-300">
              اختر نمط اللعب للانتقال مباشرة إلى ساحة باكوغان
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setView('choice');
            onClose();
          }}
          className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          aria-label="إغلاق"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {pendingInviteTo ? (
        <div className="mt-4 rounded-xl border border-sky-400/35 bg-sky-950/40 p-3.5 text-center">
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-sky-300" />
          <div className="mt-2 text-sm font-bold text-white">
            بانتظار قبول {pendingInviteTo.toUsername}...
          </div>
          <p className="mt-1 text-xs text-slate-300">
            تم إرسال دعوة اللعب الزوجي للدخول معاً إلى ساحة القتال
          </p>
          <button
            type="button"
            onClick={onCancelInvite}
            className="mt-3 rounded-lg bg-slate-800 px-3.5 py-1.5 text-xs font-bold text-slate-200 transition hover:bg-slate-700"
          >
            إلغاء الدعوة
          </button>
        </div>
      ) : view === 'choice' ? (
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onStartSolo}
            className="flex flex-col items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-3.5 text-center transition hover:border-amber-400 hover:bg-amber-500/25"
          >
            <User className="h-6 w-6 text-amber-300" />
            <span className="font-display text-sm font-extrabold text-white">لعب فردي</span>
            <span className="text-[11px] text-slate-300">دخول مباشر إلى ساحة القتال</span>
          </button>

          <button
            type="button"
            onClick={() => setView('friends')}
            className="flex flex-col items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-3.5 text-center transition hover:border-sky-400 hover:bg-sky-500/25"
          >
            <Users className="h-6 w-6 text-sky-300" />
            <span className="font-display text-sm font-extrabold text-white">لعب زوجي</span>
            <span className="text-[11px] text-slate-300">
              {onlineCandidates.length > 0
                ? `${onlineCandidates.length} متاح للمواجهة الآن`
                : 'ادعُ صديقاً للقتال معاً'}
            </span>
          </button>
        </div>
      ) : (
        <div className="mt-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-sky-300">اختر لاعباً للعب الزوجي:</span>
            <button
              type="button"
              onClick={() => setView('choice')}
              className="text-xs font-semibold text-slate-400 hover:text-white"
            >
              رجوع
            </button>
          </div>

          {onlineCandidates.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 text-center text-xs text-slate-300">
              لا يوجد لاعبون متصلون في الخادم حالياً للعب الزوجي. يمكنك فتح اللعبة من جهاز آخر، أو الدخول في اللعب الفردي مباشرة.
              <div className="mt-3">
                <button
                  type="button"
                  onClick={onStartSolo}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  <Swords className="h-3.5 w-3.5" />
                  دخول لعب فردي الآن
                </button>
              </div>
            </div>
          ) : (
            <div className="max-h-48 space-y-2 overflow-y-auto pl-1">
              {onlineCandidates.map((c) => (
                <div
                  key={c.uid}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/90 p-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <img
                      src={danMeta.imageUrl}
                      alt={c.username}
                      className="h-9 w-9 rounded-lg object-cover ring-1 ring-sky-400/30"
                    />
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                        <span>{c.username}</span>
                        {c.isFriend && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-300">
                            صديق
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        المستوى {c.level} · متصل الآن
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onInvitePlayer(c)}
                    className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-sky-400"
                  >
                    دعوة زوجي
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
