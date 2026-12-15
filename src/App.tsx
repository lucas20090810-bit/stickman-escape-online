import React, { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  Award,
  Bell,
  ChevronRight,
  Compass,
  Flame,
  Gift,
  LogOut,
  Mail,
  MessageSquare,
  Send,
  Settings,
  Shield,
  ShoppingBag,
  Tv,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import AuthScreen from './components/AuthScreen.tsx';
import Lobby3DScene, { type CameraPreset } from './components/Lobby3DScene.tsx';
import ModeAndMatchScreen from './components/ModeAndMatchScreen.tsx';
import ArsenalAndCharacterScreen from './components/ArsenalAndCharacterScreen.tsx';
import DrawsStoreBpScreen from './components/DrawsStoreBpScreen.tsx';
import { sfx } from './utils/sound.ts';
import type { BootstrapData, UserProfile } from './types.ts';

interface ChatMsg {
  id: string;
  channel: string;
  sender: string;
  rank: string;
  text: string;
  time: string;
}

export default function App() {
  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(null);
  const [token, setToken] = useState<string>(() => localStorage.getItem('cc_player_token') || '');
  const [profile, setProfile] = useState<UserProfile | null>(null);

  // 子畫面狀態
  const [activeModeScreen, setActiveModeScreen] = useState<'mp' | 'br' | 'pve' | 'story' | null>(null);
  const [arsenalScreen, setArsenalScreen] = useState<'arsenal' | 'character' | null>(null);
  const [hubScreen, setHubScreen] = useState<{
    section: 'draws' | 'store' | 'bp' | 'clan' | 'events';
    drawId?: string;
  } | null>(null);

  // 大廳彈窗狀態
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [showNewPreviewModal, setShowNewPreviewModal] = useState(false);
  const [showMailModal, setShowMailModal] = useState(false);
  const [showFriendsDrawer, setShowFriendsDrawer] = useState(false);
  const [showRankLadderModal, setShowRankLadderModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('hangar');
  const [autoOrbit, setAutoOrbit] = useState(true);

  // 即時跑馬燈、Toast、好友與聊天室
  const [marquee, setMarquee] = useState<string>('');
  const [toast, setToast] = useState<string>('');
  const [chats, setChats] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [friends, setFriends] = useState<
    { id: number; nickname: string; level: number; rank: string; online: boolean; activity: string }[]
  >([]);
  const [onlinePlayers, setOnlinePlayers] = useState<{ userId: number; nickname: string; activity: string }[]>([]);
  const [friendSearch, setFriendSearch] = useState('');

  const socketRef = useRef<Socket | null>(null);

  const triggerToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3400);
  };

  // 初次載入遊戲公開設定
  useEffect(() => {
    fetch('/api/bootstrap')
      .then((r) => r.json())
      .then((data: BootstrapData) => {
        setBootstrap(data);
        document.title = `${data.gameConfig.gameTitle} — ${data.gameConfig.publisher}`;
      });
  }, []);

  // 驗證已儲存的玩家 Token
  useEffect(() => {
    if (!token) return;
    fetch('/api/me', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => {
        if (!r.ok) throw new Error('unauthorized');
        return r.json();
      })
      .then((d) => {
        setProfile(d.profile);
      })
      .catch(() => {
        localStorage.removeItem('cc_player_token');
        setToken('');
        setProfile(null);
      });
  }, [token]);

  // 建立 WebSocket 線上即時更新通道
  useEffect(() => {
    const socket = io('/', { transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      if (token) socket.emit('auth:bind', token);
    });

    // 後台零秒熱更新：公告、轉盤回歸、補給箱、限時模式與地圖！
    socket.on(
      'live:bootstrap_sync',
      (payload: { bootstrap: BootstrapData; showAnnouncementModal?: boolean; toast?: string }) => {
        sfx.playAlert();
        setBootstrap(payload.bootstrap);
        document.title = `${payload.bootstrap.gameConfig.gameTitle} — ${payload.bootstrap.gameConfig.publisher}`;
        if (payload.showAnnouncementModal) {
          setShowUpdateModal(true);
        }
        if (payload.toast) {
          triggerToast(payload.toast);
        }
      }
    );

    // 後台即時發放信箱獎勵！
    socket.on('live:mail_received', (payload: { title: string; profile: UserProfile }) => {
      sfx.playRewardFanfare(true);
      setProfile(payload.profile);
      triggerToast(`【新信件送達】${payload.title}（請點擊右上信箱領取）`);
    });

    // 全服抽中大獎或官方緊急跑馬燈
    socket.on('live:marquee', (payload: { text: string }) => {
      sfx.playAlert();
      setMarquee(payload.text);
      setTimeout(() => setMarquee(''), 6500);
    });

    socket.on('chat:history', (history: ChatMsg[]) => setChats(history));
    socket.on('chat:message', (msg: ChatMsg) => setChats((prev) => [...prev.slice(-60), msg]));
    socket.on('presence:update', (list: { userId: number; nickname: string; activity: string }[]) => {
      setOnlinePlayers(list);
    });

    return () => {
      socket.disconnect();
    };
  }, [token]);

  const loadFriends = async () => {
    if (!token) return;
    const res = await fetch('/api/friends', { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      const data = await res.json();
      setFriends(data.friends || []);
    }
  };

  useEffect(() => {
    if (showFriendsDrawer && token) {
      loadFriends();
    }
  }, [showFriendsDrawer, onlinePlayers]);

  if (!bootstrap) {
    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-tactical)' }}>
        正在連線至《火柴人大逃亡》戰術伺服器...
      </div>
    );
  }

  if (!token || !profile) {
    return (
      <AuthScreen
        gameTitle={bootstrap.gameConfig.gameTitle}
        publisher={bootstrap.gameConfig.publisher}
        version={bootstrap.gameConfig.version}
        onAuthSuccess={(tk, pf) => {
          localStorage.setItem('cc_player_token', tk);
          setToken(tk);
          setProfile(pf);
          setShowUpdateModal(true); // 登入進大廳首次自動展示版本更新內容（如手繪稿中央便利貼）
        }}
      />
    );
  }

  const equippedChar =
    bootstrap.characters.find((c) => c.id === profile.equippedCharacter) || bootstrap.characters[0];
  const activeLoadout = profile.loadouts[profile.activeLoadoutIdx] || profile.loadouts[0];
  const lobbyFeaturedDraw =
    bootstrap.activeDraws.find((d) => d.isLobbyFeatured) || bootstrap.activeDraws[0];
  const unclaimedMailCount = profile.mails.filter((m) => m.is_claimed === 0).length;

  const handleClaimAllMail = async () => {
    sfx.playClick();
    const res = await fetch('/api/mail/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({}),
    });
    const data = await res.json();
    if (res.ok) {
      sfx.playRewardFanfare(true);
      setProfile(data.profile);
      const parts = [];
      if (data.totalGold > 0) parts.push(`+${data.totalGold} 金幣`);
      if (data.totalStar > 0) parts.push(`+${data.totalStar} 星幣`);
      if (data.itemsClaimed?.length) parts.push(`裝備：${data.itemsClaimed.join('、')}`);
      triggerToast(parts.length ? `已領取全部信件獎勵：${parts.join(' / ')}` : '全部信件已標記為已讀');
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !socketRef.current) return;
    sfx.playClick();
    socketRef.current.emit('chat:send', { channel: 'global', text: chatInput });
    setChatInput('');
  };

  return (
    <div className="lobby-viewport">
      {/* 即時 3D 聖誕戰術機庫＋立體特戰兵＋立體槍枝 */}
      <Lobby3DScene
        mode="lobby"
        characterId={equippedChar.id}
        characterRarity={equippedChar.rarity}
        weaponName={activeLoadout.primaryWeapon}
        weaponSkin={activeLoadout.primarySkin}
        cameraPreset={cameraPreset}
        autoOrbit={autoOrbit}
      />

      {/* 全服跑馬燈 */}
      {marquee && <div className="marquee-bar">{marquee}</div>}

      {/* 即時同步浮動通知 */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: 84,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 95,
            padding: '10px 22px',
            background: 'hsla(215, 28%, 10%, 0.96)',
            border: '1px solid var(--gold-bright)',
            color: 'var(--gold-bright)',
            fontWeight: 800,
            fontSize: '0.9rem',
          }}
        >
          {toast}
        </div>
      )}

      {/* ================= 頂部狀態與貨幣列 ================= */}
      <header className="lobby-topbar">
        <div className="topbar-left">
          {/* 左上：玩家名片 (頭像 + 暱稱 + 等級) */}
          <div
            id="player-profile-card"
            className="player-id-card"
            onClick={() => {
              sfx.playClick();
              setShowRankLadderModal(true);
            }}
          >
            <div className="player-avatar-box">
              <img src={equippedChar.image} alt={equippedChar.name} />
            </div>
            <div>
              <div style={{ fontWeight: 900, fontSize: '0.96rem', lineHeight: 1.15 }}>{profile.nickname}</div>
              <div style={{ fontSize: '0.76rem', color: 'var(--gold-bright)', fontFamily: 'var(--font-tactical)' }}>
                LV.{profile.level} ｜ {profile.rankTier.name}
              </div>
            </div>
          </div>

          {/* 朋友按鈕 */}
          <button
            id="friends-btn"
            className="btn-ghost"
            onClick={() => {
              sfx.playClick();
              setShowFriendsDrawer(true);
            }}
          >
            <Users size={16} color="var(--gold-primary)" /> 朋友
            <span style={{ fontSize: '0.75rem', color: '#6ee7b7' }}>({onlinePlayers.length} 在線)</span>
          </button>

          {/* 中間：版本更新內容按鈕 (對應手繪稿螢光綠按鈕) */}
          <button
            id="version-update-btn"
            className="update-pill-btn"
            onClick={() => {
              sfx.playClick();
              setShowUpdateModal(true);
            }}
          >
            版本更新內容 <ChevronRight size={15} />
          </button>
        </div>

        <div className="topbar-right">
          {/* 兩種貨幣：金幣 (免費) & 星幣 (課金幣) */}
          <div className="currency-chip" title="金幣（對戰、活動、通行證免費獲得）">
            <span style={{ color: 'var(--gold-primary)', fontSize: '0.82rem' }}>金幣</span>
            <span>{profile.gold.toLocaleString()}</span>
          </div>

          <div className="currency-chip" title="星幣（高級點數，用於轉盤與補給箱）">
            <span style={{ color: 'var(--ice-cyan)', fontSize: '0.82rem' }}>星幣</span>
            <span>{profile.starCoins.toLocaleString()}</span>
          </div>

          {/* 設定左邊三個小方格：1. 信箱  2. NEW 預告  3. 影片/電視(設為不可點擊) */}
          <button
            id="mailbox-btn"
            className="icon-sq-btn"
            title="信箱（官方公告與獎勵領取）"
            onClick={() => {
              sfx.playClick();
              setShowMailModal(true);
            }}
          >
            <Mail size={17} />
            {unclaimedMailCount > 0 && <span className="red-dot" />}
          </button>

          <button
            id="new-preview-btn"
            className="icon-sq-btn"
            title="NEW 新消息與改版預告"
            style={{ fontWeight: 900, fontSize: '0.7rem', fontFamily: 'var(--font-tactical)', color: 'var(--gold-bright)' }}
            onClick={() => {
              sfx.playClick();
              setShowNewPreviewModal(true);
            }}
          >
            NEW
          </button>

          <button
            id="video-disabled-btn"
            className="icon-sq-btn disabled"
            disabled
            title="觀戰與影音中心（功能尚未開放）"
          >
            <Tv size={17} />
          </button>

          {/* 設定 */}
          <button
            id="settings-btn"
            className="btn-ghost"
            onClick={() => {
              sfx.playClick();
              setShowSettingsModal(true);
            }}
          >
            <Settings size={16} /> 設定
          </button>
        </div>
      </header>

      {/* ================= 大廳中段三欄戰術舞台 ================= */}
      <main className="lobby-stage">
        {/* 左側列：主打神化推薦 + BP 通行證 (12/50) + 轉盤 + 排位徽章 (已去除重複的商店/活動按鈕) */}
        <aside className="lobby-left-rail">
          {lobbyFeaturedDraw && (
            <div
              id="lobby-featured-mythic-card"
              className="featured-mythic-card"
              onClick={() => {
                sfx.playClick();
                setHubScreen({ section: 'draws', drawId: lobbyFeaturedDraw.id });
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className={`rarity-badge ${lobbyFeaturedDraw.drawType === 'mythic' ? 'rarity-mythic' : 'rarity-legendary'}`}>
                  {lobbyFeaturedDraw.drawType === 'mythic' ? '神化主打' : '精選轉盤'}
                </span>
                <span style={{ fontSize: '0.72rem', color: 'var(--ice-cyan)' }}>立即前往 ▸</span>
              </div>
              <div style={{ fontWeight: 900, fontSize: '1.02rem', marginTop: 6 }}>{lobbyFeaturedDraw.featuredWeapon}</div>
              <img src={lobbyFeaturedDraw.bannerImage} alt={lobbyFeaturedDraw.featuredWeapon} className="card-thumb" />
            </div>
          )}

          {/* BP 通行證卡片 + 12/50 等級進度 */}
          <div
            id="lobby-bp-card"
            className="bp-lobby-card"
            onClick={() => {
              sfx.playClick();
              setHubScreen({ section: 'bp' });
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="rarity-badge rarity-legendary">BP {bootstrap.battlePass.seasonId}</span>
              <span style={{ fontFamily: 'var(--font-tactical)', fontWeight: 800, color: 'var(--gold-bright)' }}>
                階級 {profile.bpTier} / {bootstrap.battlePass.maxTier}
              </span>
            </div>
            <div style={{ fontSize: '1.22rem', fontWeight: 900, marginTop: 5, letterSpacing: '0.06em' }}>
              {bootstrap.battlePass.title}
            </div>
            <div className="bp-progress-track">
              <div
                className="bp-progress-fill"
                style={{ width: `${Math.min(100, (profile.bpTier / bootstrap.battlePass.maxTier) * 100)}%` }}
              />
            </div>
          </div>

          {/* 轉盤中心入口 */}
          <button
            id="lobby-draws-btn"
            className="left-quick-btn"
            onClick={() => {
              sfx.playClick();
              setHubScreen({ section: 'draws' });
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 9, fontWeight: 800 }}>
              <Compass size={19} color="#4ade80" /> 轉盤中心
            </span>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
              {bootstrap.activeDraws.length} 池開放中
            </span>
          </button>

          {/* 排位階級總覽按鈕 */}
          <button
            id="lobby-rank-btn"
            className="left-quick-btn"
            onClick={() => {
              sfx.playClick();
              setShowRankLadderModal(true);
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 9, fontWeight: 800 }}>
              <Award size={19} color={profile.rankTier.color} /> 排位階級：{profile.rankTier.name}
            </span>
            <span style={{ fontSize: '0.76rem', color: 'var(--gold-bright)', fontFamily: 'var(--font-tactical)' }}>
              {profile.rankPoints} PT
            </span>
          </button>
        </aside>

        {/* 正中央：即時 WebGL 3D 立體特戰兵與武器舞台 (可拖曳旋轉 360°) */}
        <section className="operator-showcase">
          <div className="scene-camera-bar">
            <button
              id="cam-preset-hangar"
              type="button"
              className={`camera-pill-btn ${cameraPreset === 'hangar' ? 'active' : ''}`}
              onClick={() => {
                sfx.playClick();
                setCameraPreset('hangar');
              }}
            >
              全景機庫
            </button>
            <button
              id="cam-preset-weapon"
              type="button"
              className={`camera-pill-btn ${cameraPreset === 'weapon' ? 'active' : ''}`}
              onClick={() => {
                sfx.playClick();
                setCameraPreset('weapon');
              }}
            >
              武器特寫
            </button>
            <button
              id="cam-preset-portrait"
              type="button"
              className={`camera-pill-btn ${cameraPreset === 'portrait' ? 'active' : ''}`}
              onClick={() => {
                sfx.playClick();
                setCameraPreset('portrait');
              }}
            >
              角色近景
            </button>
            <button
              id="cam-auto-orbit"
              type="button"
              className={`camera-pill-btn ${autoOrbit ? 'active' : ''}`}
              onClick={() => {
                sfx.playClick();
                setAutoOrbit((v) => !v);
              }}
            >
              {autoOrbit ? '自動運鏡：開' : '自動運鏡：關'}
            </button>
            <span className="drag-hint-badge">拖曳旋轉 360°</span>
          </div>

          <div
            className="equipped-hud-tag"
            onClick={() => {
              sfx.playClick();
              setArsenalScreen('arsenal');
            }}
          >
            <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', letterSpacing: '0.08em' }}>
              出戰特戰員：<strong style={{ color: '#fff' }}>{equippedChar.name}</strong>
            </div>
            <div style={{ fontSize: '1.02rem', fontWeight: 900, color: 'var(--gold-bright)', marginTop: 2 }}>
              手持主武器：{activeLoadout.primarySkin || activeLoadout.primaryWeapon}
            </div>
          </div>
        </section>

        {/* 右側列：四大遊戲模式入口 (皆先進入專屬模式準備/章節介面) */}
        <aside className="lobby-right-modes">
          <div
            id="mode-btn-mp"
            className="mode-entry-plate"
            onClick={() => {
              sfx.playClick();
              setActiveModeScreen('mp');
            }}
          >
            <div className="mode-plate-tag tag-mp">多人</div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '1.16rem', fontWeight: 900, letterSpacing: '0.06em' }}>多人模式</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>經典爆破・據點・限時玩法</div>
            </div>
          </div>

          <div
            id="mode-btn-br"
            className="mode-entry-plate"
            onClick={() => {
              sfx.playClick();
              setActiveModeScreen('br');
            }}
          >
            <div className="mode-plate-tag tag-br">戰場</div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '1.16rem', fontWeight: 900, letterSpacing: '0.06em' }}>戰場模式</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>生存大逃殺・地面行動</div>
            </div>
          </div>

          <div
            id="mode-btn-pve"
            className="mode-entry-plate"
            onClick={() => {
              sfx.playClick();
              setActiveModeScreen('pve');
            }}
          >
            <div className="mode-plate-tag tag-pve">打怪</div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '1.16rem', fontWeight: 900, letterSpacing: '0.06em' }}>打怪模式</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>1~6人小隊・9大異變層域</div>
            </div>
          </div>

          <div
            id="mode-btn-story"
            className="mode-entry-plate"
            onClick={() => {
              sfx.playClick();
              setActiveModeScreen('story');
            }}
          >
            <div className="mode-plate-tag tag-story">劇情</div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '1.16rem', fontWeight: 900, letterSpacing: '0.06em' }}>劇情模式</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>三大獨立戰役・22道章節</div>
            </div>
          </div>
        </aside>
      </main>

      {/* ================= 底部主功能列 (已去重：同名稱按鈕全畫面唯一！) ================= */}
      <footer className="lobby-bottombar">
        <div className="publisher-mark">
          <strong>{bootstrap.gameConfig.gameTitle}</strong>
          <span>{bootstrap.gameConfig.publisher} ® ｜ VER {bootstrap.gameConfig.version}</span>
        </div>

        <nav className="bottom-nav-dock">
          <button
            id="dock-store-btn"
            className="dock-tab-btn"
            onClick={() => {
              sfx.playClick();
              setHubScreen({ section: 'store' });
            }}
          >
            <ShoppingBag size={17} /> 商店
          </button>
          <button
            id="dock-clan-btn"
            className="dock-tab-btn"
            onClick={() => {
              sfx.playClick();
              setHubScreen({ section: 'clan' });
            }}
          >
            <Users size={17} /> 戰隊
          </button>
          <button
            id="dock-events-btn"
            className="dock-tab-btn"
            onClick={() => {
              sfx.playClick();
              setHubScreen({ section: 'events' });
            }}
          >
            <Flame size={17} /> 活動
          </button>
          <button
            id="dock-character-btn"
            className="dock-tab-btn"
            onClick={() => {
              sfx.playClick();
              setArsenalScreen('character');
            }}
          >
            <Shield size={17} /> 角色
          </button>
          <button
            id="dock-arsenal-btn"
            className="dock-tab-btn"
            onClick={() => {
              sfx.playClick();
              setArsenalScreen('arsenal');
            }}
          >
            <Wrench size={17} /> 武器庫
          </button>
        </nav>

        {/* 右下即時世界頻道預覽 */}
        <button
          id="live-chat-btn"
          className="btn-ghost"
          style={{ maxWidth: 250, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}
          onClick={() => {
            sfx.playClick();
            setShowFriendsDrawer(true);
          }}
        >
          <MessageSquare size={15} color="var(--gold-primary)" />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '0.8rem' }}>
            {chats[chats.length - 1] ? `${chats[chats.length - 1].sender}: ${chats[chats.length - 1].text}` : '即時戰術聊天室'}
          </span>
        </button>
      </footer>

      {/* ================= 子畫面渲染 ================= */}
      {activeModeScreen && (
        <ModeAndMatchScreen
          modeType={activeModeScreen}
          bootstrap={bootstrap}
          profile={profile}
          token={token}
          onClose={() => setActiveModeScreen(null)}
          onProfileUpdate={setProfile}
          onActivityChange={(act) => socketRef.current?.emit('presence:activity', act)}
        />
      )}

      {arsenalScreen && (
        <ArsenalAndCharacterScreen
          initialTab={arsenalScreen}
          bootstrap={bootstrap}
          profile={profile}
          token={token}
          onClose={() => setArsenalScreen(null)}
          onProfileUpdate={setProfile}
          onToast={triggerToast}
        />
      )}

      {hubScreen && (
        <DrawsStoreBpScreen
          initialSection={hubScreen.section}
          initialDrawId={hubScreen.drawId}
          bootstrap={bootstrap}
          profile={profile}
          token={token}
          onClose={() => setHubScreen(null)}
          onProfileUpdate={setProfile}
          onToast={triggerToast}
        />
      )}

      {/* ================= 彈窗 1：版本更新公告板 (對應手繪稿中央更新公告，支援後台即時推送彈出) ================= */}
      {showUpdateModal && (
        <div className="modal-backdrop" onClick={() => setShowUpdateModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <Bell size={20} color="var(--gold-primary)" />
                <h2 style={{ fontSize: '1.35rem', fontWeight: 900, color: 'var(--gold-bright)' }}>
                  {bootstrap.gameConfig.updateTitle}
                </h2>
              </div>
              <button className="icon-sq-btn" onClick={() => setShowUpdateModal(false)}>
                <X size={17} />
              </button>
            </div>

            <div style={{ padding: '16px 18px', background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)', marginBottom: 16 }}>
              <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
                {bootstrap.gameConfig.updateBullets.map((item, idx) => (
                  <li key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 9, fontSize: '0.95rem', lineHeight: 1.5 }}>
                    <span style={{ color: 'var(--gold-primary)', fontWeight: 900 }}>◆</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <div
                style={{
                  marginTop: 16,
                  textAlign: 'right',
                  fontSize: '0.8rem',
                  color: 'var(--text-muted)',
                  fontFamily: 'var(--font-tactical)',
                }}
              >
                {bootstrap.gameConfig.updateDate} ｜ VER {bootstrap.gameConfig.version}
              </div>
            </div>

            <button className="btn-tactical" style={{ width: '100%' }} onClick={() => setShowUpdateModal(false)}>
              收到，進入戰備大廳
            </button>
          </div>
        </div>
      )}

      {/* ================= 彈窗 2：右上角 NEW 新消息與新版本預告 ================= */}
      {showNewPreviewModal && (
        <div className="modal-backdrop" onClick={() => setShowNewPreviewModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span className="rarity-badge rarity-epic">NEW // 最新情報預告</span>
              <button className="icon-sq-btn" onClick={() => setShowNewPreviewModal(false)}>
                <X size={17} />
              </button>
            </div>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 900, marginBottom: 10 }}>{bootstrap.gameConfig.newPreviewTitle}</h2>
            <p style={{ fontSize: '0.94rem', color: 'var(--text-secondary)', lineHeight: 1.7, marginBottom: 20 }}>
              {bootstrap.gameConfig.newPreviewContent}
            </p>
            <button className="btn-tactical" style={{ width: '100%' }} onClick={() => setShowNewPreviewModal(false)}>
              關閉預告
            </button>
          </div>
        </div>
      )}

      {/* ================= 彈窗 3：信箱系統 (公告與後台獎勵即時領取) ================= */}
      {showMailModal && (
        <div className="modal-backdrop" onClick={() => setShowMailModal(false)}>
          <div className="modal-card" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ fontSize: '1.28rem', fontWeight: 900, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Mail size={20} color="var(--gold-primary)" /> 戰術通訊信箱 ({profile.mails.length})
              </h2>
              <div style={{ display: 'flex', gap: 8 }}>
                {unclaimedMailCount > 0 && (
                  <button className="btn-tactical" onClick={handleClaimAllMail}>
                    <Gift size={16} /> 一鍵領取全部獎勵 ({unclaimedMailCount})
                  </button>
                )}
                <button className="icon-sq-btn" onClick={() => setShowMailModal(false)}>
                  <X size={17} />
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 420, overflowY: 'auto' }}>
              {profile.mails.length === 0 ? (
                <div style={{ padding: 30, textAlign: 'center', color: 'var(--text-muted)' }}>目前沒有任何信件</div>
              ) : (
                profile.mails.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      padding: 14,
                      background: 'var(--bg-obsidian)',
                      border: m.is_claimed ? '1px solid var(--line-subtle)' : '1px solid var(--gold-primary)',
                      opacity: m.is_claimed ? 0.65 : 1,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <strong style={{ color: m.is_claimed ? 'var(--text-primary)' : 'var(--gold-bright)' }}>{m.title}</strong>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {m.is_claimed ? '已領取' : '★ 待領取'}
                      </span>
                    </div>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: 10 }}>{m.content}</p>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: '0.82rem' }}>
                      {m.reward_gold > 0 && <span style={{ color: 'var(--gold-bright)' }}>金幣 +{m.reward_gold.toLocaleString()}</span>}
                      {m.reward_star > 0 && <span style={{ color: 'var(--ice-cyan)' }}>星幣 +{m.reward_star.toLocaleString()}</span>}
                      {m.rewardItem && <span className="rarity-badge rarity-mythic">附贈裝備：{m.rewardItem.name}</span>}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= 彈窗 4：排位階級天梯與個人戰績 (青銅 -> 白銀 -> 史詩 -> 傳說 -> 神化1 -> 神化MAX) ================= */}
      {showRankLadderModal && (
        <div className="modal-backdrop" onClick={() => setShowRankLadderModal(false)}>
          <div className="modal-card" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 900 }}>
                特戰員檔案：{profile.nickname}（Lv.{profile.level}）
              </h2>
              <button className="icon-sq-btn" onClick={() => setShowRankLadderModal(false)}>
                <X size={17} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 18 }}>
              <div style={{ padding: 12, background: 'var(--bg-obsidian)', textAlign: 'center' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>目前階級</div>
                <div style={{ fontWeight: 900, color: profile.rankTier.color, marginTop: 4 }}>{profile.rankTier.name}</div>
              </div>
              <div style={{ padding: 12, background: 'var(--bg-obsidian)', textAlign: 'center' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>排位積分</div>
                <div style={{ fontWeight: 900, marginTop: 4 }}>{profile.rankPoints}</div>
              </div>
              <div style={{ padding: 12, background: 'var(--bg-obsidian)', textAlign: 'center' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>勝場 / 總場數</div>
                <div style={{ fontWeight: 900, marginTop: 4 }}>
                  {profile.wins} / {profile.matches}
                </div>
              </div>
              <div style={{ padding: 12, background: 'var(--bg-obsidian)', textAlign: 'center' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>總擊殺</div>
                <div style={{ fontWeight: 900, marginTop: 4 }}>{profile.kills}</div>
              </div>
            </div>

            <h3 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: 10, color: 'var(--gold-bright)' }}>
              排位晉升階級表（青銅 1~4 → 白銀 1~4 → 史詩 1~4 → 傳說 1~4 → 神化 1 → 神化 MAX）
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(125px, 1fr))', gap: 8 }}>
              {bootstrap.rankTiers.map((rt) => {
                const isCurrent = rt.id === profile.rankTier.id;
                const passed = profile.rankPoints >= rt.minPoints;
                return (
                  <div
                    key={rt.id}
                    style={{
                      padding: '8px 10px',
                      background: isCurrent ? 'hsla(43, 93%, 52%, 0.22)' : 'var(--bg-obsidian)',
                      border: isCurrent ? '1px solid var(--gold-bright)' : '1px solid var(--line-subtle)',
                      opacity: passed ? 1 : 0.5,
                    }}
                  >
                    <div style={{ fontWeight: 900, color: rt.color, fontSize: '0.88rem' }}>{rt.name}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontFamily: 'var(--font-tactical)' }}>
                      {rt.minPoints}+ PT
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================= 彈窗 5：朋友與線上即時戰術聊天室 ================= */}
      {showFriendsDrawer && (
        <div className="modal-backdrop" onClick={() => setShowFriendsDrawer(false)}>
          <div className="modal-card" style={{ maxWidth: 740 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 900, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Users size={20} color="var(--gold-primary)" /> 戰友連線名單 ＆ 全服即時聊天頻道
              </h2>
              <button className="icon-sq-btn" onClick={() => setShowFriendsDrawer(false)}>
                <X size={17} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.25fr', gap: 18 }}>
              {/* 左：好友列表 + 加好友 */}
              <div>
                <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
                  <input
                    placeholder="輸入玩家暱稱加好友..."
                    value={friendSearch}
                    onChange={(e) => setFriendSearch(e.target.value)}
                    style={{ flex: 1, padding: '8px 10px', background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff', fontSize: '0.84rem' }}
                  />
                  <button
                    className="btn-tactical"
                    style={{ padding: '8px 12px' }}
                    onClick={async () => {
                      if (!friendSearch.trim()) return;
                      const res = await fetch('/api/friends/add', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                        body: JSON.stringify({ nickname: friendSearch }),
                      });
                      const data = await res.json();
                      triggerToast(data.message || data.error);
                      setFriendSearch('');
                      loadFriends();
                    }}
                  >
                    <UserPlus size={15} />
                  </button>
                </div>

                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: 6 }}>
                  我的戰友 ({friends.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 280, overflowY: 'auto' }}>
                  {friends.length === 0 ? (
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', padding: 12, background: 'var(--bg-obsidian)' }}>
                      尚無好友，可輸入其他玩家暱稱（例如「賴丞丞」）互加戰友！
                    </div>
                  ) : (
                    friends.map((f) => (
                      <div key={f.id} style={{ padding: '9px 11px', background: 'var(--bg-obsidian)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>{f.nickname}</div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                            Lv.{f.level} ｜ {f.rank}
                          </div>
                        </div>
                        <span style={{ fontSize: '0.75rem', color: f.online ? '#6ee7b7' : 'var(--text-muted)' }}>
                          {f.online ? `● ${f.activity}` : '離線'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* 右：即時聊天室 */}
              <div style={{ display: 'flex', flexDirection: 'column', height: 340, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)', padding: 12 }}>
                <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10 }}>
                  {chats.map((c) => (
                    <div key={c.id} style={{ fontSize: '0.85rem', lineHeight: 1.45 }}>
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem', marginRight: 6 }}>[{c.time}]</span>
                      <span style={{ color: 'var(--ice-cyan)', fontSize: '0.76rem', marginRight: 5 }}>[{c.rank}]</span>
                      <strong style={{ color: 'var(--gold-bright)' }}>{c.sender}：</strong>
                      <span>{c.text}</span>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleSendChat} style={{ display: 'flex', gap: 8 }}>
                  <input
                    placeholder="輸入戰術訊息（全服線上即時同步）..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    style={{ flex: 1, padding: '8px 10px', background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', color: '#fff', fontSize: '0.85rem' }}
                  />
                  <button type="submit" className="btn-tactical" style={{ padding: '8px 14px' }}>
                    <Send size={15} />
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= 彈窗 6：設定 (音效開關與登出，絕無任何前往後台的按鈕) ================= */}
      {showSettingsModal && (
        <div className="modal-backdrop" onClick={() => setShowSettingsModal(false)}>
          <div className="modal-card" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 900 }}>系統戰術設定</h2>
              <button className="icon-sq-btn" onClick={() => setShowSettingsModal(false)}>
                <X size={17} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <button
                className="btn-ghost"
                style={{ justifyContent: 'space-between', padding: '12px 16px' }}
                onClick={() => {
                  const next = !soundOn;
                  sfx.enabled = next;
                  setSoundOn(next);
                  if (next) sfx.playClick();
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {soundOn ? <Volume2 size={18} color="var(--gold-primary)" /> : <VolumeX size={18} />}
                  介面戰術音效
                </span>
                <strong style={{ color: soundOn ? '#6ee7b7' : 'var(--text-muted)' }}>{soundOn ? '已開啟' : '已靜音'}</strong>
              </button>

              <div style={{ padding: '12px 16px', background: 'var(--bg-obsidian)', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                登入帳號：<strong style={{ color: '#fff' }}>{profile.username}</strong>（暱稱：{profile.nickname}）
                <br />
                發行單位：{bootstrap.gameConfig.publisher}
              </div>

              <button
                className="btn-tactical btn-danger"
                onClick={() => {
                  localStorage.removeItem('cc_player_token');
                  setToken('');
                  setProfile(null);
                  setShowSettingsModal(false);
                }}
              >
                <LogOut size={16} /> 登出目前帳號
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
