export interface BakuganShopItem {
  id: string;
  nameAr: string;
  nameEn: string;
  attribute: string;
  price: number;
  modelPath: string;
}

export const BAKUGAN_SHOP_ITEMS: BakuganShopItem[] = [
  { id: 'drago-ignis', nameAr: 'دراجونويد', nameEn: 'Drago Ignis', attribute: 'Pyrus', price: 0, modelPath: '/arena/models/bakugan/' },
  { id: 'hydra-tide', nameAr: 'بريداتور', nameEn: 'Hydra Tide', attribute: 'Aquos', price: 120, modelPath: '/arena/models/bakugan/predator/' },
  { id: 'lumina-knight', nameAr: 'تايغريرا', nameEn: 'Tigrerra', attribute: 'Haos', price: 130, modelPath: '/arena/models/bakugan/tigrerra/' },
  { id: 'shadow-reaper', nameAr: 'ريبر', nameEn: 'Void Reaper', attribute: 'Darkus', price: 150, modelPath: '/arena/models/bakugan/reaper/' },
  { id: 'zephyr-falcon', nameAr: 'إنغرام', nameEn: 'Zephyr Falcon', attribute: 'Ventus', price: 120, modelPath: '/arena/models/bakugan/ingram/' },
  { id: 'darkus-percival', nameAr: 'بيرسيفال', nameEn: 'Percival', attribute: 'Darkus', price: 140, modelPath: '/arena/models/bakugan/percival/' },
  { id: 'silent-naga', nameAr: 'ناغا', nameEn: 'Naga', attribute: 'Haos', price: 160, modelPath: '/arena/models/bakugan/naga/' },
  { id: 'ventus-skyress', nameAr: 'سكاي ريس', nameEn: 'Storm Skyress', attribute: 'Ventus', price: 150, modelPath: '/arena/models/bakugan/skyress/' },
];

export const BAKUGAN_SHOP_MAP = Object.fromEntries(
  BAKUGAN_SHOP_ITEMS.map((item) => [item.id, item])
) as Record<string, BakuganShopItem>;
