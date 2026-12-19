import React, { useState } from 'react';
import { Swords, Users, Box, Plug, ArrowRight } from 'lucide-react';
import { BAKUGAN_SPECIES, ELEMENT_COLORS } from '../shared/catalog.ts';

interface Props {
  initialJoinRoomId?: string;
  onSessionReady: (params: {
    roomId: string;
    sessionToken: string;
    seat: 'p1' | 'p2';
  }) => void;
  onOpenModelVault: () => void;
  onOpenIntegrationModal: () => void;
}

export const BattleLobby: React.FC<Props> = ({
  initialJoinRoomId = '',
  onSessionReady,
  onOpenModelVault,
  onOpenIntegrationModal,
}) => {
  const [username, setUsername] = useState('Brawler One');
  const [selectedBakugan, setSelectedBakugan] = useState('drago-ignis');
  const [joinRoomCode, setJoinRoomCode] = useState(initialJoinRoomId);
  const [tab, setTab] = useState<'create' | 'join'>(initialJoinRoomId ? 'join' : 'create');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (mode: 'multiplayer' | 'practice') => {
    setLoading(true);
    setError(null);
    try {
      const oppChoices = Object.keys(BAKUGAN_SPECIES).filter((id) => id !== selectedBakugan);
      const opponentBakugan = oppChoices[Math.floor(Math.random() * oppChoices.length)];
      const res = await fetch('/api/rooms/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim() || 'Brawler 1',
          selectedBakugan,
          mode,
          opponentBakugan,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not create battle room.');
      } else {
        onSessionReady({
          roomId: data.roomId,
          sessionToken: data.sessionToken,
          seat: data.seat,
        });
      }
    } catch {
      setError('Server connection error.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async () => {
    if (!joinRoomCode.trim()) {
      setError('Enter a valid Room Code to join.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: joinRoomCode.trim().toUpperCase(),
          username: username.trim() || 'Brawler 2',
          selectedBakugan,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to join battle room.');
      } else {
        onSessionReady({
          roomId: data.roomId,
          sessionToken: data.sessionToken,
          seat: data.seat,
        });
      }
    } catch {
      setError('Server connection error.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative z-20 flex flex-col justify-between w-full h-full pointer-events-none p-4 sm:p-6">
      {/* Clean 3-Zone Top Bar */}
      <header className="pointer-events-auto flex items-center justify-between gap-4 px-5 py-3 rounded-xl bg-[#090e1a]/90 border border-slate-800/90 max-w-6xl w-full mx-auto">
        <div className="font-display font-bold text-base sm:text-lg tracking-tight text-white whitespace-nowrap shrink-0">
          Bakugan 3D Battle
        </div>

        <nav className="flex items-center gap-4 text-xs sm:text-sm font-medium text-slate-300">
          <button
            type="button"
            onClick={onOpenModelVault}
            className="inline-flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 py-1.5"
          >
            <Box className="w-4 h-4 text-sky-400" />
            <span>3D GLB Vault</span>
          </button>
          <button
            type="button"
            onClick={onOpenIntegrationModal}
            className="inline-flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 py-1.5"
          >
            <Plug className="w-4 h-4 text-amber-400" />
            <span>Game Integration API</span>
          </button>
        </nav>

        <button
          type="button"
          disabled={loading}
          onClick={() => handleCreate('practice')}
          className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
        >
          Quick Practice
        </button>
      </header>

      {/* Bottom-Anchored Compact Setup Dock (keeps 3D arena center open) */}
      <div className="pointer-events-auto w-full max-w-4xl mx-auto rounded-2xl bg-[#090e1a]/92 border border-slate-700/80 p-4 sm:p-5 shadow-2xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-display font-bold text-white">
              Enter the 3D Arena
            </h1>
            <p className="text-xs text-slate-400">
              Select your Bakugan, throw Gate Cards with real physics, and battle live online.
            </p>
          </div>

          {/* Mode Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => setTab('create')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                tab === 'create'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Create Match
            </button>
            <button
              type="button"
              onClick={() => setTab('join')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                tab === 'join'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Join Room
            </button>
          </div>
        </div>

        {/* Bakugan Roster Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-4 gap-2">
          {Object.values(BAKUGAN_SPECIES).map((sp) => {
            const active = selectedBakugan === sp.id;
            const pal = ELEMENT_COLORS[sp.element];
            return (
              <button
                key={sp.id}
                type="button"
                onClick={() => setSelectedBakugan(sp.id)}
                className={`flex flex-col items-start p-2.5 rounded-xl border text-left transition-colors min-h-[68px] ${
                  active
                    ? 'bg-slate-800/95 border-sky-400'
                    : 'bg-slate-900/80 border-slate-800 hover:border-slate-700'
                }`}
              >
                <span
                  className="text-[11px] font-semibold"
                  style={{ color: pal.glow }}
                >
                  {sp.element}
                </span>
                <span className="text-xs font-display font-bold text-white truncate w-full mt-0.5">
                  {sp.name}
                </span>
                <span className="text-[11px] font-mono-num text-slate-400">
                  {sp.baseGPower}G
                </span>
              </button>
            );
          })}
        </div>

        {/* Name & Action Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Your Brawler Name"
            maxLength={24}
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400 min-h-[44px]"
          />

          {tab === 'create' ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleCreate('multiplayer')}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold transition-colors min-h-[44px] whitespace-nowrap"
              >
                <Users className="w-4 h-4" />
                <span>2-Player Online Room</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleCreate('practice')}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 text-sm font-medium transition-colors min-h-[44px] whitespace-nowrap"
              >
                <Swords className="w-4 h-4 text-amber-400" />
                <span>Solo Practice</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <input
                value={joinRoomCode}
                onChange={(e) => setJoinRoomCode(e.target.value)}
                placeholder="Room ID (e.g. BKG-4F2A)"
                className="w-44 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-mono-num text-white uppercase focus:outline-none focus:border-sky-400 min-h-[44px]"
              />
              <button
                type="button"
                disabled={loading}
                onClick={handleJoin}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold transition-colors min-h-[44px] whitespace-nowrap"
              >
                <span>Join Battle</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="text-xs text-red-400 font-medium">{error}</div>
        )}
      </div>
    </div>
  );
};
