import { useCallback, useEffect, useRef, useState } from 'react';
import { BattleHud } from './components/BattleHud.tsx';
import { BattleLobby } from './components/BattleLobby.tsx';
import { IntegrationPanelModal } from './components/IntegrationPanelModal.tsx';
import { ModelVaultModal } from './components/ModelVaultModal.tsx';
import {
  ArenaSceneController,
  type CameraPreset,
  type MonsterScreenOverlay,
} from './game/ArenaScene.ts';
import { audioEngine } from './game/AudioEngine.ts';
import type {
  BattleEventBroadcast,
  BattleRoomPublicState,
  ClientActionPayload,
  PlayerSeat,
  PrivatePlayerView,
} from './shared/types.ts';

interface ActiveSession {
  roomId: string;
  sessionToken: string;
  seat: PlayerSeat;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<ArenaSceneController | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const latestStateRef = useRef<BattleRoomPublicState | null>(null);
  const overlayCallbackRef = useRef<
    ((overlays: Record<PlayerSeat, MonsterScreenOverlay>) => void) | null
  >(null);

  const [session, setSession] = useState<ActiveSession | null>(null);
  const [battleState, setBattleState] = useState<BattleRoomPublicState | null>(null);
  const [privateView, setPrivateView] = useState<PrivatePlayerView | null>(null);
  const [initialJoinRoomId, setInitialJoinRoomId] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [modelVaultOpen, setModelVaultOpen] = useState(false);
  const [integrationModalOpen, setIntegrationModalOpen] = useState(false);
  const [isFlying, setIsFlying] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Initialize Three.js 3D Arena once inside isolated ref container
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;
    const controller = new ArenaSceneController(container, setContextLost);
    controller.setMonsterOverlayCallback((overlays) => {
      overlayCallbackRef.current?.(overlays);
    });
    sceneRef.current = controller;

    return () => {
      controller.setMonsterOverlayCallback(undefined);
      controller.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Auto-authenticate from URL parameters when launched by External Google AI Studio Game or Invite Link
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const joinRoom = params.get('joinRoom');
    if (joinRoom) {
      setInitialJoinRoomId(joinRoom.toUpperCase());
      return;
    }

    const sessionParam = params.get('session');
    const roomId = params.get('roomId');
    const playerId = params.get('playerId');
    const token = params.get('token');

    if (sessionParam) {
      void fetch('/api/integration/verify-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session: sessionParam }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.authenticated) {
            setSession({
              roomId: data.roomId,
              sessionToken: data.sessionToken,
              seat: data.seat,
            });
          } else {
            showToast(data.error || 'Session link expired.');
          }
        })
        .catch(() => showToast('Failed to verify battle session.'));
    } else if (roomId && playerId && token) {
      void fetch('/api/integration/verify-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId, playerId, authToken: token }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.authenticated) {
            setSession({
              roomId: data.roomId,
              sessionToken: data.sessionToken,
              seat: data.seat,
            });
          } else {
            showToast(data.error || 'External token verification failed.');
          }
        })
        .catch(() => showToast('Failed to connect external player session.'));
    }
  }, [showToast]);

  // Connect & Auto-Reconnect WebSocket when session is active
  useEffect(() => {
    if (!session) return;

    sceneRef.current?.setMySeat(session.seat);
    let closedByUser = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/arena-ws?session=${encodeURIComponent(session.sessionToken)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'ROOM_STATE') {
            latestStateRef.current = msg.state;
            setBattleState(msg.state);
            setPrivateView(msg.privateView);
            sceneRef.current?.syncState(msg.state);
            if (msg.state.players?.[session.seat]?.bakugan?.state !== 'OPENED') {
              setIsFlying(false);
            }

            // If match ended, fetch & post signed result to parent window for seamless external game integration
            if (msg.state.phase === 'MATCH_OVER' && window.parent !== window) {
              void fetch(`/api/integration/sessions/${encodeURIComponent(msg.state.roomId)}/result`)
                .then((r) => r.json())
                .then((res) => {
                  if (res.completed && res.result) {
                    window.parent.postMessage(
                      { type: 'BAKUGAN_BATTLE_RESULT', result: res.result },
                      '*',
                    );
                  }
                })
                .catch(() => {});
            }
          } else if (msg.type === 'BATTLE_EVENT') {
            const event = msg.event as BattleEventBroadcast;
            if (latestStateRef.current) {
              sceneRef.current?.handleBattleEvent(event, latestStateRef.current);
            }
            if (event.message) {
              showToast(event.message);
            }
          } else if (msg.type === 'ACTION_ERROR' || msg.type === 'AUTH_ERROR') {
            showToast(msg.message);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (!closedByUser) {
          reconnectTimer = setTimeout(connect, 1500);
        }
      };
    };

    connect();

    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [session, showToast]);

  const sendAction = useCallback((action: Omit<ClientActionPayload, 'actionId'>) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      showToast('Reconnecting to battle server...');
      return;
    }
    const payload: ClientActionPayload = {
      ...action,
      actionId: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    };
    ws.send(JSON.stringify(payload));
  }, [showToast]);

  const handleLeaveMatch = () => {
    wsRef.current?.close();
    wsRef.current = null;
    setSession(null);
    setBattleState(null);
    setPrivateView(null);
    latestStateRef.current = null;
    window.history.replaceState({}, '', '/');
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#07090f]">
      {/* Dedicated Isolated 3D WebGL Viewport */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="3D Bakugan Battle Arena"
      />

      {contextLost && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#07090f]/95 text-center p-6">
          <div className="max-w-sm space-y-2">
            <h2 className="text-lg font-display font-bold text-white">
              3D Graphics Context Paused
            </h2>
            <p className="text-xs text-slate-400">
              Restoring WebGL battle arena renderer...
            </p>
          </div>
        </div>
      )}

      {/* Lobby or Active Battle HUD */}
      {!session || !battleState || !privateView ? (
        <BattleLobby
          initialJoinRoomId={initialJoinRoomId}
          onSessionReady={(s) => setSession(s)}
          onOpenModelVault={() => setModelVaultOpen(true)}
          onOpenIntegrationModal={() => setIntegrationModalOpen(true)}
        />
      ) : (
        <BattleHud
          state={battleState}
          privateView={privateView}
          mySeat={session.seat}
          muted={muted}
          onToggleMute={() => {
            audioEngine.muted = !muted;
            setMuted(!muted);
          }}
          onCameraPreset={(preset: CameraPreset) =>
            sceneRef.current?.setCameraPreset(preset)
          }
          onAimChange={(vis, mode, ax, az) => {
            const elem = battleState.players[session.seat].bakugan.element;
            sceneRef.current?.updateAimPreview(vis, mode, ax, az, elem);
          }}
          onSendAction={sendAction}
          onOpenModelVault={() => setModelVaultOpen(true)}
          onLeaveMatch={handleLeaveMatch}
          isFlying={isFlying}
          onToggleFlight={() => {
            if (sceneRef.current) {
              setIsFlying(sceneRef.current.toggleMyFlight());
            }
          }}
          toastMessage={toastMessage}
          registerOverlayUpdater={(fn) => {
            overlayCallbackRef.current = fn;
          }}
        />
      )}

      <ModelVaultModal
        open={modelVaultOpen}
        onClose={() => setModelVaultOpen(false)}
        onModelsUpdated={() => sceneRef.current?.refreshCustomModels()}
      />

      <IntegrationPanelModal
        open={integrationModalOpen}
        onClose={() => setIntegrationModalOpen(false)}
        onLaunchSessionUrl={(sessionToken, roomId) => {
          setIntegrationModalOpen(false);
          setSession({ roomId, sessionToken, seat: 'p1' });
        }}
      />
    </main>
  );
}
