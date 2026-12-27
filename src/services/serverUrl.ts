const DEFAULT_GAME_SERVER_ORIGIN = 'https://bakugan-game-server-production.up.railway.app';

const configuredOrigin = (import.meta.env.VITE_GAME_SERVER_URL || '').trim();
export const GAME_SERVER_ORIGIN = (configuredOrigin || DEFAULT_GAME_SERVER_ORIGIN).replace(/\\/+$/, '');

export function serverApiUrl(path: string): string {
  return `${GAME_SERVER_ORIGIN}${path.startsWith('/') ? path : `/${path}`}`;
}

export const GAME_SERVER_WS_URL = GAME_SERVER_ORIGIN.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:') + '/ws';
