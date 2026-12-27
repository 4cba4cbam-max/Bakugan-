import { QuestDef, RealmDefinition } from '../../types/game';

export const LOBBY_QUESTS: QuestDef[] = [
  {
    id: 'q_lobby_master',
    worldId: 'lobby',
    titleAr: 'بوابة النور · هاوس',
    descriptionAr: 'تجوّل في مدينة فيسترويا واعبر بوابة النور في مدخل العمارة لإتمام المهمة.',
    categoryLabelAr: 'لوبي فيسترويا الأساسي',
    giverNpcId: '',
    turnInNpcId: '',
    targetType: 'discover_worlds',
    targetCount: 2,
    rewardXp: 260,
    rewardCoins: 220,
    guideX: 36.3,
    guideZ: -18.25,
  },
];

// Bakugan-inspired Central Vestroia City Hub with Hydranoid Centerpiece & Facade Screens
export const LOBBY_REALM: RealmDefinition = {
  id: 'lobby',
  nameAr: 'لوبي فيسترويا · مدينة الباكوغان',
  subtitleAr: 'الساحة الرئيسية',
  skyColor: 0x83bff0,
  fogColor: 0xb9d8ee,
  fogDensity: 0.0015,
  groundPrimary: '#1d2742',
  groundSecondary: '#273559',
  groundAccent: '#f59e0b',
  keyLightColor: 0xfff2d8,
  keyLightIntensity: 1.65,
  hemiSkyColor: 0xd2eaff,
  hemiGroundColor: 0x85838a,
  hemiIntensity: 1.15,
  radius: 130,
  indoorCamera: { dist: 1.35, height: 1.85 },
  spawnX: 1.5,
  spawnZ: 10.6,
  particleColor: 0xfbbf24,
  hideBorderRing: true,
  reservedCenterZone: {
    radius: 6.75,
    scale: 0.82,
    hydranoidChamber: true,
  },
  portals: [],
  npcs: [],
  collectibles: [],
  props: [],
  battleScreens: [],
};
