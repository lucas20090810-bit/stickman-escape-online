import React, { useEffect, useState } from 'react';
import {
  Bell,
  Calendar,
  CheckCircle2,
  Crosshair,
  Download,
  Flame,
  Gift,
  LogOut,
  Megaphone,
  Music,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  CharacterDef,
  LuckyDrawDef,
  MediaAssetMeta,
  ModesCatalog,
  NewsPostDef,
  RedeemCodeDef,
  ReturnEventDef,
  SupplyCrateDef,
  WeaponDef,
} from '../types.ts';
import DrawsManager from './DrawsManager.tsx';
import ModesManager from './ModesManager.tsx';
import ArsenalFactory from './ArsenalFactory.tsx';
import EventZipManager from './EventZipManager.tsx';
import LiveOpsExtrasManager from './LiveOpsExtrasManager.tsx';

interface AdminState {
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
  };
  drawsVault: LuckyDrawDef[];
  cratesStore: SupplyCrateDef[];
  eventsCatalog: ReturnEventDef[];
  weaponsCatalog: WeaponDef[];
  charactersCatalog: CharacterDef[];
  modesCatalog: ModesCatalog;
  mediaAssets?: MediaAssetMeta[];
  redeemCodes?: RedeemCodeDef[];
  newsPosts?: NewsPostDef[];
  users: {
    id: number;
    username: string;
    nickname: string;
    role: string;
    level: number;
    gold: number;
    star_coins: number;
    rankName: string;
    bp_tier: number;
    online: boolean;
    activity: string;
  }[];
  onlineCount: number;
  grantableItems: { id: string; name: string; itemType: string; rarity: string; baseWeapon?: string; image?: string }[];
  canExportSource?: boolean;
}

export default function AdminApp() {
  const [token, setToken] = useState<string>(() => localStorage.getItem('cc_admin_token') || '');
  const [adminName, setAdminName] = useState<string>(() => localStorage.getItem('cc_admin_name') || '管理員');
  const [loginUser, setLoginUser] = useState('admin');
  const [loginPass, setLoginPass] = useState('admin123');
  const [loginErr, setLoginErr] = useState('');

  const [state, setState] = useState<AdminState | null>(null);
  const [tab, setTab] = useState<'announce' | 'draws' | 'modes' | 'arsenal' | 'events' | 'mail' | 'extras'>('announce');
  const [feedback, setFeedback] = useState('');
  const [downloadingZip, setDownloadingZip] = useState(false);

  // 公告編輯表單
  const [gameTitle, setGameTitle] = useState('');
  const [publisher, setPublisher] = useState('');
  const [version, setVersion] = useState('');
  const [updateDate, setUpdateDate] = useState('');
  const [updateTitle, setUpdateTitle] = useState('');
  const [bulletsText, setBulletsText] = useState('');
  const [newPreviewTitle, setNewPreviewTitle] = useState('');
  const [newPreviewContent, setNewPreviewContent] = useState('');
  const [marqueeInput, setMarqueeInput] = useState('');

  // 信箱發獎表單
  const [mailTarget, setMailTarget] = useState<string>('all');
  const [mailTitle, setMailTitle] = useState('官方戰備補給發放');
  const [mailContent, setMailContent] = useState('感謝支持《火柴人大逃亡》，請查收指揮部配發之專屬獎勵！');
  const [mailGold, setMailGold] = useState<number>(1000);
  const [mailStar, setMailStar] = useState<number>(5000);
  const [mailItemIdx, setMailItemIdx] = useState<string>('');

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 3600);
  };

  const fetchState = async (tk = token) => {
    if (!tk) return;
    try {
      const res = await fetch('/api/admin/state', {
        headers: { Authorization: `Bearer ${tk}` },
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      if (!res.ok) {
        let errMsg = '遊戲伺服器正在喚醒或連線異常，請稍候再試…';
        try {
          const errData = (await res.json()) as { error?: string };
          if (errData?.error) errMsg = errData.error;
        } catch {
          // ignore non-json error response
        }
        showToast(errMsg);
        return;
      }
      const data = (await res.json()) as AdminState;
      setState(data);
      setGameTitle(data.gameConfig.gameTitle);
      setPublisher(data.gameConfig.publisher);
      setVersion(data.gameConfig.version);
      setUpdateDate(data.gameConfig.updateDate);
      setUpdateTitle(data.gameConfig.updateTitle);
      setBulletsText(data.gameConfig.updateBullets.join('\n'));
      setNewPreviewTitle(data.gameConfig.newPreviewTitle);
      setNewPreviewContent(data.gameConfig.newPreviewContent);
    } catch {
      showToast('正在連線遊戲伺服器（可能正在喚醒，請稍候）…');
    }
  };

  useEffect(() => {
    if (token) {
      fetchState(token);
      const timer = setInterval(() => fetchState(token), 8000);
      return () => clearInterval(timer);
    }
  }, [token]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErr('');
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: loginUser, password: loginPass }),
      });
      let data: { error?: string; token?: string; adminName?: string } = {};
      try {
        data = (await res.json()) as { error?: string; token?: string; adminName?: string };
      } catch {
        setLoginErr('遊戲伺服器正在喚醒中，請等 30 秒後再點一次登入');
        return;
      }
      if (!res.ok || !data.token) {
        setLoginErr(data.error || '遊戲伺服器正在喚醒中，請等 30 秒後再點一次登入');
        return;
      }
      localStorage.setItem('cc_admin_token', data.token);
      localStorage.setItem('cc_admin_name', data.adminName || '管理員');
      setToken(data.token);
      setAdminName(data.adminName || '管理員');
    } catch {
      setLoginErr('遊戲伺服器正在喚醒中，請等 30 秒後再點一次登入');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('cc_admin_token');
    setToken('');
    setState(null);
  };

  const saveAnnouncement = async (pushPopup: boolean) => {
    const bullets = bulletsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch('/api/admin/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        pushPopup,
        config: {
          gameTitle,
          publisher,
          version,
          updateDate,
          updateTitle,
          updateBullets: bullets,
          newPreviewTitle,
          newPreviewContent,
        },
      }),
    });
    if (res.ok) {
      await fetchState();
      showToast(pushPopup ? '已儲存並即時向全服在線玩家彈出版本更新公告！' : '公告與預告內容已即時同步至前台！');
    }
  };

  const sendBroadcast = async () => {
    if (!marqueeInput.trim()) return;
    await fetch('/api/admin/broadcast', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ text: marqueeInput }),
    });
    setMarqueeInput('');
    showToast('全服跑馬燈已即時推播至所有線上玩家大廳！');
  };

  const handleSendMail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!state) return;
    const rewardItem = mailItemIdx !== '' ? state.grantableItems[Number(mailItemIdx)] : null;
    const res = await fetch('/api/admin/mail/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        targetUserId: mailTarget === 'all' ? 'all' : Number(mailTarget),
        title: mailTitle,
        content: mailContent,
        rewardGold: mailGold,
        rewardStar: mailStar,
        rewardItem,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      await fetchState();
      showToast(`已成功發送戰備信件給 ${data.sentCount} 位玩家！線上玩家信箱已立即亮起紅點！`);
    }
  };

  const handleDownloadSource = async () => {
    if (!token || downloadingZip) return;
    setDownloadingZip(true);
    try {
      const res = await fetch('/api/admin/export-source', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        showToast('下載失敗，請稍後再試');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'stickman-escape-online.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('已開始下載 stickman-escape-online.zip（解壓縮後即可拖進 GitHub 上傳）！');
    } catch {
      showToast('下載失敗，請稍後再試');
    } finally {
      setDownloadingZip(false);
    }
  };

  if (!token) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
          background: 'radial-gradient(circle at 50% 25%, hsl(215, 28%, 14%), hsl(215, 28%, 6%))',
        }}
      >
        <form onSubmit={handleLogin} className="modal-card" style={{ maxWidth: 430 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <ShieldCheck size={28} color="var(--gold-primary)" />
            <h1 style={{ fontSize: '1.35rem', fontWeight: 900 }}>丞丞GAME 獨立營運管理後台</h1>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: 20 }}>
            此後台與玩家前台完全隔離（前台無法進入此網址）。所有修改將即時推送至線上所有玩家畫面。
          </p>

          {loginErr && (
            <div style={{ padding: '9px 12px', background: 'var(--mythic-dim)', color: '#fca5a5', marginBottom: 14, fontSize: '0.86rem' }}>
              {loginErr}
            </div>
          )}

          <div style={{ marginBottom: 14 }}>
            <label style={{ display: 'block', fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 6 }}>
              管理員帳號（預設：admin 或 賴丞丞）
            </label>
            <input
              id="admin-username"
              value={loginUser}
              onChange={(e) => setLoginUser(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                background: 'var(--bg-obsidian)',
                border: '1px solid var(--line-strong)',
                color: '#fff',
              }}
            />
          </div>

          <div style={{ marginBottom: 20 }}>
            <label style={{ display: 'block', fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 6 }}>
              管理員密碼（預設：admin123）
            </label>
            <input
              id="admin-password"
              type="password"
              value={loginPass}
              onChange={(e) => setLoginPass(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                background: 'var(--bg-obsidian)',
                border: '1px solid var(--line-strong)',
                color: '#fff',
              }}
            />
          </div>

          <button id="admin-login-submit" type="submit" className="btn-tactical" style={{ width: '100%' }}>
            登入即時營運控制中心
          </button>
        </form>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg-obsidian)' }}>
      {/* 頂部導覽 */}
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          padding: '14px 26px',
          background: 'var(--bg-panel-solid)',
          borderBottom: '1px solid var(--line-strong)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <ShieldCheck size={26} color="var(--gold-primary)" />
          <div>
            <h1 style={{ fontSize: '1.15rem', fontWeight: 900 }}>
              《{state?.gameConfig.gameTitle || '火柴人大逃亡'}》即時營運後台
            </h1>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              獨立後台伺服器 ｜ 目前在線玩家：<strong style={{ color: 'var(--tactical-green)' }}>{state?.onlineCount ?? 0} 人</strong> ｜ 總註冊：{state?.users.length ?? 0} 人
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {state?.canExportSource && (
            <button
              className="btn-tactical"
              disabled={downloadingZip}
              onClick={handleDownloadSource}
              style={{
                background: 'linear-gradient(135deg, #10b981, #059669)',
                color: '#fff',
                borderColor: '#10b981',
                padding: '8px 14px',
                fontSize: '0.85rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Download size={15} /> {downloadingZip ? '打包下載中…' : '下載遊戲壓縮包 (.zip)'}
            </button>
          )}
          <button className="btn-ghost" onClick={() => fetchState()}>
            <RefreshCw size={15} /> 重新整理數據
          </button>
          <span style={{ fontSize: '0.86rem', color: 'var(--gold-bright)' }}>指揮官：{adminName}</span>
          <button className="btn-ghost" onClick={handleLogout}>
            <LogOut size={15} /> 登出
          </button>
        </div>
      </header>

      {/* 即時同步成功提示列 */}
      {feedback && (
        <div
          style={{
            padding: '10px 24px',
            background: 'hsla(152, 70%, 36%, 0.25)',
            borderBottom: '1px solid var(--tactical-green)',
            color: '#6ee7b7',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <CheckCircle2 size={18} /> {feedback}
        </div>
      )}

      {/* 六大營運分頁切換 */}
      <nav
        style={{
          display: 'flex',
          gap: 10,
          padding: '14px 26px',
          borderBottom: '1px solid var(--line-subtle)',
          flexWrap: 'wrap',
        }}
      >
        <button
          id="admin-tab-announce"
          className={tab === 'announce' ? 'btn-tactical' : 'btn-ghost'}
          onClick={() => setTab('announce')}
        >
          <Megaphone size={17} /> 1. 公告 & 預告推播
        </button>
        <button
          id="admin-tab-draws"
          className={tab === 'draws' ? 'btn-tactical' : 'btn-ghost'}
          onClick={() => setTab('draws')}
        >
          <Sparkles size={17} /> 2. 轉盤寶庫（新增 / 傳圖） ({state?.drawsVault.filter((d) => d.active).length ?? 0}/{state?.drawsVault.length ?? 0})
        </button>
        <button
          id="admin-tab-modes"
          className={tab === 'modes' ? 'btn-tactical' : 'btn-ghost'}
          onClick={() => setTab('modes')}
        >
          <Flame size={17} /> 3. 模式 & 地圖管理
        </button>
        <button
          id="admin-tab-arsenal"
          className={tab === 'arsenal' ? 'btn-tactical' : 'btn-ghost'}
          onClick={() => setTab('arsenal')}
        >
          <Crosshair size={17} /> 4. 武器 & 角色工廠 ({state?.weaponsCatalog?.length ?? 0})
        </button>
        <button
          id="admin-tab-events"
          className={tab === 'events' ? 'btn-tactical' : 'btn-ghost'}
          onClick={() => setTab('events')}
        >
          <Calendar size={17} /> 5. 活動頁面（範本 / .zip） ({state?.eventsCatalog?.filter((e) => e.active).length ?? 0}/{state?.eventsCatalog?.length ?? 0})
        </button>
        <button
          id="admin-tab-mail"
          className={tab === 'mail' ? 'btn-tactical' : 'btn-ghost'}
          onClick={() => setTab('mail')}
        >
          <Gift size={17} /> 6. 信箱發獎 & 玩家名單
        </button>
        <button
          id="admin-tab-extras"
          className={tab === 'extras' ? 'btn-tactical' : 'btn-ghost'}
          onClick={() => setTab('extras')}
        >
          <Music size={17} /> 7. 主題音樂 / 新聞 / 序號
        </button>
      </nav>

      {/* 主內容區 */}
      <main style={{ flex: 1, padding: '22px 26px', maxWidth: 1320, width: '100%', margin: '0 auto' }}>
        {tab === 'announce' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 22 }}>
            <section style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20 }}>
              <h2 style={{ fontSize: '1.05rem', marginBottom: 14, color: 'var(--gold-bright)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Bell size={18} /> 版本更新公告板（對應大廳中央更新公告）
              </h2>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>遊戲正式名稱</label>
                  <input
                    value={gameTitle}
                    onChange={(e) => setGameTitle(e.target.value)}
                    style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>發行商標示</label>
                  <input
                    value={publisher}
                    onChange={(e) => setPublisher(e.target.value)}
                    style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>版本號</label>
                  <input
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                    style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>更新日期</label>
                  <input
                    value={updateDate}
                    onChange={(e) => setUpdateDate(e.target.value)}
                    style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: 12 }}>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>公告大標題</label>
                <input
                  value={updateTitle}
                  onChange={(e) => setUpdateTitle(e.target.value)}
                  style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                />
              </div>

              <div style={{ marginBottom: 16 }}>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>更新內容清單（一行一項）</label>
                <textarea
                  rows={6}
                  value={bulletsText}
                  onChange={(e) => setBulletsText(e.target.value)}
                  style={{ width: '100%', padding: 10, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff', lineHeight: 1.5 }}
                />
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button className="btn-tactical" onClick={() => saveAnnouncement(true)}>
                  <Send size={16} /> 發布並讓全服玩家畫面立刻彈出公告
                </button>
                <button className="btn-ghost" onClick={() => saveAnnouncement(false)}>
                  僅靜默更新文字
                </button>
              </div>
            </section>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <section style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20 }}>
                <h2 style={{ fontSize: '1.05rem', marginBottom: 12, color: 'var(--ice-cyan)' }}>
                  右上角「NEW」新版本預告專區設定
                </h2>
                <div style={{ marginBottom: 10 }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>預告標題</label>
                  <input
                    value={newPreviewTitle}
                    onChange={(e) => setNewPreviewTitle(e.target.value)}
                    style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                </div>
                <div style={{ marginBottom: 14 }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>預告詳細說明</label>
                  <textarea
                    rows={4}
                    value={newPreviewContent}
                    onChange={(e) => setNewPreviewContent(e.target.value)}
                    style={{ width: '100%', padding: 10, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                </div>
                <button className="btn-ghost" onClick={() => saveAnnouncement(false)}>
                  同步更新 NEW 預告內容
                </button>
              </section>

              <section style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20 }}>
                <h2 style={{ fontSize: '1.05rem', marginBottom: 10, color: 'var(--gold-bright)' }}>
                  全服即時跑馬燈廣播
                </h2>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 12 }}>
                  輸入任何緊急通知，按發送後所有正在大廳的玩家上方會立刻滑出金色跑馬燈。
                </p>
                <div style={{ display: 'flex', gap: 10 }}>
                  <input
                    placeholder="例如：今晚 20:00 雙傳奇【萬聖雙星】限時回歸！"
                    value={marqueeInput}
                    onChange={(e) => setMarqueeInput(e.target.value)}
                    style={{ flex: 1, padding: 10, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                  <button className="btn-tactical" onClick={sendBroadcast}>
                    即時廣播
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}

        {state && tab === 'draws' && (
          <DrawsManager
            token={token}
            drawsVault={state.drawsVault || []}
            cratesStore={state.cratesStore || []}
            weaponsCatalog={state.weaponsCatalog || []}
            onRefresh={async () => {
              await fetchState();
            }}
            onToast={showToast}
          />
        )}

        {state && state.modesCatalog && tab === 'modes' && (
          <ModesManager
            token={token}
            modesCatalog={state.modesCatalog}
            limitedModes={state.gameConfig.limitedModes || []}
            limitedMaps={state.gameConfig.limitedMaps || []}
            onRefresh={async () => {
              await fetchState();
            }}
            onToast={showToast}
          />
        )}

        {state && tab === 'arsenal' && (
          <ArsenalFactory
            token={token}
            weaponsCatalog={state.weaponsCatalog || []}
            charactersCatalog={state.charactersCatalog || []}
            onRefresh={async () => {
              await fetchState();
            }}
            onToast={showToast}
          />
        )}

        {tab === 'mail' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 24 }}>
            <form onSubmit={handleSendMail} style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20 }}>
              <h2 style={{ fontSize: '1.05rem', marginBottom: 14, color: 'var(--gold-bright)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Gift size={18} /> 發送全服 / 指定玩家信箱獎勵（即時到帳）
              </h2>

              <div style={{ marginBottom: 12 }}>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>發送對象</label>
                <select
                  value={mailTarget}
                  onChange={(e) => setMailTarget(e.target.value)}
                  style={{ width: '100%', padding: 9, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                >
                  <option value="all">全服所有註冊玩家 ({state?.users.length || 0} 人)</option>
                  {state?.users.map((u) => (
                    <option key={u.id} value={String(u.id)}>
                      {u.nickname} (帳號: {u.username} ｜ {u.online ? '在線中' : '離線'})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ marginBottom: 12 }}>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>信件標題</label>
                <input
                  value={mailTitle}
                  onChange={(e) => setMailTitle(e.target.value)}
                  style={{ width: '100%', padding: 9, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                />
              </div>

              <div style={{ marginBottom: 12 }}>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>信件內文</label>
                <textarea
                  rows={3}
                  value={mailContent}
                  onChange={(e) => setMailContent(e.target.value)}
                  style={{ width: '100%', padding: 9, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>附贈金幣數量</label>
                  <input
                    type="number"
                    min={0}
                    value={mailGold}
                    onChange={(e) => setMailGold(Number(e.target.value))}
                    style={{ width: '100%', padding: 9, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--gold-bright)' }}>附贈星幣數量（課金幣）</label>
                  <input
                    type="number"
                    min={0}
                    value={mailStar}
                    onChange={(e) => setMailStar(Number(e.target.value))}
                    style={{ width: '100%', padding: 9, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: 18 }}>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>額外附贈指定神化 / 傳奇武器或角色（選填）</label>
                <select
                  value={mailItemIdx}
                  onChange={(e) => setMailItemIdx(e.target.value)}
                  style={{ width: '100%', padding: 9, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                >
                  <option value="">-- 不附贈裝備（僅發送貨幣/公告） --</option>
                  {state?.grantableItems.map((it, idx) => (
                    <option key={it.id} value={String(idx)}>
                      [{it.rarity.toUpperCase()}] {it.name}
                    </option>
                  ))}
                </select>
              </div>

              <button type="submit" className="btn-tactical" style={{ width: '100%' }}>
                <Send size={16} /> 立即寄出信箱獎勵
              </button>
            </form>

            <section style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20 }}>
              <h2 style={{ fontSize: '1.05rem', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Users size={18} color="var(--ice-cyan)" /> 全服玩家帳號與即時在線狀態
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 500, overflowY: 'auto' }}>
                {state?.users.map((u) => (
                  <div
                    key={u.id}
                    style={{
                      padding: 12,
                      background: 'var(--bg-obsidian)',
                      border: '1px solid var(--line-subtle)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 800 }}>
                        {u.nickname}{' '}
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>({u.username})</span>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                        Lv.{u.level} ｜ {u.rankName} ｜ BP {u.bp_tier}/50 ｜ 金幣 {u.gold.toLocaleString()} ｜ 星幣{' '}
                        <strong style={{ color: 'var(--gold-bright)' }}>{u.star_coins.toLocaleString()}</strong>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '3px 9px',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          background: u.online ? 'hsla(152, 70%, 40%, 0.22)' : 'hsla(215, 16%, 24%, 0.5)',
                          color: u.online ? '#6ee7b7' : 'var(--text-muted)',
                        }}
                      >
                        {u.online ? `● ${u.activity}` : '離線'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {state && tab === 'events' && (
          <EventZipManager
            token={token}
            eventsCatalog={state.eventsCatalog || []}
            drawsVault={state.drawsVault || []}
            grantableItems={state.grantableItems || []}
            onRefresh={async () => {
              await fetchState();
            }}
            onToast={showToast}
          />
        )}

        {state && tab === 'extras' && (
          <LiveOpsExtrasManager
            token={token}
            gameConfig={state.gameConfig}
            redeemCodes={state.redeemCodes || []}
            newsPosts={state.newsPosts || []}
            grantableItems={state.grantableItems || []}
            onRefresh={async () => {
              await fetchState();
            }}
            onToast={showToast}
          />
        )}
      </main>
    </div>
  );
}
