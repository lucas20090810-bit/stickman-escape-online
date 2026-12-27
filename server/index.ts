import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import AdmZip from 'adm-zip';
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
  BATTLE_PASS_CONFIG,
  CharacterDef,
  GoldShopSeriesDef,
  LuckyDrawDef,
  ModesCatalog,
  RANK_TIERS,
  ReturnEventDef,
  SupplyCrateDef,
  WeaponDef,
  EQUIPMENT_CATALOG,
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

function getNewsPostsFromDb(onlyPublished = true) {
  const sql = onlyPublished
    ? 'SELECT * FROM news_posts WHERE published = 1 ORDER BY pinned DESC, created_at DESC'
    : 'SELECT * FROM news_posts ORDER BY pinned DESC, created_at DESC';
  return (db.prepare(sql).all() as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    title: String(r.title),
    content: String(r.content),
    tag: String(r.tag || '最新消息'),
    image: r.image ? String(r.image) : undefined,
    pinned: Boolean(r.pinned),
    published: Boolean(r.published),
    author: String(r.author || '丞丞GAME 官方'),
    createdAt: String(r.created_at),
  }));
}

function getPeriodKey(period: 'daily' | 'weekly'): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  if (period === 'daily') return `D_${y}-${m}-${d}`;
  // ISO-like week bucket
  const start = new Date(y, 0, 1);
  const diffDays = Math.floor((now.getTime() - start.getTime()) / 86400000);
  const week = Math.ceil((diffDays + start.getDay() + 1) / 7);
  return `W_${y}-W${String(week).padStart(2, '0')}`;
}

interface StoredTaskDef {
  id: string;
  period: 'daily' | 'weekly';
  title: string;
  type: 'login' | 'matches' | 'wins' | 'kills' | 'draws';
  target: number;
  rewardGold: number;
  rewardStar: number;
  rewardBpXp: number;
}

function bumpTaskProgress(userId: number, type: StoredTaskDef['type'], delta = 1) {
  try {
    const tasks = getKvJson<StoredTaskDef[]>('tasks_catalog');
    const stmt = db.prepare(
      `INSERT INTO user_task_progress (user_id, period_key, task_id, progress, claimed)
       VALUES (?, ?, ?, ?, 0)
       ON CONFLICT(user_id, period_key, task_id) DO UPDATE SET progress = progress + excluded.progress`
    );
    for (const t of tasks) {
      if (t.type !== type) continue;
      const pk = getPeriodKey(t.period);
      if (type === 'login') {
        db.prepare(
          `INSERT OR IGNORE INTO user_task_progress (user_id, period_key, task_id, progress, claimed)
           VALUES (?, ?, ?, 1, 0)`
        ).run(userId, pk, t.id);
      } else {
        stmt.run(userId, pk, t.id, delta);
      }
    }
  } catch {
    // ignore if catalog missing
  }
}

interface PartyMember {
  userId: number;
  nickname: string;
  level: number;
  rankName: string;
  avatar: string;
  avatarFrame: string;
  ready: boolean;
}

interface PartyRoom {
  id: string;
  leaderId: number;
  modeName: string;
  members: PartyMember[];
}

const partyRooms = new Map<string, PartyRoom>();
const userToParty = new Map<number, string>();

function emitPartyUpdate(room: PartyRoom) {
  for (const m of room.members) {
    playerIo.to(`user_${m.userId}`).emit('party:update', room);
  }
}

function leaveUserParty(userId: number) {
  const roomId = userToParty.get(userId);
  if (!roomId) return;
  userToParty.delete(userId);
  const room = partyRooms.get(roomId);
  if (!room) return;
  room.members = room.members.filter((m) => m.userId !== userId);
  playerIo.to(`user_${userId}`).emit('party:update', null);
  if (room.members.length === 0) {
    partyRooms.delete(roomId);
  } else {
    if (room.leaderId === userId) {
      room.leaderId = room.members[0].userId;
    }
    emitPartyUpdate(room);
  }
}

function buildPartyMember(userId: number): PartyMember | null {
  const u = db
    .prepare('SELECT id, nickname, level, rank_points, equipped_character, avatar_frame FROM users WHERE id = ?')
    .get(userId) as
    | { id: number; nickname: string; level: number; rank_points: number; equipped_character: string; avatar_frame: string }
    | undefined;
  if (!u) return null;
  let avatar = '/assets/operator_tactical_soldier.jpg';
  try {
    const chars = getKvJson<CharacterDef[]>('characters_catalog');
    const c = chars.find((x) => x.id === u.equipped_character);
    if (c?.image) avatar = c.image;
  } catch {
    // fallback
  }
  return {
    userId: u.id,
    nickname: u.nickname,
    level: u.level,
    rankName: getRankByPoints(u.rank_points).name,
    avatar,
    avatarFrame: u.avatar_frame || 'default',
    ready: false,
  };
}

function getFullBootstrapCatalog() {
  const gameConfig = getKvJson<Record<string, unknown>>('game_config');
  const drawsVault = getKvJson<LuckyDrawDef[]>('draws_vault');
  const cratesStore = getKvJson<SupplyCrateDef[]>('crates_store');
  const goldStore = getKvJson<GoldShopSeriesDef[]>('gold_store');
  const eventsCatalog = getKvJson<ReturnEventDef[]>('events_catalog');
  const weapons = getKvJson<WeaponDef[]>('weapons_catalog');
  const characters = getKvJson<CharacterDef[]>('characters_catalog');
  const modes = getKvJson<ModesCatalog>('modes_catalog');
  const newsPosts = getNewsPostsFromDb(true);

  return {
    gameConfig,
    newsPosts,
    activeDraws: drawsVault.filter((d) => d.active),
    activeCrates: cratesStore.filter((c) => c.active),
    activeGoldStore: goldStore.filter((g) => g.active),
    activeEvents: eventsCatalog.filter((e) => e.active),
    weapons,
    equipment: EQUIPMENT_CATALOG,
    characters,
    battlePass: BATTLE_PASS_CONFIG,
    rankTiers: RANK_TIERS,
    modes,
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
  const weapons = getKvJson<WeaponDef[]>('weapons_catalog');
  const wpn = weapons.find((w) => w.id === weaponId);
  if (!wpn) {
    res.status(404).json({ error: '找不到該武器' });
    return;
  }
  const priceGold = Math.max(0, Number(wpn.unlockPriceGold ?? 800));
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

  res.json({ profile: formatUserProfile(userId), unlocked: wpn.name, priceGold });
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
      const baseWpn = getKvJson<WeaponDef[]>('weapons_catalog').find((w) => w.name === wonItem.baseWeapon);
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

  bumpTaskProgress(userId, 'draws', 1);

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

  const allWeapons = getKvJson<WeaponDef[]>('weapons_catalog');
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
          const bw = allWeapons.find((w) => w.name === reward.baseWeapon);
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

  const bw = getKvJson<WeaponDef[]>('weapons_catalog').find((w) => w.name === foundItem!.baseWeapon);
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
    const modesCatalog = getKvJson<ModesCatalog>('modes_catalog');
    const camp = modesCatalog.storyCampaigns.find((c) => c.id === campaignId);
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

  bumpTaskProgress(userId, 'matches', 1);
  if (isVictory) bumpTaskProgress(userId, 'wins', 1);
  if (kills > 0) bumpTaskProgress(userId, 'kills', kills);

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
  if (!clanId) {
    res.status(400).json({ error: '請指定要加入的戰隊 ID' });
    return;
  }
  db.prepare('UPDATE users SET clan_id = ? WHERE id = ?').run(clanId, userId);
  res.json({ profile: formatUserProfile(userId) });
});

playerApp.post('/api/clans/leave', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  db.prepare('UPDATE users SET clan_id = NULL WHERE id = ?').run(userId);
  res.json({ profile: formatUserProfile(userId) });
});

// 玩家領取限時回歸活動獎勵（簽到 / 任務 / 里程碑）
playerApp.post('/api/events/claim', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const { eventId, claimType, targetKey } = req.body as {
    eventId?: string;
    claimType?: 'signin' | 'mission' | 'milestone' | 'custom';
    targetKey?: string | number;
  };

  const events = getKvJson<ReturnEventDef[]>('events_catalog');
  const event = events.find((e) => e.id === eventId && e.active);
  if (!event) {
    res.status(404).json({ error: '此活動目前未開放或已結束' });
    return;
  }

  if (!event.allowEarlyClaim) {
    const todayTw = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date());
    if (todayTw < event.startDate || todayTw > event.endDate) {
      res.status(400).json({ error: `此活動開放期間為 ${event.startDate} ~ ${event.endDate}` });
      return;
    }
  }

  const user = db.prepare('SELECT matches, wins, loadouts_json FROM users WHERE id = ?').get(userId) as
    | { matches: number; wins: number; loadouts_json: string }
    | undefined;
  if (!user) {
    res.status(404).json({ error: '找不到玩家帳號' });
    return;
  }

  const existingClaims = new Set(
    (
      db
        .prepare('SELECT claim_key FROM user_event_claims WHERE user_id = ? AND event_id = ?')
        .all(userId, event.id) as { claim_key: string }[]
    ).map((r) => r.claim_key)
  );

  let claimKey = '';
  let reward: ReturnEventDef['signInDays'][number]['reward'] | undefined;

  if (claimType === 'signin') {
    const dayNum = Number(String(targetKey || '').replace(/^day_/, ''));
    const dayDef = event.signInDays.find((d) => d.day === dayNum);
    if (!dayDef) {
      res.status(404).json({ error: '找不到此簽到天數獎勵' });
      return;
    }
    claimKey = `day_${dayNum}`;
    if (existingClaims.has(claimKey)) {
      res.status(400).json({ error: `第 ${dayNum} 天獎勵已經領取過了` });
      return;
    }
    for (let prev = 1; prev < dayNum; prev++) {
      if (event.signInDays.some((d) => d.day === prev) && !existingClaims.has(`day_${prev}`)) {
        res.status(400).json({ error: `請先領取第 ${prev} 天回歸簽到獎勵` });
        return;
      }
    }
    reward = dayDef.reward;
  } else if (claimType === 'mission') {
    const cleanId = String(targetKey || '').replace(/^mission_/, '');
    const mDef = event.missions.find((m) => m.id === cleanId);
    if (!mDef) {
      res.status(404).json({ error: '找不到此活動任務' });
      return;
    }
    claimKey = `mission_${mDef.id}`;
    if (existingClaims.has(claimKey)) {
      res.status(400).json({ error: '此任務獎勵已領取過了' });
      return;
    }
    let currentProgress = 0;
    if (mDef.type === 'login') currentProgress = 1;
    else if (mDef.type === 'loadout') {
      const loadouts = JSON.parse(user.loadouts_json) as { primaryWeapon?: string }[];
      currentProgress = loadouts.some((l) => Boolean(l.primaryWeapon)) ? 1 : 0;
    } else if (mDef.type === 'matches') currentProgress = Number(user.matches || 0);
    else if (mDef.type === 'wins') currentProgress = Number(user.wins || 0);

    if (currentProgress < mDef.target) {
      res.status(400).json({ error: `任務尚未達成（目前進度 ${currentProgress}/${mDef.target}）` });
      return;
    }
    reward = mDef.reward;
  } else if (claimType === 'milestone') {
    const cleanId = String(targetKey || '').replace(/^milestone_/, '');
    const msDef = event.milestones.find((ms) => ms.id === cleanId);
    if (!msDef) {
      res.status(404).json({ error: '找不到此里程碑獎勵' });
      return;
    }
    claimKey = `milestone_${msDef.id}`;
    if (existingClaims.has(claimKey)) {
      res.status(400).json({ error: '此里程碑獎勵已領取過了' });
      return;
    }
    const earnedPoints = event.missions
      .filter((m) => existingClaims.has(`mission_${m.id}`))
      .reduce((acc, m) => acc + Number(m.points || 0), 0);
    if (earnedPoints < msDef.requiredPoints) {
      res.status(400).json({ error: `目前回歸積分 ${earnedPoints}/${msDef.requiredPoints}，請先完成並領取任務！` });
      return;
    }
    reward = msDef.reward;
  } else if (claimType === 'custom') {
    const cleanId = String(targetKey || '').replace(/^custom_/, '').trim();
    const customDef = (event.customRewards || []).find((c) => c.id === cleanId);
    if (!customDef) {
      res.status(404).json({ error: `找不到此自訂獎勵項目（${cleanId}）` });
      return;
    }
    claimKey = `custom_${customDef.id}`;
    if (existingClaims.has(claimKey)) {
      res.status(400).json({ error: `「${customDef.label || cleanId}」獎勵已經領取過了` });
      return;
    }
    reward = customDef.reward;
  } else {
    res.status(400).json({ error: '無效的領取類型' });
    return;
  }

  const gold = Math.max(0, Number(reward?.gold || 0));
  const star = Math.max(0, Number(reward?.star || 0));
  if (gold > 0 || star > 0) {
    db.prepare('UPDATE users SET gold = gold + ?, star_coins = star_coins + ? WHERE id = ?').run(gold, star, userId);
  }
  if (reward?.item) {
    db.prepare(
      `INSERT OR IGNORE INTO user_inventory (user_id, item_id, item_name, item_type, rarity, base_weapon)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      userId,
      reward.item.id,
      reward.item.name,
      reward.item.itemType,
      reward.item.rarity,
      reward.item.baseWeapon || null
    );
  }

  db.prepare('INSERT INTO user_event_claims (user_id, event_id, claim_key) VALUES (?, ?, ?)').run(userId, event.id, claimKey);

  const summaryParts: string[] = [];
  if (gold > 0) summaryParts.push(`+${gold} 金幣`);
  if (star > 0) summaryParts.push(`+${star} 星幣`);
  if (reward?.item) summaryParts.push(`解鎖【${reward.item.name}】`);

  res.json({
    profile: formatUserProfile(userId),
    grantedSummary: summaryParts.join(' ｜ ') || '獎勵已發放',
  });
});

// ================= 新增功能 API：兌換碼 / 每日每週任務 / 排行榜 / 個人名片展示牆 =================

// 兌換碼（序號）領取
playerApp.post('/api/codes/redeem', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const rawCode = String((req.body as { code?: string })?.code || '').trim().toUpperCase();
  if (!rawCode) {
    res.status(400).json({ error: '請輸入兌換碼序號' });
    return;
  }

  interface CodeEntry {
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

  const codes = getKvJson<CodeEntry[]>('redeem_codes');
  const idx = codes.findIndex((c) => c.code.toUpperCase() === rawCode);
  if (idx < 0) {
    res.status(404).json({ error: '找不到此兌換碼，請確認輸入是否正確' });
    return;
  }
  const entry = codes[idx];
  if (!entry.active) {
    res.status(400).json({ error: '此兌換碼已停用' });
    return;
  }
  if (entry.expiresAt) {
    const today = new Date().toISOString().slice(0, 10);
    if (today > entry.expiresAt) {
      res.status(400).json({ error: `此兌換碼已於 ${entry.expiresAt} 過期` });
      return;
    }
  }
  if (entry.maxUses > 0 && entry.usedCount >= entry.maxUses) {
    res.status(400).json({ error: '此兌換碼領取次數已達上限' });
    return;
  }
  const already = db
    .prepare('SELECT 1 FROM redeem_code_uses WHERE code = ? AND user_id = ?')
    .get(entry.code, userId);
  if (already) {
    res.status(400).json({ error: '你已經兌換過這組序號囉！' });
    return;
  }

  const gold = Math.max(0, Number(entry.rewardGold || 0));
  const star = Math.max(0, Number(entry.rewardStar || 0));
  if (gold > 0 || star > 0) {
    db.prepare('UPDATE users SET gold = gold + ?, star_coins = star_coins + ? WHERE id = ?').run(gold, star, userId);
  }
  if (entry.rewardItem) {
    db.prepare(
      `INSERT OR IGNORE INTO user_inventory (user_id, item_id, item_name, item_type, rarity, base_weapon)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      userId,
      entry.rewardItem.id,
      entry.rewardItem.name,
      entry.rewardItem.itemType,
      entry.rewardItem.rarity,
      entry.rewardItem.baseWeapon || null
    );
  }
  db.prepare('INSERT INTO redeem_code_uses (code, user_id) VALUES (?, ?)').run(entry.code, userId);
  codes[idx] = { ...entry, usedCount: entry.usedCount + 1 };
  setKvJson('redeem_codes', codes);

  const parts: string[] = [];
  if (gold > 0) parts.push(`+${gold.toLocaleString()} 金幣`);
  if (star > 0) parts.push(`+${star.toLocaleString()} 星幣`);
  if (entry.rewardItem) parts.push(`【${entry.rewardItem.name}】`);

  res.json({
    profile: formatUserProfile(userId),
    title: entry.title,
    grantedSummary: parts.join(' ｜ ') || '獎勵已發放',
  });
});

// 取得每日／每週任務與進度
playerApp.get('/api/tasks', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  bumpTaskProgress(userId, 'login', 1);
  const catalog = getKvJson<StoredTaskDef[]>('tasks_catalog');
  const rows = db
    .prepare('SELECT period_key, task_id, progress, claimed FROM user_task_progress WHERE user_id = ?')
    .all(userId) as { period_key: string; task_id: string; progress: number; claimed: number }[];

  const map = new Map<string, { progress: number; claimed: boolean }>();
  for (const r of rows) {
    map.set(`${r.period_key}::${r.task_id}`, { progress: r.progress, claimed: Boolean(r.claimed) });
  }

  const tasks = catalog.map((t) => {
    const pk = getPeriodKey(t.period);
    const st = map.get(`${pk}::${t.id}`) || { progress: 0, claimed: false };
    return {
      ...t,
      progress: Math.min(t.target, st.progress),
      claimed: st.claimed,
      canClaim: !st.claimed && st.progress >= t.target,
    };
  });

  res.json({ tasks });
});

playerApp.post('/api/tasks/claim', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const { taskId } = req.body as { taskId?: string };
  const catalog = getKvJson<StoredTaskDef[]>('tasks_catalog');
  const task = catalog.find((t) => t.id === taskId);
  if (!task) {
    res.status(404).json({ error: '找不到此任務' });
    return;
  }
  const pk = getPeriodKey(task.period);
  const row = db
    .prepare('SELECT progress, claimed FROM user_task_progress WHERE user_id = ? AND period_key = ? AND task_id = ?')
    .get(userId, pk, task.id) as { progress: number; claimed: number } | undefined;

  if (!row || row.progress < task.target) {
    res.status(400).json({ error: '任務尚未達成，無法領取' });
    return;
  }
  if (row.claimed) {
    res.status(400).json({ error: '此任務獎勵已領取過' });
    return;
  }

  const u = db.prepare('SELECT bp_tier, bp_xp FROM users WHERE id = ?').get(userId) as { bp_tier: number; bp_xp: number };
  let bpXp = u.bp_xp + task.rewardBpXp;
  let bpTier = u.bp_tier;
  while (bpXp >= 1000 && bpTier < 50) {
    bpXp -= 1000;
    bpTier += 1;
  }

  db.prepare(
    'UPDATE users SET gold = gold + ?, star_coins = star_coins + ?, bp_tier = ?, bp_xp = ? WHERE id = ?'
  ).run(task.rewardGold, task.rewardStar, bpTier, bpXp, userId);

  db.prepare('UPDATE user_task_progress SET claimed = 1 WHERE user_id = ? AND period_key = ? AND task_id = ?').run(
    userId,
    pk,
    task.id
  );

  const parts: string[] = [];
  if (task.rewardGold > 0) parts.push(`+${task.rewardGold} 金幣`);
  if (task.rewardStar > 0) parts.push(`+${task.rewardStar} 星幣`);
  if (task.rewardBpXp > 0) parts.push(`+${task.rewardBpXp} BP經驗`);

  res.json({
    profile: formatUserProfile(userId),
    grantedSummary: parts.join(' ｜ '),
  });
});

// 全服排行榜
playerApp.get('/api/leaderboard', (_req, res) => {
  const sort = String(_req.query.sort || 'rankPoints');
  const orderCol =
    sort === 'level'
      ? 'level DESC, xp DESC'
      : sort === 'wins'
      ? 'wins DESC, matches DESC'
      : sort === 'kills'
      ? 'kills DESC, wins DESC'
      : 'rank_points DESC, level DESC';

  const chars = getKvJson<CharacterDef[]>('characters_catalog');
  const rows = db
    .prepare(
      `SELECT id, nickname, level, rank_points, wins, matches, kills, equipped_character, avatar_frame, bio, showcase_weapon, clan_id
       FROM users ORDER BY ${orderCol} LIMIT 50`
    )
    .all() as Record<string, unknown>[];

  const list = rows.map((u, idx) => {
    const ch = chars.find((c) => c.id === String(u.equipped_character));
    const clanRow = u.clan_id
      ? (db.prepare('SELECT name, tag FROM clans WHERE id = ?').get(Number(u.clan_id)) as { name: string; tag: string } | undefined)
      : undefined;
    return {
      rank: idx + 1,
      userId: Number(u.id),
      nickname: String(u.nickname),
      level: Number(u.level),
      rankPoints: Number(u.rank_points),
      rankName: getRankByPoints(Number(u.rank_points)).name,
      wins: Number(u.wins),
      matches: Number(u.matches),
      kills: Number(u.kills),
      avatar: ch?.image || '/assets/operator_tactical_soldier.jpg',
      avatarFrame: String(u.avatar_frame || 'default'),
      bio: String(u.bio || ''),
      showcaseWeapon: String(u.showcase_weapon || ''),
      clanTag: clanRow?.tag || '',
      online: onlineStatus.has(Number(u.id)),
    };
  });

  res.json({ leaderboard: list, sort });
});

// 更新個人名片展示牆
playerApp.post('/api/profile/showcase', requirePlayer, (req, res) => {
  const userId = (req as express.Request & { userId: number }).userId;
  const { bio, avatarFrame, showcaseWeapon } = req.body as {
    bio?: string;
    avatarFrame?: string;
    showcaseWeapon?: string;
  };
  const cleanBio = String(bio ?? '').trim().slice(0, 60);
  const cleanFrame = String(avatarFrame || 'default').trim();
  const cleanWpn = String(showcaseWeapon ?? '').trim().slice(0, 40);

  db.prepare('UPDATE users SET bio = ?, avatar_frame = ?, showcase_weapon = ? WHERE id = ?').run(
    cleanBio || '隨時開戰，衝上神化 MAX！',
    cleanFrame,
    cleanWpn,
    userId
  );
  res.json({ profile: formatUserProfile(userId) });
});

// 查看任意玩家名片展示牆
playerApp.get('/api/profile/card/:userId', (req, res) => {
  const targetId = Number(req.params.userId);
  if (!targetId) {
    res.status(400).json({ error: '無效的玩家 ID' });
    return;
  }
  const u = db
    .prepare(
      `SELECT id, nickname, level, rank_points, wins, matches, kills, equipped_character, avatar_frame, bio, showcase_weapon, clan_id
       FROM users WHERE id = ?`
    )
    .get(targetId) as Record<string, unknown> | undefined;
  if (!u) {
    res.status(404).json({ error: '找不到此玩家' });
    return;
  }
  const chars = getKvJson<CharacterDef[]>('characters_catalog');
  const ch = chars.find((c) => c.id === String(u.equipped_character));
  const clanRow = u.clan_id
    ? (db.prepare('SELECT name, tag FROM clans WHERE id = ?').get(Number(u.clan_id)) as { name: string; tag: string } | undefined)
    : undefined;
  res.json({
    card: {
      userId: Number(u.id),
      nickname: String(u.nickname),
      level: Number(u.level),
      rankPoints: Number(u.rank_points),
      rankTier: getRankByPoints(Number(u.rank_points)),
      wins: Number(u.wins),
      matches: Number(u.matches),
      kills: Number(u.kills),
      avatar: ch?.image || '/assets/operator_tactical_soldier.jpg',
      characterName: ch?.name || '特戰員',
      avatarFrame: String(u.avatar_frame || 'default'),
      bio: String(u.bio || '隨時開戰，衝上神化 MAX！'),
      showcaseWeapon: String(u.showcase_weapon || ''),
      clanName: clanRow?.name || '',
      clanTag: clanRow?.tag || '',
      online: onlineStatus.has(Number(u.id)),
      activity: onlineStatus.get(Number(u.id))?.activity || '離線',
    },
  });
});

// Socket.IO 即時連線 (玩家大廳狀態、即時聊天、組隊房間、後台零秒熱更新接收)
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
    bumpTaskProgress(u.id, 'login', 1);

    const existing = onlineStatus.get(u.id) || {
      sockets: new Set<string>(),
      activity: '大廳待命中',
      nickname: u.nickname,
    };
    existing.sockets.add(socket.id);
    existing.nickname = u.nickname;
    onlineStatus.set(u.id, existing);
    broadcastOnlineFriends();

    const activeRoomId = userToParty.get(u.id);
    if (activeRoomId && partyRooms.has(activeRoomId)) {
      socket.emit('party:update', partyRooms.get(activeRoomId));
    }
  });

  socket.on('party:create', (payload?: { modeName?: string }) => {
    if (!boundUserId) return;
    leaveUserParty(boundUserId);
    const member = buildPartyMember(boundUserId);
    if (!member) return;
    member.ready = true;
    const roomId = `PT-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    const room: PartyRoom = {
      id: roomId,
      leaderId: boundUserId,
      modeName: payload?.modeName || '多人模式・經典爆破',
      members: [member],
    };
    partyRooms.set(roomId, room);
    userToParty.set(boundUserId, roomId);
    emitPartyUpdate(room);
  });

  socket.on('party:invite', (payload: { targetUserId?: number }) => {
    if (!boundUserId || !payload?.targetUserId) return;
    let roomId = userToParty.get(boundUserId);
    if (!roomId || !partyRooms.has(roomId)) {
      const me = buildPartyMember(boundUserId);
      if (!me) return;
      me.ready = true;
      roomId = `PT-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      const newRoom: PartyRoom = {
        id: roomId,
        leaderId: boundUserId,
        modeName: '多人模式・經典爆破',
        members: [me],
      };
      partyRooms.set(roomId, newRoom);
      userToParty.set(boundUserId, roomId);
      emitPartyUpdate(newRoom);
    }
    const room = partyRooms.get(roomId)!;
    const inviter = room.members.find((m) => m.userId === boundUserId);
    playerIo.to(`user_${payload.targetUserId}`).emit('party:invited', {
      roomId: room.id,
      fromNickname: inviter?.nickname || '戰友',
      modeName: room.modeName,
    });
  });

  socket.on('party:join', (payload: { roomId?: string }) => {
    if (!boundUserId || !payload?.roomId) return;
    const room = partyRooms.get(payload.roomId.trim().toUpperCase());
    if (!room) return;
    if (room.members.some((m) => m.userId === boundUserId)) {
      emitPartyUpdate(room);
      return;
    }
    if (room.members.length >= 5) return;
    leaveUserParty(boundUserId);
    const member = buildPartyMember(boundUserId);
    if (!member) return;
    room.members.push(member);
    userToParty.set(boundUserId, room.id);
    emitPartyUpdate(room);
  });

  socket.on('party:leave', () => {
    if (!boundUserId) return;
    leaveUserParty(boundUserId);
  });

  socket.on('party:ready', (payload: { ready?: boolean }) => {
    if (!boundUserId) return;
    const roomId = userToParty.get(boundUserId);
    const room = roomId ? partyRooms.get(roomId) : undefined;
    if (!room) return;
    const m = room.members.find((x) => x.userId === boundUserId);
    if (m) {
      m.ready = Boolean(payload?.ready);
      emitPartyUpdate(room);
    }
  });

  socket.on('party:mode', (payload: { modeName?: string }) => {
    if (!boundUserId || !payload?.modeName) return;
    const roomId = userToParty.get(boundUserId);
    const room = roomId ? partyRooms.get(roomId) : undefined;
    if (!room || room.leaderId !== boundUserId) return;
    room.modeName = String(payload.modeName).slice(0, 40);
    emitPartyUpdate(room);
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

// 動態媒體與自訂活動資料夾資源（永久存於資料庫，透過 /api/media 與 /event-bundles 提供玩家及後台使用）
function getMimeTypeForPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const map: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.htm': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml; charset=utf-8',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.mp3': 'audio/mpeg',
    '.m4a': 'audio/mp4',
    '.aac': 'audio/aac',
    '.flac': 'audio/flac',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
  };
  return map[ext] || 'application/octet-stream';
}

const EVENT_BRIDGE_SCRIPT = `(function () {
  if (window.StickmanEvent) return;
  var pending = {};
  var updateHandlers = [];
  var seq = 1;
  function callParent(type, payload) {
    return new Promise(function (resolve, reject) {
      var reqId = 'se_' + (seq++) + '_' + Date.now();
      var timer = setTimeout(function () {
        delete pending[reqId];
        reject(new Error('Parent bridge timeout'));
      }, 15000);
      pending[reqId] = {
        resolve: function (val) { clearTimeout(timer); resolve(val); },
        reject: function (err) { clearTimeout(timer); reject(err); },
      };
      window.parent.postMessage({ type: type, reqId: reqId, payload: payload || {} }, '*');
    });
  }
  window.addEventListener('message', function (ev) {
    var msg = ev.data || {};
    if (msg.type === 'STICKMAN_EVENT_REPLY' && msg.reqId && pending[msg.reqId]) {
      var cb = pending[msg.reqId];
      delete pending[msg.reqId];
      cb.resolve(msg.payload);
    } else if (msg.type === 'STICKMAN_EVENT_PUSH') {
      for (var i = 0; i < updateHandlers.length; i++) {
        try { updateHandlers[i](msg.payload); } catch (e) {}
      }
    }
  });
  window.StickmanEvent = {
    getInit: function () { return callParent('STICKMAN_GET_INIT'); },
    getProfile: function () { return callParent('STICKMAN_GET_INIT').then(function (d) { return d && d.profile; }); },
    getEvent: function () { return callParent('STICKMAN_GET_INIT').then(function (d) { return d && d.event; }); },
    getClaims: function () { return callParent('STICKMAN_GET_INIT').then(function (d) { return (d && d.claims) || []; }); },
    claim: function (rewardId) { return callParent('STICKMAN_CLAIM', { rewardId: rewardId }); },
    openDraw: function (drawId) { window.parent.postMessage({ type: 'STICKMAN_OPEN_DRAW', payload: { drawId: drawId } }, '*'); },
    openStore: function () { window.parent.postMessage({ type: 'STICKMAN_OPEN_STORE', payload: {} }, '*'); },
    toast: function (message) { window.parent.postMessage({ type: 'STICKMAN_TOAST', payload: { message: message } }, '*'); },
    onUpdate: function (fn) { if (typeof fn === 'function') updateHandlers.push(fn); },
  };
})();`;

function injectEventBridgeIntoHtml(html: string): string {
  if (html.includes('/event-bridge.js')) return html;
  const tag = '<script src="/event-bridge.js"></script>';
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${tag}</head>`);
  }
  if (/<body[^>]*>/i.test(html)) {
    return html.replace(/<body[^>]*>/i, (m) => `${m}${tag}`);
  }
  return `${tag}${html}`;
}

function mountDynamicAssetRoutes(targetApp: express.Express) {
  targetApp.get('/api/media/:id', (req, res) => {
    const id = String(req.params.id || '').trim();
    const row = db
      .prepare('SELECT mime_type, data FROM media_assets WHERE id = ?')
      .get(id) as { mime_type: string; data: Uint8Array } | undefined;
    if (!row) {
      res.status(404).type('text/plain; charset=utf-8').send('Not Found');
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.type(row.mime_type).send(Buffer.from(row.data));
  });

  targetApp.get('/event-bridge.js', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.type('application/javascript; charset=utf-8').send(EVENT_BRIDGE_SCRIPT);
  });

  targetApp.get('/event-bundles/:eventId', (req, res) => {
    const eventId = String(req.params.eventId || '').trim();
    let entry = 'index.html';
    try {
      const events = getKvJson<ReturnEventDef[]>('events_catalog');
      const found = events.find((e) => e.id === eventId);
      if (found?.bundleEntry) entry = found.bundleEntry;
    } catch {
      // ignore fallback
    }
    res.redirect(`/event-bundles/${encodeURIComponent(eventId)}/${entry}`);
  });

  targetApp.get('/event-bundles/:eventId/{*filepath}', (req, res) => {
    const eventId = String(req.params.eventId || '').trim();
    const rawParam = (req.params as Record<string, unknown>).filepath;
    const rawPath = Array.isArray(rawParam) ? rawParam.join('/') : String(rawParam || 'index.html');
    const cleanPath = rawPath.replace(/^\/+/, '').replace(/\\/g, '/');
    if (!cleanPath || cleanPath.includes('..')) {
      res.status(400).type('text/plain; charset=utf-8').send('Invalid Path');
      return;
    }
    const row = db
      .prepare('SELECT mime_type, data FROM event_bundle_files WHERE event_id = ? AND file_path = ?')
      .get(eventId, cleanPath) as { mime_type: string; data: Uint8Array } | undefined;
    if (!row) {
      res.status(404).type('text/plain; charset=utf-8').send('File Not Found');
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    const buf = Buffer.from(row.data);
    if (row.mime_type.startsWith('text/html')) {
      res.type('text/html; charset=utf-8').send(injectEventBridgeIntoHtml(buf.toString('utf8')));
      return;
    }
    res.type(row.mime_type).send(buf);
  });
}

mountDynamicAssetRoutes(playerApp);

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
adminApp.use(express.json({ limit: '25mb' }));
mountDynamicAssetRoutes(adminApp);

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

// 取得全套後台營運資料 (含所有轉盤、補給箱、武器、角色、模式、媒體庫與活動清單)
adminApp.get('/api/admin/state', requireAdmin, (_req, res) => {
  const gameConfig = getKvJson<Record<string, unknown>>('game_config');
  const drawsVault = getKvJson<LuckyDrawDef[]>('draws_vault');
  const cratesStore = getKvJson<SupplyCrateDef[]>('crates_store');
  const goldStore = getKvJson<GoldShopSeriesDef[]>('gold_store');
  const eventsCatalog = getKvJson<ReturnEventDef[]>('events_catalog');
  const weaponsCatalog = getKvJson<WeaponDef[]>('weapons_catalog');
  const charactersCatalog = getKvJson<CharacterDef[]>('characters_catalog');
  const modesCatalog = getKvJson<ModesCatalog>('modes_catalog');

  const mediaAssets = db
    .prepare('SELECT id, filename, mime_type, size_bytes, created_at FROM media_assets ORDER BY created_at DESC, rowid DESC')
    .all()
    .map((m: Record<string, unknown>) => ({
      id: String(m.id),
      filename: String(m.filename),
      mimeType: String(m.mime_type),
      sizeBytes: Number(m.size_bytes),
      url: `/api/media/${String(m.id)}`,
      createdAt: String(m.created_at),
    }));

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
    ...charactersCatalog.map((c) => ({ id: c.id, name: `[角色] ${c.name}`, itemType: 'character', rarity: c.rarity })),
    ...drawsVault
      .filter((d) => d.items?.[0])
      .map((d) => ({
        id: d.items[0].id,
        name: `${d.featuredWeapon}`,
        itemType: d.items[0].itemType,
        rarity: d.items[0].rarity,
        baseWeapon: d.items[0].baseWeapon,
      })),
    ...weaponsCatalog.map((w) => ({
      id: w.id,
      name: `[武器] ${w.name}`,
      itemType: w.category === 'melee' ? 'melee_base' : 'weapon_base',
      rarity: 'common',
      baseWeapon: w.name,
    })),
  ];

  const redeemCodes = getKvJson<unknown[]>('redeem_codes');
  const newsPosts = getNewsPostsFromDb(false);

  res.json({
    gameConfig,
    drawsVault,
    cratesStore,
    goldStore,
    eventsCatalog,
    weaponsCatalog,
    charactersCatalog,
    modesCatalog,
    mediaAssets,
    redeemCodes,
    newsPosts,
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

// 6. 活動頁面即時管理：新增 / 編輯 / 改圖 / 切換上架或封存 / .zip 活動包 / 刪除（零秒全服同步！）
adminApp.post('/api/admin/events/save', requireAdmin, (req, res) => {
  const { event } = req.body as { event?: ReturnEventDef };
  if (!event || !event.title?.trim()) {
    res.status(400).json({ error: '請填寫活動名稱' });
    return;
  }

  const events = getKvJson<ReturnEventDef[]>('events_catalog');
  const existing = event.id ? events.find((e) => e.id === event.id.trim()) : undefined;

  const normalized: ReturnEventDef = {
    id: (event.id || '').trim() || `evt_${Date.now()}`,
    title: event.title.trim(),
    subtitle: (event.subtitle || '').trim(),
    tag: (event.tag || '限時活動').trim(),
    theme: event.theme || 'dusk_gold',
    startDate: (event.startDate || '2026-12-20').trim(),
    endDate: (event.endDate || '2026-12-30').trim(),
    active: typeof event.active === 'boolean' ? event.active : true,
    allowEarlyClaim: typeof event.allowEarlyClaim === 'boolean' ? event.allowEarlyClaim : true,
    bannerImage: (event.bannerImage || '/assets/event_christmas_return_banner.jpg').trim(),
    linkedDrawId: event.linkedDrawId?.trim() || undefined,
    eventMode: event.eventMode || existing?.eventMode || 'template',
    bundleEntry: event.bundleEntry || existing?.bundleEntry,
    bundleVersion: event.bundleVersion ?? existing?.bundleVersion,
    bundleFilesCount: event.bundleFilesCount ?? existing?.bundleFilesCount,
    customRewards: Array.isArray(event.customRewards) ? event.customRewards : existing?.customRewards || [],
    signInDays: Array.isArray(event.signInDays) ? event.signInDays : [],
    missions: Array.isArray(event.missions) ? event.missions : [],
    milestones: Array.isArray(event.milestones) ? event.milestones : [],
  };

  const idx = events.findIndex((e) => e.id === normalized.id);
  const updated = idx >= 0 ? events.map((e) => (e.id === normalized.id ? normalized : e)) : [normalized, ...events];
  setKvJson('events_catalog', updated);

  playerIo.emit('live:bootstrap_sync', {
    bootstrap: getFullBootstrapCatalog(),
    toast: `活動更新已即時同步：${normalized.title}`,
  });

  res.json({ eventsCatalog: updated, savedEvent: normalized });
});

adminApp.post('/api/admin/events/toggle', requireAdmin, (req, res) => {
  const { eventId, active } = req.body as { eventId?: string; active?: boolean };
  if (!eventId) {
    res.status(400).json({ error: '缺少活動編號' });
    return;
  }
  const events = getKvJson<ReturnEventDef[]>('events_catalog');
  let targetTitle = '';
  const updated = events.map((e) => {
    if (e.id === eventId) {
      targetTitle = e.title;
      return { ...e, active: typeof active === 'boolean' ? active : !e.active };
    }
    return e;
  });
  setKvJson('events_catalog', updated);

  playerIo.emit('live:bootstrap_sync', {
    bootstrap: getFullBootstrapCatalog(),
    toast: `活動狀態已即時更新：${targetTitle}`,
  });

  res.json({ eventsCatalog: updated });
});

adminApp.post('/api/admin/events/delete', requireAdmin, (req, res) => {
  const { eventId } = req.body as { eventId?: string };
  if (!eventId) {
    res.status(400).json({ error: '缺少活動編號' });
    return;
  }
  const events = getKvJson<ReturnEventDef[]>('events_catalog');
  const updated = events.filter((e) => e.id !== eventId);
  setKvJson('events_catalog', updated);
  db.prepare('DELETE FROM event_bundle_files WHERE event_id = ?').run(eventId);

  playerIo.emit('live:bootstrap_sync', {
    bootstrap: getFullBootstrapCatalog(),
    toast: '活動頁面配置已即時同步更新',
  });

  res.json({ eventsCatalog: updated });
});

// 下載範例活動 .zip（含 index.html + style.css + badge.svg，示範呼叫 StickmanEvent.claim 領獎）
adminApp.get('/api/admin/events/sample-zip', requireAdmin, (_req, res) => {
  const zip = new AdmZip();
  const sampleHtml = `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>自訂活動頁範例</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <main class="wrap">
    <div class="hero">
      <img src="badge.svg" alt="徽章" class="emblem" />
      <div>
        <div class="tag">CUSTOM EVENT // ZIP BUNDLE</div>
        <h1 id="evt-title">自訂限時活動專區</h1>
        <p id="player-info" class="sub">正在連線戰士檔案...</p>
      </div>
    </div>

    <section class="card">
      <div class="card-info">
        <h2>專屬戰備領獎（示範串接獎勵 ID：<code>gift_welcome</code>）</h2>
        <p>這整個資料夾（index.html、style.css、圖片）都是從後台直接打包上傳，點擊右側按鈕可真實發放獎勵到玩家帳號！</p>
      </div>
      <button id="claim-btn" class="btn-claim">立即領取獎勵</button>
    </section>

    <div id="status-msg" class="status"></div>
  </main>

  <script>
    (async function () {
      var btn = document.getElementById('claim-btn');
      var info = document.getElementById('player-info');
      var status = document.getElementById('status-msg');
      var titleEl = document.getElementById('evt-title');
      var REWARD_ID = 'gift_welcome';

      function refreshUI(profile, claims, evt) {
        if (evt && evt.title) titleEl.textContent = evt.title;
        if (profile) {
          info.textContent = '特戰員：' + profile.nickname + ' ｜ 金幣：' + Number(profile.gold).toLocaleString() + ' ｜ 星幣：' + Number(profile.starCoins).toLocaleString();
        }
        var claimed = Array.isArray(claims) && claims.indexOf('custom_' + REWARD_ID) >= 0;
        if (claimed) {
          btn.disabled = true;
          btn.textContent = '✓ 已完成領取';
        } else {
          btn.disabled = false;
          btn.textContent = '立即領取獎勵';
        }
      }

      if (window.StickmanEvent) {
        var init = await window.StickmanEvent.getInit();
        refreshUI(init.profile, init.claims, init.event);
        window.StickmanEvent.onUpdate(function (data) {
          refreshUI(data.profile, data.claims, data.event);
        });
      }

      btn.addEventListener('click', async function () {
        if (!window.StickmanEvent) return;
        btn.disabled = true;
        btn.textContent = '發放中...';
        var res = await window.StickmanEvent.claim(REWARD_ID);
        if (res && res.ok) {
          status.textContent = '領取成功：' + res.grantedSummary;
          status.className = 'status ok';
          refreshUI(res.profile, res.claims);
        } else {
          status.textContent = (res && res.error) || '領取失敗';
          status.className = 'status err';
          btn.disabled = false;
          btn.textContent = '立即領取獎勵';
        }
      });
    })();
  </script>
</body>
</html>`;

  const sampleCss = `* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: "Noto Sans TC", sans-serif;
  background: radial-gradient(circle at 20% 10%, #241b12 0%, #0d1219 72%);
  color: #f8fafc;
  min-height: 100vh;
  padding: 28px;
}
.wrap { max-width: 880px; margin: 0 auto; display: flex; flex-direction: column; gap: 20px; }
.hero {
  display: flex; align-items: center; gap: 18px;
  padding: 22px; background: rgba(18, 24, 32, 0.9);
  border: 1px solid rgba(242, 201, 41, 0.45);
  border-left: 4px solid #f2c929;
}
.emblem { width: 64px; height: 64px; flex-shrink: 0; }
.tag { font-size: 12px; font-weight: 800; color: #f2c929; letter-spacing: 0.08em; margin-bottom: 4px; }
h1 { font-size: 26px; font-weight: 900; }
.sub { font-size: 14px; color: #cbd5e1; margin-top: 6px; }
.card {
  display: flex; align-items: center; justify-content: space-between; gap: 18px; flex-wrap: wrap;
  padding: 20px 22px; background: rgba(16, 22, 30, 0.92);
  border: 1px solid rgba(255, 255, 255, 0.14);
}
.card h2 { font-size: 18px; margin-bottom: 6px; color: #fef08a; }
.card p { font-size: 14px; color: #94a3b8; line-height: 1.5; max-width: 560px; }
code { background: rgba(242, 201, 41, 0.18); color: #f2c929; padding: 2px 6px; }
.btn-claim {
  padding: 12px 24px; background: #f2c929; color: #0e1217;
  font-weight: 900; font-size: 15px; border: none; cursor: pointer;
}
.btn-claim:disabled { background: #334155; color: #94a3b8; cursor: not-allowed; }
.status { font-size: 14px; font-weight: 700; min-height: 22px; }
.status.ok { color: #6ee7b7; }
.status.err { color: #fca5a5; }`;

  const sampleSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <polygon points="32,3 59,18 59,46 32,61 5,46 5,18" fill="#18202c" stroke="#f2c929" stroke-width="3"/>
  <path d="M32 14 L38 27 L52 29 L42 38 L44 51 L32 45 L20 51 L22 38 L12 29 L26 27 Z" fill="#f2c929"/>
</svg>`;

  zip.addFile('index.html', Buffer.from(sampleHtml, 'utf8'));
  zip.addFile('style.css', Buffer.from(sampleCss, 'utf8'));
  zip.addFile('badge.svg', Buffer.from(sampleSvg, 'utf8'));

  const outBuf = zip.toBuffer();
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="sample-custom-event.zip"');
  res.send(outBuf);
});

// 上傳整個 .zip 活動資料夾（或單個 .html 檔案）並存進資料庫，零秒即時熱更新！
adminApp.post('/api/admin/events/upload-bundle', requireAdmin, (req, res) => {
  const { eventId, event: incomingEvent, zipBase64, htmlContent } = req.body as {
    eventId?: string;
    event?: ReturnEventDef;
    zipBase64?: string;
    htmlContent?: string;
  };

  let events = getKvJson<ReturnEventDef[]>('events_catalog');
  let targetEvent = eventId ? events.find((e) => e.id === eventId.trim()) : undefined;

  if (!targetEvent && incomingEvent) {
    const newId = (incomingEvent.id || eventId || '').trim() || `evt_${Date.now()}`;
    targetEvent = {
      id: newId,
      title: (incomingEvent.title || '全新自訂活動').trim(),
      subtitle: (incomingEvent.subtitle || '').trim(),
      tag: (incomingEvent.tag || '限時活動').trim(),
      theme: incomingEvent.theme || 'dusk_gold',
      startDate: (incomingEvent.startDate || '2026-12-20').trim(),
      endDate: (incomingEvent.endDate || '2026-12-30').trim(),
      active: typeof incomingEvent.active === 'boolean' ? incomingEvent.active : true,
      allowEarlyClaim: typeof incomingEvent.allowEarlyClaim === 'boolean' ? incomingEvent.allowEarlyClaim : true,
      bannerImage: (incomingEvent.bannerImage || '/assets/event_christmas_return_banner.jpg').trim(),
      linkedDrawId: incomingEvent.linkedDrawId?.trim() || undefined,
      eventMode: 'custom_bundle',
      customRewards: Array.isArray(incomingEvent.customRewards) ? incomingEvent.customRewards : [],
      signInDays: Array.isArray(incomingEvent.signInDays) ? incomingEvent.signInDays : [],
      missions: Array.isArray(incomingEvent.missions) ? incomingEvent.missions : [],
      milestones: Array.isArray(incomingEvent.milestones) ? incomingEvent.milestones : [],
    };
    events = [targetEvent, ...events];
  }

  if (!targetEvent) {
    res.status(404).json({ error: '找不到目標活動，請先儲存活動基本資料' });
    return;
  }

  const parsedFiles: { path: string; mime: string; data: Buffer }[] = [];

  if (htmlContent && htmlContent.trim()) {
    const data = Buffer.from(htmlContent, 'utf8');
    if (data.length > 6 * 1024 * 1024) {
      res.status(400).json({ error: 'HTML 檔案超過 6MB 上限' });
      return;
    }
    parsedFiles.push({ path: 'index.html', mime: 'text/html; charset=utf-8', data });
  } else if (zipBase64) {
    try {
      const cleanB64 = zipBase64.includes(',') ? zipBase64.split(',').pop() || '' : zipBase64;
      const zipBuf = Buffer.from(cleanB64, 'base64');
      if (zipBuf.length > 20 * 1024 * 1024) {
        res.status(400).json({ error: '壓縮檔大小不可超過 20MB' });
        return;
      }
      const zip = new AdmZip(zipBuf);
      const rawEntries: { rel: string; data: Buffer }[] = [];
      let totalBytes = 0;

      for (const entry of zip.getEntries()) {
        if (entry.isDirectory) continue;
        let rel = entry.entryName.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
        if (
          !rel ||
          rel.startsWith('__MACOSX/') ||
          rel.includes('/._') ||
          rel.endsWith('.DS_Store') ||
          rel.endsWith('Thumbs.db') ||
          rel.includes('..')
        ) {
          continue;
        }
        const data = entry.getData();
        if (data.length > 6 * 1024 * 1024) {
          res.status(400).json({ error: `檔案「${rel}」超過 6MB 單檔限制，請先壓縮圖片後再試` });
          return;
        }
        totalBytes += data.length;
        if (totalBytes > 15 * 1024 * 1024) {
          res.status(400).json({ error: '解壓後總檔案大小不可超過 15MB' });
          return;
        }
        rawEntries.push({ rel, data });
      }

      if (rawEntries.length === 0) {
        res.status(400).json({ error: '壓縮檔內沒有任何有效檔案' });
        return;
      }
      if (rawEntries.length > 120) {
        res.status(400).json({ error: '單一活動資料夾最多僅限 120 個檔案' });
        return;
      }

      // 若整個活動包在外層同一資料夾內（例如 my-event/index.html），自動剝除最外層資料夾名稱！
      const allHaveSlash = rawEntries.every((e) => e.rel.includes('/'));
      const firstSeg = allHaveSlash ? rawEntries[0].rel.split('/')[0] : '';
      const sameRootFolder = Boolean(firstSeg) && rawEntries.every((e) => e.rel.startsWith(`${firstSeg}/`));

      for (const item of rawEntries) {
        const cleanRel = sameRootFolder ? item.rel.slice(firstSeg.length + 1) : item.rel;
        if (!cleanRel) continue;
        parsedFiles.push({
          path: cleanRel,
          mime: getMimeTypeForPath(cleanRel),
          data: item.data,
        });
      }
    } catch {
      res.status(400).json({ error: '無法解析 .zip 壓縮檔，請確認檔案格式正確' });
      return;
    }
  } else {
    res.status(400).json({ error: '請選擇要上傳的 .zip 壓縮檔或 .html 檔案' });
    return;
  }

  const entryFile =
    parsedFiles.find((f) => f.path.toLowerCase() === 'index.html') ||
    parsedFiles.find((f) => !f.path.includes('/') && /\.html?$/i.test(f.path)) ||
    parsedFiles.find((f) => /\.html?$/i.test(f.path));

  if (!entryFile) {
    res.status(400).json({ error: '壓縮檔內找不到入口網頁檔（index.html 或 .html），請確認後再上傳！' });
    return;
  }

  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM event_bundle_files WHERE event_id = ?').run(targetEvent.id);
    const ins = db.prepare(
      'INSERT INTO event_bundle_files (event_id, file_path, mime_type, data) VALUES (?, ?, ?, ?)'
    );
    for (const f of parsedFiles) {
      ins.run(targetEvent.id, f.path, f.mime, f.data);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: err instanceof Error ? err.message : '寫入活動檔案失敗' });
    return;
  }

  const nextVersion = (targetEvent.bundleVersion || 0) + 1;
  const updatedEvent: ReturnEventDef = {
    ...targetEvent,
    ...(incomingEvent
      ? {
          title: (incomingEvent.title || targetEvent.title).trim(),
          subtitle: (incomingEvent.subtitle ?? targetEvent.subtitle).trim(),
          tag: (incomingEvent.tag || targetEvent.tag).trim(),
          startDate: (incomingEvent.startDate || targetEvent.startDate).trim(),
          endDate: (incomingEvent.endDate || targetEvent.endDate).trim(),
          active: typeof incomingEvent.active === 'boolean' ? incomingEvent.active : targetEvent.active,
          allowEarlyClaim:
            typeof incomingEvent.allowEarlyClaim === 'boolean'
              ? incomingEvent.allowEarlyClaim
              : targetEvent.allowEarlyClaim,
          bannerImage: (incomingEvent.bannerImage || targetEvent.bannerImage).trim(),
          linkedDrawId: incomingEvent.linkedDrawId?.trim() || undefined,
          customRewards: Array.isArray(incomingEvent.customRewards)
            ? incomingEvent.customRewards
            : targetEvent.customRewards,
        }
      : {}),
    eventMode: 'custom_bundle',
    bundleEntry: entryFile.path,
    bundleVersion: nextVersion,
    bundleFilesCount: parsedFiles.length,
  };

  const nextCatalog = events.map((e) => (e.id === updatedEvent.id ? updatedEvent : e));
  setKvJson('events_catalog', nextCatalog);

  playerIo.emit('live:bootstrap_sync', {
    bootstrap: getFullBootstrapCatalog(),
    toast: `全新自訂活動「${updatedEvent.title}」已上線！`,
  });

  res.json({
    eventsCatalog: nextCatalog,
    savedEvent: updatedEvent,
    files: parsedFiles.map((f) => f.path),
  });
});

// 7. 內建媒體圖片庫（上傳存進資料庫並產生永久 /api/media/ 網址）
adminApp.post('/api/admin/media/upload', requireAdmin, (req, res) => {
  const { filename, mimeType, dataBase64 } = req.body as {
    filename?: string;
    mimeType?: string;
    dataBase64?: string;
  };
  if (!dataBase64) {
    res.status(400).json({ error: '缺少圖片內容' });
    return;
  }
  const cleanB64 = dataBase64.includes(',') ? dataBase64.split(',').pop() || '' : dataBase64;
  const buf = Buffer.from(cleanB64, 'base64');
  if (buf.length === 0 || buf.length > 15 * 1024 * 1024) {
    res.status(400).json({ error: '檔案大小不可超過 15MB' });
    return;
  }
  const cleanName = (filename || 'image.webp').trim();
  const resolvedMime = (mimeType || getMimeTypeForPath(cleanName) || 'image/webp').trim();
  const extFromMime =
    resolvedMime === 'image/png'
      ? '.png'
      : resolvedMime === 'image/webp'
      ? '.webp'
      : resolvedMime === 'image/svg+xml'
      ? '.svg'
      : resolvedMime === 'audio/mpeg'
      ? '.mp3'
      : resolvedMime === 'audio/wav'
      ? '.wav'
      : resolvedMime === 'audio/ogg'
      ? '.ogg'
      : resolvedMime === 'audio/mp4'
      ? '.m4a'
      : '.jpg';
  const ext = path.extname(cleanName).toLowerCase() || extFromMime;
  const id = `m_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;

  db.prepare(
    'INSERT INTO media_assets (id, filename, mime_type, data, size_bytes) VALUES (?, ?, ?, ?, ?)'
  ).run(id, cleanName, resolvedMime, buf, buf.length);

  res.json({
    asset: {
      id,
      filename: cleanName,
      mimeType: resolvedMime,
      sizeBytes: buf.length,
      url: `/api/media/${id}`,
      createdAt: new Date().toISOString(),
    },
  });
});

adminApp.post('/api/admin/media/delete', requireAdmin, (req, res) => {
  const { id } = req.body as { id?: string };
  if (!id) {
    res.status(400).json({ error: '缺少媒體編號' });
    return;
  }
  db.prepare('DELETE FROM media_assets WHERE id = ?').run(id);
  res.json({ ok: true });
});

// 8. 轉盤新增 / 完整編輯 / 刪除
adminApp.post('/api/admin/draws/save', requireAdmin, (req, res) => {
  const { draw } = req.body as { draw?: LuckyDrawDef };
  if (!draw || !draw.title?.trim() || !draw.featuredWeapon?.trim()) {
    res.status(400).json({ error: '請填寫轉盤標題與主打武器名稱' });
    return;
  }

  const drawId = (draw.id || '').trim() || `draw_custom_${Date.now()}`;
  const defaultPrices = [30, 80, 120, 300, 500, 800, 1300, 2000, 2800, 4200];
  const rawPrices = Array.isArray(draw.prices) && draw.prices.length === 10 ? draw.prices.map((n) => Math.max(0, Number(n) || 0)) : defaultPrices;
  const rawItems = Array.isArray(draw.items) ? draw.items.slice(0, 10) : [];
  while (rawItems.length < 10) {
    const slot = rawItems.length + 1;
    rawItems.push({
      slot,
      id: `${drawId}_slot_${slot}`,
      name: `戰備補給獎勵 #${slot}`,
      itemType: 'gold',
      rarity: 'epic',
      weight: 30,
    });
  }
  const normalizedItems = rawItems.map((it, idx) => ({
    slot: idx + 1,
    id: (it.id || '').trim() || `${drawId}_slot_${idx + 1}`,
    name: (it.name || `獎項 ${idx + 1}`).trim(),
    itemType: (it.itemType || 'weapon_skin') as LuckyDrawDef['items'][number]['itemType'],
    rarity: (it.rarity || 'epic') as LuckyDrawDef['items'][number]['rarity'],
    baseWeapon: it.baseWeapon?.trim() || undefined,
    weight: Math.max(1, Number(it.weight || 10)),
    image: it.image?.trim() || undefined,
  }));

  const normalized: LuckyDrawDef = {
    id: drawId,
    title: draw.title.trim(),
    drawType: draw.drawType || 'mythic',
    seasonTag: draw.seasonTag?.trim() || undefined,
    collabTag: draw.collabTag?.trim() || undefined,
    featuredWeapon: draw.featuredWeapon.trim(),
    secondaryFeatured: draw.secondaryFeatured?.trim() || undefined,
    active: Boolean(draw.active),
    isLobbyFeatured: Boolean(draw.isLobbyFeatured),
    bannerImage: (draw.bannerImage || '/assets/mythic_f2000_dawn.jpg').trim(),
    prices: rawPrices,
    items: normalizedItems,
  };
  if (normalized.isLobbyFeatured) normalized.active = true;

  const draws = getKvJson<LuckyDrawDef[]>('draws_vault');
  const cleared = normalized.isLobbyFeatured ? draws.map((d) => ({ ...d, isLobbyFeatured: false })) : draws;
  const idx = cleared.findIndex((d) => d.id === normalized.id);
  const updated = idx >= 0 ? cleared.map((d) => (d.id === normalized.id ? normalized : d)) : [normalized, ...cleared];
  setKvJson('draws_vault', updated);

  playerIo.emit('live:bootstrap_sync', {
    bootstrap: getFullBootstrapCatalog(),
    toast: `轉盤配置已即時同步：${normalized.featuredWeapon}`,
  });

  res.json({ drawsVault: updated, savedDraw: normalized });
});

adminApp.post('/api/admin/draws/delete', requireAdmin, (req, res) => {
  const { drawId } = req.body as { drawId?: string };
  if (!drawId) {
    res.status(400).json({ error: '缺少轉盤編號' });
    return;
  }
  const draws = getKvJson<LuckyDrawDef[]>('draws_vault');
  const updated = draws.filter((d) => d.id !== drawId);
  setKvJson('draws_vault', updated);

  playerIo.emit('live:bootstrap_sync', {
    bootstrap: getFullBootstrapCatalog(),
    toast: '轉盤寶庫清單已即時同步更新',
  });

  res.json({ drawsVault: updated });
});

// 9. 武器庫新增 / 編輯 / 刪除（免重傳檔，0 秒上線）
const WEAPON_CATEGORY_LABELS: Record<WeaponDef['category'], string> = {
  ar: '突擊步槍',
  smg: '衝鋒槍',
  sniper: '狙擊槍',
  lmg: '輕機槍',
  shotgun: '霰彈槍',
  marksman: '射手步槍',
  pistol: '手槍',
  melee: '近戰武器',
};

adminApp.post('/api/admin/weapons/save', requireAdmin, (req, res) => {
  const { weapon } = req.body as { weapon?: WeaponDef };
  if (!weapon || !weapon.name?.trim()) {
    res.status(400).json({ error: '請填寫武器名稱' });
    return;
  }
  const cat = weapon.category || 'ar';
  const normalized: WeaponDef = {
    id: (weapon.id || '').trim() || `wpn_custom_${Date.now()}`,
    name: weapon.name.trim(),
    category: cat,
    categoryLabel: WEAPON_CATEGORY_LABELS[cat] || weapon.categoryLabel || '突擊步槍',
    stats: {
      damage: Math.min(100, Math.max(10, Number(weapon.stats?.damage ?? 55))),
      fireRate: Math.min(100, Math.max(10, Number(weapon.stats?.fireRate ?? 70))),
      accuracy: Math.min(100, Math.max(10, Number(weapon.stats?.accuracy ?? 72))),
      mobility: Math.min(100, Math.max(10, Number(weapon.stats?.mobility ?? 75))),
      range: Math.min(100, Math.max(10, Number(weapon.stats?.range ?? 65))),
    },
    unlockedByDefault: Boolean(weapon.unlockedByDefault),
    image: weapon.image?.trim() || undefined,
    unlockPriceGold: Math.max(0, Number(weapon.unlockPriceGold ?? 800)),
  };

  const weapons = getKvJson<WeaponDef[]>('weapons_catalog');
  const idx = weapons.findIndex((w) => w.id === normalized.id);
  const updated = idx >= 0 ? weapons.map((w) => (w.id === normalized.id ? normalized : w)) : [normalized, ...weapons];
  setKvJson('weapons_catalog', updated);

  playerIo.emit('live:bootstrap_sync', {
    bootstrap: getFullBootstrapCatalog(),
    toast: `武器庫熱更新：已同步【${normalized.name}】`,
  });

  res.json({ weaponsCatalog: updated, savedWeapon: normalized });
});

adminApp.post('/api/admin/weapons/delete', requireAdmin, (req, res) => {
  const { weaponId } = req.body as { weaponId?: string };
  if (!weaponId) {
    res.status(400).json({ error: '缺少武器編號' });
    return;
  }
  const weapons = getKvJson<WeaponDef[]>('weapons_catalog');
  const updated = weapons.filter((w) => w.id !== weaponId);
  setKvJson('weapons_catalog', updated);

  playerIo.emit('live:bootstrap_sync', {
    bootstrap: getFullBootstrapCatalog(),
    toast: '武器庫清單已即時同步更新',
  });

  res.json({ weaponsCatalog: updated });
});

// 10. 特戰員角色庫新增 / 編輯 / 刪除（支援頭像與大廳去背立繪）
adminApp.post('/api/admin/characters/save', requireAdmin, (req, res) => {
  const { character } = req.body as { character?: CharacterDef };
  if (!character || !character.name?.trim()) {
    res.status(400).json({ error: '請填寫角色名稱' });
    return;
  }
  const normalized: CharacterDef = {
    id: (character.id || '').trim() || `char_custom_${Date.now()}`,
    name: character.name.trim(),
    rarity: character.rarity || 'legendary',
    image: (character.image || '/assets/operator_tactical_soldier.jpg').trim(),
    cutoutImage: (character.cutoutImage || '/assets/cutout_soldier.webp').trim(),
    bio: (character.bio || '全新戰術特戰員，支援大廳動態展示。').trim(),
    unlockedByDefault: Boolean(character.unlockedByDefault),
  };

  const chars = getKvJson<CharacterDef[]>('characters_catalog');
  const idx = chars.findIndex((c) => c.id === normalized.id);
  const updated = idx >= 0 ? chars.map((c) => (c.id === normalized.id ? normalized : c)) : [normalized, ...chars];
  setKvJson('characters_catalog', updated);

  playerIo.emit('live:bootstrap_sync', {
    bootstrap: getFullBootstrapCatalog(),
    toast: `特戰員角色已即時同步：${normalized.name}`,
  });

  res.json({ charactersCatalog: updated, savedCharacter: normalized });
});

adminApp.post('/api/admin/characters/delete', requireAdmin, (req, res) => {
  const { characterId } = req.body as { characterId?: string };
  if (!characterId) {
    res.status(400).json({ error: '缺少角色編號' });
    return;
  }
  if (characterId === 'char_default_operator') {
    res.status(400).json({ error: '預設新手特戰員不可刪除' });
    return;
  }
  const chars = getKvJson<CharacterDef[]>('characters_catalog');
  const updated = chars.filter((c) => c.id !== characterId);
  setKvJson('characters_catalog', updated);

  playerIo.emit('live:bootstrap_sync', {
    bootstrap: getFullBootstrapCatalog(),
    toast: '角色庫名單已即時同步更新',
  });

  res.json({ charactersCatalog: updated });
});

// 12. 兌換碼（序號）管理
adminApp.post('/api/admin/codes/save', requireAdmin, (req, res) => {
  const { codeEntry } = req.body as {
    codeEntry?: {
      code: string;
      title?: string;
      rewardGold?: number;
      rewardStar?: number;
      rewardItem?: { id: string; name: string; itemType: string; rarity: string; baseWeapon?: string } | null;
      maxUses?: number;
      expiresAt?: string;
      active?: boolean;
    };
  };
  const cleanCode = String(codeEntry?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleanCode) {
    res.status(400).json({ error: '請輸入有效序號（僅限英數、底線或連字號）' });
    return;
  }
  const codes = getKvJson<{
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
  }[]>('redeem_codes');

  const existing = codes.find((c) => c.code.toUpperCase() === cleanCode);
  const normalized = {
    code: cleanCode,
    title: String(codeEntry?.title || '官方序號禮包').trim(),
    rewardGold: Math.max(0, Number(codeEntry?.rewardGold || 0)),
    rewardStar: Math.max(0, Number(codeEntry?.rewardStar || 0)),
    rewardItem: codeEntry?.rewardItem || null,
    maxUses: Math.max(0, Number(codeEntry?.maxUses ?? 100)),
    usedCount: existing?.usedCount ?? 0,
    expiresAt: String(codeEntry?.expiresAt || '').trim() || undefined,
    active: typeof codeEntry?.active === 'boolean' ? codeEntry.active : true,
    createdAt: existing?.createdAt || new Date().toISOString(),
  };

  const next = existing
    ? codes.map((c) => (c.code.toUpperCase() === cleanCode ? normalized : c))
    : [normalized, ...codes];
  setKvJson('redeem_codes', next);
  res.json({ redeemCodes: next, savedCode: normalized });
});

adminApp.post('/api/admin/codes/delete', requireAdmin, (req, res) => {
  const { code } = req.body as { code?: string };
  const cleanCode = String(code || '').trim().toUpperCase();
  const codes = getKvJson<{ code: string }[]>('redeem_codes');
  const next = codes.filter((c) => c.code.toUpperCase() !== cleanCode);
  setKvJson('redeem_codes', next);
  res.json({ redeemCodes: next });
});

// 13. NEW 新聞最新消息貼文管理（即時推送至玩家前台）
adminApp.post('/api/admin/news/save', requireAdmin, (req, res) => {
  const { post } = req.body as {
    post?: {
      id?: string;
      title?: string;
      content?: string;
      tag?: string;
      image?: string;
      pinned?: boolean;
      published?: boolean;
      author?: string;
    };
  };
  if (!post?.title?.trim() || !post?.content?.trim()) {
    res.status(400).json({ error: '請填寫貼文標題與內文' });
    return;
  }
  const id = (post.id || '').trim() || `news_${Date.now()}`;
  const existing = db.prepare('SELECT id FROM news_posts WHERE id = ?').get(id);
  if (existing) {
    db.prepare(
      'UPDATE news_posts SET title = ?, content = ?, tag = ?, image = ?, pinned = ?, published = ?, author = ? WHERE id = ?'
    ).run(
      post.title.trim(),
      post.content.trim(),
      (post.tag || '最新消息').trim(),
      post.image?.trim() || null,
      post.pinned ? 1 : 0,
      post.published !== false ? 1 : 0,
      (post.author || '丞丞GAME 官方').trim(),
      id
    );
  } else {
    db.prepare(
      'INSERT INTO news_posts (id, title, content, tag, image, pinned, published, author) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      id,
      post.title.trim(),
      post.content.trim(),
      (post.tag || '最新消息').trim(),
      post.image?.trim() || null,
      post.pinned ? 1 : 0,
      post.published !== false ? 1 : 0,
      (post.author || '丞丞GAME 官方').trim()
    );
  }
  const newsPosts = getNewsPostsFromDb(false);
  playerIo.emit('live:bootstrap_sync', {
    bootstrap: getFullBootstrapCatalog(),
    toast: post.published !== false ? `最新消息發布：${post.title.trim()}` : '新聞內容已更新',
  });
  res.json({ newsPosts });
});

adminApp.post('/api/admin/news/delete', requireAdmin, (req, res) => {
  const { id } = req.body as { id?: string };
  if (!id) {
    res.status(400).json({ error: '缺少貼文編號' });
    return;
  }
  db.prepare('DELETE FROM news_posts WHERE id = ?').run(id);
  const newsPosts = getNewsPostsFromDb(false);
  playerIo.emit('live:bootstrap_sync', {
    bootstrap: getFullBootstrapCatalog(),
  });
  res.json({ newsPosts });
});

// 11. 模式、地圖與劇情戰役章節即時維護（在現有 4 大模式內增減）
adminApp.post('/api/admin/modes/save', requireAdmin, (req, res) => {
  const { modesCatalog, limitedModes, limitedMaps } = req.body as {
    modesCatalog?: ModesCatalog;
    limitedModes?: { id: string; name: string; active: boolean }[];
    limitedMaps?: { id: string; name: string; active: boolean }[];
  };

  let nextModes = getKvJson<ModesCatalog>('modes_catalog');
  if (modesCatalog) {
    nextModes = modesCatalog;
    setKvJson('modes_catalog', nextModes);
  }

  let nextConfig = getKvJson<Record<string, unknown>>('game_config');
  if (Array.isArray(limitedModes) || Array.isArray(limitedMaps)) {
    nextConfig = {
      ...nextConfig,
      ...(Array.isArray(limitedModes) ? { limitedModes } : {}),
      ...(Array.isArray(limitedMaps) ? { limitedMaps } : {}),
    };
    setKvJson('game_config', nextConfig);
  }

  playerIo.emit('live:bootstrap_sync', {
    bootstrap: getFullBootstrapCatalog(),
    toast: '遊戲模式、地圖與劇情章節已 0 秒同步更新！',
  });

  res.json({ modesCatalog: nextModes, gameConfig: nextConfig });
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
