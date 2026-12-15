import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const DATA_DIR = path.join(ROOT_DIR, 'data');
const LIVE_URLS_PATH = path.join(DATA_DIR, 'live-urls.json');
const CLOUDFLARED_BIN = '/home/antigravity/.local/bin/cloudflared';

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

let shuttingDown = false;
let playerUrl = '';
let adminUrl = '';
const activeProcs = new Set();

function persistUrls() {
  const payload = {
    playerUrl: playerUrl || null,
    adminUrl: adminUrl || null,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(LIVE_URLS_PATH, JSON.stringify(payload, null, 2));
}

function spawnServer() {
  const proc = spawn('npx', ['tsx', 'server/index.ts'], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    env: {
      ...process.env,
      PLAYER_PORT: '3000',
      ADMIN_PORT: '3001',
    },
  });
  activeProcs.add(proc);
  proc.on('exit', (code) => {
    activeProcs.delete(proc);
    if (!shuttingDown) {
      console.error(`[Server] exited unexpectedly with code ${code}; restarting in 2s...`);
      setTimeout(spawnServer, 2000);
    }
  });
}

function spawnTunnel(kind, targetUrl) {
  const proc = spawn(
    CLOUDFLARED_BIN,
    ['tunnel', '--no-autoupdate', '--protocol', 'http2', '--url', targetUrl],
    {
      cwd: ROOT_DIR,
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
  activeProcs.add(proc);

  const handleChunk = (chunk) => {
    const text = chunk.toString('utf8');
    process.stdout.write(`[tunnel:${kind}] ${text}`);
    const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
    if (match) {
      const foundUrl = match[0];
      if (kind === 'player' && playerUrl !== foundUrl) {
        playerUrl = foundUrl;
        console.log(`[PUBLIC-PLAYER-URL] ${playerUrl}`);
        persistUrls();
      } else if (kind === 'admin' && adminUrl !== foundUrl) {
        adminUrl = foundUrl;
        console.log(`[PUBLIC-ADMIN-URL] ${adminUrl}`);
        persistUrls();
      }
    }
  };

  proc.stdout.on('data', handleChunk);
  proc.stderr.on('data', handleChunk);

  proc.on('exit', (code) => {
    activeProcs.delete(proc);
    if (!shuttingDown) {
      console.error(`[tunnel:${kind}] exited with code ${code}; restarting in 2s...`);
      setTimeout(() => spawnTunnel(kind, targetUrl), 2000);
    }
  });
}

spawnServer();
setTimeout(() => {
  spawnTunnel('player', 'http://127.0.0.1:3000');
  spawnTunnel('admin', 'http://127.0.0.1:3001');
}, 1500);

function shutdown() {
  shuttingDown = true;
  for (const p of activeProcs) {
    p.kill('SIGTERM');
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
