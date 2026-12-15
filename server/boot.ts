// 雲端開機入口：
// 1. 若有設定 DATABASE_URL（免費永久資料庫），先把上次存檔的遊戲資料庫還原回來
// 2. 啟動遊戲伺服器
// 3. 每 5 秒檢查一次有沒有變動，有就自動壓縮備份；關機前也會再備份一次
// 這樣就算免費主機睡著或重啟，玩家帳號與資料都不會不見。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import pg from 'pg';

const DATABASE_URL = process.env.DATABASE_URL || '';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
const DB_FILE = path.join(DATA_DIR, 'game.db');
const SNAP_FILE = path.join(DATA_DIR, 'snapshot.db');
const SNAPSHOT_KEY = process.env.SNAPSHOT_KEY || 'main';

fs.mkdirSync(DATA_DIR, { recursive: true });

export function normalizePgConfig(raw: string): pg.PoolConfig {
  const trimmed = raw.trim();
  const matched = trimmed.match(/postgres(?:ql)?:\/\/[^\s'"]+/i);
  const candidate = matched ? matched[0] : trimmed;
  const parsed = new URL(candidate);
  parsed.searchParams.delete('channel_binding');
  parsed.searchParams.delete('sslmode');
  const hostname = parsed.hostname.toLowerCase();
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
  return {
    connectionString: parsed.toString(),
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 2,
    connectionTimeoutMillis: 15_000,
    idleTimeoutMillis: 20_000,
  };
}

let pool: pg.Pool | null = null;

async function restore() {
  if (!DATABASE_URL.trim()) {
    console.log('[存檔] 未設定 DATABASE_URL，使用本機資料庫（重啟後可能清空）');
    return;
  }

  const pgConfig = normalizePgConfig(DATABASE_URL);
  pool = new pg.Pool(pgConfig);
  pool.on('error', (err) => {
    console.error('[存檔] 雲端資料庫待機斷線（下次備份將自動重連）：', err.message);
  });

  const maxAttempts = 5;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await pool.query(
        `CREATE TABLE IF NOT EXISTS game_snapshots (
           key TEXT PRIMARY KEY,
           data BYTEA NOT NULL,
           updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
         )`
      );
      const { rows } = await pool.query('SELECT data, updated_at FROM game_snapshots WHERE key = $1', [SNAPSHOT_KEY]);
      if (rows.length) {
        let buf = rows[0].data as Buffer;
        if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
          buf = zlib.gunzipSync(buf);
        }
        for (const f of [DB_FILE, `${DB_FILE}-wal`, `${DB_FILE}-shm`]) {
          fs.rmSync(f, { force: true });
        }
        fs.writeFileSync(DB_FILE, buf);
        console.log(`[存檔] 已還原遊戲資料（存檔時間 ${new Date(rows[0].updated_at).toISOString()}）`);
      } else {
        console.log('[存檔] 第一次啟動，尚無雲端存檔，將建立新資料庫');
      }
      return;
    } catch (err) {
      if (attempt === maxAttempts) {
        throw err;
      }
      console.warn(`[存檔] 雲端資料庫喚醒中（第 ${attempt}/${maxAttempts} 次重試）：`, err instanceof Error ? err.message : err);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

async function main() {
  await restore();
  const { db } = await import('./db.ts');
  await import('./index.ts');

  if (!pool) return;
  const activePool = pool;

  let lastChanges = -1;
  let currentSave: Promise<void> | null = null;
  let shuttingDown = false;

  const save = async (force = false): Promise<void> => {
    if (currentSave) {
      if (!force) return;
      await currentSave.catch(() => {});
    }

    const row = db.prepare('SELECT total_changes() AS c').get() as { c: number };
    if (!force && row.c === lastChanges) return;

    const runSave = async () => {
      try {
        fs.rmSync(SNAP_FILE, { force: true });
        db.exec(`VACUUM INTO '${SNAP_FILE.replace(/'/g, "''")}'`);
        const raw = fs.readFileSync(SNAP_FILE);
        const compressed = zlib.gzipSync(raw);
        fs.rmSync(SNAP_FILE, { force: true });
        await activePool.query(
          `INSERT INTO game_snapshots (key, data, updated_at) VALUES ($1, $2, now())
           ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
          [SNAPSHOT_KEY, compressed]
        );
        lastChanges = row.c;
      } catch (err) {
        console.error('[存檔] 備份失敗，稍後重試：', err);
      } finally {
        currentSave = null;
      }
    };

    currentSave = runSave();
    await currentSave;
  };

  await save(true);
  console.log('[存檔] 雲端自動備份已啟動（每 5 秒檢查）');
  const timer = setInterval(() => {
    if (!shuttingDown) {
      void save(false);
    }
  }, 5_000);

  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(timer);
    console.log('[存檔] 關機前最後備份…');
    await Promise.race([save(true), new Promise((r) => setTimeout(r, 15_000))]);
    await activePool.end().catch(() => {});
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown());
  process.on('SIGINT', () => void shutdown());
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isEntrypoint) {
  main().catch((err) => {
    console.error('[開機失敗]', err);
    process.exit(1);
  });
}
