import React, { useState } from 'react';
import { ArrowLeft, Box, Check, Crown, Flame, Gift, ShoppingBag, Sparkles, Trophy, Users } from 'lucide-react';
import { sfx } from '../utils/sound.ts';
import type { BootstrapData, DrawRewardItem, LuckyDrawDef, UserProfile } from '../types.ts';

interface Props {
  initialSection: 'draws' | 'store' | 'bp' | 'clan' | 'events';
  initialDrawId?: string;
  bootstrap: BootstrapData;
  profile: UserProfile;
  token: string;
  onClose: () => void;
  onProfileUpdate: (p: UserProfile) => void;
  onToast: (msg: string) => void;
}

export default function DrawsStoreBpScreen({
  initialSection,
  initialDrawId,
  bootstrap,
  profile,
  token,
  onClose,
  onProfileUpdate,
  onToast,
}: Props) {
  const [section, setSection] = useState<'draws' | 'store' | 'bp' | 'clan' | 'events'>(initialSection);

  // 幸運轉盤狀態
  const activeDraws = bootstrap.activeDraws;
  const [selectedDrawId, setSelectedDrawId] = useState<string>(
    initialDrawId || activeDraws.find((d) => d.isLobbyFeatured)?.id || activeDraws[0]?.id || ''
  );
  const currentDraw: LuckyDrawDef | undefined =
    activeDraws.find((d) => d.id === selectedDrawId) || activeDraws[0];

  const [spinning, setSpinning] = useState(false);
  const [highlightSlot, setHighlightSlot] = useState<number | null>(null);
  const [wonPopup, setWonPopup] = useState<DrawRewardItem | null>(null);

  // 商店狀態 (綜合補給箱 vs 金幣商店)
  const [storeTab, setStoreTab] = useState<'crates' | 'gold'>('crates');
  const [crateResults, setCrateResults] = useState<{ name: string; rarity: string }[] | null>(null);

  // 戰隊狀態
  const [clanList, setClanList] = useState<
    { id: number; name: string; tag: string; notice: string; leader_name: string; member_count: number }[]
  >([]);
  const [newClanName, setNewClanName] = useState('');
  const [newClanTag, setNewClanTag] = useState('');
  const [newClanNotice, setNewClanNotice] = useState('');

  React.useEffect(() => {
    if (section === 'clan') {
      fetch('/api/clans')
        .then((r) => r.json())
        .then((d) => setClanList(d.clans || []));
    }
  }, [section, profile.clanId]);

  const handleSpinDraw = async () => {
    if (!currentDraw || spinning) return;
    const obtained = profile.drawProgress[currentDraw.id] || [];
    if (obtained.length >= 10) return;

    sfx.playClick();
    setSpinning(true);
    setWonPopup(null);

    const res = await fetch('/api/draws/spin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ drawId: currentDraw.id }),
    });
    const data = await res.json();
    if (!res.ok) {
      setSpinning(false);
      onToast(data.error || '抽取失敗');
      return;
    }

    // 執行 CODM 經典輪盤跳格聲光動畫（只在尚未獲得的格子之間快速閃爍，最後停在中獎格！）
    const availableSlots = currentDraw.items
      .filter((it) => !obtained.includes(it.slot))
      .map((it) => it.slot);

    const targetSlot: number = data.wonItem.slot;
    if (availableSlots.length <= 1) {
      setHighlightSlot(targetSlot);
      sfx.playRewardFanfare(data.wonItem.rarity === 'mythic' || data.wonItem.rarity === 'legendary');
      setWonPopup(data.wonItem);
      onProfileUpdate(data.profile);
      setSpinning(false);
      return;
    }

    const totalSteps = 16;
    let step = 0;
    const runTick = () => {
      step += 1;
      if (step < totalSteps) {
        const slotToShow = availableSlots[step % availableSlots.length];
        setHighlightSlot(slotToShow);
        sfx.playRouletteTick(0.9 + (step / totalSteps) * 0.45);
        setTimeout(runTick, 55 + step * 14);
      } else {
        setHighlightSlot(targetSlot);
        sfx.playRewardFanfare(data.wonItem.rarity === 'mythic' || data.wonItem.rarity === 'legendary');
        setTimeout(() => {
          setWonPopup(data.wonItem);
          onProfileUpdate(data.profile);
          setSpinning(false);
        }, 260);
      }
    };
    runTick();
  };

  const handleOpenCrate = async (crateId: string, count: 1 | 10) => {
    sfx.playClick();
    const res = await fetch('/api/store/open-crate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ crateId, count }),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast(data.error || '開箱失敗');
      return;
    }
    sfx.playRewardFanfare(true);
    setCrateResults(data.results);
    onProfileUpdate(data.profile);
  };

  const handleBuyGoldItem = async (itemId: string) => {
    sfx.playClick();
    const res = await fetch('/api/store/buy-gold-item', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ itemId }),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast(data.error || '購買失敗');
      return;
    }
    sfx.playEquip();
    onProfileUpdate(data.profile);
    onToast(`購買成功！已將【${data.bought.name}】存入武器庫！`);
  };

  const handleUpgradeBp = async () => {
    sfx.playClick();
    const res = await fetch('/api/bp/upgrade', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) {
      onToast(data.error || '升級失敗');
      return;
    }
    sfx.playRewardFanfare(true);
    onProfileUpdate(data.profile);
    onToast('已成功解鎖《2024-S12 冰封聖地》高級通行證！');
  };

  const handleClaimBp = async (tier: number, track: 'free' | 'premium') => {
    sfx.playClick();
    const res = await fetch('/api/bp/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ tier, track }),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast(data.error || '領取失敗');
      return;
    }
    sfx.playRewardFanfare(false);
    onProfileUpdate(data.profile);
    onToast(`已領取通行證 Lv.${tier} 獎勵：【${data.claimedReward}】`);
  };

  const handleDailyCheckin = async () => {
    sfx.playClick();
    const res = await fetch('/api/events/checkin', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) {
      onToast(data.error || '已簽到');
      return;
    }
    sfx.playRewardFanfare(false);
    onProfileUpdate(data.profile);
    onToast('完成每日戰術報到！獲得 +400 金幣 與 +500 BP 經驗！');
  };

  const ownedIds = new Set(profile.inventory.map((i) => i.item_id));

  return (
    <div className="subscreen-overlay">
      <header className="subscreen-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            className="btn-ghost"
            onClick={() => {
              sfx.playClick();
              onClose();
            }}
          >
            <ArrowLeft size={17} /> 返回主大廳
          </button>

          <button className={section === 'draws' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSection('draws')}>
            <Sparkles size={16} /> 幸運轉盤 ({activeDraws.length})
          </button>
          <button className={section === 'bp' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSection('bp')}>
            <Crown size={16} /> BP 冰封聖地 ({profile.bpTier}/50)
          </button>
          <button className={section === 'store' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSection('store')}>
            <ShoppingBag size={16} /> 商店 (補給箱 / 金幣商店)
          </button>
          <button className={section === 'clan' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSection('clan')}>
            <Users size={16} /> 戰隊總部
          </button>
          <button className={section === 'events' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSection('events')}>
            <Flame size={16} /> 戰術活動
          </button>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <div className="currency-chip">
            <span style={{ color: 'var(--gold-primary)' }}>金幣</span> {profile.gold.toLocaleString()}
          </div>
          <div className="currency-chip">
            <span style={{ color: 'var(--ice-cyan)' }}>星幣</span> {profile.starCoins.toLocaleString()}
          </div>
        </div>
      </header>

      <div className="subscreen-body">
        {/* ================= 1. 幸運轉盤 (神化 / 雙傳奇回歸 / 典藏 / 傳奇) ================= */}
        {section === 'draws' && (
          <div className="lucky-draw-layout">
            <aside className="draw-pool-list">
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: 4 }}>
                當期開放轉盤（後台可隨時切換 89 池回歸）
              </div>
              {activeDraws.map((d) => (
                <button
                  key={d.id}
                  className={`draw-pool-item ${currentDraw?.id === d.id ? 'active' : ''}`}
                  onClick={() => {
                    sfx.playClick();
                    setSelectedDrawId(d.id);
                    setHighlightSlot(null);
                  }}
                >
                  <div style={{ display: 'flex', gap: 6, marginBottom: 4, flexWrap: 'wrap' }}>
                    <span className={`rarity-badge ${d.drawType === 'mythic' ? 'rarity-mythic' : 'rarity-legendary'}`}>
                      {d.drawType === 'mythic'
                        ? '神化'
                        : d.drawType === 'dual_legendary'
                        ? '雙傳奇回歸'
                        : d.drawType === 'archive'
                        ? `典藏 ${d.seasonTag || ''}`
                        : '傳奇'}
                    </span>
                    {d.collabTag && <span className="rarity-badge rarity-epic">{d.collabTag}</span>}
                  </div>
                  <div style={{ fontWeight: 900, fontSize: '0.96rem' }}>{d.featuredWeapon}</div>
                  {d.secondaryFeatured && (
                    <div style={{ fontSize: '0.8rem', color: 'var(--gold-bright)' }}>＋ {d.secondaryFeatured}</div>
                  )}
                </button>
              ))}
            </aside>

            {currentDraw ? (
              <section
                style={{
                  padding: 22,
                  background: 'var(--bg-panel-solid)',
                  border: '1px solid var(--line-strong)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                {/* 轉盤主視覺橫幅 */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1.2fr 1fr',
                    gap: 18,
                    padding: 18,
                    background: 'var(--bg-obsidian)',
                    border: '1px solid var(--line-subtle)',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                      <span className={`rarity-badge ${currentDraw.drawType === 'mythic' ? 'rarity-mythic' : 'rarity-legendary'}`}>
                        {currentDraw.title}
                      </span>
                      {currentDraw.collabTag && <span className="rarity-badge rarity-epic">{currentDraw.collabTag}</span>}
                    </div>
                    <h2 style={{ fontSize: '1.6rem', fontWeight: 900, marginBottom: 6 }}>
                      {currentDraw.featuredWeapon}
                      {currentDraw.secondaryFeatured ? ` ＆ ${currentDraw.secondaryFeatured}` : ''}
                    </h2>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                      【不重複保底機制】每抽中一格即永久鎖定不會重複抽到，抽滿 10 次必得神化/傳奇主武器與全套特戰獎勵！抽中武器可直接前往「武器庫」裝備。
                    </p>
                  </div>
                  <img
                    src={currentDraw.bannerImage}
                    alt={currentDraw.featuredWeapon}
                    style={{ width: '100%', height: 150, objectFit: 'cover', border: '1px solid var(--line-strong)' }}
                  />
                </div>

                {/* 10 格戰術輪盤 */}
                {(() => {
                  const obtained = profile.drawProgress[currentDraw.id] || [];
                  const remWeight = currentDraw.items
                    .filter((it) => !obtained.includes(it.slot))
                    .reduce((s, it) => s + it.weight, 0);
                  const isFinished = obtained.length >= 10;
                  const nextPrice = currentDraw.prices[obtained.length] ?? 0;

                  return (
                    <>
                      <div className="roulette-grid">
                        {currentDraw.items.map((item) => {
                          const isObtained = obtained.includes(item.slot);
                          const isHighlighting = highlightSlot === item.slot;
                          const prob = isObtained || remWeight === 0 ? 0 : ((item.weight / remWeight) * 100).toFixed(2);
                          return (
                            <div
                              key={item.slot}
                              className={`roulette-slot ${isObtained ? 'obtained' : ''} ${isHighlighting ? 'highlighting' : ''}`}
                              style={{
                                borderColor:
                                  item.rarity === 'mythic'
                                    ? 'var(--mythic-red)'
                                    : item.rarity === 'legendary'
                                    ? 'var(--gold-primary)'
                                    : undefined,
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span className={`rarity-badge rarity-${item.rarity}`}>
                                  {item.rarity === 'mythic' ? '神化大獎' : item.rarity === 'legendary' ? '傳奇大獎' : '史詩'}
                                </span>
                                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'var(--font-tactical)' }}>
                                  {isObtained ? '已獲得' : `${prob}%`}
                                </span>
                              </div>
                              <div style={{ fontWeight: 800, fontSize: '0.9rem', marginTop: 10 }}>{item.name}</div>
                              {isObtained && (
                                <div style={{ fontSize: '0.76rem', color: '#6ee7b7', marginTop: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <Check size={14} /> 已入庫
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div
                        style={{
                          marginTop: 20,
                          paddingTop: 16,
                          borderTop: '1px solid var(--line-subtle)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 12,
                        }}
                      >
                        <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                          本池收集進度：<strong style={{ color: '#fff' }}>{obtained.length} / 10</strong>
                        </div>

                        {isFinished ? (
                          <button className="btn-tactical" disabled>
                            ★ 已全數抽齊本轉盤所有大獎
                          </button>
                        ) : (
                          <button
                            id="spin-lucky-draw-btn"
                            className="btn-tactical"
                            disabled={spinning}
                            style={{ padding: '13px 34px', fontSize: '1.06rem' }}
                            onClick={handleSpinDraw}
                          >
                            <Sparkles size={18} />
                            {spinning ? '輪盤鎖定運算中...' : `進行第 ${obtained.length + 1} 抽（花費 ${nextPrice} 星幣）`}
                          </button>
                        )}
                      </div>
                    </>
                  );
                })()}
              </section>
            ) : (
              <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-secondary)' }}>
                目前無開放中之轉盤，請從管理員營運後台開啟任一轉盤回歸。
              </div>
            )}
          </div>
        )}

        {/* ================= 2. 商店 (18 款綜合補給箱 & 5 大金幣商店) ================= */}
        {section === 'store' && (
          <div>
            <div style={{ display: 'flex', gap: 10, marginBottom: 18 }}>
              <button className={storeTab === 'crates' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setStoreTab('crates')}>
                <Box size={16} /> 綜合補給箱 ({bootstrap.activeCrates.length} 款上架中)
              </button>
              <button className={storeTab === 'gold' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setStoreTab('gold')}>
                <ShoppingBag size={16} /> 金幣免費直購商店 (5 大主題系列)
              </button>
            </div>

            {storeTab === 'crates' ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
                {bootstrap.activeCrates.map((crate) => (
                  <div key={crate.id} style={{ padding: 18, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                        <h3 style={{ fontSize: '1.1rem', fontWeight: 900 }}>{crate.name}</h3>
                        {crate.collabTag && <span className="rarity-badge rarity-epic">{crate.collabTag}</span>}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: 10 }}>主打大獎內容：</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {crate.featuredRewards.map((r) => (
                          <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', padding: '5px 8px', background: 'var(--bg-obsidian)' }}>
                            <span>{r.name}</span>
                            <span className={`rarity-badge rarity-${r.rarity}`}>{r.rarity === 'legendary' ? '傳奇' : '史詩'}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: 8 }}>
                      <button className="btn-ghost" onClick={() => handleOpenCrate(crate.id, 1)}>
                        單抽 ({crate.priceStarCoins} 星幣)
                      </button>
                      <button className="btn-tactical" onClick={() => handleOpenCrate(crate.id, 10)}>
                        十連開箱 ({crate.tenPullPrice} 星幣)
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
                {bootstrap.activeGoldStore.map((series) => (
                  <section key={series.id} style={{ padding: 18, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)' }}>
                    <h3 style={{ fontSize: '1.12rem', fontWeight: 900, color: 'var(--gold-bright)', marginBottom: 12 }}>
                      【{series.seriesName}】金幣限定主題系列
                    </h3>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 14 }}>
                      {series.items.map((it) => {
                        const owned = ownedIds.has(it.id);
                        return (
                          <div key={it.id} style={{ padding: 14, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                              <strong>{it.name}</strong>
                              <span className={`rarity-badge rarity-${it.rarity}`}>{it.rarity === 'epic' ? '史詩' : '精良'}</span>
                            </div>
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: 12 }}>
                              適用槍械：{it.baseWeapon}
                            </div>
                            <button
                              className={owned ? 'btn-ghost' : 'btn-tactical'}
                              disabled={owned}
                              style={{ width: '100%' }}
                              onClick={() => handleBuyGoldItem(it.id)}
                            >
                              {owned ? '✓ 已擁有' : `${it.priceGold.toLocaleString()} 金幣購買`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= 3. BP 通行證：2024-S12 冰封聖地 (滿級 50) ================= */}
        {section === 'bp' && (
          <div>
            <div
              style={{
                padding: 20,
                background: 'linear-gradient(90deg, hsla(196, 75%, 16%, 0.92), var(--bg-panel-solid))',
                border: '1px solid var(--ice-cyan)',
                marginBottom: 20,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 14,
              }}
            >
              <div>
                <div style={{ fontSize: '0.82rem', color: 'var(--ice-cyan)', fontWeight: 800 }}>
                  BATTLE PASS // {bootstrap.battlePass.seasonId}
                </div>
                <h2 style={{ fontSize: '1.6rem', fontWeight: 900 }}>《{bootstrap.battlePass.title}》賽季通行證</h2>
                <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                  目前階級進度：<strong style={{ color: 'var(--gold-bright)', fontSize: '1.1rem' }}>{profile.bpTier} / 50</strong>（完成任意模式對戰結算或每日簽到即可升級！）
                </div>
              </div>

              {profile.bpPremium ? (
                <div className="rarity-badge rarity-legendary" style={{ padding: '10px 18px', fontSize: '0.9rem' }}>
                  ★ 高級通行證已啟用
                </div>
              ) : (
                <button className="btn-tactical" onClick={handleUpgradeBp}>
                  <Crown size={17} /> 花費 {bootstrap.battlePass.premiumPriceStarCoins} 星幣解鎖高級通行證
                </button>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12 }}>
              {bootstrap.battlePass.tiers.map((t) => {
                const reached = profile.bpTier >= t.tier;
                const freeClaimed = profile.bpClaimed.free.includes(t.tier);
                const premClaimed = profile.bpClaimed.premium.includes(t.tier);
                return (
                  <div
                    key={t.tier}
                    style={{
                      padding: 14,
                      background: reached ? 'var(--bg-panel-solid)' : 'hsla(215, 24%, 9%, 0.7)',
                      border: reached ? '1px solid var(--gold-primary)' : '1px solid var(--line-subtle)',
                    }}
                  >
                    <div style={{ fontFamily: 'var(--font-tactical)', fontWeight: 800, fontSize: '1rem', color: reached ? 'var(--gold-bright)' : 'var(--text-muted)', marginBottom: 10 }}>
                      TIER {t.tier} {t.tier === 50 && '★ MAX'}
                    </div>

                    {/* 免費獎勵 */}
                    <div style={{ padding: 9, background: 'var(--bg-obsidian)', marginBottom: 8 }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>免費獎勵</div>
                      <div style={{ fontSize: '0.85rem', fontWeight: 700, margin: '4px 0 8px' }}>{t.freeReward.label}</div>
                      <button
                        className={reached && !freeClaimed ? 'btn-tactical' : 'btn-ghost'}
                        disabled={!reached || freeClaimed}
                        style={{ width: '100%', padding: '5px 8px', fontSize: '0.78rem' }}
                        onClick={() => handleClaimBp(t.tier, 'free')}
                      >
                        {freeClaimed ? '已領取' : reached ? '領取' : '未達等級'}
                      </button>
                    </div>

                    {/* 高級通行證獎勵 */}
                    <div style={{ padding: 9, background: 'hsla(43, 85%, 20%, 0.16)', border: '1px solid hsla(43, 90%, 52%, 0.25)' }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--gold-bright)' }}>高級通行證</div>
                      <div style={{ fontSize: '0.85rem', fontWeight: 800, margin: '4px 0 8px' }}>{t.premiumReward.label}</div>
                      <button
                        className={reached && profile.bpPremium && !premClaimed ? 'btn-tactical' : 'btn-ghost'}
                        disabled={!reached || !profile.bpPremium || premClaimed}
                        style={{ width: '100%', padding: '5px 8px', fontSize: '0.78rem' }}
                        onClick={() => handleClaimBp(t.tier, 'premium')}
                      >
                        {premClaimed ? '已領取' : !profile.bpPremium ? '需高級版' : reached ? '領取獎勵' : '未達等級'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= 4. 戰隊總部 ================= */}
        {section === 'clan' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 22 }}>
            {profile.clan ? (
              <section style={{ padding: 22, background: 'var(--bg-panel-solid)', border: '1px solid var(--gold-primary)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <div>
                    <span className="rarity-badge rarity-legendary">[{profile.clan.tag}]</span>
                    <h2 style={{ fontSize: '1.4rem', fontWeight: 900, marginTop: 6 }}>{profile.clan.name}</h2>
                  </div>
                  <button
                    className="btn-ghost"
                    onClick={async () => {
                      const res = await fetch('/api/clans/leave', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
                      const data = await res.json();
                      if (res.ok) {
                        onProfileUpdate(data.profile);
                        onToast('已退出戰隊');
                      }
                    }}
                  >
                    退出戰隊
                  </button>
                </div>
                <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: 18 }}>公告：{profile.clan.notice}</p>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: 10 }}>戰隊成員名冊 ({profile.clan.members.length} 人)</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {profile.clan.members.map((m) => (
                    <div key={m.id} style={{ padding: '10px 12px', background: 'var(--bg-obsidian)', display: 'flex', justifyContent: 'space-between' }}>
                      <strong>{m.nickname} (Lv.{m.level})</strong>
                      <span style={{ color: 'var(--gold-bright)' }}>排位積分 {m.rank_points}</span>
                    </div>
                  ))}
                </div>
              </section>
            ) : (
              <section style={{ padding: 22, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)' }}>
                <h2 style={{ fontSize: '1.1rem', fontWeight: 900, marginBottom: 12 }}>創立新戰隊（花費 1,000 金幣）</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <input
                    placeholder="戰隊名稱（如：暗影特遣隊）"
                    value={newClanName}
                    onChange={(e) => setNewClanName(e.target.value)}
                    style={{ padding: 10, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                  <input
                    placeholder="戰隊簡稱標籤（最多5字，如：SHDW）"
                    value={newClanTag}
                    onChange={(e) => setNewClanTag(e.target.value)}
                    style={{ padding: 10, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                  <input
                    placeholder="戰隊宣言公告"
                    value={newClanNotice}
                    onChange={(e) => setNewClanNotice(e.target.value)}
                    style={{ padding: 10, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                  <button
                    className="btn-tactical"
                    onClick={async () => {
                      const res = await fetch('/api/clans/create', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                        body: JSON.stringify({ name: newClanName, tag: newClanTag, notice: newClanNotice }),
                      });
                      const data = await res.json();
                      if (!res.ok) onToast(data.error || '建立失敗');
                      else {
                        onProfileUpdate(data.profile);
                        onToast('戰隊創立成功！');
                      }
                    }}
                  >
                    立即創立戰隊
                  </button>
                </div>
              </section>
            )}

            <section style={{ padding: 22, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)' }}>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 900, marginBottom: 12 }}>全服招募中戰隊列表</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {clanList.map((c) => (
                  <div key={c.id} style={{ padding: 14, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 900 }}>
                        [{c.tag}] {c.name}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        隊長：{c.leader_name} ｜ 成員：{c.member_count} 人
                      </div>
                    </div>
                    {profile.clanId !== c.id && (
                      <button
                        className="btn-tactical"
                        onClick={async () => {
                          const res = await fetch('/api/clans/join', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                            body: JSON.stringify({ clanId: c.id }),
                          });
                          const data = await res.json();
                          if (res.ok) {
                            onProfileUpdate(data.profile);
                            onToast(`已加入戰隊【${c.name}】！`);
                          }
                        }}
                      >
                        申請加入
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* ================= 5. 戰術活動中心 ================= */}
        {section === 'events' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
            <div style={{ padding: 22, background: 'var(--bg-panel-solid)', border: '1px solid var(--gold-primary)' }}>
              <Gift size={28} color="var(--gold-primary)" style={{ marginBottom: 10 }} />
              <h3 style={{ fontSize: '1.2rem', fontWeight: 900, marginBottom: 6 }}>每日特戰簽到補給</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: 18 }}>
                每日登入《{bootstrap.gameConfig.gameTitle}》簽到，立即領取 400 金幣與 500 通行證經驗值！
              </p>
              <button className="btn-tactical" onClick={handleDailyCheckin}>
                領取今日簽到獎勵 (+400 金幣)
              </button>
            </div>

            <div style={{ padding: 22, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)' }}>
              <Trophy size={28} color="var(--ice-cyan)" style={{ marginBottom: 10 }} />
              <h3 style={{ fontSize: '1.2rem', fontWeight: 900, marginBottom: 6 }}>賽季生涯作戰統計</h3>
              <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
                <div>累積出戰場次：<strong style={{ color: '#fff' }}>{profile.matches} 場</strong></div>
                <div>累積勝利場次：<strong style={{ color: 'var(--gold-bright)' }}>{profile.wins} 勝</strong></div>
                <div>生涯總擊殺數：<strong style={{ color: '#fff' }}>{profile.kills} 人</strong></div>
                <div>目前排位階級：<strong style={{ color: profile.rankTier.color }}>{profile.rankTier.name}</strong></div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 轉盤抽中大獎彈窗 */}
      {wonPopup && (
        <div className="modal-backdrop" onClick={() => setWonPopup(null)}>
          <div className="modal-card" style={{ maxWidth: 440, textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <span className={`rarity-badge rarity-${wonPopup.rarity}`} style={{ fontSize: '0.85rem', padding: '4px 14px' }}>
              {wonPopup.rarity === 'mythic' ? '★ 神化至臻獲得 ★' : wonPopup.rarity === 'legendary' ? '★ 傳奇武器獲得 ★' : '戰備獲得'}
            </span>
            <h2 style={{ fontSize: '1.6rem', fontWeight: 900, margin: '14px 0 8px', color: 'var(--gold-bright)' }}>
              {wonPopup.name}
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: 20 }}>
              已自動存入您的帳號倉庫！若為武器或角色造型，可立即前往「武器庫 / 角色」裝備展示於主大廳。
            </p>
            <button className="btn-tactical" style={{ width: '100%' }} onClick={() => setWonPopup(null)}>
              確認收下
            </button>
          </div>
        </div>
      )}

      {/* 補給箱開箱結果彈窗 */}
      {crateResults && (
        <div className="modal-backdrop" onClick={() => setCrateResults(null)}>
          <div className="modal-card" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 900, marginBottom: 14, color: 'var(--gold-bright)' }}>
              補給箱開啟結果
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 18 }}>
              {crateResults.map((r, i) => (
                <div key={i} style={{ padding: '8px 12px', background: 'var(--bg-obsidian)', display: 'flex', justifyContent: 'space-between' }}>
                  <span>{r.name}</span>
                  <span className={`rarity-badge rarity-${r.rarity}`}>{r.rarity}</span>
                </div>
              ))}
            </div>
            <button className="btn-tactical" style={{ width: '100%' }} onClick={() => setCrateResults(null)}>
              確認
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
