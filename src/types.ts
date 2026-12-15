export interface WeaponDef {
  id: string;
  name: string;
  category: 'pistol' | 'ar' | 'smg' | 'sniper' | 'lmg' | 'shotgun' | 'marksman' | 'melee';
  categoryLabel: string;
  stats: { damage: number; fireRate: number; accuracy: number; mobility: number; range: number };
  unlockedByDefault?: boolean;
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
  bio: string;
}

export interface DrawRewardItem {
  slot: number;
  id: string;
  name: string;
  itemType: string;
  rarity: 'epic' | 'legendary' | 'mythic';
  baseWeapon?: string;
  weight: number;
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
  prices: number[];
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
  items: { id: string; name: string; baseWeapon: string; rarity: 'rare' | 'epic'; priceGold: number }[];
}

export interface LoadoutConfig {
  name: string;
  primaryWeapon: string;
  primarySkin: string;
  secondaryWeapon: string;
  meleeWeapon: string;
  tactical: string;
  scorestreaks: string[];
  operatorSkill: string;
}

export interface MailItem {
  id: number;
  title: string;
  content: string;
  reward_gold: number;
  reward_star: number;
  rewardItem: { id: string; name: string; itemType: string; rarity: string } | null;
  is_read: number;
  is_claimed: number;
  created_at: string;
}

export interface UserProfile {
  id: number;
  username: string;
  nickname: string;
  level: number;
  xp: number;
  gold: number;
  starCoins: number;
  rankPoints: number;
  rankTier: { id: string; name: string; minPoints: number; color: string };
  bpTier: number;
  bpXp: number;
  bpPremium: boolean;
  bpClaimed: { free: number[]; premium: number[] };
  equippedCharacter: string;
  activeLoadoutIdx: number;
  loadouts: LoadoutConfig[];
  wins: number;
  matches: number;
  kills: number;
  clanId: number | null;
  clan: {
    id: number;
    name: string;
    tag: string;
    notice: string;
    members: { id: number; nickname: string; level: number; rank_points: number }[];
  } | null;
  inventory: {
    id: number;
    item_id: string;
    item_name: string;
    item_type: string;
    rarity: string;
    base_weapon?: string;
  }[];
  drawProgress: Record<string, number[]>;
  storyProgress: Record<string, number>;
  mails: MailItem[];
}

export interface BootstrapData {
  gameConfig: {
    gameTitle: string;
    publisher: string;
    version: string;
    updateDate: string;
    updateTitle: string;
    updateBullets: string[];
    newPreviewTitle: string;
    newPreviewContent: string;
    limitedModes: { id: string; name: string; active: boolean }[];
    limitedMaps: { id: string; name: string; active: boolean }[];
  };
  activeDraws: LuckyDrawDef[];
  activeCrates: SupplyCrateDef[];
  activeGoldStore: GoldShopSeriesDef[];
  weapons: WeaponDef[];
  equipment: EquipmentDef[];
  characters: CharacterDef[];
  battlePass: {
    seasonId: string;
    title: string;
    maxTier: number;
    premiumPriceStarCoins: number;
    tiers: {
      tier: number;
      freeReward: { type: string; amount: number; label: string; itemId?: string };
      premiumReward: { type: string; amount: number; label: string; itemId?: string };
    }[];
  };
  rankTiers: { id: string; name: string; minPoints: number; color: string }[];
  modes: {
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
  };
}
