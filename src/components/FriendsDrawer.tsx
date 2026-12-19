import React, { useEffect, useState } from 'react';
import {
  Check,
  Coins,
  Navigation,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CHARACTER_MAP, normalizeCharacterId } from '../game/characters';
import { REALMS } from '../game/worlds/worldRegistry';
import {
  CharacterId,
  FriendMessageRecord,
  FriendRecord,
  FriendRequestRecord,
  PlayerProfile,
  WorldId,
} from '../types/game';

interface FriendsDrawerProps {
  open: boolean;
  selfProfile: PlayerProfile;
  friends: FriendRecord[];
  incomingRequests: FriendRequestRecord[];
  messages: FriendMessageRecord[];
  onSearchPlayers: (
    q: string
  ) => Promise<
    Array<{
      uid: string;
      username: string;
      characterId: CharacterId;
      level: number;
      worldId: WorldId;
      online: boolean;
      posX: number;
      posZ: number;
    }>
  >;
  onSendRequest: (player: { uid: string; username: string }) => Promise<void>;
  onRespondRequest: (req: FriendRequestRecord, action: 'accepted' | 'declined') => Promise<void>;
  onRemoveFriend: (friendshipId: string) => Promise<void>;
  onSendMessage: (
    toUid: string,
    text: string,
    kind: 'chat' | 'emote' | 'gift'
  ) => Promise<void>;
  onTeleportToFriend: (friend: FriendRecord) => void;
  onClose: () => void;
}

const EMOTES = ['👋', '🔥', '🌟', '💎', '⚔️'];

export const FriendsDrawer: React.FC<FriendsDrawerProps> = ({
  open,
  selfProfile,
  friends,
  incomingRequests,
  messages,
  onSearchPlayers,
  onSendRequest,
  onRespondRequest,
  onRemoveFriend,
  onSendMessage,
  onTeleportToFriend,
  onClose,
}) => {
  const [tab, setTab] = useState<'friends' | 'search' | 'requests'>('friends');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<{
      uid: string;
      username: string;
      characterId: CharacterId;
      level: number;
      worldId: WorldId;
      online: boolean;
      posX: number;
      posZ: number;
    }>
  >([]);
  const [searching, setSearching] = useState(false);
  const [sentToUids, setSentToUids] = useState<Record<string, boolean>>({});
  const [selectedFriendUid, setSelectedFriendUid] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');

  useEffect(() => {
    if (!open || tab !== 'search') return;
    let active = true;
    setSearching(true);
    void onSearchPlayers(searchQuery)
      .then((res) => {
        if (active) setSearchResults(res);
      })
      .finally(() => {
        if (active) setSearching(false);
      });
    return () => {
      active = false;
    };
  }, [open, tab, searchQuery, onSearchPlayers]);

  if (!open) return null;

  const activeFriend = friends.find((f) => f.uid === selectedFriendUid) || null;
  const friendIds = new Set(friends.map((f) => f.uid));
  const threadMessages = activeFriend
    ? messages.filter(
        (m) =>
          (m.fromUid === selfProfile.uid && m.toUid === activeFriend.uid) ||
          (m.fromUid === activeFriend.uid && m.toUid === selfProfile.uid)
      )
    : [];

  const handleSendChat = async () => {
    if (!activeFriend || !chatInput.trim()) return;
    const text = chatInput.trim();
    setChatInput('');
    await onSendMessage(activeFriend.uid, text, 'chat');
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-40 flex justify-end bg-slate-950/60 p-3 sm:p-5">
      <div className="flex h-full w-full max-w-md flex-col rounded-2xl border border-amber-400/25 bg-slate-900 p-4 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-amber-400" />
            <h2 className="font-display text-lg font-bold text-white">الأصدقاء والتفاعل</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label="إغلاق قائمة الأصدقاء"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-950 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('friends')}
            className={`rounded-lg py-2 transition ${
              tab === 'friends' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            أصدقائي ({friends.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('search')}
            className={`rounded-lg py-2 transition ${
              tab === 'search' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            بحث عن لاعبين
          </button>
          <button
            type="button"
            onClick={() => setTab('requests')}
            className={`rounded-lg py-2 transition ${
              tab === 'requests' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            الطلبات ({incomingRequests.length})
          </button>
        </div>

        {/* Body */}
        <div className="mt-3 flex flex-1 flex-col overflow-hidden">
          {tab === 'friends' && (
            <div className="flex flex-1 flex-col gap-3 overflow-y-auto pl-1">
              {friends.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-5 text-center text-xs text-slate-400">
                  لا يوجد أصدقاء بعد. استخدم تبويب &quot;بحث عن لاعبين&quot; لإضافة مغامرين والانتقال إلى عوالمهم.
                </div>
              ) : (
                friends.map((f) => {
                  const char = CHARACTER_MAP[normalizeCharacterId(f.characterId)];
                  const realmName = REALMS[f.worldId]?.nameAr || 'اللوبي الأساسي';
                  const isSelected = activeFriend?.uid === f.uid;
                  return (
                    <div
                      key={f.uid}
                      className={`rounded-xl border p-3 transition ${
                        isSelected
                          ? 'border-amber-400/50 bg-slate-950'
                          : 'border-slate-800 bg-slate-950/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={char.imageUrl}
                            alt={f.username}
                            className="h-10 w-10 rounded-lg object-cover"
                          />
                          <div>
                            <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                              <span>{f.username}</span>
                              <span
                                className={`text-[11px] font-normal ${
                                  f.online ? 'text-emerald-400' : 'text-slate-500'
                                }`}
                              >
                                {f.online ? 'متصل' : 'غير متصل'}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400">
                              المستوى {f.level} · {realmName}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onTeleportToFriend(f)}
                            title="الانتقال إلى عالم الصديق"
                            className="flex items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/30"
                          >
                            <Navigation className="h-3.5 w-3.5" />
                            انتقال
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedFriendUid(isSelected ? null : f.uid)
                            }
                            className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                          >
                            دردشة
                          </button>
                          <button
                            type="button"
                            onClick={() => void onRemoveFriend(f.friendshipId)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-950/60 hover:text-rose-300"
                            aria-label="إزالة الصديق"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {isSelected && (
                        <div className="mt-3 border-t border-slate-800 pt-2.5">
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <div className="flex gap-1">
                              {EMOTES.map((em) => (
                                <button
                                  key={em}
                                  type="button"
                                  onClick={() => void onSendMessage(f.uid, em, 'emote')}
                                  className="rounded-lg bg-slate-800 px-2 py-1 text-sm hover:bg-slate-700"
                                >
                                  {em}
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              disabled={selfProfile.coins < 20}
                              onClick={() =>
                                void onSendMessage(f.uid, 'أهدى لك 20 عملة ذهبية!', 'gift')
                              }
                              className="flex items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500/30 disabled:opacity-40"
                            >
                              <Coins className="h-3.5 w-3.5" />
                              إهداء 20
                            </button>
                          </div>

                          <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg bg-slate-900 p-2 text-xs">
                            {threadMessages.length === 0 ? (
                              <div className="py-3 text-center text-slate-500">
                                ابدأ المحادثة مع {f.username}
                              </div>
                            ) : (
                              threadMessages.map((m) => {
                                const mine = m.fromUid === selfProfile.uid;
                                return (
                                  <div
                                    key={m.id}
                                    className={`flex ${mine ? 'justify-start' : 'justify-end'}`}
                                  >
                                    <div
                                      className={`max-w-[85%] rounded-lg px-2.5 py-1.5 ${
                                        m.kind === 'gift'
                                          ? 'bg-amber-500/20 text-amber-200'
                                          : mine
                                            ? 'bg-sky-700/70 text-white'
                                            : 'bg-slate-800 text-slate-200'
                                      }`}
                                    >
                                      {m.text}
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>

                          <div className="mt-2 flex gap-1.5">
                            <input
                              type="text"
                              value={chatInput}
                              onChange={(e) => setChatInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void handleSendChat();
                              }}
                              placeholder="اكتب رسالة..."
                              className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white outline-none focus:border-amber-400"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSendChat()}
                              className="rounded-lg bg-amber-500 px-3 py-1.5 text-slate-950 hover:bg-amber-400"
                              aria-label="إرسال"
                            >
                              <Send className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'search' && (
            <div className="flex flex-1 flex-col gap-3 overflow-hidden">
              <div className="relative">
                <Search className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث باسم اللاعب..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pr-9 pl-3 text-xs text-white outline-none focus:border-amber-400"
                />
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto pl-1">
                {searching ? (
                  <div className="py-6 text-center text-xs text-slate-400">جارٍ البحث...</div>
                ) : searchResults.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    لا توجد نتائج مطابقة حالياً.
                  </div>
                ) : (
                  searchResults.map((p) => {
                    const char = CHARACTER_MAP[normalizeCharacterId(p.characterId)];
                    const alreadyFriend = friendIds.has(p.uid);
                    const sent = sentToUids[p.uid];
                    return (
                      <div
                        key={p.uid}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-2.5"
                      >
                        <div className="flex items-center gap-2.5">
                          <img
                            src={char.imageUrl}
                            alt={p.username}
                            className="h-9 w-9 rounded-lg object-cover"
                          />
                          <div>
                            <div className="text-xs font-bold text-white">{p.username}</div>
                            <div className="text-[11px] text-slate-400">
                              المستوى {p.level} · {REALMS[p.worldId]?.nameAr || 'اللوبي الأساسي'}
                            </div>
                          </div>
                        </div>

                        {alreadyFriend ? (
                          <span className="text-xs font-semibold text-emerald-400">صديق</span>
                        ) : sent ? (
                          <span className="text-xs text-amber-300">تم الإرسال</span>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              setSentToUids((prev) => ({ ...prev, [p.uid]: true }));
                              await onSendRequest({ uid: p.uid, username: p.username });
                            }}
                            className="flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            إضافة
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {tab === 'requests' && (
            <div className="flex-1 space-y-2 overflow-y-auto pl-1">
              {incomingRequests.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-5 text-center text-xs text-slate-400">
                  لا توجد طلبات صداقة واردة.
                </div>
              ) : (
                incomingRequests.map((req) => {
                  const char =
                    CHARACTER_MAP[normalizeCharacterId(req.fromCharacterId)];
                  return (
                    <div
                      key={req.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={char.imageUrl}
                          alt={req.fromUsername}
                          className="h-9 w-9 rounded-lg object-cover"
                        />
                        <div>
                          <div className="text-xs font-bold text-white">{req.fromUsername}</div>
                          <div className="text-[11px] text-slate-400">طلب صداقة</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void onRespondRequest(req, 'accepted')}
                          className="rounded-lg bg-emerald-500 p-1.5 text-slate-950 hover:bg-emerald-400"
                          aria-label="قبول"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onRespondRequest(req, 'declined')}
                          className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:bg-rose-900 hover:text-white"
                          aria-label="رفض"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
