import { spawn } from 'node:child_process';

const procs = [];

function startProc(label, cmd, args, extraEnv = {}) {
  const p = spawn(cmd, args, {
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });
  p.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[${label}] exited with code ${code}`);
    }
  });
  procs.push(p);
  return p;
}

// 1. 啟動即時通訊與資料庫後端 (內部 API 埠 3090 / 3091)
startProc('API-Server', 'npx', ['tsx', 'server/index.ts'], {
  PLAYER_PORT: '3090',
  ADMIN_PORT: '3091',
});

// 2. 啟動玩家遊戲前台 (獨立對外 Port 3000)
startProc('Player-Frontend', 'npx', ['vite', '--config', 'vite.config.ts']);

// 3. 啟動營運管理後台 (獨立對外 Port 3001)
startProc('Admin-Console', 'npx', ['vite', '--config', 'vite.admin.config.ts']);

function shutdown() {
  for (const p of procs) {
    p.kill('SIGTERM');
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
