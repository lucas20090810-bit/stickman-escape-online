import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import {
  BASE_WEAPONS,
  BATTLE_ROYALE_CONFIG,
  CHARACTERS_CATALOG,
  CharacterDef,
  GOLD_STORE_CATALOG,
  INITIAL_EVENTS_CATALOG,
  INITIAL_GAME_CONFIG,
  LUCKY_DRAWS_VAULT,
  MULTIPLAYER_CONFIG,
  PVE_MONSTER_CONFIG,
  STORY_CAMPAIGNS,
  SUPPLY_CRATES_CATALOG,
  WeaponDef,
  getRankByPoints,
} from './seedData.ts';

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const db = new DatabaseSync(path.join(DATA_DIR, 'game.db'));

export function initDatabase() {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      nickname TEXT UNIQUE NOT NULL,
      role TEXT NOT NULL DEFAULT 'player',
      level INTEGER NOT NULL DEFAULT 1,
      xp INTEGER NOT NULL DEFAULT 0,
      gold INTEGER NOT NULL DEFAULT 3000,
      star_coins INTEGER NOT NULL DEFAULT 0,
      rank_points INTEGER NOT NULL DEFAULT 0,
      bp_tier INTEGER NOT NULL DEFAULT 1,
      bp_xp INTEGER NOT NULL DEFAULT 0,
      bp_premium INTEGER NOT NULL DEFAULT 0,
      bp_claimed_json TEXT NOT NULL DEFAULT '{"free":[],"premium":[]}',
      equipped_character TEXT NOT NULL DEFAULT 'char_default_operator',
      active_loadout_idx INTEGER NOT NULL DEFAULT 0,
      loadouts_json TEXT NOT NULL DEFAULT '[]',
      wins INTEGER NOT NULL DEFAULT 0,
      matches INTEGER NOT NULL DEFAULT 0,
      kills INTEGER NOT NULL DEFAULT 0,
      clan_id INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      item_id TEXT NOT NULL,
      item_name TEXT NOT NULL,
      item_type TEXT NOT NULL,
      rarity TEXT NOT NULL,
      base_weapon TEXT,
      obtained_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, item_id)
    );

    CREATE TABLE IF NOT EXISTS user_draw_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      draw_id TEXT NOT NULL,
      obtained_slots_json TEXT NOT NULL DEFAULT '[]',
      UNIQUE(user_id, draw_id)
    );

    CREATE TABLE IF NOT EXISTS user_story_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      campaign_id TEXT NOT NULL,
      cleared_chapter INTEGER NOT NULL DEFAULT 0,
      UNIQUE(user_id, campaign_id)
    );

    CREATE TABLE IF NOT EXISTS mails (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      reward_gold INTEGER NOT NULL DEFAULT 0,
      reward_star INTEGER NOT NULL DEFAULT 0,
      reward_item_json TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      is_claimed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS friends (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      friend_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'accepted',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, friend_id)
    );

    CREATE TABLE IF NOT EXISTS clans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      tag TEXT NOT NULL,
      notice TEXT NOT NULL DEFAULT '歡迎加入戰隊，一起衝上神化 MAX！',
      leader_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS kv_store (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_event_claims (
      user_id INTEGER NOT NULL,
      event_id TEXT NOT NULL,
      claim_key TEXT NOT NULL,
      claimed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, event_id, claim_key)
    );

    CREATE TABLE IF NOT EXISTS media_assets (
      id TEXT PRIMARY KEY,
      filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      data BLOB NOT NULL,
      size_bytes INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS event_bundle_files (
      event_id TEXT NOT NULL,
      file_path TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      data BLOB NOT NULL,
      PRIMARY KEY (event_id, file_path)
    );
  `);

  // 初始化全域營運設定
  const getKv = db.prepare('SELECT value_json FROM kv_store WHERE key = ?');
  const setKv = db.prepare('INSERT OR REPLACE INTO kv_store (key, value_json) VALUES (?, ?)');

  if (!getKv.get('game_config')) {
    setKv.run(
      'game_config',
      JSON.stringify({
        ...INITIAL_GAME_CONFIG,
        limitedModes: MULTIPLAYER_CONFIG.limitedModes,
        limitedMaps: MULTIPLAYER_CONFIG.limitedMaps,
        dailyCheckinRewardGold: 300,
      })
    );
  }

  if (!getKv.get('draws_vault')) {
    setKv.run('draws_vault', JSON.stringify(LUCKY_DRAWS_VAULT));
  }

  if (!getKv.get('crates_store')) {
    setKv.run('crates_store', JSON.stringify(SUPPLY_CRATES_CATALOG));
  }

  if (!getKv.get('gold_store')) {
    setKv.run('gold_store', JSON.stringify(GOLD_STORE_CATALOG));
  }

  if (!getKv.get('events_catalog')) {
    setKv.run('events_catalog', JSON.stringify(INITIAL_EVENTS_CATALOG));
  }

  if (!getKv.get('weapons_catalog')) {
    setKv.run('weapons_catalog', JSON.stringify(BASE_WEAPONS));
  }

  if (!getKv.get('characters_catalog')) {
    setKv.run('characters_catalog', JSON.stringify(CHARACTERS_CATALOG));
  }

  if (!getKv.get('modes_catalog')) {
    setKv.run(
      'modes_catalog',
      JSON.stringify({
        multiplayer: {
          coreModes: MULTIPLAYER_CONFIG.coreModes,
          practiceModes: MULTIPLAYER_CONFIG.practiceModes,
          coreMaps: MULTIPLAYER_CONFIG.coreMaps,
        },
        battleRoyale: BATTLE_ROYALE_CONFIG,
        pveMonster: PVE_MONSTER_CONFIG,
        storyCampaigns: STORY_CAMPAIGNS,
      })
    );
  }

  // 建立預設創辦人/管理員帳號 (對應手繪大廳左上角：賴丞丞 Lv.100)
  const existingFounder = db.prepare('SELECT id FROM users WHERE username = ?').get('admin') as { id: number } | undefined;
  if (!existingFounder) {
    const hash = bcrypt.hashSync(process.env.ADMIN_PASSWORD || 'admin123', 10);
    const defaultLoadouts = createDefaultLoadouts();
    const res = db
      .prepare(
        `INSERT INTO users (
          username, password_hash, nickname, role, level, xp, gold, star_coins,
          rank_points, bp_tier, bp_xp, bp_premium, equipped_character, loadouts_json
        ) VALUES (?, ?, ?, 'admin', 100, 0, 2560, 19504, 7800, 12, 400, 1, 'char_mythic_frost', ?)`
      )
      .run('admin', hash, '賴丞丞', JSON.stringify(defaultLoadouts));

    const founderId = Number(res.lastInsertRowid);
    grantStarterInventory(founderId);

    // 額外幫創辦人解鎖大廳草稿展示的 F2000 - 凜冽破曉 與神化角色
    const addInv = db.prepare(
      `INSERT OR IGNORE INTO user_inventory (user_id, item_id, item_name, item_type, rarity, base_weapon)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    addInv.run(founderId, 'draw_mythic_1_main', 'F2000 - 凜冽破曉', 'weapon_skin', 'mythic', 'F2000');
    addInv.run(founderId, 'char_mythic_frost', '寒魄凜皇', 'character', 'mythic', null);
    addInv.run(founderId, 'char_mythic_templar', '聖殿騎士', 'character', 'mythic', null);

    // 建立官方首發戰隊
    const clanRes = db
      .prepare('INSERT INTO clans (name, tag, notice, leader_id) VALUES (?, ?, ?, ?)')
      .run('丞丞皇家特遣隊', 'CCGM', '《火柴人大逃亡》官方創始戰隊，隨時組隊開戰！', founderId);
    db.prepare('UPDATE users SET clan_id = ? WHERE id = ?').run(Number(clanRes.lastInsertRowid), founderId);

    // 歡迎信件
    db.prepare(
      `INSERT INTO mails (user_id, title, content, reward_gold, reward_star)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      founderId,
      '1.31.10 回歸更新指揮官補給',
      '歡迎回到《火柴人大逃亡》！此帳號已同步手繪稿預設數值（Lv.100、2,560 金幣、19,504 星幣、BP 12/50）。',
      500,
      1000
    );
  }
}

export function createDefaultLoadouts() {
  return [
    {
      name: '背包 1：突擊主戰',
      primaryWeapon: 'M4',
      primarySkin: '',
      secondaryWeapon: 'GKS',
      meleeWeapon: '武士刀',
      tactical: '煙霧瓶',
      scorestreaks: ['UAV', '電擊車', '武裝直升機'],
      operatorSkill: '死亡武器',
    },
    {
      name: '背包 2：極速衝鋒',
      primaryWeapon: 'QQ9',
      primarySkin: '',
      secondaryWeapon: 'ARM',
      meleeWeapon: '鋸子',
      tactical: '閃光彈',
      scorestreaks: ['UAV', '追縱炸彈', '支援直升機'],
      operatorSkill: '雙劍',
    },
    {
      name: '背包 3：遠程狙殺',
      primaryWeapon: 'DLQ33',
      primarySkin: '',
      secondaryWeapon: 'GKS',
      meleeWeapon: '小刀',
      tactical: '地雷',
      scorestreaks: ['UAV', '透視鏡', '高級UAV'],
      operatorSkill: '複合弓',
    },
    {
      name: '背包 4：重裝壓制',
      primaryWeapon: 'Holger50',
      primarySkin: '',
      secondaryWeapon: 'ARM',
      meleeWeapon: '鋸子',
      tactical: '防爆器',
      scorestreaks: ['防彈衣', '空中砲', '飛機群'],
      operatorSkill: '火力支援',
    },
    {
      name: '背包 5：戰術特勤',
      primaryWeapon: 'RAM7',
      primarySkin: '',
      secondaryWeapon: 'GKS',
      meleeWeapon: '武士刀',
      tactical: '黏性炸彈',
      scorestreaks: ['UAV', '高級UAV', '空中砲'],
      operatorSkill: '冰凍槍',
    },
  ];
}

export function grantStarterInventory(userId: number) {
  const stmt = db.prepare(
    `INSERT OR IGNORE INTO user_inventory (user_id, item_id, item_name, item_type, rarity, base_weapon)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  let weapons: WeaponDef[] = BASE_WEAPONS;
  try {
    weapons = getKvJson<WeaponDef[]>('weapons_catalog');
  } catch {
    weapons = BASE_WEAPONS;
  }

  let chars: CharacterDef[] = CHARACTERS_CATALOG;
  try {
    chars = getKvJson<CharacterDef[]>('characters_catalog');
  } catch {
    chars = CHARACTERS_CATALOG;
  }

  for (const wpn of weapons) {
    if (wpn.unlockedByDefault) {
      stmt.run(
        userId,
        wpn.id,
        wpn.name,
        wpn.category === 'melee' ? 'melee_base' : 'weapon_base',
        'common',
        wpn.name
      );
    }
  }

  for (const char of chars) {
    if (char.unlockedByDefault) {
      stmt.run(userId, char.id, char.name, 'character', char.rarity, null);
    }
  }
}

export function getKvJson<T>(key: string): T {
  const row = db.prepare('SELECT value_json FROM kv_store WHERE key = ?').get(key) as { value_json: string } | undefined;
  if (!row) throw new Error(`Missing kv_store key: ${key}`);
  return JSON.parse(row.value_json) as T;
}

export function setKvJson(key: string, val: unknown) {
  db.prepare('INSERT OR REPLACE INTO kv_store (key, value_json) VALUES (?, ?)').run(key, JSON.stringify(val));
}

export function formatUserProfile(userId: number) {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown> | undefined;
  if (!u) return null;
  const inventory = db.prepare('SELECT * FROM user_inventory WHERE user_id = ? ORDER BY id DESC').all(userId);
  const drawProgressRows = db
    .prepare('SELECT draw_id, obtained_slots_json FROM user_draw_progress WHERE user_id = ?')
    .all(userId) as { draw_id: string; obtained_slots_json: string }[];

  const drawProgress: Record<string, number[]> = {};
  for (const r of drawProgressRows) {
    drawProgress[r.draw_id] = JSON.parse(r.obtained_slots_json);
  }

  const storyRows = db
    .prepare('SELECT campaign_id, cleared_chapter FROM user_story_progress WHERE user_id = ?')
    .all(userId) as { campaign_id: string; cleared_chapter: number }[];
  const storyProgress: Record<string, number> = {};
  for (const s of storyRows) {
    storyProgress[s.campaign_id] = s.cleared_chapter;
  }

  const mails = db
    .prepare('SELECT * FROM mails WHERE user_id = ? ORDER BY id DESC LIMIT 50')
    .all(userId)
    .map((m: Record<string, unknown>) => ({
      ...m,
      rewardItem: m.reward_item_json ? JSON.parse(String(m.reward_item_json)) : null,
    }));

  const rank = getRankByPoints(Number(u.rank_points));

  let clan = null;
  if (u.clan_id) {
    const c = db.prepare('SELECT * FROM clans WHERE id = ?').get(Number(u.clan_id)) as Record<string, unknown> | undefined;
    if (c) {
      const members = db
        .prepare('SELECT id, nickname, level, rank_points FROM users WHERE clan_id = ? ORDER BY rank_points DESC')
        .all(Number(u.clan_id));
      clan = { ...c, members };
    }
  }

  const eventClaimRows = db
    .prepare('SELECT event_id, claim_key FROM user_event_claims WHERE user_id = ?')
    .all(userId) as { event_id: string; claim_key: string }[];
  const eventClaims: Record<string, string[]> = {};
  for (const r of eventClaimRows) {
    if (!eventClaims[r.event_id]) eventClaims[r.event_id] = [];
    eventClaims[r.event_id].push(r.claim_key);
  }

  return {
    id: Number(u.id),
    username: String(u.username),
    nickname: String(u.nickname),
    level: Number(u.level),
    xp: Number(u.xp),
    gold: Number(u.gold),
    starCoins: Number(u.star_coins),
    rankPoints: Number(u.rank_points),
    rankTier: rank,
    bpTier: Number(u.bp_tier),
    bpXp: Number(u.bp_xp),
    bpPremium: Boolean(u.bp_premium),
    bpClaimed: JSON.parse(String(u.bp_claimed_json)),
    equippedCharacter: String(u.equipped_character),
    activeLoadoutIdx: Number(u.active_loadout_idx),
    loadouts: JSON.parse(String(u.loadouts_json)),
    wins: Number(u.wins),
    matches: Number(u.matches),
    kills: Number(u.kills),
    clanId: u.clan_id ? Number(u.clan_id) : null,
    clan,
    inventory,
    drawProgress,
    storyProgress,
    mails,
    eventClaims,
  };
}
