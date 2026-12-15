import React, { useEffect, useState } from 'react';
import {
  Bell,
  Box,
  CheckCircle2,
  Download,
  Flame,
  Gift,
  LogOut,
  Megaphone,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  ToggleLeft,
  ToggleRight,
  Users,
} from 'lucide-react';
import type { LuckyDrawDef, SupplyCrateDef } from '../types.ts';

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
  };
  drawsVault: LuckyDrawDef[];
  cratesStore: SupplyCrateDef[];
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
  grantableItems: { id: string; name: string; itemType: string; rarity: string; baseWeapon?: string }[];
  canExportSource?: boolean;
}

export default function AdminApp() {
  const [token, setToken] = useState<string>(() => localStorage.getItem('cc_admin_token') || '');
  const [adminName, setAdminName] = useState<string>(() => localStorage.getItem('cc_admin_name') || '管理員');
  const [loginUser, setLoginUser] = useState('admin');
  const [loginPass, setLoginPass] = useState('admin123');
  const [loginErr, setLoginErr] = useState('');

  const [state, setState] = useState<AdminState | null>(null);
  const [tab, setTab] = useState<'announce' | 'draws' | 'ltm' | 'mail'>('announce');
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

  // 轉盤篩選與價格編輯
  const [drawFilter, setDrawFilter] = useState<'all' | 'mythic' | 'dual_legendary' | 'archive' | 'legendary' | 'active_only'>('all');
  const [drawSearch, setDrawSearch] = useState('');
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [priceDraft, setPriceDraft] = useState<string>('');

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

  const toggleDraw = async (draw: LuckyDrawDef, nextActive: boolean) => {
    await fetch('/api/admin/draws/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ drawId: draw.id, active: nextActive }),
    });
    await fetchState();
    showToast(`${draw.title} 已即時${nextActive ? '【回歸上架】' : '【封存下架】'}！`);
  };

  const setFeaturedDraw = async (draw: LuckyDrawDef) => {
    await fetch('/api/admin/draws/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ drawId: draw.id, active: true, isLobbyFeatured: true }),
    });
    await fetchState();
    showToast(`大廳左上主打推薦已即時切換為：${draw.featuredWeapon}！`);
  };

  const saveDrawPrices = async (drawId: string, resetAllProgress: boolean) => {
    const parsed = priceDraft
      .split(/[,，\s]+/)
      .map((n) => Number(n.trim()))
      .filter((n) => !Number.isNaN(n) && n >= 0);
    if (parsed.length !== 10) {
      alert('請輸入剛好 10 個數字（代表第 1 抽到第 10 抽的星幣價格，用逗號分隔）');
      return;
    }
    await fetch('/api/admin/draws/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ drawId, prices: parsed, resetAllProgress }),
    });
    setEditingPriceId(null);
    await fetchState();
    showToast('10 抽星幣價格已即時更新同步至前台！');
  };

  const toggleCrate = async (crate: SupplyCrateDef) => {
    await fetch('/api/admin/crates/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ crateId: crate.id, active: !crate.active }),
    });
    await fetchState();
    showToast(`${crate.name} 已${!crate.active ? '上架' : '下架'}！`);
  };

  const toggleLimitedItem = async (kind: 'limitedModes' | 'limitedMaps', id: string) => {
    if (!state) return;
    const updatedList = state.gameConfig[kind].map((item) =>
      item.id === id ? { ...item, active: !item.active } : item
    );
    await fetch('/api/admin/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ pushPopup: false, config: { [kind]: updatedList } }),
    });
    await fetchState();
    showToast('限時活動開放清單已零秒同步至所有線上玩家！');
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

  const filteredDraws = (state?.drawsVault || []).filter((d) => {
    if (drawFilter === 'active_only' && !d.active) return false;
    if (drawFilter !== 'all' && drawFilter !== 'active_only' && d.drawType !== drawFilter) return false;
    if (drawSearch.trim() && !d.title.toLowerCase().includes(drawSearch.trim().toLowerCase())) return false;
    return true;
  });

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

      {/* 四大營運分頁切換 */}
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
          className={tab === 'announce' ? 'btn-tactical' : 'btn-ghost'}
          onClick={() => setTab('announce')}
        >
          <Megaphone size={17} /> 1. 版本公告 & 預告推播
        </button>
        <button
          className={tab === 'draws' ? 'btn-tactical' : 'btn-ghost'}
          onClick={() => setTab('draws')}
        >
          <Sparkles size={17} /> 2. 轉盤寶庫回歸 & 補給箱 ({state?.drawsVault.filter((d) => d.active).length}/{state?.drawsVault.length})
        </button>
        <button
          className={tab === 'ltm' ? 'btn-tactical' : 'btn-ghost'}
          onClick={() => setTab('ltm')}
        >
          <Flame size={17} /> 3. 限時特別模式 & 地圖開關
        </button>
        <button
          className={tab === 'mail' ? 'btn-tactical' : 'btn-ghost'}
          onClick={() => setTab('mail')}
        >
          <Gift size={17} /> 4. 信箱發獎勵 & 玩家名單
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

        {tab === 'draws' && (
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
                marginBottom: 16,
                padding: 16,
                background: 'var(--bg-panel-solid)',
                border: '1px solid var(--line-strong)',
              }}
            >
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {[
                  { k: 'all', label: `全部轉盤 (${state?.drawsVault.length || 0})` },
                  { k: 'active_only', label: `目前上架中 (${state?.drawsVault.filter((d) => d.active).length || 0})` },
                  { k: 'mythic', label: '神化武器 (16)' },
                  { k: 'dual_legendary', label: '雙傳奇回歸 (2)' },
                  { k: 'archive', label: '賽季典藏 (11)' },
                  { k: 'legendary', label: '傳奇武器 (60)' },
                ].map((f) => (
                  <button
                    key={f.k}
                    className={drawFilter === f.k ? 'btn-tactical' : 'btn-ghost'}
                    onClick={() => setDrawFilter(f.k as typeof drawFilter)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', padding: '6px 12px' }}>
                <Search size={16} color="var(--text-secondary)" />
                <input
                  placeholder="搜尋武器或造型名 (如 F2000、萬聖、超重低音)..."
                  value={drawSearch}
                  onChange={(e) => setDrawSearch(e.target.value)}
                  style={{ background: 'transparent', border: 'none', color: '#fff', outline: 'none', minWidth: 240 }}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: 14, marginBottom: 32 }}>
              {filteredDraws.map((draw) => (
                <div
                  key={draw.id}
                  style={{
                    padding: 16,
                    background: draw.active ? 'hsla(215, 24%, 15%, 0.96)' : 'hsla(215, 24%, 10%, 0.75)',
                    border: draw.isLobbyFeatured
                      ? '1px solid var(--gold-bright)'
                      : draw.active
                      ? '1px solid hsla(152, 68%, 45%, 0.5)'
                      : '1px solid var(--line-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
                    <div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 4, flexWrap: 'wrap' }}>
                        <span className={`rarity-badge ${draw.drawType === 'mythic' ? 'rarity-mythic' : 'rarity-legendary'}`}>
                          {draw.drawType === 'mythic'
                            ? '神化'
                            : draw.drawType === 'dual_legendary'
                            ? '雙傳奇'
                            : draw.drawType === 'archive'
                            ? `典藏 ${draw.seasonTag || ''}`
                            : '傳奇'}
                        </span>
                        {draw.collabTag && <span className="rarity-badge rarity-epic">{draw.collabTag}</span>}
                        {draw.isLobbyFeatured && (
                          <span className="rarity-badge" style={{ background: 'var(--gold-primary)', color: '#000' }}>
                            ★ 大廳左上主打中
                          </span>
                        )}
                      </div>
                      <h3 style={{ fontSize: '0.98rem', fontWeight: 800 }}>{draw.featuredWeapon}</h3>
                      {draw.secondaryFeatured && (
                        <div style={{ fontSize: '0.82rem', color: 'var(--gold-bright)' }}>＋ {draw.secondaryFeatured}</div>
                      )}
                    </div>

                    <button
                      className={draw.active ? 'btn-tactical' : 'btn-ghost'}
                      style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                      onClick={() => toggleDraw(draw, !draw.active)}
                    >
                      {draw.active ? (
                        <>
                          <ToggleRight size={16} /> 上架中 (點擊下架)
                        </>
                      ) : (
                        <>
                          <ToggleLeft size={16} /> 封存中 (一鍵回歸)
                        </>
                      )}
                    </button>
                  </div>

                  <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginBottom: 10 }}>
                    目前 10 抽星幣：{draw.prices.join(' → ')}
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {!draw.isLobbyFeatured && (
                      <button
                        className="btn-ghost"
                        style={{ fontSize: '0.78rem', padding: '5px 10px' }}
                        onClick={() => setFeaturedDraw(draw)}
                      >
                        <Star size={13} /> 設為大廳左上主打
                      </button>
                    )}
                    <button
                      className="btn-ghost"
                      style={{ fontSize: '0.78rem', padding: '5px 10px' }}
                      onClick={() => {
                        setEditingPriceId(editingPriceId === draw.id ? null : draw.id);
                        setPriceDraft(draw.prices.join(', '));
                      }}
                    >
                      <Settings size={13} /> 修改星幣價格
                    </button>
                  </div>

                  {editingPriceId === draw.id && (
                    <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--line-subtle)' }}>
                      <label style={{ fontSize: '0.76rem', color: 'var(--gold-bright)' }}>
                        輸入 10 抽星幣價格（以逗號分隔）：
                      </label>
                      <input
                        value={priceDraft}
                        onChange={(e) => setPriceDraft(e.target.value)}
                        style={{ width: '100%', padding: 7, margin: '6px 0 8px', background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff', fontSize: '0.82rem' }}
                      />
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button className="btn-tactical" style={{ fontSize: '0.78rem', padding: '5px 10px' }} onClick={() => saveDrawPrices(draw.id, false)}>
                          儲存價格 (保留抽獎進度)
                        </button>
                        <button className="btn-ghost" style={{ fontSize: '0.78rem', padding: '5px 10px' }} onClick={() => saveDrawPrices(draw.id, true)}>
                          儲存並重置全服本池進度
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <h2 style={{ fontSize: '1.1rem', fontWeight: 900, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Box size={19} color="var(--gold-primary)" /> 18 款綜合補給箱上架管理
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
              {state?.cratesStore.map((crate) => (
                <div
                  key={crate.id}
                  style={{
                    padding: 14,
                    background: crate.active ? 'var(--bg-panel-solid)' : 'hsla(215,24%,10%,0.65)',
                    border: crate.active ? '1px solid hsla(43, 93%, 52%, 0.45)' : '1px solid var(--line-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>{crate.name}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                      單抽 {crate.priceStarCoins} 星幣 / 十連 {crate.tenPullPrice}
                    </div>
                  </div>
                  <button
                    className={crate.active ? 'btn-tactical' : 'btn-ghost'}
                    style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                    onClick={() => toggleCrate(crate)}
                  >
                    {crate.active ? '上架中' : '一鍵上架'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'ltm' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 24 }}>
            <section style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20 }}>
              <h2 style={{ fontSize: '1.05rem', marginBottom: 6, color: 'var(--gold-bright)' }}>
                多人模式：20 種限時特別玩法開關
              </h2>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 14 }}>
                開啟後，玩家在「多人模式」選單中會立即看到該限時玩法。
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {state?.gameConfig.limitedModes.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => toggleLimitedItem('limitedModes', m.id)}
                    className={m.active ? 'btn-tactical' : 'btn-ghost'}
                    style={{ justifyContent: 'space-between' }}
                  >
                    <span>{m.name}</span>
                    <span style={{ fontSize: '0.75rem' }}>{m.active ? '開放中' : '關閉'}</span>
                  </button>
                ))}
              </div>
            </section>

            <section style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20 }}>
              <h2 style={{ fontSize: '1.05rem', marginBottom: 6, color: 'var(--ice-cyan)' }}>
                多人模式：11 張限時節慶特別地圖開關
              </h2>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 14 }}>
                開啟後，玩家在「多人模式」地圖庫中會立即看到該節慶特別地圖。
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 10 }}>
                {state?.gameConfig.limitedMaps.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => toggleLimitedItem('limitedMaps', m.id)}
                    className={m.active ? 'btn-tactical' : 'btn-ghost'}
                    style={{ justifyContent: 'space-between' }}
                  >
                    <span>{m.name}</span>
                    <span style={{ fontSize: '0.75rem' }}>{m.active ? '開放中' : '未開放'}</span>
                  </button>
                ))}
              </div>
            </section>
          </div>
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
      </main>
    </div>
  );
}
