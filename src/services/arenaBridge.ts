import { CharacterId } from '../types/game';

export interface BakuganPartnerMeta {
  bakuganId: string;
  arenaBakuganId: string;
  bakuganName: string;
  bakuganAttribute: string;
  modelUrl?: string;
  mtlUrl?: string;
}

const BAKUGAN_PARTNERS: Record<string, BakuganPartnerMeta> = {
  'drago-ignis': { bakuganId: 'drago-ignis', arenaBakuganId: 'drago-ignis', bakuganName: 'دراجونويد (Drago Ignis)', bakuganAttribute: 'Pyrus' },
  'hydra-tide': { bakuganId: 'hydra-tide', arenaBakuganId: 'hydra-tide', bakuganName: 'بريداتور (Hydra Tide)', bakuganAttribute: 'Aquos' },
  'lumina-knight': { bakuganId: 'lumina-knight', arenaBakuganId: 'lumina-knight', bakuganName: 'تايغريرا (Tigrerra)', bakuganAttribute: 'Haos' },
  'shadow-reaper': { bakuganId: 'shadow-reaper', arenaBakuganId: 'shadow-reaper', bakuganName: 'ريبر (Void Reaper)', bakuganAttribute: 'Darkus' },
  'zephyr-falcon': { bakuganId: 'zephyr-falcon', arenaBakuganId: 'zephyr-falcon', bakuganName: 'إنغرام (Zephyr Falcon)', bakuganAttribute: 'Ventus' },
  'darkus-percival': { bakuganId: 'darkus-percival', arenaBakuganId: 'darkus-percival', bakuganName: 'بيرسيفال (Percival)', bakuganAttribute: 'Darkus' },
  'silent-naga': { bakuganId: 'silent-naga', arenaBakuganId: 'silent-naga', bakuganName: 'ناغا (Naga)', bakuganAttribute: 'Haos' },
  'ventus-skyress': { bakuganId: 'ventus-skyress', arenaBakuganId: 'ventus-skyress', bakuganName: 'سكاي ريس (Storm Skyress)', bakuganAttribute: 'Ventus' },
};

export const CHARACTER_BAKUGAN_PARTNERS: Record<CharacterId, BakuganPartnerMeta> = {
  dan_kuso: BAKUGAN_PARTNERS['drago-ignis'],
};

export function getBakuganForCharacter(_characterId?: string, selectedBakuganId?: string): BakuganPartnerMeta {
  return BAKUGAN_PARTNERS[selectedBakuganId || 'drago-ignis'] || BAKUGAN_PARTNERS['drago-ignis'];
}

export function getArenaOrigin(joinUrl: string): string | null {
  try {
    return new URL(joinUrl, window.location.origin).origin;
  } catch {
    return null;
  }
}
