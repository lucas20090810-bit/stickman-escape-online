// 雲端部署用：獨立營運後台網站（自己的網址）。
// 只負責顯示後台介面，並把 /api/admin/* 帶著秘密金鑰轉送到遊戲前台服務的隱藏通道。
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';

const PORT = Number(process.env.PORT || 3001);
const rawUpstream = (process.env.PLAYER_UPSTREAM || 'http://127.0.0.1:3000').trim().replace(/\/+$/, '');
const UPSTREAM = /^https?:\/\//i.test(rawUpstream) ? rawUpstream : `https://${rawUpstream}`;
const OPS_KEY = process.env.OPS_KEY || '';

if (!OPS_KEY) {
  console.error('缺少 OPS_KEY 環境變數，後台無法連到遊戲伺服器');
}

const app = express();
app.use(express.json({ limit: '25mb' }));

let lastPreWakeAt = 0;
function triggerPreWake() {
  const now = Date.now();
  if (now - lastPreWakeAt < 60_000) return;
  lastPreWakeAt = now;
  fetch(`${UPSTREAM}/healthz`, { signal: AbortSignal.timeout(10_000) }).catch(() => {});
}

async function forwardAdminRequest(req: express.Request): Promise<Response> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-ops-key': OPS_KEY,
  };
  if (req.headers.authorization) {
    headers.authorization = String(req.headers.authorization);
  }
  return fetch(`${UPSTREAM}/__ops${req.originalUrl}`, {
    method: req.method,
    headers,
    body: ['GET', 'HEAD'].includes(req.method) ? undefined : JSON.stringify(req.body ?? {}),
    signal: AbortSignal.timeout(65_000),
  });
}

app.all('/api/admin/{*rest}', async (req, res) => {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const upstream = await forwardAdminRequest(req);
      const contentType = upstream.headers.get('content-type') || '';
      const isColdStartHtml =
        [502, 503, 504].includes(upstream.status) && !contentType.toLowerCase().includes('application/json');

      if (isColdStartHtml) {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 4_000));
          continue;
        }
        res.status(503).json({ error: '遊戲前台伺服器正在喚醒中，請等 30 秒後再試一次！' });
        return;
      }

      const disp = upstream.headers.get('content-disposition');
      if (disp) res.setHeader('Content-Disposition', disp);
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.status(upstream.status).type(contentType || 'application/json').send(buf);
      return;
    } catch {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 4_000));
        continue;
      }
      res.status(503).json({ error: '遊戲前台伺服器正在喚醒中，請等 30 秒後再試一次！' });
      return;
    }
  }
});

async function proxyUpstreamAsset(req: express.Request, res: express.Response) {
  try {
    const upstream = await fetch(`${UPSTREAM}${req.originalUrl}`, {
      signal: AbortSignal.timeout(25_000),
    });
    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    const cc = upstream.headers.get('cache-control');
    if (cc) res.setHeader('Cache-Control', cc);
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.status(upstream.status).type(contentType).send(buf);
  } catch {
    res.status(502).send('Asset upstream unavailable');
  }
}

app.get('/api/media/{*rest}', proxyUpstreamAsset);
app.get('/event-bundles/{*rest}', proxyUpstreamAsset);
app.get('/event-bridge.js', proxyUpstreamAsset);

app.get('/healthz', (_req, res) => {
  res.json({ ok: true });
});

const distAdminDir = path.resolve(process.cwd(), 'dist-admin');
app.use('/assets', express.static(path.resolve(process.cwd(), 'public/assets')));
if (fs.existsSync(distAdminDir)) {
  app.use((req, _res, next) => {
    if (!req.path.startsWith('/api/') && req.path !== '/healthz' && !req.path.includes('.')) {
      triggerPreWake();
    }
    next();
  });
  app.use(express.static(distAdminDir));
  app.use((_req, res) => {
    triggerPreWake();
    res.sendFile(path.join(distAdminDir, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[獨立營運後台網站] http://localhost:${PORT} → 轉送至 ${UPSTREAM}`);
});
