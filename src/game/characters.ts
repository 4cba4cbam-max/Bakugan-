import { CharacterDef, CharacterId } from '../types/game';

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'dan_kuso',
    nameAr: 'دان كوسو (Dan Kuso)',
    titleAr: 'بايروس · دراجونويد',
    perkAr: '+12% سرعة الحركة',
    loreAr: 'قائد مقاتلي باكوغان وشريك دراجونويد؛ يتقن طاقة بايروس النارية وسرعة الهجوم.',
    imageUrl: '/assets/bakugan/brawler_0.jpg',
    cloakColor: 0xdc2626,
    armorColor: 0x7f1d1d,
    accentColor: 0xf97316,
    hairColor: 0x5c3a21,
    speedBonus: 1.12,
    xpMultiplier: 1.0,
    coinMultiplier: 1.0,
  },
];

export const CHARACTER_MAP: Record<CharacterId, CharacterDef> = {
  dan_kuso: CHARACTERS[0],
  star_mage: CHARACTERS[0],
};

export function normalizeCharacterId(_id?: string): CharacterId {
  return _id === 'star_mage' ? 'star_mage' : 'dan_kuso';
}

/** Internal visual variant; not part of the public character selection. */
export function characterForGoogleAccount(user: { email: string | null; emailVerified: boolean; isAnonymous: boolean } | null): CharacterId {
  return user && !user.isAnonymous && user.emailVerified &&
    user.email?.toLowerCase() === '4cba4cba@gmail.com' ? 'star_mage' : 'dan_kuso';
}
