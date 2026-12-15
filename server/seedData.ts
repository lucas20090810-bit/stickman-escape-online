export interface WeaponDef {
  id: string;
  name: string;
  category: 'pistol' | 'ar' | 'smg' | 'sniper' | 'lmg' | 'shotgun' | 'marksman' | 'melee';
  categoryLabel: string;
  stats: { damage: number; fireRate: number; accuracy: number; mobility: number; range: number };
  unlockedByDefault?: boolean;
  image?: string;
  unlockPriceGold?: number;
}

export interface EquipmentDef {
  id: string;
  name: string;
  type: 'tactical' | 'scorestreak' | 'operator_skill';
  description: string;
  cost?: number;
}

export interface CharacterDef {
  id: string;
  name: string;
  rarity: 'common' | 'epic' | 'legendary' | 'mythic';
  image: string;
  cutoutImage?: string;
  bio: string;
  unlockedByDefault?: boolean;
}

export interface DrawRewardItem {
  slot: number; // 1..10
  id: string;
  name: string;
  itemType: 'weapon_skin' | 'character' | 'melee_skin' | 'tactical_skin' | 'gold' | 'calling_card' | 'avatar_frame';
  rarity: 'epic' | 'legendary' | 'mythic';
  baseWeapon?: string;
  weight: number; // probability weight
  image?: string;
}

export interface MediaAssetMeta {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  createdAt: string;
}

export interface ModesCatalog {
  multiplayer: {
    coreModes: string[];
    practiceModes: string[];
    coreMaps: string[];
  };
  battleRoyale: {
    subModes: { id: string; name: string; teamSizes: string[]; rules: string[]; maps: string[] }[];
  };
  pveMonster: {
    modes: string[];
    teamSizes: string[];
    layers: string[];
    difficulties: string[];
  };
  storyCampaigns: {
    id: string;
    title: string;
    subtitle: string;
    rewardPreview: string;
    chapters: { num: number; title: string; briefing: string; rewardGold: number }[];
  }[];
}

export interface LuckyDrawDef {
  id: string;
  title: string;
  drawType: 'mythic' | 'legendary' | 'dual_legendary' | 'archive';
  seasonTag?: string;
  collabTag?: string;
  featuredWeapon: string;
  secondaryFeatured?: string;
  active: boolean;
  isLobbyFeatured: boolean;
  bannerImage: string;
  prices: number[]; // 10 step prices in Star Coins (星幣)
  items: DrawRewardItem[];
}

export interface SupplyCrateDef {
  id: string;
  name: string;
  collabTag?: string;
  priceStarCoins: number;
  tenPullPrice: number;
  active: boolean;
  featuredRewards: { id: string; name: string; rarity: 'epic' | 'legendary'; itemType: string; baseWeapon?: string }[];
}

export interface GoldShopSeriesDef {
  id: string;
  seriesName: string;
  active: boolean;
  items: {
    id: string;
    name: string;
    baseWeapon: string;
    rarity: 'rare' | 'epic';
    priceGold: number;
  }[];
}

// 排位階級 (青銅 -> 白銀 -> 史詩 -> 傳說 -> 神化1 -> 神化MAX)
export const RANK_TIERS = [
  { id: 'bronze_1', name: '青銅 1', minPoints: 0, color: '#b87333' },
  { id: 'bronze_2', name: '青銅 2', minPoints: 200, color: '#b87333' },
  { id: 'bronze_3', name: '青銅 3', minPoints: 400, color: '#b87333' },
  { id: 'bronze_4', name: '青銅 4', minPoints: 600, color: '#b87333' },
  { id: 'silver_1', name: '白銀 1', minPoints: 900, color: '#c0cad8' },
  { id: 'silver_2', name: '白銀 2', minPoints: 1200, color: '#c0cad8' },
  { id: 'silver_3', name: '白銀 3', minPoints: 1500, color: '#c0cad8' },
  { id: 'silver_4', name: '白銀 4', minPoints: 1800, color: '#c0cad8' },
  { id: 'epic_1', name: '史詩 1', minPoints: 2200, color: '#38bdf8' },
  { id: 'epic_2', name: '史詩 2', minPoints: 2600, color: '#38bdf8' },
  { id: 'epic_3', name: '史詩 3', minPoints: 3000, color: '#38bdf8' },
  { id: 'epic_4', name: '史詩 4', minPoints: 3400, color: '#38bdf8' },
  { id: 'legend_1', name: '傳說 1', minPoints: 4000, color: '#f59e0b' },
  { id: 'legend_2', name: '傳說 2', minPoints: 4600, color: '#f59e0b' },
  { id: 'legend_3', name: '傳說 3', minPoints: 5200, color: '#f59e0b' },
  { id: 'legend_4', name: '傳說 4', minPoints: 5800, color: '#f59e0b' },
  { id: 'mythic_1', name: '神化 1', minPoints: 6600, color: '#ef4444' },
  { id: 'mythic_max', name: '神化 MAX', minPoints: 7600, color: '#dc2626' },
];

export function getRankByPoints(points: number) {
  let current = RANK_TIERS[0];
  for (const tier of RANK_TIERS) {
    if (points >= tier.minPoints) current = tier;
  }
  return current;
}

// 根據武器分類產生寫實戰鬥數值
function makeWeaponList(
  names: string[],
  category: WeaponDef['category'],
  categoryLabel: string,
  baseStats: WeaponDef['stats'],
  defaultUnlockedNames: string[]
): WeaponDef[] {
  return names.map((name, idx) => {
    const offset = ((idx * 7) % 13) - 6;
    return {
      id: `wpn_${category}_${name.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]/g, '_')}`,
      name,
      category,
      categoryLabel,
      stats: {
        damage: Math.min(100, Math.max(25, baseStats.damage + offset)),
        fireRate: Math.min(100, Math.max(20, baseStats.fireRate - offset)),
        accuracy: Math.min(98, Math.max(30, baseStats.accuracy + ((idx * 3) % 9) - 4)),
        mobility: Math.min(100, Math.max(25, baseStats.mobility + ((idx * 5) % 11) - 5)),
        range: Math.min(100, Math.max(15, baseStats.range + offset)),
      },
      unlockedByDefault: defaultUnlockedNames.includes(name),
    };
  });
}

// 100% 完整收錄手繪槍械表 (7大槍類 + 18把近戰)
export const BASE_WEAPONS: WeaponDef[] = [
  ...makeWeaponList(
    ['M13', 'JK64', 'ICR-1', 'M16', 'AICR', 'AS5', 'BOS15', 'KN-44', 'CR56', 'M4', 'Krig6', 'M19', 'IEA45', 'CAL4', 'AK117', 'LK24', 'AK47', 'Kilo-141', 'Vigo', 'Rasnt', 'Gove', 'MSU56', 'HD25', 'War0', 'Grau556', 'Groza', 'Type19', 'FR556', 'BP50', 'F2000', 'M4A1', 'G36', 'XM4', 'RAM7'],
    'ar',
    '突擊步槍',
    { damage: 48, fireRate: 74, accuracy: 70, mobility: 72, range: 66 },
    ['M4', 'AK47', 'M13', 'ICR-1', 'RAM7']
  ),
  ...makeWeaponList(
    ['Max', 'QQ9', 'LAPA', 'CBR4', 'QXR', 'Switch9', 'MSMC', 'PP19', 'SKS', 'BC74', 'ASVAL', 'BC75', 'CT256', 'MX9', 'Pharo', 'Mosu5', 'EM2', 'DRH', 'HVK-30', 'Oden', 'Maddon', 'KSP-45', 'RS79U', 'CX9', 'Juic', 'Mace', 'TEC9', 'MP5', 'FN90', 'UZI', 'LP53'],
    'smg',
    '衝鋒槍',
    { damage: 42, fireRate: 86, accuracy: 62, mobility: 88, range: 46 },
    ['QQ9', 'MP5', 'CBR4', 'LP53']
  ),
  ...makeWeaponList(
    ['DLA34', 'Loucas', 'PeP', 'SVD', 'Na45', 'HDR', 'XPR50', 'DLQ33', 'ZRG2', 'M21', 'KSG', 'AS50', 'LW3'],
    'sniper',
    '狙擊槍',
    { damage: 95, fireRate: 28, accuracy: 90, mobility: 45, range: 96 },
    ['DLQ33', 'SVD']
  ),
  ...makeWeaponList(
    ['R56', 'S370', 'CC37', 'PRO', 'Dingo', 'Hades', 'Holger50', 'Super', 'S36', 'MG42', 'L85'],
    'lmg',
    '輕機槍',
    { damage: 54, fireRate: 72, accuracy: 68, mobility: 52, range: 76 },
    ['R56', 'Holger50']
  ),
  ...makeWeaponList(
    ['BY75', 'Echo', 'PC90', 'JK12', 'KRM', 'P90', 'M1A'],
    'shotgun',
    '霰彈槍',
    { damage: 92, fireRate: 38, accuracy: 52, mobility: 82, range: 28 },
    ['BY75', 'KRM']
  ),
  ...makeWeaponList(
    ['Bate', 'H365', 'MOR-12', 'GF5', 'BCK', 'Type63', 'SCAR'],
    'marksman',
    '射手步槍',
    { damage: 78, fireRate: 44, accuracy: 84, mobility: 62, range: 84 },
    ['SCAR', 'Type63']
  ),
  ...makeWeaponList(
    ['GKS', 'ARM', 'Sen', 'Mxr', '3UR'],
    'pistol',
    '手槍',
    { damage: 52, fireRate: 64, accuracy: 72, mobility: 92, range: 38 },
    ['GKS', 'ARM']
  ),
  ...makeWeaponList(
    ['劍', '鋸子', '武士刀', '飛鏢', '小刀', '飛斧', '鐮刀', '釵', '三叉劍', '雙頭鋸子', '蝶刀', '十字弓', '雙棍', '拳套', '斧頭', '矛', '弓刀', '日輪刀'],
    'melee',
    '近戰武器',
    { damage: 90, fireRate: 55, accuracy: 80, mobility: 96, range: 18 },
    ['小刀', '武士刀', '鋸子']
  ),
];

// 戰術道具 / 連殺技能 / 終極技能
export const EQUIPMENT_CATALOG: EquipmentDef[] = [
  // 戰術道具 (10)
  { id: 'tac_smoke', name: '煙霧瓶', type: 'tactical', description: '投擲後釋放濃密戰術煙幕，遮蔽敵方視野與狙擊線' },
  { id: 'tac_slow', name: '緩速瓶', type: 'tactical', description: '破碎後產生低溫力場，大幅降低範圍內敵人移動速度' },
  { id: 'tac_gas', name: '催淚瓶', type: 'tactical', description: '釋放刺激性戰術瓦斯，使敵人無法舉鏡瞄準並持續咳嗽' },
  { id: 'tac_frag', name: '炸彈', type: 'tactical', description: '標準高爆破片手榴彈，可拉栓延遲投擲造成致命爆破' },
  { id: 'tac_mine', name: '地雷', type: 'tactical', description: '部署於必經通道的感應式闊劍地雷，敵人靠近自動引爆' },
  { id: 'tac_flash', name: '閃光彈', type: 'tactical', description: '強光與音爆雙重震撼，短暫致盲並震聾範圍內敵軍' },
  { id: 'tac_semtex', name: '黏性炸彈', type: 'tactical', description: '可黏附於牆面、載具或敵人身上的定時高爆雷' },
  { id: 'tac_c4', name: '搖控炸彈', type: 'tactical', description: '高威力 C4 塑胶炸藥，可手動遙控精準引爆' },
  { id: 'tac_trophy', name: '防爆器', type: 'tactical', description: '主動防禦系統，自動攔截並摧毀飛來的敵方投擲物與飛彈' },
  { id: 'tac_decoy', name: '誘餌彈', type: 'tactical', description: '模擬交火槍聲與雷達紅點，誘騙敵方判斷位置' },

  // 連殺技能 (10)
  { id: 'ss_uav', name: 'UAV', type: 'scorestreak', cost: 400, description: '無人偵察機升空，在小地圖上週期性掃描顯示敵軍位置' },
  { id: 'ss_shockrc', name: '電擊車', type: 'scorestreak', cost: 450, description: '自動尋敵戰術電擊小車，麻痺並鎖定最近的敵方目標' },
  { id: 'ss_tracker', name: '追縱炸彈', type: 'scorestreak', cost: 500, description: '獵殺無人機升空俯衝，自動鎖定敵方熱源進行精準轟炸' },
  { id: 'ss_armor', name: '防彈衣', type: 'scorestreak', cost: 600, description: '空投重型戰術防彈插板補給箱，全隊拾取獲得額外護甲值' },
  { id: 'ss_vision', name: '透視鏡', type: 'scorestreak', cost: 750, description: '開啟衛星熱成像掃描脈衝，短暫標記掩體後的敵軍輪廓' },
  { id: 'ss_support_heli', name: '支援直升機', type: 'scorestreak', cost: 850, description: '呼叫自動巡邏直升機盤旋戰場上空，提供持續火力掩護' },
  { id: 'ss_auav', name: '高級UAV', type: 'scorestreak', cost: 1200, description: '高空軌道偵察機，即時顯示所有敵軍精準位置與面向方向' },
  { id: 'ss_gunship_heli', name: '武裝直升機', type: 'scorestreak', cost: 1350, description: '親自操控重型武裝直升機機砲與火箭巢壓制地面目標' },
  { id: 'ss_ac130', name: '空中砲', type: 'scorestreak', cost: 1500, description: '呼叫 AC-130 空中砲艇，以 105mm 重砲、40mm 機砲進行毀滅轟炸' },
  { id: 'ss_swarm', name: '飛機群', type: 'scorestreak', cost: 1600, description: '釋放滿天蜂群獵殺無人機，全面封鎖並自動追擊全場敵軍' },

  // 終極技能 (7)
  { id: 'op_dualswords', name: '雙劍', type: 'operator_skill', description: '拔出高頻戰術雙刃，獲得極速衝刺、翻滾閃避與近身瞬殺能力' },
  { id: 'op_dualguns', name: '雙槍', type: 'operator_skill', description: '雙持高射速特製衝鋒手槍，近中距離傾瀉狂暴彈雨' },
  { id: 'op_cryogun', name: '冰凍槍', type: 'operator_skill', description: '發射極寒液態氮光束，瞬間凍結並粉碎範圍內敵軍' },
  { id: 'op_deathmachine', name: '死亡武器', type: 'operator_skill', description: '手持高轉速六管加特林重機槍，隨開火時間提升射速與穿透力' },
  { id: 'op_sparrow', name: '火力弓', type: 'operator_skill', description: '戰術爆破戰弓，蓄力提升射程，箭矢命中即引發高爆烈焰' },
  { id: 'op_compoundbow', name: '複合弓', type: 'operator_skill', description: '高精度消音穿甲複合弓，無聲瞬殺且可穿透多重掩體' },
  { id: 'op_firesupport', name: '火力支援', type: 'operator_skill', description: '使用雷射標定器呼叫軌道精準砲火覆蓋指定戰區' },
];

// 角色庫 (預設特戰兵 + 4神化 + 5傳奇)
export const CHARACTERS_CATALOG: CharacterDef[] = [
  {
    id: 'char_default_operator',
    name: '特戰先鋒 - 幽影',
    rarity: 'common',
    image: '/assets/operator_tactical_soldier.jpg',
    cutoutImage: '/assets/cutout_soldier.webp',
    bio: '第 141 聯合特遣隊現役突擊隊員，精通全地形城市巷戰與精準突入。',
    unlockedByDefault: true,
  },
  // 神化角色 (4)
  {
    id: 'char_mythic_templar',
    name: '聖殿騎士',
    rarity: 'mythic',
    image: '/assets/operator_mythic_templar.jpg',
    cutoutImage: '/assets/cutout_templar.webp',
    bio: '【神化特戰員】身披黑曜碳纖重甲與赤焰面罩的暗影審判者，戰場上的不滅神話。',
  },
  {
    id: 'char_mythic_frost',
    name: '寒魄凜皇',
    rarity: 'mythic',
    image: '/assets/operator_frost_sovereign.jpg',
    cutoutImage: '/assets/cutout_frost.webp',
    bio: '【神化特戰員】統御極地冰封戰線的最高指揮官，裝甲凝結永凍寒晶。',
  },
  {
    id: 'char_mythic_seaspirit',
    name: '海靈 - 深海靈音',
    rarity: 'mythic',
    image: '/assets/operator_frost_sovereign.jpg',
    cutoutImage: '/assets/cutout_frost.webp',
    bio: '【神化特戰員】來自深淵海溝的戰術潛行者，以聲納脈衝鎖定獵物。',
  },
  {
    id: 'char_mythic_siren',
    name: '海妖',
    rarity: 'mythic',
    image: '/assets/operator_mythic_templar.jpg',
    cutoutImage: '/assets/cutout_templar.webp',
    bio: '【神化特戰員】深海幽靈特勤組首領，配備流體光學迷彩與高頻震波裝甲。',
  },
  // 傳奇角色 (5)
  {
    id: 'char_leg_reaper',
    name: '死神',
    rarity: 'legendary',
    image: '/assets/operator_legendary_reaper.jpg',
    cutoutImage: '/assets/cutout_reaper.webp',
    bio: '【傳奇特戰員】配戴戰術骷髏防彈面具的暗殺專家，所到之處寸草不生。',
  },
  {
    id: 'char_leg_shadow',
    name: '暗隱者',
    rarity: 'legendary',
    image: '/assets/operator_legendary_reaper.jpg',
    cutoutImage: '/assets/cutout_reaper.webp',
    bio: '【傳奇特戰員】夜幕滲透部隊代號零號，專精無聲狙殺與電子反制。',
  },
  {
    id: 'char_leg_sonia',
    name: '蘇尼亞',
    rarity: 'legendary',
    image: '/assets/operator_tactical_soldier.jpg',
    cutoutImage: '/assets/cutout_soldier.webp',
    bio: '【傳奇特戰員】生化戰區前線戰術指揮官，配備高機動奈米防護外骨骼。',
  },
  {
    id: 'char_leg_lonewolf',
    name: '孤狼 - 深夜曙光',
    rarity: 'legendary',
    image: '/assets/operator_legendary_reaper.jpg',
    cutoutImage: '/assets/cutout_reaper.webp',
    bio: '【傳奇特戰員】獨自穿越焦土荒原的荒野獵人，在黎明前完成致命一擊。',
  },
  {
    id: 'char_leg_firegod',
    name: '火神 - 煉炎聚變',
    rarity: 'legendary',
    image: '/assets/operator_mythic_templar.jpg',
    cutoutImage: '/assets/cutout_templar.webp',
    bio: '【傳奇特戰員】搭載熱核聚變戰術爐心的重裝爆破專家，烈焰焚盡戰線。',
  },
];

// 預設 10 抽星幣階梯價格（後台可隨時自由修改每一池的價格！）
const DEFAULT_MYTHIC_PRICES = [30, 80, 120, 300, 500, 800, 1300, 2000, 2800, 4200];
const DEFAULT_LEGENDARY_PRICES = [20, 55, 100, 240, 420, 700, 1100, 1600, 2200, 3200];
const DEFAULT_DUAL_PRICES = [30, 70, 120, 280, 480, 780, 1250, 1900, 2600, 3800];
const DEFAULT_ARCHIVE_PRICES = [25, 60, 110, 260, 450, 750, 1200, 1750, 2400, 3500];

// 建立 10 格不重複轉盤內容輔助器
function buildTenSlotItems(
  poolId: string,
  mainSkinName: string,
  baseWeapon: string,
  mainRarity: 'mythic' | 'legendary',
  pairedChar: { id: string; name: string; rarity: 'mythic' | 'legendary' | 'epic' },
  secondMain?: { skinName: string; baseWeapon: string }
): DrawRewardItem[] {
  return [
    {
      slot: 1,
      id: `${poolId}_main`,
      name: mainSkinName,
      itemType: baseWeapon === '鋸子' || baseWeapon === '蝶刀' || baseWeapon === '鐮刀' || baseWeapon === '雙棍' || baseWeapon === '拳套' || baseWeapon === '矛' || baseWeapon === '釵' || baseWeapon === '日輪刀' ? 'melee_skin' : 'weapon_skin',
      rarity: mainRarity,
      baseWeapon,
      weight: 1, // 0.08% 級別大獎權重
    },
    secondMain
      ? {
          slot: 2,
          id: `${poolId}_main2`,
          name: secondMain.skinName,
          itemType: 'weapon_skin',
          rarity: 'legendary',
          baseWeapon: secondMain.baseWeapon,
          weight: 2,
        }
      : {
          slot: 2,
          id: pairedChar.id,
          name: pairedChar.name,
          itemType: 'character',
          rarity: pairedChar.rarity,
          weight: 3,
        },
    {
      slot: 3,
      id: `${poolId}_sub_wpn`,
      name: `GKS - ${mainSkinName.split(' - ')[1] || mainSkinName}戰術版`,
      itemType: 'weapon_skin',
      rarity: 'epic',
      baseWeapon: 'GKS',
      weight: 12,
    },
    {
      slot: 4,
      id: `${poolId}_melee`,
      name: `武士刀 - ${mainSkinName.split(' - ')[1] || '戰術'}塗裝`,
      itemType: 'melee_skin',
      rarity: 'epic',
      baseWeapon: '武士刀',
      weight: 16,
    },
    {
      slot: 5,
      id: `${poolId}_tac`,
      name: `煙霧瓶 - ${mainSkinName.split(' - ')[1] || '極光'}`,
      itemType: 'tactical_skin',
      rarity: 'epic',
      weight: 22,
    },
    {
      slot: 6,
      id: `${poolId}_tac2`,
      name: `黏性炸彈 - ${mainSkinName.split(' - ')[1] || '戰火'}`,
      itemType: 'tactical_skin',
      rarity: 'epic',
      weight: 28,
    },
    {
      slot: 7,
      id: `${poolId}_card`,
      name: `名片 - ${mainSkinName}`,
      itemType: 'calling_card',
      rarity: 'epic',
      weight: 35,
    },
    {
      slot: 8,
      id: `${poolId}_frame`,
      name: `頭像框 - ${mainSkinName.split(' - ')[1] || mainSkinName}`,
      itemType: 'avatar_frame',
      rarity: 'epic',
      weight: 42,
    },
    {
      slot: 9,
      id: `${poolId}_gold_800`,
      name: '戰備補給 880 金幣',
      itemType: 'gold',
      rarity: 'epic',
      weight: 50,
    },
    {
      slot: 10,
      id: `${poolId}_gold_500`,
      name: '戰備補給 500 金幣',
      itemType: 'gold',
      rarity: 'epic',
      weight: 60,
    },
  ];
}

// 16 套神化武器清單 (手繪稿全收錄)
const MYTHIC_RAW: { base: string; skin: string; collab?: string; activeDefault?: boolean; lobbyFeatured?: boolean; charIdx: number }[] = [
  { base: 'F2000', skin: 'F2000 - 凜冽破曉', activeDefault: true, lobbyFeatured: true, charIdx: 2 }, // 寒魄凜皇
  { base: 'RAM7', skin: 'RAM7 - 曜隕序列', activeDefault: true, charIdx: 1 }, // 聖殿騎士
  { base: '鋸子', skin: '鋸子 - 超重低音', activeDefault: true, charIdx: 4 },
  { base: 'M13', skin: 'M13 - 超導晨星', activeDefault: false, charIdx: 1 },
  { base: 'ICR-1', skin: 'ICR-1 - 古代神器', activeDefault: false, charIdx: 2 },
  { base: 'Switch9', skin: 'Switch9 - 順斬影極', collab: '攻殼機動隊', activeDefault: false, charIdx: 4 },
  { base: 'Krig6', skin: 'Krig6 - 冰霜巨龍', collab: '決勝時刻M', activeDefault: true, charIdx: 2 },
  { base: 'CBR4', skin: 'CBR4 - 諸神黃昏', activeDefault: false, charIdx: 1 },
  { base: 'AK47', skin: 'AK47 - 虛空幻影', activeDefault: false, charIdx: 3 },
  { base: 'DLQ33', skin: 'DLQ33 - 紅蓮天誅', activeDefault: false, charIdx: 1 },
  { base: 'M4', skin: 'M4 - 銀河碎片', activeDefault: false, charIdx: 3 },
  { base: 'CX9', skin: 'CX9 - 希爾福', activeDefault: false, charIdx: 3 },
  { base: 'PRO', skin: 'PRO - 烽火戰殤', activeDefault: false, charIdx: 1 },
  { base: 'Groza', skin: 'Groza - 沙輪漠影', activeDefault: false, charIdx: 4 },
  { base: 'MP5', skin: 'MP5 - 蒼穹瑞焰', activeDefault: false, charIdx: 2 },
  { base: 'LW3', skin: 'LW3 - 數斬墨隕', activeDefault: false, charIdx: 1 },
];

// 11 套典藏武器清單 (手繪稿賽季全收錄)
const ARCHIVE_RAW: { season: string; base: string; skin: string; activeDefault?: boolean }[] = [
  { season: '2023-S2~3', base: 'ARM', skin: 'ARM - 幽冥戰馬' },
  { season: '2023-S4~5', base: 'R56', skin: 'R56 - 炎舞白雪' },
  { season: '2023-S6~7', base: 'JK64', skin: 'JK64 - 詛咒慧星' },
  { season: '2023-S8~9', base: 'BY75', skin: 'BY75 - 邪能血咒' },
  { season: '2023-S10~12', base: 'QQ9', skin: 'QQ9 - 流金歲月' },
  { season: '2024-S1~2', base: 'Bate', skin: 'Bate - 使命戰場' },
  { season: '2024-S3~4', base: 'HVK-30', skin: 'HVK-30 - 沉海漫游' },
  { season: '2024-S5~6', base: 'XPR50', skin: 'XPR50 - 火力全開' },
  { season: '2024-S7~8', base: 'CR56', skin: 'CR56 - 生化武器' },
  { season: '2024-S9~10', base: 'Super', skin: 'Super - 和平使者' },
  { season: '2024-S11~12', base: 'BCK', skin: 'BCK - 絕境迷城', activeDefault: true },
];

// 60 把傳奇武器清單 (手繪稿全收錄 + 聯動標記)
const LEGENDARY_RAW: { base: string; skin: string; collab?: string; activeDefault?: boolean }[] = [
  { base: 'JK64', skin: 'JK64 - 自投羅網', activeDefault: true },
  { base: 'M16', skin: 'M16 - 皇家艦隊' },
  { base: 'DLA34', skin: 'DLA34 - 菱光隨影' },
  { base: 'Bate', skin: 'Bate - 收容怪物', collab: 'SCP', activeDefault: true },
  { base: 'AS5', skin: 'AS5 - 見證愛情' },
  { base: 'KN-44', skin: 'KN-44 - 九尾妖狐' },
  { base: '地雷', skin: '地雷 - 死亡追緝' },
  { base: 'GKS', skin: 'GKS - 紅色警戒' },
  { base: 'CR56', skin: 'CR56 - 生化武力' },
  { base: '釵', skin: '釵 - 暗影歸來' },
  { base: 'M4', skin: 'M4 - 微笑小醜' },
  { base: 'MSMC', skin: 'MSMC - 進化輿論' },
  { base: 'LAPA', skin: 'LAPA - 搖滾樂曲', collab: '世界計畫' },
  { base: 'BY75', skin: 'BY75 - 血之復仇' },
  { base: 'QQ9', skin: 'QQ9 - 熔煉聚變' },
  { base: '蝶刀', skin: '蝶刀 - 焰紅迷惑' },
  { base: 'PP19', skin: 'PP19 - 月夜星光' },
  { base: 'PRO', skin: 'PRO - 暗燃邪眼' },
  { base: 'CR56', skin: 'CR56 - 火柴人', collab: '火柴人限定', activeDefault: true },
  { base: '鐮刀', skin: '鐮刀 - 黑馗魁士' },
  { base: 'MX9', skin: 'MX9 - 暗黑古堡' },
  { base: 'ASVAL', skin: 'ASVAL - 無邊天際' },
  { base: 'XPR50', skin: 'XPR50 - 先進火力' },
  { base: 'AK117', skin: 'AK117 - 含沙射影' },
  { base: 'Holger50', skin: 'Holger50 - 南瓜之夜' },
  { base: 'Vigo', skin: 'Vigo - 天火焚日' },
  { base: 'Dingo', skin: 'Dingo - 向量波動' },
  { base: 'HVK-30', skin: 'HVK-30 - 深海極光' },
  { base: 'SVD', skin: 'SVD - 星際之役' },
  { base: 'M13', skin: 'M13 - 龍橙吉時' },
  { base: 'SVD', skin: 'SVD - 星球之役' },
  { base: '雙棍', skin: '雙棍 - 狐妖魅影' },
  { base: 'Super', skin: 'Super - 二周年', collab: '二周年限定' },
  { base: 'JK12', skin: 'JK12 - 甜蜜微笑' },
  { base: 'IEA45', skin: 'IEA45 - 黑暗光耀' },
  { base: 'PeP', skin: 'PeP - 流金歲月' },
  { base: 'BOS15', skin: 'BOS15 - 聖殿之神' },
  { base: 'Maddon', skin: 'Maddon - 原神之界', collab: '原神聯動' },
  { base: 'CT256', skin: 'CT256 - 千年遺谷' },
  { base: 'HDR', skin: 'HDR - 萬龍出谷' },
  { base: 'Mace', skin: 'Mace - 亡命賭徒' },
  { base: 'BCK', skin: 'BCK - 失落禁地' },
  { base: 'HD25', skin: 'HD25 - 鬼面千魍' },
  { base: 'Krig6', skin: 'Krig6 - 火神域', collab: '火影忍者' },
  { base: 'P90', skin: 'P90 - 極限音浪' },
  { base: '拳套', skin: '拳套 - 火之樂' },
  { base: 'ICR-1', skin: 'ICR-1 - 粒子光能' },
  { base: 'M21', skin: 'M21 - 沙漠之丘' },
  { base: 'CBR4', skin: 'CBR4 - 煥彩音界' },
  { base: 'Type63', skin: 'Type63 - 血泊沙漠' },
  { base: 'Na45', skin: 'Na45 - 攝魂魔界' },
  { base: 'L85', skin: 'L85 - 雷鳴烈焰' },
  { base: '矛', skin: '矛 - 焰矛狂潮' },
  { base: 'PeP', skin: 'PeP - 黑耀戰域' },
  { base: 'M19', skin: 'M19 - 赤炎蛇皇' },
  { base: 'AK47', skin: 'AK47 - 琉璃戀語' },
  { base: 'DLQ33', skin: 'DLQ33 - 冰魄龍尊', activeDefault: true },
  { base: 'M4', skin: 'M4 - 深海迷航' },
  { base: '日輪刀', skin: '日輪刀 - 炎柱覺醒', collab: '鬼滅之刃' },
  { base: 'Groza', skin: 'Groza - 日輪血色', collab: '鬼滅之刃' },
];

// 彙整所有轉盤寶庫 (全部永久保存在後台，隨時一鍵上架回歸！)
export const LUCKY_DRAWS_VAULT: LuckyDrawDef[] = [
  // 16 神化轉盤
  ...MYTHIC_RAW.map((m, i) => {
    const id = `draw_mythic_${i + 1}`;
    const char = CHARACTERS_CATALOG[m.charIdx] || CHARACTERS_CATALOG[1];
    return {
      id,
      title: `【神化轉盤】${m.skin}`,
      drawType: 'mythic' as const,
      collabTag: m.collab,
      featuredWeapon: m.skin,
      active: Boolean(m.activeDefault),
      isLobbyFeatured: Boolean(m.lobbyFeatured),
      bannerImage: '/assets/mythic_f2000_dawn.jpg',
      prices: [...DEFAULT_MYTHIC_PRICES],
      items: buildTenSlotItems(id, m.skin, m.base, 'mythic', {
        id: char.id,
        name: char.name,
        rarity: 'mythic',
      }),
    };
  }),

  // 2 雙傳奇回歸
  {
    id: 'draw_dual_dark_twins',
    title: '【雙傳奇回歸】黑暗雙星',
    drawType: 'dual_legendary',
    featuredWeapon: 'IEA45 - 黑暗光耀',
    secondaryFeatured: 'MX9 - 暗黑古堡',
    active: true,
    isLobbyFeatured: false,
    bannerImage: '/assets/mythic_f2000_dawn.jpg',
    prices: [...DEFAULT_DUAL_PRICES],
    items: buildTenSlotItems(
      'draw_dual_dark_twins',
      'IEA45 - 黑暗光耀',
      'IEA45',
      'legendary',
      { id: 'char_leg_shadow', name: '暗隱者', rarity: 'legendary' },
      { skinName: 'MX9 - 暗黑古堡', baseWeapon: 'MX9' }
    ),
  },
  {
    id: 'draw_dual_halloween_twins',
    title: '【雙傳奇回歸】萬聖雙星',
    drawType: 'dual_legendary',
    featuredWeapon: 'Holger50 - 南瓜之夜',
    secondaryFeatured: 'Na45 - 攝魂魔界',
    active: false,
    isLobbyFeatured: false,
    bannerImage: '/assets/mythic_f2000_dawn.jpg',
    prices: [...DEFAULT_DUAL_PRICES],
    items: buildTenSlotItems(
      'draw_dual_halloween_twins',
      'Holger50 - 南瓜之夜',
      'Holger50',
      'legendary',
      { id: 'char_leg_reaper', name: '死神', rarity: 'legendary' },
      { skinName: 'Na45 - 攝魂魔界', baseWeapon: 'Na45' }
    ),
  },

  // 11 賽季典藏轉盤
  ...ARCHIVE_RAW.map((a, i) => {
    const id = `draw_archive_${i + 1}`;
    const legChars = CHARACTERS_CATALOG.filter((c) => c.rarity === 'legendary');
    const char = legChars[i % legChars.length];
    return {
      id,
      title: `【典藏武器】${a.skin}`,
      drawType: 'archive' as const,
      seasonTag: a.season,
      featuredWeapon: a.skin,
      active: Boolean(a.activeDefault),
      isLobbyFeatured: false,
      bannerImage: '/assets/mythic_f2000_dawn.jpg',
      prices: [...DEFAULT_ARCHIVE_PRICES],
      items: buildTenSlotItems(id, a.skin, a.base, 'legendary', {
        id: char.id,
        name: char.name,
        rarity: 'legendary',
      }),
    };
  }),

  // 60 傳奇武器轉盤
  ...LEGENDARY_RAW.map((l, i) => {
    const id = `draw_leg_${i + 1}`;
    const legChars = CHARACTERS_CATALOG.filter((c) => c.rarity === 'legendary');
    const char = legChars[i % legChars.length];
    return {
      id,
      title: `【傳奇轉盤】${l.skin}`,
      drawType: 'legendary' as const,
      collabTag: l.collab,
      featuredWeapon: l.skin,
      active: Boolean(l.activeDefault),
      isLobbyFeatured: false,
      bannerImage: '/assets/mythic_f2000_dawn.jpg',
      prices: [...DEFAULT_LEGENDARY_PRICES],
      items: buildTenSlotItems(id, l.skin, l.base, 'legendary', {
        id: char.id,
        name: char.name,
        rarity: 'legendary',
      }),
    };
  }),
];

// 18 款綜合補給箱 (手繪稿全收錄)
const CRATE_NAMES: { name: string; collab?: string; wpn: string; active?: boolean }[] = [
  { name: '萬聖補給', wpn: 'AK47', active: true },
  { name: '極凍雪地', wpn: 'Krig6', active: true },
  { name: '賞金獵人', wpn: 'DLQ33', active: true },
  { name: '深夜狼人', wpn: 'QQ9', active: false },
  { name: '命中情人', wpn: 'M13', active: false },
  { name: '太空銀河', wpn: 'CBR4', active: true },
  { name: '二周年補給', wpn: 'Super', active: false },
  { name: '閃亮月光', wpn: 'Switch9', active: false },
  { name: '和平騎士', wpn: 'ICR-1', active: false },
  { name: '原神之役', collab: '原神', wpn: 'Maddon', active: false },
  { name: '特戰部隊', wpn: 'M4A1', active: true },
  { name: '戰場直擊', wpn: 'RAM7', active: true },
  { name: '基地之役', wpn: 'Grau556', active: false },
  { name: '火神之淚', collab: '火影忍者', wpn: 'AK117', active: false },
  { name: '酷熱沙漠', wpn: 'SCAR', active: false },
  { name: '寒域秘盒', wpn: 'F2000', active: true },
  { name: '銀光誓約', wpn: 'LW3', active: false },
  { name: '星核戰戟', wpn: 'BP50', active: true },
];

export const SUPPLY_CRATES_CATALOG: SupplyCrateDef[] = CRATE_NAMES.map((c, idx) => ({
  id: `crate_${idx + 1}`,
  name: `${c.name}補給箱`,
  collabTag: c.collab,
  priceStarCoins: 60,
  tenPullPrice: 540,
  active: Boolean(c.active),
  featuredRewards: [
    { id: `crate_${idx + 1}_r1`, name: `${c.wpn} - ${c.name}`, rarity: 'legendary', itemType: 'weapon_skin', baseWeapon: c.wpn },
    { id: `crate_${idx + 1}_r2`, name: `MP5 - ${c.name}制式`, rarity: 'epic', itemType: 'weapon_skin', baseWeapon: 'MP5' },
    { id: `crate_${idx + 1}_r3`, name: `武士刀 - ${c.name}`, rarity: 'epic', itemType: 'melee_skin', baseWeapon: '武士刀' },
    { id: `crate_${idx + 1}_r4`, name: `特戰迷彩 - ${c.name}塗裝`, rarity: 'epic', itemType: 'calling_card' },
  ],
}));

// 金幣商店 5 大系列 (手繪稿全收錄)
export const GOLD_STORE_CATALOG: GoldShopSeriesDef[] = [
  {
    id: 'gold_midautumn',
    seriesName: '中秋佳節',
    active: true,
    items: [
      { id: 'gs_ma_1', name: 'M4 - 中秋佳節', baseWeapon: 'M4', rarity: 'epic', priceGold: 1500 },
      { id: 'gs_ma_2', name: 'QQ9 - 月影桂香', baseWeapon: 'QQ9', rarity: 'rare', priceGold: 900 },
      { id: 'gs_ma_3', name: '小刀 - 玉兔寒芒', baseWeapon: '小刀', rarity: 'rare', priceGold: 600 },
    ],
  },
  {
    id: 'gold_wintersnow',
    seriesName: '冬天立雪',
    active: true,
    items: [
      { id: 'gs_ws_1', name: 'ICR-1 - 冬天立雪', baseWeapon: 'ICR-1', rarity: 'epic', priceGold: 1800 },
      { id: 'gs_ws_2', name: 'DLQ33 - 霜凍狙擊', baseWeapon: 'DLQ33', rarity: 'epic', priceGold: 2200 },
      { id: 'gs_ws_3', name: 'BY75 - 寒霜破甲', baseWeapon: 'BY75', rarity: 'rare', priceGold: 1000 },
    ],
  },
  {
    id: 'gold_newyeardragon',
    seriesName: '龍騰新春',
    active: true,
    items: [
      { id: 'gs_ny_1', name: 'AK47 - 龍騰新春', baseWeapon: 'AK47', rarity: 'epic', priceGold: 2500 },
      { id: 'gs_ny_2', name: 'M13 - 祥龍瑞氣', baseWeapon: 'M13', rarity: 'epic', priceGold: 2400 },
      { id: 'gs_ny_3', name: '武士刀 - 赤龍斬', baseWeapon: '武士刀', rarity: 'epic', priceGold: 1600 },
    ],
  },
  {
    id: 'gold_deepsea',
    seriesName: '奇幻深海',
    active: true,
    items: [
      { id: 'gs_ds_1', name: 'CBR4 - 奇幻深海', baseWeapon: 'CBR4', rarity: 'epic', priceGold: 2000 },
      { id: 'gs_ds_2', name: 'Holger50 - 深淵水母', baseWeapon: 'Holger50', rarity: 'rare', priceGold: 1200 },
    ],
  },
  {
    id: 'gold_endlesspulse',
    seriesName: '無盡脈衝',
    active: true,
    items: [
      { id: 'gs_ep_1', name: 'RAM7 - 無盡脈衝', baseWeapon: 'RAM7', rarity: 'epic', priceGold: 2800 },
      { id: 'gs_ep_2', name: 'LP53 - 電磁脈衝', baseWeapon: 'LP53', rarity: 'epic', priceGold: 2200 },
      { id: 'gs_ep_3', name: 'SCAR - 數位網格', baseWeapon: 'SCAR', rarity: 'rare', priceGold: 1100 },
    ],
  },
];

// BP 通行證：2024-S12 冰封聖地 (滿級 50 級)
export const BATTLE_PASS_CONFIG = {
  seasonId: '2024-S12',
  title: '冰封聖地',
  maxTier: 50,
  premiumPriceStarCoins: 520,
  tiers: Array.from({ length: 50 }, (_, i) => {
    const tier = i + 1;
    let freeReward: { type: string; amount: number; label: string; itemId?: string } = { type: 'gold', amount: 150, label: '150 金幣' };
    let premiumReward: { type: string; amount: number; label: string; itemId?: string } = { type: 'gold', amount: 300, label: '300 金幣', itemId: '' };

    if (tier === 1) {
      premiumReward = { type: 'weapon_skin', amount: 1, label: 'RAM7 - 冰封聖地', itemId: 'bp_ram7_frost' };
    } else if (tier === 12) {
      freeReward = { type: 'weapon_skin', amount: 1, label: 'LP53 - 極地迷彩', itemId: 'bp_lp53_arctic' };
      premiumReward = { type: 'character', amount: 1, label: '蘇尼亞', itemId: 'char_leg_sonia' };
    } else if (tier === 21) {
      freeReward = { type: 'gold', amount: 500, label: '500 金幣' };
      premiumReward = { type: 'weapon_skin', amount: 1, label: 'DLQ33 - 永凍冰晶', itemId: 'bp_dlq33_ice' };
    } else if (tier === 35) {
      premiumReward = { type: 'weapon_skin', amount: 1, label: 'CBR4 - 聖地守衛', itemId: 'bp_cbr4_sanctuary' };
    } else if (tier === 50) {
      freeReward = { type: 'gold', amount: 1000, label: '1,000 金幣' };
      premiumReward = { type: 'weapon_skin', amount: 1, label: 'F2000 - 冰封王座 (滿級史詩)', itemId: 'bp_f2000_throne' };
    } else if (tier % 5 === 0) {
      premiumReward = { type: 'star', amount: 40, label: '40 星幣返還', itemId: '' };
    }
    return { tier, freeReward, premiumReward };
  }),
};

// 四大遊戲模式完整設定 (100% 依手繪稿錄入)
export const MULTIPLAYER_CONFIG = {
  coreModes: [
    '重生模式', '隨機重生', '經典爆破', '據點爭奪', '為己而戰',
    '單點佔領', '擊殺確認', '多點佔領', '雙人作戰', '傳送門',
  ],
  practiceModes: ['練習場', '新手教學', '自訂房'],
  limitedModes: [
    { id: 'ltm_1', name: '躲貓貓', active: true },
    { id: 'ltm_2', name: '無限火力', active: true },
    { id: 'ltm_3', name: '近戰模式', active: false },
    { id: 'ltm_4', name: '狙擊模式', active: true },
    { id: 'ltm_5', name: '擊落晨星', active: false },
    { id: 'ltm_6', name: '三點爆破', active: false },
    { id: 'ltm_7', name: '合力 3v3', active: false },
    { id: 'ltm_8', name: '軍火之王', active: true },
    { id: 'ltm_9', name: '黑夜模式', active: false },
    { id: 'ltm_10', name: '南瓜之亂', active: false },
    { id: 'ltm_11', name: '連殺之王', active: false },
    { id: 'ltm_12', name: '保護模式', active: false },
    { id: 'ltm_13', name: '火力全開', active: true },
    { id: 'ltm_14', name: '快速單挑', active: false },
    { id: 'ltm_15', name: '音樂打擊', active: false },
    { id: 'ltm_16', name: '臥底達令', active: false },
    { id: 'ltm_17', name: '雪球大戰', active: true },
    { id: 'ltm_18', name: '經典攻防', active: false },
    { id: 'ltm_19', name: '搶旗大作戰', active: false },
    { id: 'ltm_20', name: '浮力射擊', active: false },
  ],
  coreMaps: [
    '隨機', '選擇之地', '槍火戰區', '死亡遊輪', '奪命貨櫃', '浴血機場', '商場大廈',
    '十字路口', '鄉村大街', '購物廣場', '幻影城市', '失落森林', '高鐵站', '表演舞臺',
    '核彈小鎮', '平民區', '童話世界', '無盡之城', '空中花園', '極寒雪地', '龍居之鎮',
    '運動廣場', '神魔之殿', '軍火基地', '酷熱沙漠', '火焰深淵', '春晚市場', '亡者之都',
    '深海沉船', '天界之界',
  ],
  limitedMaps: [
    { id: 'ltmap_1', name: '選擇之地 - 萬聖節', active: false },
    { id: 'ltmap_2', name: '鄉村大街 - 春晚', active: false },
    { id: 'ltmap_3', name: '購物廣場 - 愛情', active: false },
    { id: 'ltmap_4', name: '失落森林 - 南瓜', active: false },
    { id: 'ltmap_5', name: '核彈小鎮 - 雪地', active: true },
    { id: 'ltmap_6', name: '死亡遊輪 - 週年', active: false },
    { id: 'ltmap_7', name: '槍火戰區 (舊)', active: true },
    { id: 'ltmap_8', name: '十字路口 - 火神', active: false },
    { id: 'ltmap_9', name: '軍火基地 - 冬雪', active: true },
    { id: 'ltmap_10', name: '奪命貨櫃 - 三週年', active: false },
    { id: 'ltmap_11', name: '春晚市場 - 國慶', active: false },
  ],
};

export const BATTLE_ROYALE_CONFIG = {
  subModes: [
    {
      id: 'br_survival',
      name: '生存大逃殺',
      teamSizes: ['1人 (單人)', '2人 (雙排)', '3人 (三排)', '4人 (四排)', '5人 (五人戰隊)'],
      rules: ['單命', '復活', '經濟'],
      maps: ['焦土戰線', '彈雨荒原'],
    },
    {
      id: 'br_groundwar',
      name: '地面行動',
      teamSizes: ['軍團混戰'],
      rules: ['經典'],
      maps: ['酷熱沙漠'],
    },
  ],
};

export const PVE_MONSTER_CONFIG = {
  modes: ['無盡模式', '限時模式', '任務模式', '無敵模式'],
  teamSizes: ['一人', '二人', '三人', '四人', '五人', '六人'],
  layers: ['隨機', '基礎層', '黑暗層', '睡夢層', '住宿層', '童話層', '深水層', '神殿層', '火靈層'],
  difficulties: ['新手', '簡單', '普通', '困難', '惡夢'],
};

export const STORY_CAMPAIGNS = [
  {
    id: 'story_iceblood',
    title: '冰雪血戰',
    subtitle: '極北永凍防線突圍行動',
    rewardPreview: '首通每章獎勵 400 金幣 + 戰役經驗',
    chapters: [
      { num: 1, title: '冰封之戰', briefing: '暴風雪掩蓋了極寒基地的通訊訊號，先遣特戰小隊必須在零下四十度的冰原奪回前哨雷達站。', rewardGold: 400 },
      { num: 2, title: '血戰黎明', briefing: '敵軍裝甲師於破曉前發動全面反撲，堅守冰封壕溝直到空中砲艇支援抵達。', rewardGold: 500 },
      { num: 3, title: '霜雪征途', briefing: '深入敵後摧毀寒霜飛彈發射井，在雪崩吞沒山谷前完成撤離。', rewardGold: 800 },
    ],
  },
  {
    id: 'story_newyearmarket',
    title: '硝煙年市',
    subtitle: '春晚舊城區暗影危機',
    rewardPreview: '首通每章獎勵 450 金幣 + 戰役經驗',
    chapters: [
      { num: 1, title: '年市初燃', briefing: '除夕夜的春晚市場突遭不明武裝封鎖，特遣隊喬裝潛入混亂街區。', rewardGold: 450 },
      { num: 2, title: '交易破裂', briefing: '地下軍火交易現場爆發交火，攔截攜帶機密硬碟的叛逃情報官。', rewardGold: 450 },
      { num: 3, title: '年貨為盾', briefing: '被困於狹窄年貨攤位走廊，利用掩體抵禦四面八方的突擊火力。', rewardGold: 450 },
      { num: 4, title: '巷戰激烈', briefing: '逐屋清理舊城騎樓狙擊手，打通前往鐘樓廣場的戰術走廊。', rewardGold: 500 },
      { num: 5, title: '紅燈迷局', briefing: '滿街紅燈籠下隱藏著雷射詭雷陣，解除炸彈並識破敵方誘餌。', rewardGold: 500 },
      { num: 6, title: '爆竹風暴', briefing: '趁漫天煙火與爆竹巨響掩護，對敵軍指揮所發起無聲奇襲。', rewardGold: 550 },
      { num: 7, title: '人群突圍', briefing: '護送受困平民撤往高鐵站安全區，阻擊追擊的武裝車隊。', rewardGold: 550 },
      { num: 8, title: '硝煙散盡', briefing: '於破曉前的商場大廈頂樓對決幕後傭兵首領。', rewardGold: 600 },
      { num: 9, title: '年市未燃', briefing: '回收殘餘引信，揭開隱藏在年市衝突背後的「灰色帝國」陰謀。', rewardGold: 1000 },
    ],
  },
  {
    id: 'story_greyempire',
    title: '灰色帝國',
    subtitle: '地下辛迪加終極審判',
    rewardPreview: '首通每章獎勵 500 金幣 + 專屬榮譽',
    chapters: [
      { num: 1, title: '黑暗誓約', briefing: '潛入灰色帝國控制的海港貨櫃區，取得高層密會名單。', rewardGold: 500 },
      { num: 2, title: '血染街頭', briefing: '秘密據點曝光，在暴雨中的幻影城市街頭殺出重圍。', rewardGold: 500 },
      { num: 3, title: '鋼鐵獵手', briefing: '摧毀巡邏中的重裝機甲車隊，癱瘓帝國城防網路。', rewardGold: 500 },
      { num: 4, title: '權謀暗戰', briefing: '滲透帝國金融大廈，竊取跨國黑市資金流向。', rewardGold: 550 },
      { num: 5, title: '赤血崛起', briefing: '支援反抗軍奪回軍火基地，重整重型武裝火力。', rewardGold: 600 },
      { num: 6, title: '權謀暗戰2', briefing: '雙面間諜身份敗露，在限時內營救遭伏擊的盟友小隊。', rewardGold: 650 },
      { num: 7, title: '背叛之刃', briefing: '昔日戰友倒戈相向，於空中花園展開宿命狙擊對決。', rewardGold: 700 },
      { num: 8, title: '暴力邊緣', briefing: '強攻神魔之殿外圍防線，突破三重重機槍碉堡。', rewardGold: 750 },
      { num: 9, title: '交易背後', briefing: '揭穿終極生化武器的真正買家，阻止貨輪出港。', rewardGold: 850 },
      { num: 10, title: '最後審判', briefing: '攻入灰色帝國中樞核心，徹底瓦解暗影政權！', rewardGold: 1500 },
    ],
  },
];

export const INITIAL_GAME_CONFIG = {
  gameTitle: '火柴人大逃亡',
  publisher: '丞丞GAME 發行',
  version: '1.32.0',
  updateDate: '2026/12/25',
  updateTitle: '1.32.0 聖誕節回歸更新',
  updateBullets: [
    '🎄 全新「即時 3D 動態戰術機庫與立體特戰兵大廳」重磅實裝（支援 360° 旋轉視角與實景飄雪）',
    '❄️ 聖誕節限時回歸：神化「F2000 - 凜冽破曉」與經典神化／雙傳奇轉盤限時返場',
    '🎁 聖誕指揮官專屬好禮：活動期間登入信箱領取聖誕戰備補給（金幣＋星幣）',
    '🔥 冬季特別活動：「聖誕核武鎮」＆「雪地狙擊戰 / 10v10 極地亂鬥」限時開放',
    '☁️ 雲端永久存檔系統正式上線，玩家帳號、貨幣與武器收藏永久保存不遺失',
  ],
  newPreviewTitle: '跨年搶先預告：2027 極光破曉行動',
  newPreviewContent: '聖誕回歸慶典後將接力登場跨年限定雙神化轉盤與全新極地特別模式，記得隨時關注信箱補給與官方即時推播！',
};

export interface EventRewardDef {
  gold?: number;
  star?: number;
  item?: { id: string; name: string; itemType: string; rarity: string; baseWeapon?: string } | null;
}

export interface EventSignInDayDef {
  day: number;
  label: string;
  reward: EventRewardDef;
}

export interface EventMissionDef {
  id: string;
  title: string;
  type: 'login' | 'matches' | 'wins' | 'loadout';
  target: number;
  points: number;
  reward: EventRewardDef;
}

export interface EventMilestoneDef {
  id: string;
  requiredPoints: number;
  label: string;
  reward: EventRewardDef;
}

export interface EventCustomRewardDef {
  id: string;
  label: string;
  reward: EventRewardDef;
}

export interface ReturnEventDef {
  id: string;
  title: string;
  subtitle: string;
  tag: string;
  theme: 'dusk_gold' | 'frost_blue' | 'mythic_red' | 'festival_crimson';
  startDate: string;
  endDate: string;
  active: boolean;
  allowEarlyClaim: boolean;
  bannerImage: string;
  linkedDrawId?: string;
  eventMode?: 'template' | 'custom_bundle';
  bundleEntry?: string;
  bundleVersion?: number;
  bundleFilesCount?: number;
  customRewards?: EventCustomRewardDef[];
  signInDays: EventSignInDayDef[];
  missions: EventMissionDef[];
  milestones: EventMilestoneDef[];
}

export const INITIAL_EVENTS_CATALOG: ReturnEventDef[] = [
  {
    id: 'evt_xmas_return_2026',
    title: '聖誕回歸・榮耀重燃',
    subtitle: '戰士歸隊專屬戰備補給｜完成七日登入與實戰任務免費領傳奇 AK47 與傳奇特戰員「孤狼」',
    tag: '聖誕回歸',
    theme: 'dusk_gold',
    startDate: '2026-12-20',
    endDate: '2026-12-30',
    active: true,
    allowEarlyClaim: true,
    bannerImage: '/assets/event_christmas_return_banner.jpg',
    linkedDrawId: 'draw_mythic_1',
    signInDays: [
      { day: 1, label: '回歸見面禮', reward: { gold: 1000 } },
      { day: 2, label: '戰備星幣袋', reward: { star: 200 } },
      { day: 3, label: '寒冬突擊補給', reward: { gold: 1500 } },
      { day: 4, label: '聖誕軍需禮', reward: { star: 300 } },
      { day: 5, label: '精英回歸補給', reward: { gold: 2000 } },
      { day: 6, label: '高階星幣箱', reward: { star: 500 } },
      {
        day: 7,
        label: '聖誕傳奇大獎',
        reward: {
          star: 800,
          item: {
            id: 'evt_wpn_ak47_xmas_frostflame',
            name: 'AK47 - 聖誕霜焰',
            itemType: 'weapon_skin',
            rarity: 'legendary',
            baseWeapon: 'AK47',
          },
        },
      },
    ],
    missions: [
      { id: 'm_login', title: '重返戰場報到（登入遊戲大廳）', type: 'login', target: 1, points: 25, reward: { gold: 500 } },
      { id: 'm_match1', title: '熱身實戰（完成 1 場任意模式結算）', type: 'matches', target: 1, points: 25, reward: { gold: 800 } },
      { id: 'm_loadout', title: '檢整戰術配裝（裝備任一主武器出戰）', type: 'loadout', target: 1, points: 25, reward: { star: 150 } },
      { id: 'm_match3', title: '老兵強勢回歸（累積完成 3 場結算）', type: 'matches', target: 3, points: 25, reward: { star: 300 } },
    ],
    milestones: [
      { id: 'ms_25', requiredPoints: 25, label: '25 積分補給', reward: { gold: 1000 } },
      { id: 'ms_50', requiredPoints: 50, label: '50 積分星幣', reward: { star: 300 } },
      {
        id: 'ms_75',
        requiredPoints: 75,
        label: '霜雪哨兵造型',
        reward: {
          item: {
            id: 'evt_wpn_m4_frost_sentinel',
            name: 'M4 - 霜雪哨兵',
            itemType: 'weapon_skin',
            rarity: 'epic',
            baseWeapon: 'M4',
          },
        },
      },
      {
        id: 'ms_100',
        requiredPoints: 100,
        label: '回歸終極大獎',
        reward: {
          star: 500,
          item: {
            id: 'char_leg_lonewolf',
            name: '孤狼 - 深夜曙光',
            itemType: 'character',
            rarity: 'legendary',
          },
        },
      },
    ],
  },
];

