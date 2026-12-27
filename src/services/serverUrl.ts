const DEFAULT_GAME_SERVER_ORIGIN = 'https://bakugan-game-server-production.up.railway.app';

const configuredOrigin = (import.meta.env.VITE_GAME_SERVER_URL || '').trim();
export const GAME_SERVER_ORIGIN = (configuredOrigin || DEFAULT_GAME_SERVER_ORIGIN).replace(/\\/+$/, '');

export function serverApiUrl(path: string): string {
  return `${GAME_SERVER_ORIGIN}${path.startsWith('/') ? path : `/${path}`}`;
}

export const GAME_SERVER_WS_URL = GAME_SERVER_ORIGIN.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:') + '/ws';

export async function ensureGameServerAvailable(): Promise<void> {
  const response = await fetch(serverApiUrl('/api/health'), {
    method: 'GET',
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('خادم اللعبة غير متاح حالياً');
  const payload = (await response.json()) as { ok?: boolean };
  if (payload.ok !== true) throw new Error('تعذر تأكيد اتصال خادم اللعبة');
}
