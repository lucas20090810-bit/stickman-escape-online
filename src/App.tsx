import React, { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  Award,
  Bell,
  Briefcase,
  ChevronRight,
  ClipboardCheck,
  Compass,
  Flag,
  Flame,
  Gift,
  LogOut,
  Mail,
  MessageSquare,
  Send,
  Settings,
  Shield,
  ShoppingBag,
  Trophy,
  Tv,
  UserCheck,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import AuthScreen from './components/AuthScreen.tsx';
import Lobby3DScene from './components/Lobby3DScene.tsx';
import ModeAndMatchScreen from './components/ModeAndMatchScreen.tsx';
import ArsenalAndCharacterScreen from './components/ArsenalAndCharacterScreen.tsx';
import DrawsStoreBpScreen from './components/DrawsStoreBpScreen.tsx';
import SocialHubModal, { type SocialHubTab } from './components/SocialHubModal.tsx';
import { LOBBY_THEMES } from './data/visualCatalog.ts';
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

interface PartyRoomState {
  id: string;
  leaderId: number;
  modeName: string;
  members: { userId: number; nickname: string; level: number; rankName: string; avatar: string; avatarFrame: string; ready: boolean }[];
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
    eventId?: string;
  } | null>(null);

  // 大廳彈窗狀態
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [socialHubTab, setSocialHubTab] = useState<SocialHubTab | null>(null);
  const [showMailModal, setShowMailModal] = useState(false);
  const [showFriendsDrawer, setShowFriendsDrawer] = useState(false);
  const [showRankLadderModal, setShowRankLadderModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [bgmVolume, setBgmVolume] = useState(0.45);
  const [partyRoom, setPartyRoom] = useState<PartyRoomState | null>(null);
  const [pendingInvite, setPendingInvite] = useState<{ roomId: string; fromNickname: string; modeName: string } | null>(null);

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
  const bgmRef = useRef<HTMLAudioElement | null>(null);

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
    socket.on('party:update', (room: PartyRoomState | null) => {
      setPartyRoom(room);
    });
    socket.on('party:invited', (inv: { roomId: string; fromNickname: string; modeName: string }) => {
      sfx.playAlert();
      setPendingInvite(inv);
      triggerToast(`【組隊邀請】${inv.fromNickname} 邀請你加入 ${inv.modeName}`);
    });

    return () => {
      socket.disconnect();
    };
  }, [token]);

  // 同步後台大廳背景音樂循環播放
  useEffect(() => {
    const audio = bgmRef.current;
    const url = bootstrap?.gameConfig?.lobbyBgmUrl;
    if (!audio || !url) return;
    if (audio.getAttribute('data-src') !== url) {
      audio.src = url;
      audio.setAttribute('data-src', url);
    }
    audio.volume = Math.max(0, Math.min(1, bgmVolume));
    if (soundOn && token) {
      audio.play().catch(() => {
        // Browser may wait for first click gesture
      });
    } else {
      audio.pause();
    }
  }, [bootstrap?.gameConfig?.lobbyBgmUrl, soundOn, bgmVolume, token]);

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

  const lobbyBgImage =
    bootstrap.gameConfig.customLobbyBg ||
    LOBBY_THEMES.find((t) => t.id === bootstrap.gameConfig.lobbyTheme)?.bgImage ||
    '/assets/codm_dusk_outpost_bg.jpg';

  return (
    <div className="lobby-viewport">
      {/* 循環播放大廳背景音樂（管理員可在後台隨時上傳更換） */}
      <audio ref={bgmRef} loop preload="auto" />

      {/* 即時 3D 戰術大廳場景（支援後台一鍵切換主題） */}
      <Lobby3DScene
        mode="lobby"
        characterId={equippedChar.id}
        characterRarity={equippedChar.rarity}
        characterCutout={equippedChar.cutoutImage || '/assets/cutout_frost.webp'}
        weaponSkin={activeLoadout.primarySkin}
        bgImage={lobbyBgImage}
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
            background: 'rgba(12, 16, 22, 0.94)',
            border: '1px solid #f2c929',
            color: '#fef08a',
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
          {/* 左上：玩家名片 (頭像 + 暱稱 + 等級進度條) */}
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
              <div style={{ fontWeight: 800, fontSize: '0.9rem', lineHeight: 1.15, color: '#fff' }}>
                {profile.nickname}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#cbd5e1', fontFamily: 'var(--font-tactical)' }}>
                等級 {profile.level} ｜ {profile.rankTier.name}
              </div>
              <div className="codm-level-bar">
                <div className="codm-level-fill" style={{ width: `${Math.min(100, (profile.level % 10) * 10 || 65)}%` }} />
              </div>
            </div>
          </div>

          {/* 雙貨幣條 + 經典黃色 [+] 儲值/補給按鈕 */}
          <div className="codm-currency-group">
            <div className="currency-chip" title="金幣（對戰、活動、通行證免費獲得）">
              <span className="codm-coin-badge gold">C</span>
              <span>{profile.gold.toLocaleString()}</span>
            </div>
            <div className="currency-chip" title="星幣（高級點數，用於轉盤與補給箱）">
              <span className="codm-coin-badge star">★</span>
              <span>{profile.starCoins.toLocaleString()}</span>
            </div>
            <button
              type="button"
              className="codm-plus-btn"
              title="前往轉盤與補給中心"
              onClick={() => {
                sfx.playClick();
                setHubScreen({ section: 'draws' });
              }}
            >
              +
            </button>
          </div>

          {/* 版本更新公告 */}
          <button
            id="version-update-btn"
            className="update-pill-btn"
            onClick={() => {
              sfx.playClick();
              setShowUpdateModal(true);
            }}
          >
            版本更新 <ChevronRight size={14} />
          </button>
        </div>

        <div className="topbar-right">
          {/* 朋友列表 */}
          <button
            id="friends-btn"
            className="codm-dock-mini"
            style={{ height: 32, padding: '0 10px' }}
            onClick={() => {
              sfx.playClick();
              setShowFriendsDrawer(true);
            }}
          >
            <Users size={15} color="#f2c929" /> 朋友 ({onlinePlayers.length})
          </button>

          {/* 右上極簡懸浮圖示群 (信箱 / NEW / 觀戰鎖定 / 設定) */}
          <div className="codm-top-icon-group">
            <button
              id="mailbox-btn"
              className="icon-sq-btn"
              title="信箱（官方公告與獎勵領取）"
              onClick={() => {
                sfx.playClick();
                setShowMailModal(true);
              }}
            >
              <Mail size={16} />
              {unclaimedMailCount > 0 && <span className="red-dot" />}
            </button>

            <button
              id="new-preview-btn"
              className="icon-sq-btn"
              title="最新消息與官方貼文"
              style={{ fontWeight: 900, fontSize: '0.68rem', fontFamily: 'var(--font-tactical)', color: '#f2c929' }}
              onClick={() => {
                sfx.playClick();
                setSocialHubTab('news');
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
              <Tv size={16} />
            </button>

            <button
              id="settings-btn"
              className="icon-sq-btn"
              title="系統設定與登出"
              onClick={() => {
                sfx.playClick();
                setShowSettingsModal(true);
              }}
            >
              <Settings size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* ================= 大廳中段三欄舞台 (CODM 原版比例：左資訊欄 214px + 開闊中央角色 + 右側浮動模式) ================= */}
      <main className="lobby-stage">
        <aside className="lobby-left-rail">
          {/* 靜音切換小圖示 (貼齊原圖左上) */}
          <div>
            <button
              type="button"
              className="codm-mute-mini"
              title={soundOn ? '關閉大廳音效' : '開啟大廳音效'}
              onClick={() => {
                const next = !soundOn;
                sfx.enabled = next;
                setSoundOn(next);
                if (next) sfx.playClick();
              }}
            >
              {soundOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
            </button>
          </div>

          {/* 1. 主打神化/精選轉盤橫幅 */}
          {lobbyFeaturedDraw && (
            <div
              id="lobby-featured-mythic-card"
              className="featured-mythic-card"
              onClick={() => {
                sfx.playClick();
                setHubScreen({ section: 'draws', drawId: lobbyFeaturedDraw.id });
              }}
            >
              <img src={lobbyFeaturedDraw.bannerImage} alt={lobbyFeaturedDraw.featuredWeapon} className="card-thumb" />
              <div className="featured-mythic-overlay">
                <span style={{ fontWeight: 800, fontSize: '0.82rem', color: '#fff', textShadow: '0 1px 3px #000' }}>
                  {lobbyFeaturedDraw.featuredWeapon}
                </span>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#f2c929' }}>前往 ▸</span>
              </div>
            </div>
          )}

          {/* 2. BP 使命手冊卡片 + 右側旋轉菱形階級徽章 */}
          <div
            id="lobby-bp-card"
            className="bp-lobby-card"
            onClick={() => {
              sfx.playClick();
              setHubScreen({ section: 'bp' });
            }}
          >
            <img src="/assets/operator_frost_sovereign.jpg" alt="Battle Pass" className="bp-portrait-thumb" />
            <div>
              <div style={{ fontSize: '0.9rem', fontWeight: 800, color: '#fff', lineHeight: 1.2 }}>
                {bootstrap.battlePass.title}
              </div>
              <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontFamily: 'var(--font-tactical)' }}>
                BP {bootstrap.battlePass.seasonId}
              </div>
            </div>
            <div className="codm-bp-diamond">
              <div className="codm-bp-diamond-inner">
                <div style={{ fontSize: '0.54rem', color: '#cbd5e1' }}>階級</div>
                <div style={{ fontSize: '0.8rem', fontWeight: 900, color: '#fff', fontFamily: 'var(--font-tactical)' }}>
                  {profile.bpTier}
                </div>
              </div>
            </div>
            <div className="bp-progress-track">
              <div
                className="bp-progress-fill"
                style={{ width: `${Math.min(100, (profile.bpTier / bootstrap.battlePass.maxTier) * 100)}%` }}
              />
            </div>
          </div>

          {/* 3. 回歸活動 | 商店 雙欄亮金條 */}
          <div className="codm-split-strip">
            <button
              id="lobby-return-event-btn"
              type="button"
              className="codm-split-item gold-glow"
              onClick={() => {
                sfx.playClick();
                setHubScreen({ section: 'events', eventId: bootstrap.activeEvents?.[0]?.id });
              }}
            >
              <Flame size={15} color="#f2c929" />
              <span>回歸活動</span>
            </button>
            <button
              id="dock-store-btn"
              type="button"
              className="codm-split-item"
              onClick={() => {
                sfx.playClick();
                setHubScreen({ section: 'store' });
              }}
            >
              <ShoppingBag size={15} color="#e2e8f0" />
              <span>商店</span>
            </button>
          </div>

          {/* 4. 聖誕回歸活動視覺圖卡 (12/20 — 12/30) */}
          <div
            id="dock-events-btn"
            className="codm-event-banner"
            onClick={() => {
              sfx.playClick();
              setHubScreen({ section: 'events', eventId: bootstrap.activeEvents?.[0]?.id });
            }}
          >
            <img
              src={bootstrap.activeEvents?.[0]?.bannerImage || '/assets/event_christmas_return_banner.jpg'}
              alt="聖誕回歸活動"
            />
            <div className="codm-event-banner-overlay">
              <div>
                <div style={{ fontSize: '0.76rem', fontWeight: 800, color: '#fff', lineHeight: 1.2 }}>活動總覽</div>
                <div style={{ fontSize: '0.66rem', color: '#fde68a', fontFamily: 'var(--font-tactical)' }}>
                  {bootstrap.activeEvents?.[0]
                    ? `${bootstrap.activeEvents[0].startDate.slice(5).replace('-', '/')} - ${bootstrap.activeEvents[0].endDate.slice(5).replace('-', '/')}`
                    : '12/20 - 12/30'}
                </div>
              </div>
              <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#86efac' }}>進行中 ●</span>
            </div>
          </div>

          {/* 5. 轉盤中心輕量入口 */}
          <button
            id="lobby-draws-btn"
            className="left-quick-btn"
            onClick={() => {
              sfx.playClick();
              setHubScreen({ section: 'draws' });
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700 }}>
              <Compass size={15} color="#f2c929" /> 轉盤中心
            </span>
            <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
              {bootstrap.activeDraws.length} 池
            </span>
          </button>

          {/* 6. 任務 / 排行 / 兌換碼 輕量捷徑列 */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
            <button
              id="lobby-tasks-btn"
              type="button"
              className="codm-dock-mini"
              style={{ height: 32, padding: '0 4px', fontSize: '0.72rem', justifyContent: 'center', gap: 3 }}
              onClick={() => {
                sfx.playClick();
                setSocialHubTab('tasks');
              }}
            >
              <ClipboardCheck size={13} color="#f2c929" /> 任務
            </button>
            <button
              id="lobby-lb-btn"
              type="button"
              className="codm-dock-mini"
              style={{ height: 32, padding: '0 4px', fontSize: '0.72rem', justifyContent: 'center', gap: 3 }}
              onClick={() => {
                sfx.playClick();
                setSocialHubTab('leaderboard');
              }}
            >
              <Trophy size={13} color="#38bdf8" /> 排行
            </button>
            <button
              id="lobby-redeem-btn"
              type="button"
              className="codm-dock-mini"
              style={{ height: 32, padding: '0 4px', fontSize: '0.72rem', justifyContent: 'center', gap: 3 }}
              onClick={() => {
                sfx.playClick();
                setSocialHubTab('redeem');
              }}
            >
              <Gift size={13} color="#6ee7b7" /> 序號
            </button>
          </div>
        </aside>

        {/* 正中央：開闊展示 3D 黃昏哨站與特戰兵 (無旋轉控制按鈕遮擋) */}
        <section className="operator-showcase">
          <div
            className="equipped-hud-tag"
            onClick={() => {
              sfx.playClick();
              setArsenalScreen('arsenal');
            }}
          >
            <span style={{ fontSize: '0.74rem', color: '#cbd5e1', marginRight: 8 }}>
              出戰：<strong style={{ color: '#fff' }}>{equippedChar.name}</strong>
            </span>
            <span style={{ fontSize: '0.86rem', fontWeight: 800, color: '#f2c929' }}>
              {activeLoadout.primarySkin || activeLoadout.primaryWeapon}
            </span>
          </div>
        </section>

        {/* 右側列：CODM 無重框漂浮文字模式列表 + 六角徽章 */}
        <aside className="lobby-right-modes">
          <button
            id="lobby-rank-btn"
            type="button"
            className="mode-entry-plate"
            onClick={() => {
              sfx.playClick();
              setShowRankLadderModal(true);
            }}
          >
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '1.14rem', fontWeight: 700, letterSpacing: '0.06em' }}>排位賽</div>
              <div style={{ fontSize: '0.7rem', color: '#cbd5e1' }}>
                {profile.rankTier.name} · {profile.rankPoints} PT
              </div>
            </div>
            <div className="mode-plate-hex hex-rank">
              <Award size={18} />
            </div>
          </button>

          <button
            id="mode-btn-mp"
            type="button"
            className="mode-entry-plate"
            onClick={() => {
              sfx.playClick();
              setActiveModeScreen('mp');
            }}
          >
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '1.14rem', fontWeight: 700, letterSpacing: '0.06em' }}>多人模式</div>
              <div style={{ fontSize: '0.7rem', color: '#cbd5e1' }}>經典爆破・據點爭奪</div>
            </div>
            <div className="mode-plate-hex hex-mp">MP</div>
          </button>

          <button
            id="mode-btn-br"
            type="button"
            className="mode-entry-plate"
            onClick={() => {
              sfx.playClick();
              setActiveModeScreen('br');
            }}
          >
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '1.14rem', fontWeight: 700, letterSpacing: '0.06em' }}>戰場模式</div>
              <div style={{ fontSize: '0.7rem', color: '#cbd5e1' }}>生存大逃殺・地面行動</div>
            </div>
            <div className="mode-plate-hex hex-br">BR</div>
          </button>

          <button
            id="mode-btn-pve"
            type="button"
            className="mode-entry-plate"
            onClick={() => {
              sfx.playClick();
              setActiveModeScreen('pve');
            }}
          >
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '1.14rem', fontWeight: 700, letterSpacing: '0.06em' }}>打怪模式</div>
              <div style={{ fontSize: '0.7rem', color: '#cbd5e1' }}>1~6人小隊・9大異變層域</div>
            </div>
            <div className="mode-plate-hex hex-pve">PVE</div>
          </button>

          <button
            id="mode-btn-story"
            type="button"
            className="mode-entry-plate"
            onClick={() => {
              sfx.playClick();
              setActiveModeScreen('story');
            }}
          >
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '1.14rem', fontWeight: 700, letterSpacing: '0.06em' }}>劇情模式</div>
              <div style={{ fontSize: '0.7rem', color: '#cbd5e1' }}>三大獨立戰役・22道章節</div>
            </div>
            <div className="mode-plate-hex hex-story">STORY</div>
          </button>
        </aside>
      </main>

      {/* ================= 底部列：左聊天+戰隊；右炭灰背包+角色 ================= */}
      <footer className="lobby-bottombar">
        <div className="bottom-left-cluster">
          <button
            id="live-chat-btn"
            type="button"
            className="codm-chat-strip"
            onClick={() => {
              sfx.playClick();
              setShowFriendsDrawer(true);
            }}
          >
            <MessageSquare size={14} color="#f2c929" />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {chats[chats.length - 1]
                ? `${chats[chats.length - 1].sender}: ${chats[chats.length - 1].text}`
                : '點擊開啟世界即時聊天室...'}
            </span>
          </button>

          <button
            id="dock-clan-btn"
            type="button"
            className="codm-dock-mini"
            onClick={() => {
              sfx.playClick();
              setHubScreen({ section: 'clan' });
            }}
          >
            <Flag size={14} color="#f2c929" /> 戰隊
          </button>

          <span className="publisher-mark">
            {bootstrap.gameConfig.gameTitle} · {bootstrap.gameConfig.publisher}
          </span>
        </div>

        <div className="bottom-right-dock">
          <button
            id="dock-character-btn"
            type="button"
            className="codm-dock-mini"
            style={{ height: 40, padding: '0 14px' }}
            onClick={() => {
              sfx.playClick();
              setArsenalScreen('character');
            }}
          >
            <Shield size={15} color="#cbd5e1" /> 角色
          </button>

          <button
            id="dock-arsenal-btn"
            type="button"
            className="dock-tab-btn"
            onClick={() => {
              sfx.playClick();
              setArsenalScreen('arsenal');
            }}
          >
            <Briefcase size={16} color="#f2c929" /> 背包／武器庫
          </button>
        </div>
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
          initialEventId={hubScreen.eventId}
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

      {/* ================= 彈窗 2：SocialHub（NEW 最新消息 / 任務 / 排行榜 / 兌換碼 / 個人名片牆） ================= */}
      {socialHubTab && (
        <SocialHubModal
          initialTab={socialHubTab}
          bootstrap={bootstrap}
          profile={profile}
          token={token}
          onClose={() => setSocialHubTab(null)}
          onProfileUpdate={setProfile}
          onToast={triggerToast}
        />
      )}

      {/* 收到好友組隊邀請即時通知 */}
      {pendingInvite && (
        <div
          style={{
            position: 'fixed',
            top: 72,
            right: 20,
            zIndex: 110,
            padding: '12px 16px',
            background: 'rgba(12, 17, 24, 0.96)',
            border: '1px solid #f2c929',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontWeight: 900, fontSize: '0.88rem', color: '#f2c929' }}>
              {pendingInvite.fromNickname} 邀請你組隊
            </div>
            <div style={{ fontSize: '0.76rem', color: '#cbd5e1' }}>{pendingInvite.modeName}</div>
          </div>
          <button
            className="btn-tactical"
            style={{ padding: '6px 10px', fontSize: '0.78rem' }}
            onClick={() => {
              socketRef.current?.emit('party:join', { roomId: pendingInvite.roomId });
              setPendingInvite(null);
              setShowFriendsDrawer(true);
            }}
          >
            加入
          </button>
          <button
            className="btn-ghost"
            style={{ padding: '6px 8px', fontSize: '0.76rem' }}
            onClick={() => setPendingInvite(null)}
          >
            略過
          </button>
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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 900 }}>
                特戰員檔案：{profile.nickname}（Lv.{profile.level}）
              </h2>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="btn-tactical"
                  style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                  onClick={() => {
                    setShowRankLadderModal(false);
                    setSocialHubTab('showcase');
                  }}
                >
                  <UserCheck size={15} /> 編輯個人名片牆
                </button>
                <button className="icon-sq-btn" onClick={() => setShowRankLadderModal(false)}>
                  <X size={17} />
                </button>
              </div>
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
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 165, overflowY: 'auto', marginBottom: 12 }}>
                  {friends.length === 0 ? (
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', padding: 12, background: 'var(--bg-obsidian)' }}>
                      尚無好友，可輸入其他玩家暱稱（例如「賴丞丞」）互加戰友！
                    </div>
                  ) : (
                    friends.map((f) => (
                      <div key={f.id} style={{ padding: '9px 11px', background: 'var(--bg-obsidian)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>{f.nickname}</div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                            Lv.{f.level} ｜ {f.rank}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: '0.72rem', color: f.online ? '#6ee7b7' : 'var(--text-muted)' }}>
                            {f.online ? '● 在線' : '離線'}
                          </span>
                          {f.online && (
                            <button
                              type="button"
                              className="btn-ghost"
                              style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                              onClick={() => {
                                socketRef.current?.emit('party:invite', { targetUserId: f.id });
                                triggerToast(`已送出組隊邀請給 ${f.nickname}`);
                              }}
                            >
                              邀請
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* 好友組隊房間 */}
                <div style={{ padding: 12, background: 'rgba(10,14,20,0.9)', border: '1px solid rgba(242,201,41,0.4)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong style={{ fontSize: '0.84rem', color: '#f2c929' }}>
                      {partyRoom ? `組隊房間 ${partyRoom.id} (${partyRoom.members.length}/5)` : '好友組隊房間'}
                    </strong>
                    {partyRoom ? (
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ padding: '3px 8px', fontSize: '0.72rem', color: '#fca5a5' }}
                        onClick={() => socketRef.current?.emit('party:leave')}
                      >
                        退出隊伍
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn-tactical"
                        style={{ padding: '4px 10px', fontSize: '0.74rem' }}
                        onClick={() => socketRef.current?.emit('party:create', { modeName: '多人模式・經典爆破' })}
                      >
                        建立房間
                      </button>
                    )}
                  </div>
                  {partyRoom ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {partyRoom.members.map((m) => (
                        <div key={m.userId} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8rem' }}>
                          <img src={m.avatar} alt={m.nickname} style={{ width: 26, height: 26, objectFit: 'cover' }} />
                          <span style={{ flex: 1 }}>
                            {m.nickname} {m.userId === partyRoom.leaderId && <strong style={{ color: '#f2c929' }}>[隊長]</strong>}
                          </span>
                          <span style={{ fontSize: '0.72rem', color: m.ready ? '#6ee7b7' : '#fde68a' }}>
                            {m.ready ? '已準備' : '準備中'}
                          </span>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ marginTop: 4, padding: '5px 8px', fontSize: '0.76rem' }}
                        onClick={() => {
                          const me = partyRoom.members.find((m) => m.userId === profile.id);
                          socketRef.current?.emit('party:ready', { ready: !me?.ready });
                        }}
                      >
                        切換準備狀態
                      </button>
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      建立房間後可一鍵邀請線上好友入隊開黑！
                    </div>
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

      {/* ================= 彈窗 6：設定 (音效、大廳音樂音量與登出) ================= */}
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
                  介面音效與大廳音樂
                </span>
                <strong style={{ color: soundOn ? '#6ee7b7' : 'var(--text-muted)' }}>{soundOn ? '已開啟' : '已靜音'}</strong>
              </button>

              <div style={{ padding: '10px 16px', background: 'var(--bg-obsidian)', fontSize: '0.82rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, color: 'var(--text-secondary)' }}>
                  <span>大廳背景音樂音量</span>
                  <span>{Math.round(bgmVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={bgmVolume}
                  onChange={(e) => setBgmVolume(Number(e.target.value))}
                  style={{ width: '100%' }}
                />
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 4 }}>
                  目前曲目：{bootstrap.gameConfig.lobbyBgmName || (bootstrap.gameConfig.lobbyBgmUrl ? '自訂大廳音樂（循環播放）' : '管理員尚未上傳音樂')}
                </div>
              </div>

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
