import type { BakuganSpecies, BattleCardDef, ElementType, GateCardDef } from './types.ts';

export const ELEMENT_COLORS: Record<
  ElementType | 'Neutral',
  {
    primary: string;
    hex: number;
    glow: string;
    accentHex: number;
    label: string;
  }
> = {
  Pyrus: {
    primary: '#ef4444',
    hex: 0xef4444,
    glow: '#f97316',
    accentHex: 0xffa336,
    label: 'Pyrus · Fire',
  },
  Aquos: {
    primary: '#0ea5e9',
    hex: 0x0ea5e9,
    glow: '#38bdf8',
    accentHex: 0x67e8f9,
    label: 'Aquos · Water',
  },
  Haos: {
    primary: '#facc15',
    hex: 0xfacc15,
    glow: '#fef08a',
    accentHex: 0xffffff,
    label: 'Haos · Light',
  },
  Darkus: {
    primary: '#a855f7',
    hex: 0x9333ea,
    glow: '#c084fc',
    accentHex: 0xe879f9,
    label: 'Darkus · Shadow',
  },
  Ventus: {
    primary: '#10b981',
    hex: 0x10b981,
    glow: '#34d399',
    accentHex: 0x6ee7b7,
    label: 'Ventus · Wind',
  },
  Subterra: {
    primary: '#d97706',
    hex: 0xd97706,
    glow: '#f59e0b',
    accentHex: 0xfde68a,
    label: 'Subterra · Earth',
  },
  Neutral: {
    primary: '#94a3b8',
    hex: 0x94a3b8,
    glow: '#cbd5e1',
    accentHex: 0xe2e8f0,
    label: 'Tactical',
  },
};

export const BAKUGAN_SPECIES: Record<string, BakuganSpecies> = {
  'drago-ignis': {
    id: 'drago-ignis',
    name: 'Drago Ignis',
    element: 'Pyrus',
    baseGPower: 650,
    maxEnergy: 100,
    signatureAttack: 'Crimson Inferno Nova',
    title: 'Flame Sovereign',
  },
  'hydra-tide': {
    id: 'hydra-tide',
    name: 'Hydra Tide',
    element: 'Aquos',
    baseGPower: 640,
    maxEnergy: 100,
    signatureAttack: 'Abyssal Leviathan Surge',
    title: 'Deep Trench Warden',
  },
  'lumina-knight': {
    id: 'lumina-knight',
    name: 'Tigrerra',
    element: 'Haos',
    baseGPower: 645,
    maxEnergy: 100,
    signatureAttack: 'Velocity Fang',
    title: 'Blade Tiger Sentinel',
  },
  'shadow-reaper': {
    id: 'shadow-reaper',
    name: 'Void Reaper',
    element: 'Darkus',
    baseGPower: 660,
    maxEnergy: 100,
    signatureAttack: 'Eclipse Rupture Slash',
    title: 'Obsidian Phantom',
  },
  'zephyr-falcon': {
    id: 'zephyr-falcon',
    name: 'Zephyr Falcon',
    element: 'Ventus',
    baseGPower: 635,
    maxEnergy: 100,
    signatureAttack: 'Tempest Vortex Dive',
    title: 'Skyward Gale',
  },
  'titan-golem': {
    id: 'titan-golem',
    name: 'Titan Colossus',
    element: 'Subterra',
    baseGPower: 670,
    maxEnergy: 100,
    signatureAttack: 'Tectonic Core Slam',
    title: 'Basalt Bastion',
  },
  'darkus-percival': {
    id: 'darkus-percival',
    name: 'Percival',
    element: 'Darkus',
    baseGPower: 665,
    maxEnergy: 100,
    signatureAttack: 'Darkus Sword Cyclone',
    title: 'Midnight Knight',
  },
  'silent-naga': {
    id: 'silent-naga',
    name: 'Naga',
    element: 'Haos',
    baseGPower: 675,
    maxEnergy: 100,
    signatureAttack: 'Silent Core Nova',
    title: 'White Void Sovereign',
  },
  'ventus-skyress': {
    id: 'ventus-skyress',
    name: 'Storm Skyress',
    element: 'Ventus',
    baseGPower: 660,
    maxEnergy: 100,
    signatureAttack: 'Emerald Wing Tempest',
    title: 'Emerald Sky Phoenix',
  },
};

export const GATE_CARDS: Record<string, GateCardDef> = {
  'gate-pyrus-caldera': {
    id: 'gate-pyrus-caldera',
    name: 'Volcanic Caldera',
    element: 'Pyrus',
    bonuses: { Pyrus: 180, Subterra: 110, Darkus: 80, Haos: 50, Ventus: 50, Aquos: 20 },
    description: 'Superheats fire and earth cores on magnetic contact.',
  },
  'gate-aquos-maelstrom': {
    id: 'gate-aquos-maelstrom',
    name: 'Abyssal Maelstrom',
    element: 'Aquos',
    bonuses: { Aquos: 180, Ventus: 110, Haos: 80, Darkus: 60, Subterra: 40, Pyrus: 20 },
    description: 'Channels high-pressure tidal currents across the arena floor.',
  },
  'gate-haos-sanctum': {
    id: 'gate-haos-sanctum',
    name: 'Solar Sanctum',
    element: 'Haos',
    bonuses: { Haos: 180, Pyrus: 100, Ventus: 90, Aquos: 70, Subterra: 50, Darkus: 30 },
    description: 'Projects luminous prism shields amplifying radiant G-Power.',
  },
  'gate-darkus-eclipse': {
    id: 'gate-darkus-eclipse',
    name: 'Eclipse Crucible',
    element: 'Darkus',
    bonuses: { Darkus: 185, Pyrus: 100, Aquos: 80, Subterra: 70, Ventus: 45, Haos: 25 },
    description: 'Absorbs ambient arena light to empower shadow cores.',
  },
  'gate-ventus-spire': {
    id: 'gate-ventus-spire',
    name: 'Cyclone Spire',
    element: 'Ventus',
    bonuses: { Ventus: 180, Aquos: 105, Haos: 90, Pyrus: 60, Darkus: 55, Subterra: 30 },
    description: 'Generates upward wind shear for aerial agility bonuses.',
  },
  'gate-subterra-fault': {
    id: 'gate-subterra-fault',
    name: 'Tectonic Faultline',
    element: 'Subterra',
    bonuses: { Subterra: 185, Pyrus: 115, Darkus: 75, Haos: 55, Aquos: 45, Ventus: 25 },
    description: 'Anchors heavy armor plates into seismic bedrock.',
  },
};

export const BATTLE_CARDS: Record<string, BattleCardDef> = {
  // A. ENERGY CARDS
  'energy-core-surge': {
    id: 'energy-core-surge',
    name: 'Reactor Surge',
    category: 'ENERGY',
    element: 'Neutral',
    rarity: 'Common',
    energyCost: 0,
    description: 'Restores +30 Energy and reinforces G-Power by +90G.',
    effectSummary: '+30 Energy · +90G',
    energyDelta: 30,
    powerDelta: 90,
  },
  'energy-hyper-cell': {
    id: 'energy-hyper-cell',
    name: 'Hyper Core Capacitor',
    category: 'ENERGY',
    element: 'Neutral',
    rarity: 'Rare',
    energyCost: 0,
    description: 'Overcharges reactor reserves (+45 Energy) and boosts +130G.',
    effectSummary: '+45 Energy · +130G',
    energyDelta: 45,
    powerDelta: 130,
  },

  // B. ATTACK BOOST CARDS
  'boost-overdrive': {
    id: 'boost-overdrive',
    name: 'Strike Overdrive',
    category: 'ATTACK_BOOST',
    element: 'Neutral',
    rarity: 'Common',
    energyCost: 15,
    description: 'Amplifies your next attack damage by 1.5x and adds +80G.',
    effectSummary: '1.5x Attack · +80G',
    attackMultiplier: 1.5,
    powerDelta: 80,
  },
  'boost-titan-combo': {
    id: 'boost-titan-combo',
    name: 'Apex Combo Matrix',
    category: 'ATTACK_BOOST',
    element: 'Neutral',
    rarity: 'Epic',
    energyCost: 22,
    description: 'Doubles (2.0x) your next combat strike and grants +150G.',
    effectSummary: '2.0x Combo · +150G',
    attackMultiplier: 2.0,
    powerDelta: 150,
  },

  // C. FREEZE CARDS
  'freeze-cryo-lock': {
    id: 'freeze-cryo-lock',
    name: 'Cryo Stasis Field',
    category: 'FREEZE',
    element: 'Aquos',
    rarity: 'Rare',
    energyCost: 20,
    description: 'Encases the opponent Bakugan in ice, blocking their next attack.',
    effectSummary: 'Freeze 1 Turn · -60G',
    freezeTurns: 1,
    powerDelta: 40,
  },
  'freeze-absolute-zero': {
    id: 'freeze-absolute-zero',
    name: 'Absolute Zero Vault',
    category: 'FREEZE',
    element: 'Aquos',
    rarity: 'Epic',
    energyCost: 28,
    description: 'Locks opponent systems in glacial stasis and weakens them by -110G.',
    effectSummary: 'Freeze 1 Turn · -110G Opp',
    freezeTurns: 1,
    powerDelta: 90,
  },

  // D. ENERGY DRAIN CARDS
  'drain-siphon-beam': {
    id: 'drain-siphon-beam',
    name: 'Plasma Siphon',
    category: 'ENERGY_DRAIN',
    element: 'Darkus',
    rarity: 'Rare',
    energyCost: 12,
    description: 'Drains 30 Energy from the enemy core and restores +20 Energy.',
    effectSummary: '-30 Opp Energy · +20 Self',
    drainAmount: 30,
    energyDelta: 20,
    powerDelta: 60,
  },
  'drain-void-leech': {
    id: 'drain-void-leech',
    name: 'Abyssal Conduit',
    category: 'ENERGY_DRAIN',
    element: 'Darkus',
    rarity: 'Epic',
    energyCost: 18,
    description: 'Steals 40 Energy from the opponent and converts it to +120G.',
    effectSummary: '-40 Opp Energy · +120G',
    drainAmount: 40,
    energyDelta: 25,
    powerDelta: 120,
  },

  // E. ELEMENTAL ABILITY CARDS (All 6 Elements)
  'elem-pyrus-inferno': {
    id: 'elem-pyrus-inferno',
    name: 'Solaris Flame Burst',
    category: 'ELEMENTAL',
    element: 'Pyrus',
    rarity: 'Rare',
    energyCost: 18,
    description: 'Erupts a pillar of crimson fire (+160G, +220G for Pyrus Bakugan).',
    effectSummary: '+160G · Pyrus Resonance',
    powerDelta: 160,
  },
  'elem-aquos-tsunami': {
    id: 'elem-aquos-tsunami',
    name: 'Maelstrom Vortex',
    category: 'ELEMENTAL',
    element: 'Aquos',
    rarity: 'Rare',
    energyCost: 18,
    description: 'Summons crushing tidal rings (+160G, +220G for Aquos Bakugan).',
    effectSummary: '+160G · Aquos Resonance',
    powerDelta: 160,
  },
  'elem-haos-lightning': {
    id: 'elem-haos-lightning',
    name: 'Judgement Lightning',
    category: 'ELEMENTAL',
    element: 'Haos',
    rarity: 'Rare',
    energyCost: 18,
    description: 'Calls down orbital arc lightning (+160G, +220G for Haos Bakugan).',
    effectSummary: '+160G · Haos Resonance',
    powerDelta: 160,
  },
  'elem-darkus-eclipse': {
    id: 'elem-darkus-eclipse',
    name: 'Nightmare Singularity',
    category: 'ELEMENTAL',
    element: 'Darkus',
    rarity: 'Rare',
    energyCost: 18,
    description: 'Fires dark matter bolts (+160G, +220G for Darkus Bakugan).',
    effectSummary: '+160G · Darkus Resonance',
    powerDelta: 160,
  },
  'elem-ventus-tempest': {
    id: 'elem-ventus-tempest',
    name: 'Emerald Cyclone',
    category: 'ELEMENTAL',
    element: 'Ventus',
    rarity: 'Rare',
    energyCost: 18,
    description: 'Launches razor wind blades (+160G, +220G for Ventus Bakugan).',
    effectSummary: '+160G · Ventus Resonance',
    powerDelta: 160,
  },
  'elem-subterra-quake': {
    id: 'elem-subterra-quake',
    name: 'Magma Tectonic Rift',
    category: 'ELEMENTAL',
    element: 'Subterra',
    rarity: 'Rare',
    energyCost: 18,
    description: 'Splits the arena bedrock (+160G, +220G for Subterra Bakugan).',
    effectSummary: '+160G · Subterra Resonance',
    powerDelta: 160,
  },

  // F. RARE SPECIAL CARDS (Balanced Legendary / Epic)
  'special-zero-collapse': {
    id: 'special-zero-collapse',
    name: 'Zero Void Collapse',
    category: 'RARE_SPECIAL',
    element: 'Darkus',
    rarity: 'Legendary',
    energyCost: 35,
    description:
      'Legendary Forbidden Card: Collapses opponent Energy to 0. Requires 35 Energy; limited to 1 use per match.',
    effectSummary: 'Opp Energy -> 0 · Max 1/Match',
    setOpponentEnergyZero: true,
    powerDelta: 100,
    matchLimit: 1,
  },
  'special-aegis-nova': {
    id: 'special-aegis-nova',
    name: 'Chronos Aegis Overdrive',
    category: 'RARE_SPECIAL',
    element: 'Haos',
    rarity: 'Legendary',
    energyCost: 30,
    description:
      'Legendary Core Card: Grants +240G, +20 Energy, and 1.4x Attack Boost. Limited to 1 use per match.',
    effectSummary: '+240G · +20 Energy · 1.4x Atk',
    powerDelta: 240,
    energyDelta: 20,
    attackMultiplier: 1.4,
    matchLimit: 1,
  },
  'special-drago-ascension': {
    id: 'special-drago-ascension',
    name: 'Drago Solar Ascension',
    category: 'RARE_SPECIAL',
    element: 'Pyrus',
    rarity: 'Legendary',
    energyCost: 20,
    description:
      'Drago Exclusive Card: Increases next attack power by +200% (3.0x damage) and restores +300G Health & +40 Energy.',
    effectSummary: '+200% Atk · +300G HP · +40E',
    powerDelta: 300,
    energyDelta: 40,
    attackMultiplier: 3.0,
    requiredSpeciesId: 'drago-ignis',
    artworkUrl: '/arena/assets/aistudio/b49ed3a784a6768dfb5f0f8e8aae86fb_53e77acf.jpg',
  },
  'special-drago-touch-fire': {
    id: 'special-drago-touch-fire',
    name: 'Touch With Fire',
    category: 'RARE_SPECIAL',
    element: 'Pyrus',
    rarity: 'Rare',
    energyCost: 10,
    description:
      'Drago Exclusive: Increases G-Power (HP) of every Pyrus Bakugan in battle by +50G.',
    effectSummary: '+50G HP · All Pyrus',
    pyrusGlobalPowerDelta: 50,
    requiredSpeciesId: 'drago-ignis',
    artworkUrl: '/arena/assets/aistudio/643b03bd-09e0-4a39-be27-a3abdbef2aa3_b6ae2658.jpeg',
  },
  'special-drago-pyrus-2': {
    id: 'special-drago-pyrus-2',
    name: 'Pyrus 2',
    category: 'RARE_SPECIAL',
    element: 'Pyrus',
    rarity: 'Epic',
    energyCost: 18,
    description:
      'Drago Exclusive: Multiplies next attack power by 2x for one turn for every Pyrus user in battle.',
    effectSummary: '2x Atk · All Pyrus (1 Turn)',
    pyrusGlobalAttackMultiplier: 2.0,
    requiredSpeciesId: 'drago-ignis',
    artworkUrl: '/arena/assets/aistudio/03efbda5-1af1-4750-a9a8-836eb5d51765_499f70b1.jpeg',
  },
  'special-drago-card-force': {
    id: 'special-drago-card-force',
    name: 'Card Force',
    category: 'RARE_SPECIAL',
    element: 'Pyrus',
    rarity: 'Epic',
    energyCost: 15,
    description:
      'Drago Exclusive: Recover a Battle Card you have already played back into your hand.',
    effectSummary: 'Recover Played Card',
    recoverPlayedCard: true,
    requiredSpeciesId: 'drago-ignis',
    artworkUrl: '/arena/assets/aistudio/29d6d656-678d-480d-999f-310be6f95d07_972cc513.jpeg',
  },
  'special-drago-meteor-strike': {
    id: 'special-drago-meteor-strike',
    name: 'Meteor Strike Dragon',
    category: 'RARE_SPECIAL',
    element: 'Pyrus',
    rarity: 'Legendary',
    energyCost: 22,
    description:
      'Drago Exclusive: Surprise Dragon attack that immediately reduces enemy G-Power by -200G.',
    effectSummary: 'Surprise Strike · -200G Enemy',
    opponentPowerDelta: -200,
    requiredSpeciesId: 'drago-ignis',
    artworkUrl: '/arena/assets/aistudio/5f6079ea-8cea-4dec-860b-7e994b233a2c_779b6edc.jpeg',
  },
  'special-drago-maxus': {
    id: 'special-drago-maxus',
    name: 'Maxus Dragonoid',
    category: 'RARE_SPECIAL',
    element: 'Pyrus',
    rarity: 'Legendary',
    energyCost: 20,
    description:
      'Drago Exclusive: Summons 5 Bakugan Traps in blazing flames to form Maxus Dragonoid. Vanishes & locks all Drago cards, sets HP to 200G, and grants devastating Titan attack power.',
    effectSummary: '5-Trap Fusion · Lock Cards · 200G HP · Titan Atk',
    attackMultiplier: 1.85,
    evolveModelSpeciesId: 'drago-maxus',
    evolvedName: 'Maxus Dragonoid',
    evolveExactHP: 200,
    evolveAttackBonus: 260,
    clearAndLockCards: true,
    maxusTransformVfx: true,
    matchLimit: 1,
    requiredSpeciesId: 'drago-ignis',
    artworkUrl: '/arena/assets/aistudio/BA699_AB_SM_GBL_01_bd031379.webp',
  },

  // G. INGRAM EXCLUSIVE CARDS (Zephyr Falcon / Ventus Ingram)
  'special-ingram-flash-shield': {
    id: 'special-ingram-flash-shield',
    name: 'Flash Ingram',
    category: 'RARE_SPECIAL',
    element: 'Ventus',
    rarity: 'Epic',
    energyCost: 16,
    description:
      'Ingram Exclusive: Activates a 2-turn defensive shield while allowing Ingram to keep attacking.',
    effectSummary: '2-Turn Shield · Can Attack',
    shieldTurns: 2,
    requiredSpeciesId: 'zephyr-falcon',
    artworkUrl: '/arena/assets/aistudio/BA781_AB_SM_GBL_04_88e4454c.webp',
  },
  'special-ingram-attack-assist': {
    id: 'special-ingram-attack-assist',
    name: 'Ingram Strike Boost',
    category: 'RARE_SPECIAL',
    element: 'Ventus',
    rarity: 'Rare',
    energyCost: 10,
    description:
      'Ingram Exclusive: Assists Ingram in combat, increasing the next attack damage by +50G.',
    effectSummary: '+50 Attack Damage',
    bonusStrikeDamage: 50,
    requiredSpeciesId: 'zephyr-falcon',
    artworkUrl: '/arena/assets/aistudio/BA359_GA_12_GBL_797b1219.webp',
  },
  'special-ingram-master-shun': {
    id: 'special-ingram-master-shun',
    name: 'Master Shun',
    category: 'RARE_SPECIAL',
    element: 'Ventus',
    rarity: 'Legendary',
    energyCost: 18,
    description:
      'Ingram Exclusive: Master Shun empowers Ingram, restoring +300G Health.',
    effectSummary: '+300G Health Boost',
    powerDelta: 300,
    requiredSpeciesId: 'zephyr-falcon',
    artworkUrl: '/arena/assets/aistudio/07baa85f-3ec7-4322-bac9-b6f4d1f44db1_82034ea8.jpeg',
  },
  'special-ingram-counter-beam': {
    id: 'special-ingram-counter-beam',
    name: 'Ingram Beam',
    category: 'RARE_SPECIAL',
    element: 'Ventus',
    rarity: 'Legendary',
    energyCost: 22,
    description:
      'Ingram Exclusive: Counter-beam strike that inflicts -200G direct damage to the opponent.',
    effectSummary: 'Counter Hit · -200G Enemy',
    opponentPowerDelta: -200,
    requiredSpeciesId: 'zephyr-falcon',
    artworkUrl: '/arena/assets/aistudio/__5d80b1a5.jpeg',
  },
  'special-ingram-titanium-reflect': {
    id: 'special-ingram-titanium-reflect',
    name: 'Titanium Seal',
    category: 'RARE_SPECIAL',
    element: 'Ventus',
    rarity: 'Legendary',
    energyCost: 20,
    description:
      'Ingram Exclusive: Reflects back to the enemy the exact amount of damage their last attack dealt to Ingram.',
    effectSummary: 'Reflect Last Damage Taken',
    reflectLastDamage: true,
    requiredSpeciesId: 'zephyr-falcon',
    artworkUrl: '/arena/assets/aistudio/is-ingram-using-a-weapon-in-this-picture-v0-je6wv1seyfed1_a88a600d.jpeg',
  },
  'special-ingram-sparks': {
    id: 'special-ingram-sparks',
    name: 'Sparks — Cosmic Evolution',
    category: 'RARE_SPECIAL',
    element: 'Ventus',
    rarity: 'Legendary',
    energyCost: 22,
    description:
      'Ingram Exclusive: Evolves Master Ingram into Winged Cosmic Ingram, replacing the active monster with fresh 950G+ Health & +120G permanent stronger attacks.',
    effectSummary: 'Evolve Form · New 950G+ HP · +120G Atk',
    attackMultiplier: 1.45,
    evolveModelSpeciesId: 'zephyr-falcon-sparks',
    evolvedName: 'Cosmic Ingram',
    evolveBaseGPower: 950,
    evolveAttackBonus: 120,
    matchLimit: 1,
    requiredSpeciesId: 'zephyr-falcon',
    artworkUrl: '/arena/assets/aistudio/BA383_AB_36_GBL_7b5479aa.webp',
  },

  // H. PERCIVAL EXCLUSIVE CARDS (Darkus Percival)
  'special-percival-cyclone-drain': {
    id: 'special-percival-cyclone-drain',
    name: 'Alpha Percival Cyclone',
    category: 'RARE_SPECIAL',
    element: 'Darkus',
    rarity: 'Epic',
    energyCost: 18,
    description:
      'Percival Exclusive: Unleashes a Darkus Cyclone dealing -160G to the enemy and healing Percival +160G.',
    effectSummary: 'Cyclone · -160G Opp / +160G HP',
    powerDelta: 160,
    opponentPowerDelta: -160,
    darkCycloneVfx: true,
    requiredSpeciesId: 'darkus-percival',
    artworkUrl: '/arena/assets/aistudio/BA690_AB_SM_GBL_01_923e8e9f.webp',
  },
  'special-percival-multi-card': {
    id: 'special-percival-multi-card',
    name: 'Percival Field',
    category: 'RARE_SPECIAL',
    element: 'Darkus',
    rarity: 'Epic',
    energyCost: 8,
    description:
      'Percival Exclusive: Unlocks unlimited Battle Card plays this turn, draws +1 card, and restores +15 Energy.',
    effectSummary: 'Multi-Card Turn · +1 Card · +15E',
    allowMultiCardTurn: true,
    energyDelta: 15,
    powerDelta: 60,
    requiredSpeciesId: 'darkus-percival',
    artworkUrl: '/arena/assets/aistudio/Percival_Field_9-48n_81517c76.webp',
  },
  'special-percival-energy-wipe': {
    id: 'special-percival-energy-wipe',
    name: 'Cyclone Energy Wipe',
    category: 'RARE_SPECIAL',
    element: 'Darkus',
    rarity: 'Legendary',
    energyCost: 22,
    description:
      'Percival Exclusive: Summons a Darkus Cyclone that destroys all Energy Cards in enemy hand & deck and drops enemy Energy to 0.',
    effectSummary: 'Destroy All Energy Cards · 0E',
    destroyEnergyCards: true,
    darkCycloneVfx: true,
    requiredSpeciesId: 'darkus-percival',
    artworkUrl: '/arena/assets/aistudio/BA269_AB_masqlauncher_26_612a03e6.webp',
  },
  'special-percival-double-attack': {
    id: 'special-percival-double-attack',
    name: 'Twin Strike Surge',
    category: 'RARE_SPECIAL',
    element: 'Darkus',
    rarity: 'Epic',
    energyCost: 18,
    description:
      'Percival Exclusive: Repeats Percival’s next combat attack twice (2 consecutive strikes).',
    effectSummary: 'Attack x2 · Double Strike',
    extraAttacks: 1,
    powerDelta: 50,
    requiredSpeciesId: 'darkus-percival',
    artworkUrl: '/arena/assets/aistudio/BB024-AB-JP_6b07a3b5.webp',
  },
  'special-percival-bat-guard': {
    id: 'special-percival-bat-guard',
    name: 'Shadow Bat Swarm',
    category: 'RARE_SPECIAL',
    element: 'Darkus',
    rarity: 'Legendary',
    energyCost: 20,
    description:
      'Percival Exclusive: Summons a swarm of 20 small Darkus Bats. Each enemy attack knocks down a group with 0 damage to Percival (4 turns blocked).',
    effectSummary: '20 Bats · Block 4 Attacks (0 Dmg)',
    batShieldCount: 4,
    requiredSpeciesId: 'darkus-percival',
    artworkUrl: '/arena/assets/aistudio/Copper_Launcher_33-48n_264ddfba.webp',
  },
};

export const ALL_CARD_IDS = Object.keys(BATTLE_CARDS);

export function buildRandomizedDeck(
  preferredElement: ElementType,
  providedCardIds?: string[],
  speciesId?: string,
): string[] {
  const deck: string[] = [];

  if (providedCardIds && providedCardIds.length > 0) {
    for (const id of providedCardIds) {
      const def = BATTLE_CARDS[id];
      if (!def) continue;
      if (def.requiredSpeciesId && speciesId && def.requiredSpeciesId !== speciesId) {
        continue;
      }
      deck.push(id);
    }
  }

  // Ensure a rich, balanced randomized deck of 14 cards if fewer were supplied
  const elemCardMap: Record<ElementType, string> = {
    Pyrus: 'elem-pyrus-inferno',
    Aquos: 'elem-aquos-tsunami',
    Haos: 'elem-haos-lightning',
    Darkus: 'elem-darkus-eclipse',
    Ventus: 'elem-ventus-tempest',
    Subterra: 'elem-subterra-quake',
  };

  const pool = [
    'energy-core-surge',
    'energy-core-surge',
    'energy-hyper-cell',
    'boost-overdrive',
    'boost-overdrive',
    'boost-titan-combo',
    'freeze-cryo-lock',
    'freeze-absolute-zero',
    'drain-siphon-beam',
    'drain-void-leech',
    elemCardMap[preferredElement],
    elemCardMap[preferredElement],
    // Include one random off-element card
    ALL_CARD_IDS.filter((id) => BATTLE_CARDS[id].category === 'ELEMENTAL')[
      Math.floor(Math.random() * 6)
    ],
    // Include Drago's exclusive card ONLY for Drago Ignis, otherwise a standard Legendary special
    speciesId === 'drago-ignis'
      ? 'special-drago-ascension'
      : Math.random() < 0.65
        ? 'special-zero-collapse'
        : 'special-aegis-nova',
  ];

  if (speciesId === 'drago-ignis') {
    pool.push(
      'special-drago-maxus',
      'special-drago-ascension',
      'special-drago-touch-fire',
      'special-drago-pyrus-2',
      'special-drago-card-force',
      'special-drago-meteor-strike',
    );
  } else if (speciesId === 'zephyr-falcon') {
    pool.push(
      'special-ingram-sparks',
      'special-ingram-flash-shield',
      'special-ingram-attack-assist',
      'special-ingram-master-shun',
      'special-ingram-counter-beam',
      'special-ingram-titanium-reflect',
    );
  } else if (speciesId === 'darkus-percival') {
    pool.push(
      'special-percival-cyclone-drain',
      'special-percival-multi-card',
      'special-percival-energy-wipe',
      'special-percival-double-attack',
      'special-percival-bat-guard',
    );
  } else if (speciesId === 'ventus-skyress') {
    pool.push(
      'elem-ventus-tempest',
      'boost-overdrive',
      'boost-titan-combo',
      'special-aegis-nova',
    );
  }

  while (deck.length < 14) {
    const candidate = pool[deck.length % pool.length];
    deck.push(candidate);
  }

  // Fisher-Yates shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }

  return deck;
}
