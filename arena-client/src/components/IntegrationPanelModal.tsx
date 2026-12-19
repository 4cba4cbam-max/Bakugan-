import React, { useState } from 'react';
import { X, Copy, Check, ExternalLink } from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
  onLaunchSessionUrl: (sessionToken: string, roomId: string) => void;
}

export const IntegrationPanelModal: React.FC<Props> = ({
  open,
  onClose,
  onLaunchSessionUrl,
}) => {
  const [p1Name, setP1Name] = useState('Dan Kuso');
  const [p2Name, setP2Name] = useState('Shun Kazami');
  const [p1Bakugan, setP1Bakugan] = useState('drago-ignis');
  const [p2Bakugan, setP2Bakugan] = useState('zephyr-falcon');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    battleRoomId: string;
    player1LaunchUrl: string;
    player2LaunchUrl: string;
    player1SessionToken: string;
    player2SessionToken: string;
    resultEndpoint: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  if (!open) return null;

  const createIntegrationSession = async () => {
    setLoading(true);
    setError(null);
    try {
      const roomId = `EXT-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      const res = await fetch('/api/integration/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          battleRoomId: roomId,
          player1: {
            playerId: 'ext-player-1',
            username: p1Name.trim() || 'Player 1',
            authToken: `tok-p1-${Date.now()}`,
            selectedBakugan: p1Bakugan,
          },
          player2: {
            playerId: 'ext-player-2',
            username: p2Name.trim() || 'Player 2',
            authToken: `tok-p2-${Date.now()}`,
            selectedBakugan: p2Bakugan,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to create integration session.');
      } else {
        setResult(data);
      }
    } catch {
      setError('Network error while creating session.');
    } finally {
      setLoading(false);
    }
  };

  const copyText = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 1500);
  };

  const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-[#0c1220] border border-slate-700/80 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-lg font-display font-bold text-white">
              External Game Integration API
            </h2>
            <p className="text-xs text-slate-400">
              Connect your existing Google AI Studio game without requiring players to register or log in again.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Close integration panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scroll p-5 space-y-5 text-xs">
          <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 space-y-2">
            <div className="font-display font-semibold text-sm text-white">
              1. Create Match Session from Your Existing Game Backend
            </div>
            <p className="text-slate-400 leading-relaxed">
              Send a server-to-server <code className="text-sky-300">POST {baseUrl}/api/integration/sessions</code> request with header <code className="text-sky-300">x-integration-key</code> (matching <code className="text-slate-200">INTEGRATION_API_SECRET</code> in Secrets) and both players&apos; payloads:
            </p>
            <pre className="p-3 rounded-lg bg-[#070a12] border border-slate-800 text-[11px] text-slate-300 overflow-x-auto font-mono-num">
{`{
  "battleRoomId": "MATCH-9042",
  "callbackUrl": "https://your-existing-game.run.app/api/battle-result",
  "player1": {
    "playerId": "u101", "username": "Dan", "authToken": "...",
    "selectedBakugan": "drago-ignis", "selectedCards": ["energy-core-surge", ...]
  },
  "player2": {
    "playerId": "u204", "username": "Shun", "authToken": "...",
    "selectedBakugan": "zephyr-falcon", "selectedCards": ["freeze-cryo-lock", ...]
  }
}`}
            </pre>
            <p className="text-slate-400 leading-relaxed">
              The response returns signed <code className="text-emerald-300">player1LaunchUrl</code> and <code className="text-emerald-300">player2LaunchUrl</code> links plus <code className="text-sky-300">GET /api/integration/sessions/:roomId/result</code> for retrieving the HMAC-signed winner payload.
            </p>
          </div>

          <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
            <div className="font-display font-semibold text-sm text-white">
              2. Live Handshake Simulator (Test 2-Player Launch Links)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-2">
                <label className="block text-slate-400">Player 1 Username</label>
                <input
                  value={p1Name}
                  onChange={(e) => setP1Name(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#070a12] border border-slate-700 text-white"
                />
                <select
                  value={p1Bakugan}
                  onChange={(e) => setP1Bakugan(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#070a12] border border-slate-700 text-white"
                >
                  <option value="drago-ignis">Drago Ignis (Pyrus)</option>
                  <option value="hydra-tide">Hydra Tide (Aquos)</option>
                  <option value="lumina-knight">Tigrerra (Haos)</option>
                  <option value="shadow-reaper">Void Reaper (Darkus)</option>
                  <option value="zephyr-falcon">Zephyr Falcon (Ventus)</option>
                  <option value="titan-golem">Titan Colossus (Subterra)</option>
                  <option value="darkus-percival">Percival (Darkus)</option>
                  <option value="silent-naga">Naga (Haos)</option>
                  <option value="ventus-skyress">Storm Skyress (Ventus)</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="block text-slate-400">Player 2 Username</label>
                <input
                  value={p2Name}
                  onChange={(e) => setP2Name(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#070a12] border border-slate-700 text-white"
                />
                <select
                  value={p2Bakugan}
                  onChange={(e) => setP2Bakugan(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#070a12] border border-slate-700 text-white"
                >
                  <option value="zephyr-falcon">Zephyr Falcon (Ventus)</option>
                  <option value="shadow-reaper">Void Reaper (Darkus)</option>
                  <option value="drago-ignis">Drago Ignis (Pyrus)</option>
                  <option value="hydra-tide">Hydra Tide (Aquos)</option>
                  <option value="lumina-knight">Tigrerra (Haos)</option>
                  <option value="titan-golem">Titan Colossus (Subterra)</option>
                  <option value="darkus-percival">Percival (Darkus)</option>
                  <option value="silent-naga">Naga (Haos)</option>
                  <option value="ventus-skyress">Storm Skyress (Ventus)</option>
                </select>
              </div>
            </div>

            {error && <div className="text-red-400">{error}</div>}

            <button
              type="button"
              disabled={loading}
              onClick={createIntegrationSession}
              className="px-4 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold transition-colors"
            >
              {loading ? 'Provisioning Session...' : 'Generate Dual Launch Session'}
            </button>

            {result && (
              <div className="mt-3 p-3 rounded-lg bg-[#070a12] border border-emerald-500/40 space-y-2.5">
                <div className="text-emerald-300 font-semibold">
                  Room Ready: {result.battleRoomId}
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onLaunchSessionUrl(result.player1SessionToken, result.battleRoomId)
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 text-sky-200 border border-sky-500/40 font-medium"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Enter Here as {p1Name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText('p2url', result.player2LaunchUrl)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-medium"
                  >
                    {copiedField === 'p2url' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {copiedField === 'p2url'
                        ? 'Copied Player 2 URL!'
                        : `Copy ${p2Name} URL (Open in 2nd Tab)`}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
