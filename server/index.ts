import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import { Server as SocketIOServer } from 'socket.io';
import {
  createDefaultLoadouts,
  db,
  formatUserProfile,
  getKvJson,
  grantStarterInventory,
  initDatabase,
  setKvJson,
} from './db.ts';
import {
  BASE_WEAPONS,
  BATTLE_PASS_CONFIG,
  BATTLE_ROYALE_CONFIG,
  CHARACTERS_CATALOG,
  EQUIPMENT_CATALOG,
  GoldShopSeriesDef,
  LuckyDrawDef,
  MULTIPLAYER_CONFIG,
  PVE_MONSTER_CONFIG,
  RANK_TIERS,
  STORY_CAMPAIGNS,
  SupplyCrateDef,
  getRankByPoints,
} from './seedData.ts';

initDatabase();

const PLAYER_PORT = Number(process.env.PORT || process.env.PLAYER_PORT || 3000);
const ADMIN_PORT = Number(process.env.ADMIN_PORT || 3001);

// 簡易記憶體 Session Token (重啟或跨分頁也可持久簽章)
const SECRET = process.env.APP_SECRET || 'chengcheng-game-stickman-escape-2026';

function signToken(payload: { userId: number; role: string }) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token?: string): { userId: number; role: string } | null {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
  if (sig !== expected) return null;
  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

// 線上玩家連線追蹤 userId -> Set<socketId> & 狀態
const onlineStatus = new Map<number, { sockets: Set<string>; activity: string; nickname: string }>();
const recentChats: { id: string; channel: string; sender: string; rank: string; text: string; time: string }[] = [
  {
    id: 'sys_1',
    channel: 'global',
    sender: '戰術指揮部',
    rank: '官方系統',
    text: '歡迎來到《火柴人大逃亡》（丞丞GAME 發行）！即時戰術頻道已連線。',
    time: '剛剛',
  },
];

// ============================================================================
// 1. 遊戲前台伺服器 (Port 3000) — 完全不包含任何後台路由或後台靜態檔！
// ============================================================================
const playerApp = express();
playerApp.use(cors());
playerApp.use(express.json());

playerApp.get('/healthz', (_req, res) => {
  res.json({ ok: true });
});

const playerServer = http.createServer(playerApp);
const playerIo = new SocketIOServer(playerServer, {
  cors: { origin: '*' },
});

function broadcastOnlineFriends() {
  const onlineIds = Array.from(onlineStatus.entries()).map(([uid, info]) => ({
    userId: uid,
    nickname: info.nickname,
    activity: info.activity,
  }));
  playerIo.emit('presence:update', onlineIds);
}

function getFullBootstrapCatalog() {
  const gameConfig = getKvJson<Record<string, unknown>>('game_config');
  const drawsVault = getKvJson<LuckyDrawDef[]>('draws_vault');
  const cratesStore = getKvJson<SupplyCrateDef[]>('crates_store');
  const goldStore = getKvJson<GoldShopSeriesDef[]>('gold_store');

  return {
    gameConfig,
    activeDraws: drawsVault.filter((d) => d.active),
    activeCrates: cratesStore.filter((c) => c.active),
    activeGoldStore: goldStore.filter((g) => g.active),
    weapons: BASE_WEAPONS,
    equipment: EQUIPMENT_CATALOG,
    characters: CHARACTERS_CATALOG,
    battlePass: BATTLE_PASS_CONFIG,
    rankTiers: RANK_TIERS,
    modes: {
      multiplayer: MULTIPLAYER_CONFIG,
      battleRoyale: BATTLE_ROYALE_CONFIG,
      pveMonster: PVE_MONSTER_CONFIG,
      storyCampaigns: STORY_CAMPAIGNS,
    },
  };
}

// 玩家認證 Middleware
function requirePlayer(req: express.Request, res: express.Response, next: express.NextFunction) {
  const auth = req.headers.authorization?.replace('Bearer ', '');
  const parsed = verifyToken(auth);
  if (!parsed) {
    res.status(401).json({ error: '請先登入遊戲帳號' });
    return;
  }
  (req as express.Request & { userId: number }).userId = parsed.userId;
  next();
}

// 公開遊戲設定與目錄
playerApp.get('/api/bootstrap', (_req, res) => {
  res.json(getFullBootstrapCatalog());
});

// 註冊帳號 (預設 3000 金幣 + 0 星幣)
playerApp.post('/api/auth/register', (req, res) => {
  const { username, password, nickname } = req.body as { username?: string; password?: string; nickname?: string };
  if (!username || !password || !nickname) {
    res.status(400).json({ error: '請完整填寫帳號、密碼與戰士暱稱' });
    return;
  }
  const cleanUser = username.trim();
  const cleanNick = nickname.trim();
  if (cleanUser.length < 3 || password.length < 4) {
    res.status(400).json({ error: '帳號至少 3 字元、密碼至少 4 字元' });
    return;
  }
  const exists = db
    .prepare('SELECT id FROM users WHERE username = ? OR nickname = ?')
    .get(cleanUser, cleanNick);
  if (exists) {
    res.status(400).json({ error: '此帳號或戰士暱稱已被其他特戰員使用' });
    return;
  }

  const hash = bcrypt.hashSync(password, 10);
  const defaultLoadouts = createDefaultLoadouts();
  const result = db
    .prepare(
      `INSERT INTO users (username, password_hash, nickname, role, gold, star_coins, loadouts_json)
       VALUES (?, ?, ?, 'player', 3000, 0, ?)`
    )
    .run(cleanUser, hash, cleanNick, JSON.stringify(defaultLoadouts));

  const userId = Number(result.lastInsertRowid);
  grantStarterInventory(userId);

  // 新兵入伍歡迎信
  db.prepare(
    `INSERT INTO mails (user_id, title, content, reward_gold, reward_star)
     VALUES (?, ?, ?, ?, ?)`
  ).run(
    userId,
    '新兵報到戰備通知',
    `歡迎特戰員「${cleanNick}」加入《火柴人大逃亡》（丞丞GAME 發行）！帳號已配發預設 3,000 金幣，另外附贈新兵報到補給禮！`,
    500,
    0
  );

  const token = signToken({ userId, role: 'player' });
  res.json({ token, profile: formatUserProfile(userId) });
});

// 登入帳號
playerApp.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };
  if (!username || !password) {
    res.status(400).json({ error: '請輸入帳號與密碼' });
    return;
  }
  const row = db
    .prepare('SELECT id, password_hash, role FROM users WHERE username = ? OR nickname = ?')
    .get(username.trim(), username.trim()) as { id: number; password_hash: string; role: string } | undefined;

  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    res.status(401).json({ error: '帳號或密碼錯誤' });
    return;
  }

  const token = signToken({ userId: row.id, role: row.role });
  res.json({ token, profile: formatUserProfile(row.id) });
});

// 取得個人完整檔案
playerApp.get('/api/me', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const profile = formatUserProfile(userId);
  if (!profile) {
    res.status(404).json({ error: '找不到帳號資料' });
    return;
  }
  res.json({ profile });
});

// 更新背包配裝與出戰角色
playerApp.post('/api/loadout/save', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const { activeLoadoutIdx, loadouts, equippedCharacter } = req.body as {
    activeLoadoutIdx?: number;
    loadouts?: unknown[];
    equippedCharacter?: string;
  };

  if (Array.isArray(loadouts)) {
    db.prepare('UPDATE users SET loadouts_json = ? WHERE id = ?').run(JSON.stringify(loadouts), userId);
  }
  if (typeof activeLoadoutIdx === 'number') {
    db.prepare('UPDATE users SET active_loadout_idx = ? WHERE id = ?').run(activeLoadoutIdx, userId);
  }
  if (equippedCharacter) {
    db.prepare('UPDATE users SET equipped_character = ? WHERE id = ?').run(equippedCharacter, userId);
  }

  res.json({ profile: formatUserProfile(userId) });
});

// 用金幣解鎖一般基礎槍械
playerApp.post('/api/arsenal/unlock-base', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const { weaponId } = req.body as { weaponId?: string };
  const wpn = BASE_WEAPONS.find((w) => w.id === weaponId);
  if (!wpn) {
    res.status(404).json({ error: '找不到該武器' });
    return;
  }
  const priceGold = 800;
  const u = db.prepare('SELECT gold FROM users WHERE id = ?').get(userId) as { gold: number };
  if (u.gold < priceGold) {
    res.status(400).json({ error: `金幣不足（解鎖基礎槍械需 ${priceGold} 金幣）` });
    return;
  }
  const owned = db.prepare('SELECT id FROM user_inventory WHERE user_id = ? AND item_id = ?').get(userId, wpn.id);
  if (owned) {
    res.status(400).json({ error: '已擁有此武器' });
    return;
  }
  db.prepare('UPDATE users SET gold = gold - ? WHERE id = ?').run(priceGold, userId);
  db.prepare(
    `INSERT INTO user_inventory (user_id, item_id, item_name, item_type, rarity, base_weapon)
     VALUES (?, ?, ?, ?, 'common', ?)`
  ).run(userId, wpn.id, wpn.name, wpn.category === 'melee' ? 'melee_base' : 'weapon_base', wpn.name);

  res.json({ profile: formatUserProfile(userId), unlocked: wpn.name });
});

// 幸運轉盤抽取 (10格不重複保底機制)
playerApp.post('/api/draws/spin', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const { drawId } = req.body as { drawId?: string };
  const drawsVault = getKvJson<LuckyDrawDef[]>('draws_vault');
  const draw = drawsVault.find((d) => d.id === drawId && d.active);
  if (!draw) {
    res.status(400).json({ error: '此轉盤目前已下架或尚未開放' });
    return;
  }

  const progRow = db
    .prepare('SELECT obtained_slots_json FROM user_draw_progress WHERE user_id = ? AND draw_id = ?')
    .get(userId, draw.id) as { obtained_slots_json: string } | undefined;
  const obtainedSlots: number[] = progRow ? JSON.parse(progRow.obtained_slots_json) : [];

  if (obtainedSlots.length >= 10) {
    res.status(400).json({ error: '恭喜！您已抽齊本轉盤全部 10 項獎勵！' });
    return;
  }

  const currentPrice = draw.prices[obtainedSlots.length] ?? draw.prices[draw.prices.length - 1];
  const u = db.prepare('SELECT star_coins, nickname FROM users WHERE id = ?').get(userId) as {
    star_coins: number;
    nickname: string;
  };
  if (u.star_coins < currentPrice) {
    res.status(400).json({ error: `星幣不足！本次抽取需要 ${currentPrice} 星幣` });
    return;
  }

  // 依權重從尚未抽中的格子抽取
  const remainingItems = draw.items.filter((item) => !obtainedSlots.includes(item.slot));
  const totalWeight = remainingItems.reduce((sum, item) => sum + item.weight, 0);
  let rand = Math.random() * totalWeight;
  let wonItem = remainingItems[remainingItems.length - 1];
  for (const item of remainingItems) {
    rand -= item.weight;
    if (rand <= 0) {
      wonItem = item;
      break;
    }
  }

  // 扣除星幣並寫入進度與倉庫
  db.prepare('UPDATE users SET star_coins = star_coins - ? WHERE id = ?').run(currentPrice, userId);
  const nextObtained = [...obtainedSlots, wonItem.slot];
  db.prepare(
    `INSERT INTO user_draw_progress (user_id, draw_id, obtained_slots_json)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id, draw_id) DO UPDATE SET obtained_slots_json = excluded.obtained_slots_json`
  ).run(userId, draw.id, JSON.stringify(nextObtained));

  if (wonItem.itemType === 'gold') {
    const goldMatch = wonItem.name.match(/(\d+)/);
    const addGold = goldMatch ? Number(goldMatch[1]) : 500;
    db.prepare('UPDATE users SET gold = gold + ? WHERE id = ?').run(addGold, userId);
  } else {
    db.prepare(
      `INSERT OR IGNORE INTO user_inventory (user_id, item_id, item_name, item_type, rarity, base_weapon)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(userId, wonItem.id, wonItem.name, wonItem.itemType, wonItem.rarity, wonItem.baseWeapon || null);

    // 若抽到造型，同步自動解鎖該把基礎槍械方便直接裝備
    if (wonItem.baseWeapon) {
      const baseWpn = BASE_WEAPONS.find((w) => w.name === wonItem.baseWeapon);
      if (baseWpn) {
        db.prepare(
          `INSERT OR IGNORE INTO user_inventory (user_id, item_id, item_name, item_type, rarity, base_weapon)
           VALUES (?, ?, ?, ?, 'common', ?)`
        ).run(
          userId,
          baseWpn.id,
          baseWpn.name,
          baseWpn.category === 'melee' ? 'melee_base' : 'weapon_base',
          baseWpn.name
        );
      }
    }
  }

  // 全服大獎廣播！若抽到神化或傳奇大獎，全服即時跳跑馬燈賀電！
  if (wonItem.rarity === 'mythic' || wonItem.rarity === 'legendary') {
    const marqueeText = `【全服賀電】特戰員「${u.nickname}」於 ${draw.title} 抽中了稀有大獎【${wonItem.name}】！`;
    playerIo.emit('live:marquee', { text: marqueeText, rarity: wonItem.rarity });
  }

  res.json({
    wonItem,
    spentStarCoins: currentPrice,
    profile: formatUserProfile(userId),
  });
});

// 綜合補給箱開箱 (單抽 / 十連抽)
playerApp.post('/api/store/open-crate', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const { crateId, count } = req.body as { crateId?: string; count?: 1 | 10 };
  const pullCount = count === 10 ? 10 : 1;
  const crates = getKvJson<SupplyCrateDef[]>('crates_store');
  const crate = crates.find((c) => c.id === crateId && c.active);
  if (!crate) {
    res.status(400).json({ error: '此補給箱目前未上架' });
    return;
  }

  const cost = pullCount === 10 ? crate.tenPullPrice : crate.priceStarCoins;
  const u = db.prepare('SELECT star_coins, nickname FROM users WHERE id = ?').get(userId) as {
    star_coins: number;
    nickname: string;
  };
  if (u.star_coins < cost) {
    res.status(400).json({ error: `星幣不足（需要 ${cost} 星幣）` });
    return;
  }

  db.prepare('UPDATE users SET star_coins = star_coins - ? WHERE id = ?').run(cost, userId);

  const results: { name: string; rarity: string; duplicateGold?: number }[] = [];
  for (let i = 0; i < pullCount; i++) {
    const roll = Math.random();
    if (roll < 0.38) {
      const idx = roll < 0.06 ? 0 : Math.floor(Math.random() * (crate.featuredRewards.length - 1)) + 1;
      const reward = crate.featuredRewards[idx] || crate.featuredRewards[0];
      const exists = db
        .prepare('SELECT id FROM user_inventory WHERE user_id = ? AND item_id = ?')
        .get(userId, reward.id);
      if (exists) {
        db.prepare('UPDATE users SET gold = gold + 300 WHERE id = ?').run(userId);
        results.push({ name: `${reward.name} (重複轉化 +300金幣)`, rarity: reward.rarity, duplicateGold: 300 });
      } else {
        db.prepare(
          `INSERT INTO user_inventory (user_id, item_id, item_name, item_type, rarity, base_weapon)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(userId, reward.id, reward.name, reward.itemType, reward.rarity, reward.baseWeapon || null);
        if (reward.baseWeapon) {
          const bw = BASE_WEAPONS.find((w) => w.name === reward.baseWeapon);
          if (bw) {
            db.prepare(
              `INSERT OR IGNORE INTO user_inventory (user_id, item_id, item_name, item_type, rarity, base_weapon)
               VALUES (?, ?, ?, 'weapon_base', 'common', ?)`
            ).run(userId, bw.id, bw.name, bw.name);
          }
        }
        results.push({ name: reward.name, rarity: reward.rarity });
        if (reward.rarity === 'legendary') {
          playerIo.emit('live:marquee', {
            text: `【補給箱捷報】特戰員「${u.nickname}」開啟 ${crate.name} 獲得傳奇武器【${reward.name}】！`,
            rarity: 'legendary',
          });
        }
      }
    } else {
      const goldAmt = [120, 180, 260, 400][Math.floor(Math.random() * 4)];
      db.prepare('UPDATE users SET gold = gold + ? WHERE id = ?').run(goldAmt, userId);
      results.push({ name: `戰備金幣 +${goldAmt}`, rarity: 'common' });
    }
  }

  res.json({ results, profile: formatUserProfile(userId) });
});

// 金幣商店直購
playerApp.post('/api/store/buy-gold-item', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const { itemId } = req.body as { itemId?: string };
  const goldStore = getKvJson<GoldShopSeriesDef[]>('gold_store');
  let foundItem: GoldShopSeriesDef['items'][number] | undefined;
  for (const series of goldStore) {
    if (!series.active) continue;
    const it = series.items.find((x) => x.id === itemId);
    if (it) {
      foundItem = it;
      break;
    }
  }
  if (!foundItem) {
    res.status(404).json({ error: '找不到此金幣商品' });
    return;
  }
  const owned = db.prepare('SELECT id FROM user_inventory WHERE user_id = ? AND item_id = ?').get(userId, foundItem.id);
  if (owned) {
    res.status(400).json({ error: '您已購買過此商品' });
    return;
  }
  const u = db.prepare('SELECT gold FROM users WHERE id = ?').get(userId) as { gold: number };
  if (u.gold < foundItem.priceGold) {
    res.status(400).json({ error: `金幣不足（需要 ${foundItem.priceGold} 金幣）` });
    return;
  }

  db.prepare('UPDATE users SET gold = gold - ? WHERE id = ?').run(foundItem.priceGold, userId);
  db.prepare(
    `INSERT INTO user_inventory (user_id, item_id, item_name, item_type, rarity, base_weapon)
     VALUES (?, ?, ?, 'weapon_skin', ?, ?)`
  ).run(userId, foundItem.id, foundItem.name, foundItem.rarity, foundItem.baseWeapon);

  const bw = BASE_WEAPONS.find((w) => w.name === foundItem!.baseWeapon);
  if (bw) {
    db.prepare(
      `INSERT OR IGNORE INTO user_inventory (user_id, item_id, item_name, item_type, rarity, base_weapon)
       VALUES (?, ?, ?, ?, 'common', ?)`
    ).run(userId, bw.id, bw.name, bw.category === 'melee' ? 'melee_base' : 'weapon_base', bw.name);
  }

  res.json({ bought: foundItem, profile: formatUserProfile(userId) });
});

// BP 通行證：解鎖高級版 & 領取等級獎勵
playerApp.post('/api/bp/upgrade', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const u = db.prepare('SELECT star_coins, bp_premium FROM users WHERE id = ?').get(userId) as {
    star_coins: number;
    bp_premium: number;
  };
  if (u.bp_premium) {
    res.status(400).json({ error: '您已解鎖本季高級通行證' });
    return;
  }
  if (u.star_coins < BATTLE_PASS_CONFIG.premiumPriceStarCoins) {
    res.status(400).json({ error: `星幣不足（解鎖高級通行證需 ${BATTLE_PASS_CONFIG.premiumPriceStarCoins} 星幣）` });
    return;
  }
  db.prepare('UPDATE users SET star_coins = star_coins - ?, bp_premium = 1 WHERE id = ?').run(
    BATTLE_PASS_CONFIG.premiumPriceStarCoins,
    userId
  );
  res.json({ profile: formatUserProfile(userId) });
});

playerApp.post('/api/bp/claim', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const { tier, track } = req.body as { tier: number; track: 'free' | 'premium' };
  const u = db.prepare('SELECT bp_tier, bp_premium, bp_claimed_json FROM users WHERE id = ?').get(userId) as {
    bp_tier: number;
    bp_premium: number;
    bp_claimed_json: string;
  };
  if (tier > u.bp_tier || tier < 1 || tier > 50) {
    res.status(400).json({ error: '尚未達到該通行證等級' });
    return;
  }
  if (track === 'premium' && !u.bp_premium) {
    res.status(400).json({ error: '請先解鎖高級通行證' });
    return;
  }
  const claimed = JSON.parse(u.bp_claimed_json) as { free: number[]; premium: number[] };
  if (claimed[track].includes(tier)) {
    res.status(400).json({ error: '此獎勵已領取過' });
    return;
  }

  const tierDef = BATTLE_PASS_CONFIG.tiers[tier - 1];
  const reward = track === 'free' ? tierDef.freeReward : tierDef.premiumReward;

  if (reward.type === 'gold') {
    db.prepare('UPDATE users SET gold = gold + ? WHERE id = ?').run(reward.amount, userId);
  } else if (reward.type === 'star') {
    db.prepare('UPDATE users SET star_coins = star_coins + ? WHERE id = ?').run(reward.amount, userId);
  } else if (reward.type === 'character') {
    db.prepare(
      `INSERT OR IGNORE INTO user_inventory (user_id, item_id, item_name, item_type, rarity)
       VALUES (?, ?, ?, 'character', 'legendary')`
    ).run(userId, (reward as { itemId?: string }).itemId || `bp_char_${tier}`, reward.label);
  } else {
    const baseWpnName = reward.label.split(' - ')[0];
    db.prepare(
      `INSERT OR IGNORE INTO user_inventory (user_id, item_id, item_name, item_type, rarity, base_weapon)
       VALUES (?, ?, ?, 'weapon_skin', 'epic', ?)`
    ).run(userId, (reward as { itemId?: string }).itemId || `bp_wpn_${tier}`, reward.label, baseWpnName);
  }

  claimed[track].push(tier);
  db.prepare('UPDATE users SET bp_claimed_json = ? WHERE id = ?').run(JSON.stringify(claimed), userId);

  res.json({ claimedReward: reward.label, profile: formatUserProfile(userId) });
});

// 信箱一鍵領取
playerApp.post('/api/mail/claim', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const { mailId } = req.body as { mailId?: number };

  const targetMails = mailId
    ? db.prepare('SELECT * FROM mails WHERE id = ? AND user_id = ?').all(mailId, userId)
    : db.prepare('SELECT * FROM mails WHERE user_id = ? AND is_claimed = 0').all(userId);

  let totalGold = 0;
  let totalStar = 0;
  const itemsClaimed: string[] = [];

  for (const m of targetMails as Record<string, unknown>[]) {
    if (Number(m.is_claimed) === 1) continue;
    totalGold += Number(m.reward_gold || 0);
    totalStar += Number(m.reward_star || 0);
    if (m.reward_item_json) {
      const item = JSON.parse(String(m.reward_item_json)) as {
        id: string;
        name: string;
        itemType: string;
        rarity: string;
        baseWeapon?: string;
      };
      db.prepare(
        `INSERT OR IGNORE INTO user_inventory (user_id, item_id, item_name, item_type, rarity, base_weapon)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(userId, item.id, item.name, item.itemType, item.rarity, item.baseWeapon || null);
      itemsClaimed.push(item.name);
    }
    db.prepare('UPDATE mails SET is_claimed = 1, is_read = 1 WHERE id = ?').run(Number(m.id));
  }

  if (totalGold > 0 || totalStar > 0) {
    db.prepare('UPDATE users SET gold = gold + ?, star_coins = star_coins + ? WHERE id = ?').run(
      totalGold,
      totalStar,
      userId
    );
  }

  res.json({ totalGold, totalStar, itemsClaimed, profile: formatUserProfile(userId) });
});

// 模擬對戰結算 (多人 / 戰場 / 打怪 / 劇情模式通關)
playerApp.post('/api/match/simulate-settle', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const { category, subMode, mapName, isRanked, campaignId, chapterNum } = req.body as {
    category: 'mp' | 'br' | 'pve' | 'story';
    subMode: string;
    mapName: string;
    isRanked?: boolean;
    campaignId?: string;
    chapterNum?: number;
  };

  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
  const isVictory = category === 'story' ? true : Math.random() < 0.72;
  const kills = category === 'br' ? Math.floor(Math.random() * 14) + 4 : Math.floor(Math.random() * 24) + 8;
  const deaths = Math.floor(Math.random() * 9) + 1;
  const assists = Math.floor(Math.random() * 10) + 2;
  const isMvp = isVictory && kills >= 14;

  let earnedGold = isVictory ? 280 + kills * 8 : 140 + kills * 5;
  const earnedXp = isVictory ? 450 + kills * 15 : 220 + kills * 10;
  const earnedBpXp = isVictory ? 600 : 350;
  let rankDelta = 0;

  if (isRanked && (category === 'mp' || category === 'br')) {
    rankDelta = isVictory ? 65 + Math.floor(kills * 1.5) : -25 + Math.floor(kills * 0.8);
  }

  let firstClearBonus = 0;
  if (category === 'story' && campaignId && chapterNum) {
    const camp = STORY_CAMPAIGNS.find((c) => c.id === campaignId);
    const chap = camp?.chapters.find((ch) => ch.num === chapterNum);
    const prev = db
      .prepare('SELECT cleared_chapter FROM user_story_progress WHERE user_id = ? AND campaign_id = ?')
      .get(userId, campaignId) as { cleared_chapter: number } | undefined;
    const prevCleared = prev?.cleared_chapter || 0;
    if (chapterNum > prevCleared && chap) {
      firstClearBonus = chap.rewardGold;
      earnedGold += firstClearBonus;
      db.prepare(
        `INSERT INTO user_story_progress (user_id, campaign_id, cleared_chapter)
         VALUES (?, ?, ?)
         ON CONFLICT(user_id, campaign_id) DO UPDATE SET cleared_chapter = MAX(cleared_chapter, excluded.cleared_chapter)`
      ).run(userId, campaignId, chapterNum);
    }
  }

  // 計算等級 (最高 100 級，每 1000 XP 升 1 級) 與 BP 等級 (最高 50 級，每 1000 BP XP 升 1 級)
  let totalXp = Number(u.xp) + earnedXp;
  let level = Number(u.level);
  while (totalXp >= 1000 && level < 100) {
    totalXp -= 1000;
    level += 1;
  }

  let totalBpXp = Number(u.bp_xp) + earnedBpXp;
  let bpTier = Number(u.bp_tier);
  while (totalBpXp >= 1000 && bpTier < 50) {
    totalBpXp -= 1000;
    bpTier += 1;
  }

  const nextRankPoints = Math.max(0, Number(u.rank_points) + rankDelta);
  const oldRank = getRankByPoints(Number(u.rank_points));
  const newRank = getRankByPoints(nextRankPoints);

  db.prepare(
    `UPDATE users SET
      level = ?, xp = ?, gold = gold + ?, rank_points = ?,
      bp_tier = ?, bp_xp = ?,
      matches = matches + 1, wins = wins + ?, kills = kills + ?
     WHERE id = ?`
  ).run(
    level,
    totalXp,
    earnedGold,
    nextRankPoints,
    bpTier,
    totalBpXp,
    isVictory ? 1 : 0,
    kills,
    userId
  );

  res.json({
    settlement: {
      isVictory,
      isMvp,
      category,
      subMode,
      mapName,
      kills,
      deaths,
      assists,
      earnedGold,
      firstClearBonus,
      earnedXp,
      earnedBpXp,
      rankDelta,
      oldRank: oldRank.name,
      newRank: newRank.name,
      rankUp: newRank.minPoints > oldRank.minPoints,
    },
    profile: formatUserProfile(userId),
  });
});

// 每日活動簽到
playerApp.post('/api/events/checkin', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const todayKey = `checkin_${userId}_${new Date().toISOString().slice(0, 10)}`;
  const row = db.prepare('SELECT value_json FROM kv_store WHERE key = ?').get(todayKey);
  if (row) {
    res.status(400).json({ error: '今日已完成戰術簽到，請明日再來！' });
    return;
  }
  setKvJson(todayKey, { claimed: true });
  db.prepare('UPDATE users SET gold = gold + 400, bp_xp = bp_xp + 500 WHERE id = ?').run(userId);
  res.json({ rewardGold: 400, profile: formatUserProfile(userId) });
});

// 好友列表與加好友
playerApp.get('/api/friends', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const friends = db
    .prepare(
      `SELECT u.id, u.nickname, u.level, u.rank_points
       FROM friends f
       JOIN users u ON u.id = f.friend_id
       WHERE f.user_id = ?`
    )
    .all(userId)
    .map((r: Record<string, unknown>) => {
      const uid = Number(r.id);
      const online = onlineStatus.get(uid);
      return {
        id: uid,
        nickname: String(r.nickname),
        level: Number(r.level),
        rank: getRankByPoints(Number(r.rank_points)).name,
        online: Boolean(online),
        activity: online?.activity || '離線',
      };
    });
  res.json({ friends });
});

playerApp.post('/api/friends/add', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const { nickname } = req.body as { nickname?: string };
  if (!nickname) {
    res.status(400).json({ error: '請輸入要搜尋的戰士暱稱' });
    return;
  }
  const target = db
    .prepare('SELECT id, nickname FROM users WHERE nickname = ? OR username = ?')
    .get(nickname.trim(), nickname.trim()) as { id: number; nickname: string } | undefined;
  if (!target) {
    res.status(404).json({ error: '找不到該暱稱的玩家帳號' });
    return;
  }
  if (target.id === userId) {
    res.status(400).json({ error: '不能加自己為好友' });
    return;
  }
  db.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id) VALUES (?, ?)').run(userId, target.id);
  db.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id) VALUES (?, ?)').run(target.id, userId);

  res.json({ message: `已與「${target.nickname}」成為戰友！` });
});

// 戰隊查詢 / 建立 / 加入
playerApp.get('/api/clans', (_req, res) => {
  const clans = db
    .prepare(
      `SELECT c.*, u.nickname as leader_name,
        (SELECT COUNT(*) FROM users WHERE clan_id = c.id) as member_count
       FROM clans c
       JOIN users u ON u.id = c.leader_id
       ORDER BY member_count DESC`
    )
    .all();
  res.json({ clans });
});

playerApp.post('/api/clans/create', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const { name, tag, notice } = req.body as { name?: string; tag?: string; notice?: string };
  if (!name || !tag) {
    res.status(400).json({ error: '請輸入戰隊名稱與簡稱標籤' });
    return;
  }
  const u = db.prepare('SELECT gold, clan_id FROM users WHERE id = ?').get(userId) as {
    gold: number;
    clan_id: number | null;
  };
  if (u.clan_id) {
    res.status(400).json({ error: '您已隸屬於一個戰隊，請先退出目前戰隊' });
    return;
  }
  if (u.gold < 1000) {
    res.status(400).json({ error: '建立戰隊需要 1,000 金幣' });
    return;
  }
  try {
    const cRes = db
      .prepare('INSERT INTO clans (name, tag, notice, leader_id) VALUES (?, ?, ?, ?)')
      .run(name.trim(), tag.trim().toUpperCase().slice(0, 5), notice?.trim() || '集結出擊！', userId);
    const clanId = Number(cRes.lastInsertRowid);
    db.prepare('UPDATE users SET gold = gold - 1000, clan_id = ? WHERE id = ?').run(clanId, userId);
    res.json({ profile: formatUserProfile(userId) });
  } catch {
    res.status(400).json({ error: '此戰隊名稱已被使用' });
  }
});

playerApp.post('/api/clans/join', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const { clanId } = req.body as { clanId?: number };
  db.prepare('UPDATE users SET clan_id = ? WHERE id = ?').run(clanId, userId);
  res.json({ profile: formatUserProfile(userId) });
});

playerApp.post('/api/clans/leave', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  db.prepare('UPDATE users SET clan_id = NULL WHERE id = ?').run(userId);
  res.json({ profile: formatUserProfile(userId) });
});

// Socket.IO 即時連線 (玩家大廳狀態、即時聊天、後台零秒熱更新接收)
playerIo.on('connection', (socket) => {
  let boundUserId: number | null = null;

  socket.emit('chat:history', recentChats.slice(-40));

  socket.on('auth:bind', (token: string) => {
    const parsed = verifyToken(token);
    if (!parsed) return;
    const u = db.prepare('SELECT id, nickname FROM users WHERE id = ?').get(parsed.userId) as
      | { id: number; nickname: string }
      | undefined;
    if (!u) return;

    boundUserId = u.id;
    socket.join(`user_${u.id}`);

    const existing = onlineStatus.get(u.id) || {
      sockets: new Set<string>(),
      activity: '大廳待命中',
      nickname: u.nickname,
    };
    existing.sockets.add(socket.id);
    existing.nickname = u.nickname;
    onlineStatus.set(u.id, existing);
    broadcastOnlineFriends();
  });

  socket.on('presence:activity', (activity: string) => {
    if (!boundUserId) return;
    const info = onlineStatus.get(boundUserId);
    if (info) {
      info.activity = activity;
      broadcastOnlineFriends();
    }
  });

  socket.on('chat:send', (payload: { channel?: string; text?: string }) => {
    if (!boundUserId || !payload.text?.trim()) return;
    const u = db.prepare('SELECT nickname, rank_points FROM users WHERE id = ?').get(boundUserId) as
      | { nickname: string; rank_points: number }
      | undefined;
    if (!u) return;
    const msg = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      channel: payload.channel || 'global',
      sender: u.nickname,
      rank: getRankByPoints(u.rank_points).name,
      text: payload.text.trim().slice(0, 160),
      time: new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }),
    };
    recentChats.push(msg);
    if (recentChats.length > 80) recentChats.shift();
    playerIo.emit('chat:message', msg);
  });

  socket.on('disconnect', () => {
    if (boundUserId) {
      const info = onlineStatus.get(boundUserId);
      if (info) {
        info.sockets.delete(socket.id);
        if (info.sockets.size === 0) {
          onlineStatus.delete(boundUserId);
        }
      }
      broadcastOnlineFriends();
    }
  });
});

// 隱藏營運通道（僅雲端模式且帶正確金鑰時有效，其餘一律 404）
const playerInternalOps = express.Router();
playerApp.use('/__ops', playerInternalOps);

playerApp.use((req, res, next) => {
  if (
    req.path === '/admin' ||
    req.path.startsWith('/admin/') ||
    req.path.startsWith('/src/admin') ||
    req.path.startsWith('/api/admin')
  ) {
    res.status(404).type('text/plain; charset=utf-8').send('404 Not Found');
    return;
  }
  if (req.path.startsWith('/api/')) {
    res.status(404).json({ error: 'API Not Found' });
    return;
  }
  next();
});

// 靜態託管玩家前台 (dist-player) — 絕不包含任何後台檔案！
const distPlayerDir = path.resolve(process.cwd(), 'dist-player');
if (fs.existsSync(distPlayerDir)) {
  playerApp.use(express.static(distPlayerDir));
  playerApp.use((_req, res) => {
    res.sendFile(path.join(distPlayerDir, 'index.html'));
  });
}

// ============================================================================
// 2. 獨立營運管理後台伺服器 (Port 3001) — 與前台完全分離！
// ============================================================================
const adminApp = express();
adminApp.use(cors());
adminApp.use(express.json());

function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  const auth = req.headers.authorization?.replace('Bearer ', '');
  const parsed = verifyToken(auth);
  if (!parsed || parsed.role !== 'admin') {
    res.status(401).json({ error: '需要管理員權限登入營運後台' });
    return;
  }
  next();
}

adminApp.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };
  const row = db
    .prepare("SELECT id, nickname, password_hash, role FROM users WHERE (username = ? OR nickname = ?) AND role = 'admin'")
    .get((username || '').trim(), (username || '').trim()) as
    | { id: number; nickname: string; password_hash: string; role: string }
    | undefined;

  if (!row || !bcrypt.compareSync(password || '', row.password_hash)) {
    res.status(401).json({ error: '管理員帳號或密碼錯誤（預設帳號：admin，密碼：admin123）' });
    return;
  }
  const token = signToken({ userId: row.id, role: 'admin' });
  res.json({ token, adminName: row.nickname });
});

// 取得全套後台營運資料 (含所有下架封存的 89 座轉盤、18 款補給箱、全體玩家名單)
adminApp.get('/api/admin/state', requireAdmin, (_req, res) => {
  const gameConfig = getKvJson<Record<string, unknown>>('game_config');
  const drawsVault = getKvJson<LuckyDrawDef[]>('draws_vault');
  const cratesStore = getKvJson<SupplyCrateDef[]>('crates_store');
  const goldStore = getKvJson<GoldShopSeriesDef[]>('gold_store');
  const users = db
    .prepare(
      'SELECT id, username, nickname, role, level, gold, star_coins, rank_points, bp_tier, bp_premium, matches, created_at FROM users ORDER BY id ASC'
    )
    .all()
    .map((u: Record<string, unknown>) => ({
      ...u,
      online: onlineStatus.has(Number(u.id)),
      activity: onlineStatus.get(Number(u.id))?.activity || '離線',
      rankName: getRankByPoints(Number(u.rank_points)).name,
    }));

  // 整理所有可發放的稀有武器與角色清單供後台挑選發獎
  const grantableItems: { id: string; name: string; itemType: string; rarity: string; baseWeapon?: string }[] = [
    ...CHARACTERS_CATALOG.map((c) => ({ id: c.id, name: `[角色] ${c.name}`, itemType: 'character', rarity: c.rarity })),
    ...drawsVault.map((d) => ({
      id: d.items[0].id,
      name: `${d.featuredWeapon}`,
      itemType: d.items[0].itemType,
      rarity: d.items[0].rarity,
      baseWeapon: d.items[0].baseWeapon,
    })),
  ];

  res.json({
    gameConfig,
    drawsVault,
    cratesStore,
    goldStore,
    users,
    onlineCount: onlineStatus.size,
    grantableItems,
    canExportSource: fs.existsSync(path.resolve(process.cwd(), '.git')),
  });
});

// 1. 即時更新版本公告、遊戲名稱、NEW 預告與限時模式/地圖開關
adminApp.post('/api/admin/config', requireAdmin, (req, res) => {
  const { config, pushPopup } = req.body as { config: Record<string, unknown>; pushPopup?: boolean };
  const current = getKvJson<Record<string, unknown>>('game_config');
  const merged = { ...current, ...config };
  setKvJson('game_config', merged);

  // 零秒推播給所有在線玩家！
  playerIo.emit('live:bootstrap_sync', {
    bootstrap: getFullBootstrapCatalog(),
    showAnnouncementModal: Boolean(pushPopup),
    toast: pushPopup ? `官方發布最新更新：${merged.updateTitle}` : '遊戲限時模式與活動設定已即時同步更新！',
  });

  res.json({ gameConfig: merged });
});

// 2. 轉盤寶庫管理：隨時上架回歸 / 下架封存 / 設為大廳主打 / 修改 10 抽星幣價格
adminApp.post('/api/admin/draws/update', requireAdmin, (req, res) => {
  const { drawId, active, isLobbyFeatured, prices, resetAllProgress } = req.body as {
    drawId: string;
    active?: boolean;
    isLobbyFeatured?: boolean;
    prices?: number[];
    resetAllProgress?: boolean;
  };

  const draws = getKvJson<LuckyDrawDef[]>('draws_vault');
  let targetTitle = '';
  const updated = draws.map((d) => {
    if (isLobbyFeatured && d.id !== drawId) {
      d = { ...d, isLobbyFeatured: false };
    }
    if (d.id === drawId) {
      targetTitle = d.title;
      return {
        ...d,
        active: typeof active === 'boolean' ? active : d.active,
        isLobbyFeatured: isLobbyFeatured ? true : typeof active === 'boolean' && !active ? false : d.isLobbyFeatured,
        active_flag_synced: true,
        ...(isLobbyFeatured ? { active: true } : {}),
        prices: Array.isArray(prices) && prices.length === 10 ? prices.map(Number) : d.prices,
      };
    }
    return d;
  });

  setKvJson('draws_vault', updated);

  if (resetAllProgress) {
    db.prepare('DELETE FROM user_draw_progress WHERE draw_id = ?').run(drawId);
  }

  playerIo.emit('live:bootstrap_sync', {
    bootstrap: getFullBootstrapCatalog(),
    toast: isLobbyFeatured
      ? `大廳主打轉盤已即時更新為：${targetTitle}`
      : active
      ? `轉盤熱更新回歸上架：${targetTitle}`
      : `轉盤營運配置已即時同步`,
  });

  res.json({ drawsVault: updated });
});

// 3. 補給箱上架開關與改價
adminApp.post('/api/admin/crates/update', requireAdmin, (req, res) => {
  const { crateId, active, priceStarCoins, tenPullPrice } = req.body as {
    crateId: string;
    active?: boolean;
    priceStarCoins?: number;
    tenPullPrice?: number;
  };

  const crates = getKvJson<SupplyCrateDef[]>('crates_store');
  const updated = crates.map((c) =>
    c.id === crateId
      ? {
          ...c,
          active: typeof active === 'boolean' ? active : c.active,
          priceStarCoins: typeof priceStarCoins === 'number' ? priceStarCoins : c.priceStarCoins,
          tenPullPrice: typeof tenPullPrice === 'number' ? tenPullPrice : c.tenPullPrice,
        }
      : c
  );
  setKvJson('crates_store', updated);

  playerIo.emit('live:bootstrap_sync', {
    bootstrap: getFullBootstrapCatalog(),
    toast: '商店綜合補給箱已即時更新！',
  });

  res.json({ cratesStore: updated });
});

// 4. 發送全服或指定玩家信箱獎勵 (金幣 / 星幣 / 指定神化或傳奇武器角色)
adminApp.post('/api/admin/mail/send', requireAdmin, (req, res) => {
  const { targetUserId, title, content, rewardGold, rewardStar, rewardItem } = req.body as {
    targetUserId?: number | 'all';
    title: string;
    content: string;
    rewardGold?: number;
    rewardStar?: number;
    rewardItem?: { id: string; name: string; itemType: string; rarity: string; baseWeapon?: string } | null;
  };

  if (!title?.trim()) {
    res.status(400).json({ error: '請輸入信件標題' });
    return;
  }

  const gold = Math.max(0, Number(rewardGold || 0));
  const star = Math.max(0, Number(rewardStar || 0));
  const itemJson = rewardItem ? JSON.stringify(rewardItem) : null;

  const recipients =
    targetUserId === 'all' || !targetUserId
      ? (db.prepare('SELECT id FROM users').all() as { id: number }[])
      : [{ id: Number(targetUserId) }];

  const insertMail = db.prepare(
    `INSERT INTO mails (user_id, title, content, reward_gold, reward_star, reward_item_json)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  for (const r of recipients) {
    insertMail.run(r.id, title.trim(), content?.trim() || '請查收指揮部配發之戰備補給。', gold, star, itemJson);
    playerIo.to(`user_${r.id}`).emit('live:mail_received', {
      title: title.trim(),
      profile: formatUserProfile(r.id),
    });
  }

  res.json({ sentCount: recipients.length });
});

// 5. 全服緊急廣播跑馬燈
adminApp.post('/api/admin/broadcast', requireAdmin, (req, res) => {
  const { text } = req.body as { text?: string };
  if (!text?.trim()) {
    res.status(400).json({ error: '請輸入廣播文字' });
    return;
  }
  playerIo.emit('live:marquee', { text: `【官方指揮部廣播】${text.trim()}`, rarity: 'mythic' });
  res.json({ ok: true });
});

adminApp.get('/api/admin/export-source', requireAdmin, (_req, res) => {
  if (!fs.existsSync(path.resolve(process.cwd(), '.git'))) {
    res.status(404).json({ error: '此環境未包含原始碼封存' });
    return;
  }
  execFile(
    'git',
    ['archive', '--format=zip', 'HEAD'],
    { cwd: process.cwd(), encoding: 'buffer', maxBuffer: 30 * 1024 * 1024 },
    (err, stdout) => {
      if (err) {
        res.status(500).json({ error: '封裝原始碼失敗，請稍後再試' });
        return;
      }
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="stickman-escape-online.zip"');
      res.send(stdout);
    }
  );
});

// 雲端模式：前台服務內部的隱藏營運 API（必須帶正確 OPS_KEY，否則一律 404）
// 只供「獨立後台網站」轉送使用，玩家無法得知金鑰，也看不到任何後台頁面。
const OPS_KEY = process.env.OPS_KEY || '';
if (OPS_KEY) {
  playerInternalOps.use((req, res, next) => {
    const key = String(req.headers['x-ops-key'] || '');
    const a = Buffer.from(key);
    const b = Buffer.from(OPS_KEY);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(404).type('text/plain; charset=utf-8').send('404 Not Found');
      return;
    }
    next();
  });
  playerInternalOps.use(adminApp);
} else {
  playerInternalOps.use((_req, res) => {
    res.status(404).type('text/plain; charset=utf-8').send('404 Not Found');
  });
}

// 靜態託管獨立營運後台 (dist-admin)
const distAdminDir = path.resolve(process.cwd(), 'dist-admin');
if (process.env.DISABLE_ADMIN_PORT !== '1' && fs.existsSync(distAdminDir)) {
  adminApp.use('/assets', express.static(path.resolve(process.cwd(), 'public/assets')));
  adminApp.use(express.static(distAdminDir));
  adminApp.use((_req, res) => {
    res.sendFile(path.join(distAdminDir, 'index.html'));
  });
} else if (process.env.DISABLE_ADMIN_PORT === '1') {
  adminApp.use((_req, res) => {
    res.status(404).json({ error: 'Not Found' });
  });
}

playerServer.listen(PLAYER_PORT, '0.0.0.0', () => {
  console.log(`[前台遊戲伺服器] http://localhost:${PLAYER_PORT}`);
});

if (process.env.DISABLE_ADMIN_PORT !== '1') {
  adminApp.listen(ADMIN_PORT, '0.0.0.0', () => {
    console.log(`[獨立營運管理後台] http://localhost:${ADMIN_PORT}`);
  });
}
