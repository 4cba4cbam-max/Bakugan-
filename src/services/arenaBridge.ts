import { CharacterId } from '../types/game';

export interface BakuganPartnerMeta {
  bakuganId: string;
  arenaBakuganId: string;
  bakuganName: string;
  bakuganAttribute: string;
  modelUrl?: string;
  mtlUrl?: string;
}

export const CHARACTER_BAKUGAN_PARTNERS: Record<CharacterId, BakuganPartnerMeta> = {
  dan_kuso: {
    bakuganId: 'dragonoid',
    arenaBakuganId: 'drago-ignis',
    bakuganName: 'دراجونويد (Drago Ignis)',
    bakuganAttribute: 'Pyrus',
  },
};

export function getBakuganForCharacter(_characterId?: string): BakuganPartnerMeta {
  return CHARACTER_BAKUGAN_PARTNERS.dan_kuso;
}

export function getArenaOrigin(joinUrl: string): string | null {
  try {
    return new URL(joinUrl, window.location.origin).origin;
  } catch {
    return null;
  }
}
