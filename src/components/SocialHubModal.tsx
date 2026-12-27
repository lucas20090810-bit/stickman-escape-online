import { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  Gift,
  Newspaper,
  Pin,
  Save,
  Sparkles,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import { AVATAR_FRAMES } from '../data/visualCatalog.ts';
import { sfx } from '../utils/sound.ts';
import type { BootstrapData, TaskProgressItem, UserProfile } from '../types.ts';

export type SocialHubTab = 'news' | 'redeem' | 'tasks' | 'leaderboard' | 'showcase';

interface Props {
  initialTab: SocialHubTab;
  bootstrap: BootstrapData;
  profile: UserProfile;
  token: string;
  onClose: () => void;
  onProfileUpdate: (p: UserProfile) => void;
  onToast: (msg: string) => void;
}

interface LeaderboardRow {
  rank: number;
  userId: number;
  nickname: string;
  level: number;
  rankPoints: number;
  rankName: string;
  wins: number;
  matches: number;
  kills: number;
  avatar: string;
  avatarFrame: string;
  bio: string;
  showcaseWeapon: string;
  clanTag: string;
  online: boolean;
}

interface PublicCard {
  userId: number;
  nickname: string;
  level: number;
  rankPoints: number;
  rankTier: { name: string; color: string };
  wins: number;
  matches: number;
  kills: number;
  avatar: string;
  characterName: string;
  avatarFrame: string;
  bio: string;
  showcaseWeapon: string;
  clanName: string;
  clanTag: string;
  online: boolean;
  activity: string;
}

export default function SocialHubModal({
  initialTab,
  bootstrap,
  profile,
  token,
  onClose,
  onProfileUpdate,
  onToast,
}: Props) {
  const [tab, setTab] = useState<SocialHubTab>(initialTab);

  // Redeem code state
  const [codeInput, setCodeInput] = useState('');
  const [redeemMsg, setRedeemMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [redeeming, setRedeeming] = useState(false);

  // Tasks state
  const [tasks, setTasks] = useState<TaskProgressItem[]>([]);
  const [taskPeriod, setTaskPeriod] = useState<'daily' | 'weekly'>('daily');
  const [loadingTasks, setLoadingTasks] = useState(false);

  // Leaderboard state
  const [lbSort, setLbSort] = useState<'rankPoints' | 'level' | 'wins' | 'kills'>('rankPoints');
  const [lbList, setLbList] = useState<LeaderboardRow[]>([]);
  const [viewedCard, setViewedCard] = useState<PublicCard | null>(null);

  // Showcase editor state
  const [bioDraft, setBioDraft] = useState(profile.bio || '隨時開戰，衝上神化 MAX！');
  const [frameDraft, setFrameDraft] = useState(profile.avatarFrame || 'default');
  const [wpnDraft, setWpnDraft] = useState(
    profile.showcaseWeapon || profile.loadouts[profile.activeLoadoutIdx]?.primarySkin || profile.loadouts[profile.activeLoadoutIdx]?.primaryWeapon || 'M4'
  );
  const [savingShowcase, setSavingShowcase] = useState(false);

  const loadTasks = async () => {
    setLoadingTasks(true);
    try {
      const res = await fetch('/api/tasks', { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const d = await res.json();
        setTasks(d.tasks || []);
      }
    } finally {
      setLoadingTasks(false);
    }
  };

  const loadLeaderboard = async (sort = lbSort) => {
    const res = await fetch(`/api/leaderboard?sort=${sort}`);
    if (res.ok) {
      const d = await res.json();
      setLbList(d.leaderboard || []);
    }
  };

  const openPlayerCard = async (userId: number) => {
    sfx.playClick();
    const res = await fetch(`/api/profile/card/${userId}`);
    if (res.ok) {
      const d = await res.json();
      setViewedCard(d.card);
    }
  };

  useEffect(() => {
    if (tab === 'tasks') loadTasks();
    if (tab === 'leaderboard') loadLeaderboard(lbSort);
  }, [tab, lbSort]);

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim() || redeeming) return;
    sfx.playClick();
    setRedeeming(true);
    setRedeemMsg(null);
    try {
      const res = await fetch('/api/codes/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ code: codeInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRedeemMsg({ ok: false, text: data.error || '兌換失敗' });
        return;
      }
      sfx.playRewardFanfare(true);
      onProfileUpdate(data.profile);
      setRedeemMsg({ ok: true, text: `兌換成功！${data.title}：${data.grantedSummary}` });
      onToast(`序號兌換成功：${data.grantedSummary}`);
      setCodeInput('');
    } finally {
      setRedeeming(false);
    }
  };

  const handleClaimTask = async (taskId: string) => {
    sfx.playClick();
    const res = await fetch('/api/tasks/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ taskId }),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast(data.error || '領取失敗');
      return;
    }
    sfx.playRewardFanfare(false);
    onProfileUpdate(data.profile);
    onToast(`任務獎勵已領取：${data.grantedSummary}`);
    await loadTasks();
  };

  const handleSaveShowcase = async () => {
    setSavingShowcase(true);
    try {
      const res = await fetch('/api/profile/showcase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ bio: bioDraft, avatarFrame: frameDraft, showcaseWeapon: wpnDraft }),
      });
      const data = await res.json();
      if (res.ok) {
        sfx.playEquip();
        onProfileUpdate(data.profile);
        onToast('個人名片展示牆已儲存同步！');
      }
    } finally {
      setSavingShowcase(false);
    }
  };

  const getFrameStyle = (frameId: string) => {
    const f = AVATAR_FRAMES.find((x) => x.id === frameId) || AVATAR_FRAMES[0];
    return { border: `2px solid ${f.borderColor}`, boxShadow: `0 0 14px ${f.glowColor}` };
  };

  const equippedChar =
    bootstrap.characters.find((c) => c.id === profile.equippedCharacter) || bootstrap.characters[0];

  const showcaseWeaponOptions = Array.from(
    new Set([
      ...profile.inventory
        .filter((i) => i.item_type === 'weapon_skin' || i.item_type === 'weapon_base' || i.item_type === 'melee_skin')
        .map((i) => i.item_name),
      ...bootstrap.weapons.slice(0, 10).map((w) => w.name),
    ])
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 960, width: '95vw', maxHeight: '88vh', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 頂部導覽 */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 20px',
            borderBottom: '1px solid var(--line-strong)',
            background: 'rgba(10, 14, 20, 0.96)',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {[
              { id: 'news' as const, label: '最新消息', icon: <Newspaper size={15} /> },
              { id: 'tasks' as const, label: '每日/每週任務', icon: <ClipboardCheck size={15} /> },
              { id: 'leaderboard' as const, label: '全服排行榜', icon: <Trophy size={15} /> },
              { id: 'redeem' as const, label: '兌換碼序號', icon: <Gift size={15} /> },
              { id: 'showcase' as const, label: '個人名片牆', icon: <UserCheck size={15} /> },
            ].map((t) => (
              <button
                key={t.id}
                id={`social-tab-${t.id}`}
                type="button"
                className={tab === t.id ? 'btn-tactical' : 'btn-ghost'}
                style={{ padding: '7px 12px', fontSize: '0.84rem' }}
                onClick={() => {
                  sfx.playClick();
                  setTab(t.id);
                }}
              >
                {t.icon} {t.label}
              </button>
            ))}
          </div>
          <button type="button" className="btn-ghost" style={{ padding: '6px 10px' }} onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* 內容區 */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
          {/* 1. NEW 最新消息新聞牆 */}
          {tab === 'news' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {bootstrap.newsPosts && bootstrap.newsPosts.length > 0 ? (
                bootstrap.newsPosts.map((post) => (
                  <article
                    key={post.id}
                    style={{
                      background: 'var(--bg-obsidian)',
                      border: post.pinned ? '1px solid #f2c929' : '1px solid var(--line-subtle)',
                      overflow: 'hidden',
                    }}
                  >
                    {post.image && (
                      <img
                        src={post.image}
                        alt={post.title}
                        style={{ width: '100%', height: 210, objectFit: 'cover', display: 'block' }}
                      />
                    )}
                    <div style={{ padding: 18 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                        {post.pinned && (
                          <span className="rarity-badge" style={{ background: '#f2c929', color: '#0b0f14' }}>
                            <Pin size={11} /> 置頂
                          </span>
                        )}
                        <span className="rarity-badge rarity-epic">{post.tag}</span>
                        <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginLeft: 'auto' }}>
                          {post.author || '丞丞GAME 官方'} ｜ {post.createdAt.slice(0, 10)}
                        </span>
                      </div>
                      <h3 style={{ fontSize: '1.16rem', fontWeight: 900, marginBottom: 8, color: '#fff' }}>
                        {post.title}
                      </h3>
                      <p style={{ fontSize: '0.88rem', color: '#cbd5e1', lineHeight: 1.7, whiteSpace: 'pre-line' }}>
                        {post.content}
                      </p>
                    </div>
                  </article>
                ))
              ) : (
                <div style={{ padding: 36, textAlign: 'center', color: 'var(--text-secondary)' }}>
                  目前尚無發布新聞消息，管理員可於後台隨時發布貼文。
                </div>
              )}
            </div>
          )}

          {/* 2. 兌換碼序號 */}
          {tab === 'redeem' && (
            <div style={{ maxWidth: 520, margin: '20px auto', background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', padding: 26 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <Gift size={24} color="#f2c929" />
                <h2 style={{ fontSize: '1.25rem', fontWeight: 900 }}>序號兌換中心</h2>
              </div>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: 18 }}>
                輸入官方活動發放的兌換碼序號（例如：<strong style={{ color: '#f2c929' }}>WELCOME2026</strong> 或 <strong style={{ color: '#f2c929' }}>CCGM888</strong>），獎勵會立即存入你的帳號！
              </p>
              <form onSubmit={handleRedeem} style={{ display: 'flex', gap: 10 }}>
                <input
                  id="redeem-code-input"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="請輸入兌換碼（例：WELCOME2026）"
                  style={{
                    flex: 1,
                    padding: '12px 14px',
                    background: 'var(--bg-panel-solid)',
                    border: '1px solid var(--line-strong)',
                    color: '#fff',
                    fontFamily: 'var(--font-tactical)',
                    letterSpacing: '0.08em',
                    fontSize: '0.96rem',
                  }}
                />
                <button id="redeem-code-submit" type="submit" className="btn-tactical" disabled={redeeming}>
                  {redeeming ? '兌換中…' : '立即兌換'}
                </button>
              </form>
              {redeemMsg && (
                <div
                  style={{
                    marginTop: 14,
                    padding: '10px 14px',
                    background: redeemMsg.ok ? 'rgba(16,185,129,0.2)' : 'rgba(239,68,68,0.2)',
                    border: `1px solid ${redeemMsg.ok ? '#10b981' : '#ef4444'}`,
                    color: redeemMsg.ok ? '#6ee7b7' : '#fca5a5',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                  }}
                >
                  {redeemMsg.text}
                </div>
              )}
            </div>
          )}

          {/* 3. 每日／每週任務 */}
          {tab === 'tasks' && (
            <div>
              <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
                <button
                  className={taskPeriod === 'daily' ? 'btn-tactical' : 'btn-ghost'}
                  onClick={() => setTaskPeriod('daily')}
                >
                  每日任務（今日重置）
                </button>
                <button
                  className={taskPeriod === 'weekly' ? 'btn-tactical' : 'btn-ghost'}
                  onClick={() => setTaskPeriod('weekly')}
                >
                  每週挑戰（本週重置）
                </button>
              </div>
              {loadingTasks ? (
                <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-secondary)' }}>讀取任務進度中…</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {tasks
                    .filter((t) => t.period === taskPeriod)
                    .map((t) => {
                      const pct = Math.min(100, Math.round((t.progress / Math.max(1, t.target)) * 100));
                      return (
                        <div
                          key={t.id}
                          style={{
                            padding: 16,
                            background: 'var(--bg-obsidian)',
                            border: t.canClaim ? '1px solid #f2c929' : '1px solid var(--line-subtle)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 16,
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ flex: 1, minWidth: 220 }}>
                            <div style={{ fontWeight: 800, fontSize: '0.96rem', marginBottom: 6 }}>{t.title}</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <div style={{ flex: 1, height: 6, background: 'var(--bg-panel-solid)' }}>
                                <div style={{ width: `${pct}%`, height: '100%', background: t.claimed ? '#10b981' : '#f2c929' }} />
                              </div>
                              <span style={{ fontSize: '0.78rem', fontFamily: 'var(--font-tactical)', color: 'var(--text-secondary)' }}>
                                {t.progress} / {t.target}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.78rem', color: '#fde68a', marginTop: 6 }}>
                              獎勵：{t.rewardGold > 0 ? `金幣 +${t.rewardGold} ` : ''}
                              {t.rewardStar > 0 ? `星幣 +${t.rewardStar} ` : ''}
                              {t.rewardBpXp > 0 ? `BP經驗 +${t.rewardBpXp}` : ''}
                            </div>
                          </div>
                          <div>
                            {t.claimed ? (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#6ee7b7', fontWeight: 800, fontSize: '0.84rem' }}>
                                <CheckCircle2 size={16} /> 已領取
                              </span>
                            ) : t.canClaim ? (
                              <button className="btn-tactical" onClick={() => handleClaimTask(t.id)}>
                                <Sparkles size={14} /> 領取獎勵
                              </button>
                            ) : (
                              <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>進行中</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* 4. 全服排行榜 */}
          {tab === 'leaderboard' && (
            <div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
                {[
                  { k: 'rankPoints' as const, label: '排位積分榜' },
                  { k: 'level' as const, label: '等級戰力榜' },
                  { k: 'wins' as const, label: '勝場榜' },
                  { k: 'kills' as const, label: '擊殺榜' },
                ].map((s) => (
                  <button
                    key={s.k}
                    className={lbSort === s.k ? 'btn-tactical' : 'btn-ghost'}
                    onClick={() => setLbSort(s.k)}
                  >
                    <Award size={14} /> {s.label}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {lbList.map((row) => (
                  <div
                    key={row.userId}
                    onClick={() => openPlayerCard(row.userId)}
                    style={{
                      padding: '10px 14px',
                      background: row.userId === profile.id ? 'rgba(242, 201, 41, 0.12)' : 'var(--bg-obsidian)',
                      border: row.rank <= 3 ? '1px solid #f2c929' : '1px solid var(--line-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ width: 30, textAlign: 'center', fontWeight: 900, fontFamily: 'var(--font-tactical)', color: row.rank <= 3 ? '#f2c929' : '#94a3b8' }}>
                      #{row.rank}
                    </div>
                    <img
                      src={row.avatar}
                      alt={row.nickname}
                      style={{ width: 42, height: 42, objectFit: 'cover', ...getFrameStyle(row.avatarFrame) }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                        {row.clanTag && <span style={{ color: '#f2c929', fontSize: '0.76rem' }}>[{row.clanTag}]</span>}
                        {row.nickname}
                        {row.online && <span style={{ fontSize: '0.68rem', color: '#6ee7b7' }}>● 在線</span>}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        Lv.{row.level} ｜ {row.rankName} ｜ {row.bio || '點擊查看名片'}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', fontFamily: 'var(--font-tactical)' }}>
                      <div style={{ color: '#f2c929', fontWeight: 900 }}>
                        {lbSort === 'level'
                          ? `Lv.${row.level}`
                          : lbSort === 'wins'
                          ? `${row.wins} 勝`
                          : lbSort === 'kills'
                          ? `${row.kills} 殺`
                          : `${row.rankPoints} PT`}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>查看名片 ▸</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. 個人名片展示牆 */}
          {tab === 'showcase' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
              {/* 預覽卡片 */}
              <div
                style={{
                  background: 'linear-gradient(145deg, #161f2c, #0a0f16)',
                  border: '1px solid #f2c929',
                  padding: 22,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14,
                }}
              >
                <div style={{ fontSize: '0.72rem', color: '#f2c929', fontFamily: 'var(--font-tactical)' }}>
                  PLAYER SHOWCASE // 名片展示牆預覽
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <img
                    src={equippedChar.image}
                    alt={equippedChar.name}
                    style={{ width: 72, height: 72, objectFit: 'cover', ...getFrameStyle(frameDraft) }}
                  />
                  <div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 900 }}>
                      {profile.clan && <span style={{ color: '#f2c929', marginRight: 6 }}>[{profile.clan.tag}]</span>}
                      {profile.nickname}
                    </div>
                    <div style={{ fontSize: '0.82rem', color: '#cbd5e1' }}>
                      Lv.{profile.level} ｜ {profile.rankTier.name}（{profile.rankPoints} PT）
                    </div>
                  </div>
                </div>
                <div style={{ padding: '10px 12px', background: 'rgba(0,0,0,0.35)', borderLeft: '3px solid #f2c929', fontSize: '0.86rem', color: '#e2e8f0' }}>
                  「{bioDraft || '隨時開戰，衝上神化 MAX！'}」
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, textAlign: 'center' }}>
                  <div style={{ padding: 10, background: 'rgba(255,255,255,0.04)' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>對戰場數</div>
                    <div style={{ fontWeight: 900, fontFamily: 'var(--font-tactical)', fontSize: '1.1rem' }}>{profile.matches}</div>
                  </div>
                  <div style={{ padding: 10, background: 'rgba(255,255,255,0.04)' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>勝場數</div>
                    <div style={{ fontWeight: 900, fontFamily: 'var(--font-tactical)', fontSize: '1.1rem', color: '#6ee7b7' }}>{profile.wins}</div>
                  </div>
                  <div style={{ padding: 10, background: 'rgba(255,255,255,0.04)' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>總擊殺</div>
                    <div style={{ fontWeight: 900, fontFamily: 'var(--font-tactical)', fontSize: '1.1rem', color: '#f2c929' }}>{profile.kills}</div>
                  </div>
                </div>
                <div style={{ fontSize: '0.82rem', color: '#cbd5e1' }}>
                  代表武器展示：<strong style={{ color: '#f2c929' }}>{wpnDraft || '未選擇'}</strong>
                </div>
              </div>

              {/* 編輯表單 */}
              <div style={{ background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
                <h3 style={{ fontSize: '1rem', fontWeight: 900 }}>編輯我的個人名片</h3>
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>個性簽名（最多 60 字）</label>
                  <input
                    maxLength={60}
                    value={bioDraft}
                    onChange={(e) => setBioDraft(e.target.value)}
                    style={{ width: '100%', padding: 10, marginTop: 4, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>頭像框外觀</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 6 }}>
                    {AVATAR_FRAMES.map((fr) => (
                      <button
                        key={fr.id}
                        type="button"
                        onClick={() => setFrameDraft(fr.id)}
                        className={frameDraft === fr.id ? 'btn-tactical' : 'btn-ghost'}
                        style={{ padding: '7px 10px', fontSize: '0.78rem', borderColor: fr.borderColor }}
                      >
                        {fr.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>展示武器 / 造型</label>
                  <select
                    value={wpnDraft}
                    onChange={(e) => setWpnDraft(e.target.value)}
                    style={{ width: '100%', padding: 10, marginTop: 4, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  >
                    {showcaseWeaponOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
                <button type="button" className="btn-tactical" disabled={savingShowcase} onClick={handleSaveShowcase}>
                  <Save size={15} /> {savingShowcase ? '儲存中…' : '儲存名片展示牆'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 點擊排行榜玩家彈出名片展示卡 */}
      {viewedCard && (
        <div className="modal-backdrop" style={{ zIndex: 120 }} onClick={() => setViewedCard(null)}>
          <div className="modal-card" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <strong style={{ color: '#f2c929' }}>玩家名片展示牆</strong>
              <button className="btn-ghost" style={{ padding: '4px 8px' }} onClick={() => setViewedCard(null)}>
                <X size={15} />
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12 }}>
              <img
                src={viewedCard.avatar}
                alt={viewedCard.nickname}
                style={{ width: 64, height: 64, objectFit: 'cover', ...getFrameStyle(viewedCard.avatarFrame) }}
              />
              <div>
                <div style={{ fontWeight: 900, fontSize: '1.12rem' }}>
                  {viewedCard.clanTag && <span style={{ color: '#f2c929', marginRight: 5 }}>[{viewedCard.clanTag}]</span>}
                  {viewedCard.nickname}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Lv.{viewedCard.level} ｜ {viewedCard.rankTier.name}（{viewedCard.rankPoints} PT）
                </div>
                <div style={{ fontSize: '0.75rem', color: viewedCard.online ? '#6ee7b7' : 'var(--text-muted)' }}>
                  {viewedCard.online ? `● ${viewedCard.activity}` : '離線'}
                </div>
              </div>
            </div>
            <div style={{ padding: 10, background: 'var(--bg-obsidian)', borderLeft: '3px solid #f2c929', fontSize: '0.86rem', marginBottom: 12 }}>
              「{viewedCard.bio}」
            </div>
            <div style={{ fontSize: '0.82rem', color: '#cbd5e1', marginBottom: 8 }}>
              展示武器：<strong style={{ color: '#f2c929' }}>{viewedCard.showcaseWeapon || '未設定'}</strong>
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              戰績：{viewedCard.matches} 場 ｜ {viewedCard.wins} 勝 ｜ {viewedCard.kills} 擊殺
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
