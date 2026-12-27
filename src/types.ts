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
  slot: number;
  id: string;
  name: string;
  itemType: string;
  rarity: 'epic' | 'legendary' | 'mythic';
  baseWeapon?: string;
  weight: number;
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

export interface WeaponAttachments {
  optic?: string;
  muzzle?: string;
  magazine?: string;
  grip?: string;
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
  attachments?: WeaponAttachments;
}

export interface NewsPostDef {
  id: string;
  title: string;
  content: string;
  tag: string;
  image?: string;
  pinned?: boolean;
  published: boolean;
  author?: string;
  createdAt: string;
}

export interface RedeemCodeDef {
  code: string;
  title: string;
  rewardGold: number;
  rewardStar: number;
  rewardItem?: { id: string; name: string; itemType: string; rarity: string; baseWeapon?: string } | null;
  maxUses: number;
  usedCount: number;
  expiresAt?: string;
  active: boolean;
  createdAt: string;
}

export interface TaskDef {
  id: string;
  period: 'daily' | 'weekly';
  title: string;
  type: 'login' | 'matches' | 'wins' | 'kills' | 'draws';
  target: number;
  rewardGold: number;
  rewardStar: number;
  rewardBpXp: number;
}

export interface TaskProgressItem extends TaskDef {
  progress: number;
  claimed: boolean;
  canClaim: boolean;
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
  bio?: string;
  avatarFrame?: string;
  showcaseWeapon?: string;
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
  eventClaims?: Record<string, string[]>;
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
    lobbyTheme?: string;
    customLobbyBg?: string;
    lobbyBgmUrl?: string;
    lobbyBgmName?: string;
    lobbyBgmVolume?: number;
    mapImages?: Record<string, string>;
    modeDescriptions?: Record<string, string>;
  };
  newsPosts: NewsPostDef[];
  activeDraws: LuckyDrawDef[];
  activeCrates: SupplyCrateDef[];
  activeGoldStore: GoldShopSeriesDef[];
  activeEvents: ReturnEventDef[];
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
  modes: ModesCatalog;
}
