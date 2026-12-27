import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  Crosshair,
  Flame,
  Lock,
  Play,
  Radar,
  ShieldAlert,
  Skull,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { sfx } from '../utils/sound.ts';
import { getMapImage, getModeDescription } from '../data/visualCatalog.ts';
import type { BootstrapData, UserProfile } from '../types.ts';

interface Props {
  modeType: 'mp' | 'br' | 'pve' | 'story';
  bootstrap: BootstrapData;
  profile: UserProfile;
  token: string;
  onClose: () => void;
  onProfileUpdate: (p: UserProfile) => void;
  onActivityChange: (act: string) => void;
}

interface SettlementResult {
  isVictory: boolean;
  isMvp: boolean;
  category: string;
  subMode: string;
  mapName: string;
  kills: number;
  deaths: number;
  assists: number;
  earnedGold: number;
  firstClearBonus: number;
  earnedXp: number;
  earnedBpXp: number;
  rankDelta: number;
  oldRank: string;
  newRank: string;
  rankUp: boolean;
}

export default function ModeAndMatchScreen({
  modeType,
  bootstrap,
  profile,
  token,
  onClose,
  onProfileUpdate,
  onActivityChange,
}: Props) {
  // 多人模式選項
  const [isRanked, setIsRanked] = useState<boolean>(modeType === 'mp' || modeType === 'br');
  const [mpGroup, setMpGroup] = useState<'core' | 'ltm' | 'practice'>('core');
  const [selectedMpMode, setSelectedMpMode] = useState<string>(bootstrap.modes.multiplayer.coreModes[0] || '經典爆破');
  const [selectedMpMap, setSelectedMpMap] = useState<string>(bootstrap.modes.multiplayer.coreMaps[0] || '隨機');

  // 戰場模式選項
  const [brSubIdx, setBrSubIdx] = useState<number>(0);
  const brSub = bootstrap.modes.battleRoyale.subModes[brSubIdx] || bootstrap.modes.battleRoyale.subModes[0];
  const [brTeamSize, setBrTeamSize] = useState<string>(brSub?.teamSizes[3] || brSub?.teamSizes[0] || '1人');
  const [brRule, setBrRule] = useState<string>(brSub?.rules[0] || '經典');
  const [brMap, setBrMap] = useState<string>(brSub?.maps[0] || '焦土戰線');

  // 打怪模式選項
  const [pveMode, setPveMode] = useState<string>(bootstrap.modes.pveMonster.modes[0] || '無盡模式');
  const [pveSize, setPveSize] = useState<string>(bootstrap.modes.pveMonster.teamSizes[3] || bootstrap.modes.pveMonster.teamSizes[0] || '四人');
  const [pveLayer, setPveLayer] = useState<string>(bootstrap.modes.pveMonster.layers[0] || '基礎層');
  const [pveDiff, setPveDiff] = useState<string>(bootstrap.modes.pveMonster.difficulties[2] || bootstrap.modes.pveMonster.difficulties[0] || '普通');

  // 劇情模式獨立戰役與章節選擇
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(bootstrap.modes.storyCampaigns[0]?.id || '');
  const activeCampaign =
    bootstrap.modes.storyCampaigns.find((c) => c.id === selectedCampaignId) || bootstrap.modes.storyCampaigns[0];
  const clearedChap = activeCampaign ? profile.storyProgress[activeCampaign.id] || 0 : 0;
  const [selectedChapterNum, setSelectedChapterNum] = useState<number>(
    activeCampaign?.chapters.length ? Math.min(activeCampaign.chapters.length, clearedChap + 1) : 1
  );

  // 配對狀態 (選項 A: 配對讀秒->找到對手; 選項 B: 進入模擬對戰結算)
  const [matchPhase, setMatchPhase] = useState<'idle' | 'searching' | 'found' | 'settled'>('idle');
  const [queueSeconds, setQueueSeconds] = useState(0);
  const [settlement, setSettlement] = useState<SettlementResult | null>(null);
  const [settling, setSettling] = useState(false);

  const activeLimitedModes = bootstrap.gameConfig.limitedModes.filter((m) => m.active);
  const activeLimitedMaps = bootstrap.gameConfig.limitedMaps.filter((m) => m.active);

  useEffect(() => {
    const names = { mp: '多人模式準備中', br: '戰場模式準備中', pve: '打怪模式準備中', story: '劇情戰役整備中' };
    onActivityChange(names[modeType]);
    return () => onActivityChange('大廳待命中');
  }, [modeType]);

  useEffect(() => {
    const sub = bootstrap.modes.battleRoyale.subModes[brSubIdx];
    if (sub) {
      setBrTeamSize(sub.teamSizes[0]);
      setBrRule(sub.rules[0]);
      setBrMap(sub.maps[0]);
    }
  }, [brSubIdx]);

  useEffect(() => {
    const c = bootstrap.modes.storyCampaigns.find((x) => x.id === selectedCampaignId);
    if (c) {
      const cl = profile.storyProgress[c.id] || 0;
      setSelectedChapterNum(Math.min(c.chapters.length, cl + 1));
    }
  }, [selectedCampaignId]);

  // 配對計時模擬：讀秒 3 秒後自動鎖定對手進入 Phase A 完成畫面
  useEffect(() => {
    if (matchPhase !== 'searching') return;
    setQueueSeconds(1);
    onActivityChange('戰術配對搜尋中...');
    const interval = setInterval(() => {
      setQueueSeconds((prev) => {
        const next = prev + 1;
        sfx.playRouletteTick(0.85);
        if (next >= 3) {
          clearInterval(interval);
          sfx.playAlert();
          setMatchPhase('found');
          onActivityChange('已鎖定戰局・準備部署');
        }
        return next;
      });
    }, 850);
    return () => clearInterval(interval);
  }, [matchPhase]);

  const getSummaryLabels = () => {
    if (modeType === 'mp') {
      return {
        subMode: `${isRanked ? '[排位] ' : ''}${selectedMpMode}`,
        mapName: selectedMpMap,
      };
    }
    if (modeType === 'br') {
      return {
        subMode: `${isRanked ? '[排位] ' : ''}${brSub.name} (${brRule} / ${brTeamSize})`,
        mapName: brMap,
      };
    }
    if (modeType === 'pve') {
      return {
        subMode: `${pveMode} (${pveSize} / ${pveDiff})`,
        mapName: pveLayer,
      };
    }
    const chap = activeCampaign.chapters.find((ch) => ch.num === selectedChapterNum) || activeCampaign.chapters[0];
    return {
      subMode: `劇情戰役：${activeCampaign.title}`,
      mapName: `第 ${chap.num} 章〈${chap.title}〉`,
    };
  };

  const handleStartMatch = () => {
    sfx.playEquip();
    setSettlement(null);
    setMatchPhase('searching');
  };

  const handleSimulateSettlement = async () => {
    sfx.playClick();
    setSettling(true);
    const { subMode, mapName } = getSummaryLabels();
    try {
      const res = await fetch('/api/match/simulate-settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          category: modeType,
          subMode,
          mapName,
          isRanked: (modeType === 'mp' || modeType === 'br') && isRanked,
          campaignId: modeType === 'story' ? activeCampaign.id : undefined,
          chapterNum: modeType === 'story' ? selectedChapterNum : undefined,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        sfx.playRewardFanfare(data.settlement.isVictory);
        setSettlement(data.settlement);
        onProfileUpdate(data.profile);
        setMatchPhase('settled');
      }
    } finally {
      setSettling(false);
    }
  };

  const currentLoadout = profile.loadouts[profile.activeLoadoutIdx] || profile.loadouts[0];
  const headerTitles = {
    mp: { title: '多人對戰模式準備室', icon: <Swords size={22} color="var(--gold-primary)" /> },
    br: { title: '戰場生存大逃殺準備室', icon: <Crosshair size={22} color="var(--desert-amber)" /> },
    pve: { title: '異變打怪模式戰術室', icon: <Skull size={22} color="var(--tactical-green)" /> },
    story: { title: '獨立劇情戰役指揮中心', icon: <BookOpen size={22} color="var(--mythic-red)" /> },
  }[modeType];

  return (
    <div className="subscreen-overlay">
      <header className="subscreen-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button
            className="btn-ghost"
            onClick={() => {
              sfx.playClick();
              onClose();
            }}
          >
            <ArrowLeft size={17} /> 返回主大廳
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            {headerTitles.icon}
            <h1 style={{ fontSize: '1.22rem', fontWeight: 900, letterSpacing: '0.05em' }}>{headerTitles.title}</h1>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            出戰配裝：<strong style={{ color: 'var(--gold-bright)' }}>{currentLoadout?.primarySkin || currentLoadout?.primaryWeapon}</strong>
          </div>
          <div
            style={{
              padding: '5px 12px',
              background: 'hsla(215, 22%, 16%, 0.9)',
              border: '1px solid var(--line-strong)',
              fontSize: '0.84rem',
              fontWeight: 800,
              color: profile.rankTier.color,
            }}
          >
            目前排位：{profile.rankTier.name} ({profile.rankPoints} 分)
          </div>
        </div>
      </header>

      <div className="subscreen-body" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* ================= 1. 多人模式獨立介面 ================= */}
        {modeType === 'mp' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: 22 }}>
            <section style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 900 }}>步驟 1：選擇對戰性質與玩法</h2>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className={isRanked ? 'btn-tactical' : 'btn-ghost'}
                    onClick={() => {
                      sfx.playClick();
                      setIsRanked(true);
                      if (mpGroup === 'practice') {
                        setMpGroup('core');
                        setSelectedMpMode(bootstrap.modes.multiplayer.coreModes[0]);
                      }
                    }}
                  >
                    <Trophy size={15} /> 排位計分賽
                  </button>
                  <button
                    className={!isRanked ? 'btn-tactical' : 'btn-ghost'}
                    onClick={() => {
                      sfx.playClick();
                      setIsRanked(false);
                    }}
                  >
                    一般休閒對戰
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
                <button
                  className={mpGroup === 'core' ? 'btn-tactical' : 'btn-ghost'}
                  onClick={() => {
                    sfx.playClick();
                    setMpGroup('core');
                    setSelectedMpMode(bootstrap.modes.multiplayer.coreModes[0]);
                  }}
                >
                  常駐核心玩法 ({bootstrap.modes.multiplayer.coreModes.length})
                </button>
                <button
                  className={mpGroup === 'ltm' ? 'btn-tactical' : 'btn-ghost'}
                  onClick={() => {
                    sfx.playClick();
                    setMpGroup('ltm');
                    if (activeLimitedModes[0]) setSelectedMpMode(activeLimitedModes[0].name);
                  }}
                >
                  <Flame size={15} /> 限時特別模式 ({activeLimitedModes.length})
                </button>
                {!isRanked && (
                  <button
                    className={mpGroup === 'practice' ? 'btn-tactical' : 'btn-ghost'}
                    onClick={() => {
                      sfx.playClick();
                      setMpGroup('practice');
                      setSelectedMpMode(bootstrap.modes.multiplayer.practiceModes[0]);
                    }}
                  >
                    訓練與自訂房 (3)
                  </button>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(135px, 1fr))', gap: 10 }}>
                {mpGroup === 'core' &&
                  bootstrap.modes.multiplayer.coreModes.map((m) => (
                    <button
                      key={m}
                      className={selectedMpMode === m ? 'btn-tactical' : 'btn-ghost'}
                      onClick={() => {
                        sfx.playClick();
                        setSelectedMpMode(m);
                      }}
                    >
                      {m}
                    </button>
                  ))}
                {mpGroup === 'ltm' &&
                  (activeLimitedModes.length > 0 ? (
                    activeLimitedModes.map((m) => (
                      <button
                        key={m.id}
                        className={selectedMpMode === m.name ? 'btn-tactical' : 'btn-ghost'}
                        onClick={() => {
                          sfx.playClick();
                          setSelectedMpMode(m.name);
                        }}
                      >
                        ★ {m.name}
                      </button>
                    ))
                  ) : (
                    <div style={{ gridColumn: '1 / -1', color: 'var(--text-secondary)', padding: 16 }}>
                      目前無開放中的限時模式（管理員可於營運後台一鍵開啟）。
                    </div>
                  ))}
                {mpGroup === 'practice' &&
                  bootstrap.modes.multiplayer.practiceModes.map((m) => (
                    <button
                      key={m}
                      className={selectedMpMode === m ? 'btn-tactical' : 'btn-ghost'}
                      onClick={() => {
                        sfx.playClick();
                        setSelectedMpMode(m);
                      }}
                    >
                      {m}
                    </button>
                  ))}
              </div>

              {/* 模式詳細說明 */}
              <div
                style={{
                  marginTop: 14,
                  padding: '12px 14px',
                  background: 'rgba(10, 14, 20, 0.85)',
                  border: '1px solid rgba(242, 201, 41, 0.35)',
                  borderLeft: '3px solid #f2c929',
                }}
              >
                <div style={{ fontSize: '0.78rem', fontWeight: 900, color: '#f2c929', marginBottom: 4 }}>
                  模式說明：{selectedMpMode}
                </div>
                <div style={{ fontSize: '0.82rem', color: '#cbd5e1', lineHeight: 1.55 }}>
                  {getModeDescription(selectedMpMode, bootstrap.gameConfig.modeDescriptions?.[selectedMpMode])}
                </div>
              </div>
            </section>

            <section style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20 }}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 900, marginBottom: 12 }}>
                步驟 2：選擇作戰地圖（含開放中之限時節慶地圖）
              </h2>
              <div style={{ position: 'relative', height: 118, marginBottom: 12, border: '1px solid var(--gold-bright)', overflow: 'hidden' }}>
                <img
                  src={getMapImage(selectedMpMap, bootstrap.gameConfig.mapImages)}
                  alt={selectedMpMap}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'linear-gradient(0deg, rgba(8,12,18,0.88) 0%, rgba(8,12,18,0.12) 60%)',
                    display: 'flex',
                    alignItems: 'flex-end',
                    justifyContent: 'space-between',
                    padding: '10px 14px',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.68rem', color: '#f2c929', fontWeight: 800 }}>目前已選擇地圖</div>
                    <div style={{ fontSize: '1.08rem', fontWeight: 900, color: '#fff' }}>{selectedMpMap}</div>
                  </div>
                  <span style={{ fontSize: '0.76rem', color: '#cbd5e1' }}>{selectedMpMode}</span>
                </div>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(126px, 1fr))',
                  gap: 8,
                  maxHeight: 270,
                  overflowY: 'auto',
                  paddingRight: 4,
                }}
              >
                {activeLimitedMaps.map((lm) => {
                  const sel = selectedMpMap === lm.name;
                  return (
                    <button
                      key={lm.id}
                      type="button"
                      onClick={() => {
                        sfx.playClick();
                        setSelectedMpMap(lm.name);
                      }}
                      style={{
                        position: 'relative',
                        height: 68,
                        padding: 0,
                        overflow: 'hidden',
                        border: sel ? '2px solid #f2c929' : '1px solid rgba(56,189,248,0.55)',
                        background: '#0b1016',
                        cursor: 'pointer',
                      }}
                    >
                      <img
                        src={getMapImage(lm.name, bootstrap.gameConfig.mapImages)}
                        alt={lm.name}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', opacity: sel ? 1 : 0.72 }}
                      />
                      <span
                        style={{
                          position: 'absolute',
                          inset: 'auto 0 0 0',
                          padding: '3px 6px',
                          background: 'linear-gradient(0deg, rgba(6,10,16,0.92), transparent)',
                          color: '#7dd3fc',
                          fontSize: '0.74rem',
                          fontWeight: 800,
                          textAlign: 'left',
                        }}
                      >
                        ❄ {lm.name}
                      </span>
                    </button>
                  );
                })}
                {bootstrap.modes.multiplayer.coreMaps.map((map) => {
                  const sel = selectedMpMap === map;
                  return (
                    <button
                      key={map}
                      type="button"
                      onClick={() => {
                        sfx.playClick();
                        setSelectedMpMap(map);
                      }}
                      style={{
                        position: 'relative',
                        height: 68,
                        padding: 0,
                        overflow: 'hidden',
                        border: sel ? '2px solid #f2c929' : '1px solid var(--line-subtle)',
                        background: '#0b1016',
                        cursor: 'pointer',
                      }}
                    >
                      <img
                        src={getMapImage(map, bootstrap.gameConfig.mapImages)}
                        alt={map}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', opacity: sel ? 1 : 0.72 }}
                      />
                      <span
                        style={{
                          position: 'absolute',
                          inset: 'auto 0 0 0',
                          padding: '3px 6px',
                          background: 'linear-gradient(0deg, rgba(6,10,16,0.92), transparent)',
                          color: sel ? '#f2c929' : '#fff',
                          fontSize: '0.74rem',
                          fontWeight: 800,
                          textAlign: 'left',
                        }}
                      >
                        {map}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ================= 2. 戰場模式獨立介面 ================= */}
        {modeType === 'br' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
            <section style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 900 }}>戰場大行動分類</h2>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className={isRanked ? 'btn-tactical' : 'btn-ghost'} onClick={() => setIsRanked(true)}>
                    排位生存
                  </button>
                  <button className={!isRanked ? 'btn-tactical' : 'btn-ghost'} onClick={() => setIsRanked(false)}>
                    一般匹配
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {bootstrap.modes.battleRoyale.subModes.map((sm, idx) => (
                  <button
                    key={sm.id}
                    className={brSubIdx === idx ? 'btn-tactical' : 'btn-ghost'}
                    style={{ padding: '16px 18px', justifyContent: 'space-between', fontSize: '1.04rem' }}
                    onClick={() => {
                      sfx.playClick();
                      setBrSubIdx(idx);
                    }}
                  >
                    <span>{sm.name}</span>
                    <span style={{ fontSize: '0.8rem', opacity: 0.85 }}>地圖：{sm.maps.join(' / ')}</span>
                  </button>
                ))}
              </div>
            </section>

            <section style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20 }}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 900, marginBottom: 14 }}>戰術編制、規則與空投戰區</h2>

              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 8 }}>小隊人數編制：</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {brSub.teamSizes.map((sz) => (
                    <button
                      key={sz}
                      className={brTeamSize === sz ? 'btn-tactical' : 'btn-ghost'}
                      onClick={() => {
                        sfx.playClick();
                        setBrTeamSize(sz);
                      }}
                    >
                      <Users size={14} /> {sz}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 8 }}>戰場模式機制：</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {brSub.rules.map((r) => (
                    <button
                      key={r}
                      className={brRule === r ? 'btn-tactical' : 'btn-ghost'}
                      onClick={() => {
                        sfx.playClick();
                        setBrRule(r);
                      }}
                    >
                      {r}模式
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 8 }}>選擇部署戰區地圖：</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 10 }}>
                  {brSub.maps.map((mp) => {
                    const sel = brMap === mp;
                    return (
                      <button
                        key={mp}
                        type="button"
                        onClick={() => {
                          sfx.playClick();
                          setBrMap(mp);
                        }}
                        style={{
                          position: 'relative',
                          height: 92,
                          padding: 0,
                          overflow: 'hidden',
                          border: sel ? '2px solid #f2c929' : '1px solid var(--line-subtle)',
                          background: '#0b1016',
                          cursor: 'pointer',
                        }}
                      >
                        <img
                          src={getMapImage(mp, bootstrap.gameConfig.mapImages)}
                          alt={mp}
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', opacity: sel ? 1 : 0.72 }}
                        />
                        <span
                          style={{
                            position: 'absolute',
                            inset: 'auto 0 0 0',
                            padding: '5px 8px',
                            background: 'linear-gradient(0deg, rgba(6,10,16,0.92), transparent)',
                            color: sel ? '#f2c929' : '#fff',
                            fontSize: '0.82rem',
                            fontWeight: 900,
                            textAlign: 'left',
                          }}
                        >
                          {mp}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                style={{
                  marginTop: 14,
                  padding: '12px 14px',
                  background: 'rgba(10, 14, 20, 0.85)',
                  border: '1px solid rgba(242, 201, 41, 0.35)',
                  borderLeft: '3px solid #f2c929',
                }}
              >
                <div style={{ fontSize: '0.78rem', fontWeight: 900, color: '#f2c929', marginBottom: 4 }}>
                  戰場模式說明：{brSub.name}
                </div>
                <div style={{ fontSize: '0.82rem', color: '#cbd5e1', lineHeight: 1.55 }}>
                  {getModeDescription(brSub.name, bootstrap.gameConfig.modeDescriptions?.[brSub.name])}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ================= 3. 打怪模式獨立介面 ================= */}
        {modeType === 'pve' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
            <section style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20 }}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 900, marginBottom: 12 }}>玩法與突擊隊人數（1 ~ 6 人）</h2>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 18 }}>
                {bootstrap.modes.pveMonster.modes.map((m) => (
                  <button
                    key={m}
                    className={pveMode === m ? 'btn-tactical' : 'btn-ghost'}
                    onClick={() => {
                      sfx.playClick();
                      setPveMode(m);
                    }}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div
                style={{
                  marginBottom: 16,
                  padding: '10px 12px',
                  background: 'rgba(10, 14, 20, 0.85)',
                  border: '1px solid rgba(242, 201, 41, 0.35)',
                  borderLeft: '3px solid #f2c929',
                }}
              >
                <div style={{ fontSize: '0.76rem', fontWeight: 900, color: '#f2c929', marginBottom: 3 }}>
                  模式說明：{pveMode}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#cbd5e1', lineHeight: 1.5 }}>
                  {getModeDescription(pveMode, bootstrap.gameConfig.modeDescriptions?.[pveMode])}
                </div>
              </div>

              <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: 8 }}>出戰人數設定：</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 18 }}>
                {bootstrap.modes.pveMonster.teamSizes.map((sz) => (
                  <button
                    key={sz}
                    className={pveSize === sz ? 'btn-tactical' : 'btn-ghost'}
                    onClick={() => {
                      sfx.playClick();
                      setPveSize(sz);
                    }}
                  >
                    {sz}小隊
                  </button>
                ))}
              </div>

              <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: 8 }}>威脅難度等級：</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {bootstrap.modes.pveMonster.difficulties.map((d) => (
                  <button
                    key={d}
                    className={pveDiff === d ? 'btn-tactical' : 'btn-ghost'}
                    onClick={() => {
                      sfx.playClick();
                      setPveDiff(d);
                    }}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </section>

            <section style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20 }}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 900, marginBottom: 12 }}>選擇異變空間層數（共 {bootstrap.modes.pveMonster.layers.length} 層域）</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(136px, 1fr))', gap: 10 }}>
                {bootstrap.modes.pveMonster.layers.map((layer) => {
                  const sel = pveLayer === layer;
                  return (
                    <button
                      key={layer}
                      type="button"
                      onClick={() => {
                        sfx.playClick();
                        setPveLayer(layer);
                      }}
                      style={{
                        position: 'relative',
                        height: 82,
                        padding: 0,
                        overflow: 'hidden',
                        border: sel ? '2px solid #f2c929' : '1px solid var(--line-subtle)',
                        background: '#0b1016',
                        cursor: 'pointer',
                      }}
                    >
                      <img
                        src={getMapImage(layer, bootstrap.gameConfig.mapImages)}
                        alt={layer}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', opacity: sel ? 1 : 0.72 }}
                      />
                      <span
                        style={{
                          position: 'absolute',
                          inset: 'auto 0 0 0',
                          padding: '4px 6px',
                          background: 'linear-gradient(0deg, rgba(6,10,16,0.92), transparent)',
                          color: sel ? '#f2c929' : '#fff',
                          fontSize: '0.78rem',
                          fontWeight: 800,
                          textAlign: 'left',
                        }}
                      >
                        {layer}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ================= 4. 劇情模式（完全獨立的戰役與章節路線圖） ================= */}
        {modeType === 'story' && (
          <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 22 }}>
            <aside style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--gold-bright)' }}>三大獨立故事戰役</h2>
              {bootstrap.modes.storyCampaigns.map((camp) => {
                const done = profile.storyProgress[camp.id] || 0;
                const active = camp.id === activeCampaign.id;
                return (
                  <button
                    key={camp.id}
                    onClick={() => {
                      sfx.playClick();
                      setSelectedCampaignId(camp.id);
                    }}
                    style={{
                      padding: 16,
                      textAlign: 'left',
                      background: active ? 'linear-gradient(90deg, hsla(350, 80%, 35%, 0.45), var(--bg-panel-solid))' : 'var(--bg-panel-solid)',
                      border: active ? '1px solid var(--gold-bright)' : '1px solid var(--line-strong)',
                      color: '#fff',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <strong style={{ fontSize: '1.08rem' }}>《{camp.title}》</strong>
                      <span style={{ fontSize: '0.8rem', color: 'var(--gold-bright)' }}>
                        進度 {done} / {camp.chapters.length} 章
                      </span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{camp.subtitle}</div>
                  </button>
                );
              })}
            </aside>

            <section style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 22 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <h2 style={{ fontSize: '1.25rem', fontWeight: 900 }}>《{activeCampaign.title}》章節作戰路線圖</h2>
                  <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                    需依序推進解鎖章節，首次通關每個章節可領取高額戰役首通金幣獎勵！
                  </p>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 10, marginBottom: 20 }}>
                {activeCampaign.chapters.map((ch) => {
                  const isCleared = ch.num <= clearedChap;
                  const isUnlocked = ch.num <= clearedChap + 1;
                  const isSelected = ch.num === selectedChapterNum;
                  return (
                    <button
                      key={ch.num}
                      disabled={!isUnlocked}
                      onClick={() => {
                        sfx.playClick();
                        setSelectedChapterNum(ch.num);
                      }}
                      style={{
                        padding: '12px 14px',
                        textAlign: 'left',
                        background: isSelected
                          ? 'hsla(43, 93%, 52%, 0.22)'
                          : isCleared
                          ? 'hsla(152, 60%, 24%, 0.25)'
                          : 'var(--bg-obsidian)',
                        border: isSelected ? '1px solid var(--gold-bright)' : '1px solid var(--line-subtle)',
                        color: isUnlocked ? '#fff' : 'var(--text-muted)',
                        opacity: isUnlocked ? 1 : 0.45,
                        cursor: isUnlocked ? 'pointer' : 'not-allowed',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', marginBottom: 4 }}>
                        <span>CHAPTER {ch.num}</span>
                        {isCleared ? (
                          <span style={{ color: '#6ee7b7' }}>
                            <Check size={13} /> 已通關
                          </span>
                        ) : !isUnlocked ? (
                          <Lock size={13} />
                        ) : (
                          <span style={{ color: 'var(--gold-bright)' }}>可出擊</span>
                        )}
                      </div>
                      <div style={{ fontWeight: 800, fontSize: '0.96rem' }}>{ch.title}</div>
                    </button>
                  );
                })}
              </div>

              {(() => {
                const chap = activeCampaign.chapters.find((c) => c.num === selectedChapterNum) || activeCampaign.chapters[0];
                const alreadyCleared = chap.num <= clearedChap;
                return (
                  <div style={{ padding: 18, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)' }}>
                    <div style={{ fontSize: '0.8rem', color: 'var(--gold-primary)', fontWeight: 800, marginBottom: 4 }}>
                      戰前簡報 — 第 {chap.num} 章〈{chap.title}〉
                    </div>
                    <p style={{ fontSize: '0.95rem', lineHeight: 1.65, color: 'var(--text-primary)', marginBottom: 10 }}>
                      {chap.briefing}
                    </p>
                    <div style={{ fontSize: '0.84rem', color: 'var(--gold-bright)' }}>
                      ★ 首通章節獎勵：{chap.rewardGold} 金幣 {alreadyCleared ? '（已領取首通，重複挑戰仍可獲得基礎經驗與金幣）' : '（尚未領取！）'}
                    </div>
                  </div>
                );
              })()}
            </section>
          </div>
        )}

        {/* 底部出戰確認橫條 */}
        <div
          style={{
            marginTop: 'auto',
            padding: '16px 22px',
            background: 'var(--bg-panel-solid)',
            border: '1px solid var(--line-strong)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 14,
          }}
        >
          <div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>目前已選定部署方案</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 900, color: 'var(--gold-bright)' }}>
              {getSummaryLabels().subMode} — 【{getSummaryLabels().mapName}】
            </div>
          </div>

          <button
            id="start-matchmaking-btn"
            className="btn-tactical"
            style={{ padding: '14px 36px', fontSize: '1.1rem' }}
            onClick={handleStartMatch}
          >
            <Play size={19} fill="#0b0e13" /> {modeType === 'story' ? '開始執行章節行動' : '開始戰術配對'}
          </button>
        </div>
      </div>

      {/* ================= 雙階段配對模擬彈窗 (選項 A + 選項 B 完整整合) ================= */}
      {matchPhase !== 'idle' && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 560, textAlign: 'center' }}>
            {matchPhase === 'searching' && (
              <>
                <Radar size={48} color="var(--gold-primary)" style={{ marginBottom: 12 }} />
                <h2 style={{ fontSize: '1.35rem', fontWeight: 900, marginBottom: 6 }}>
                  {modeType === 'story' ? '正在載入劇情戰役戰區...' : '正在搜尋線上特戰對手...'}
                </h2>
                <p style={{ color: 'var(--text-secondary)', marginBottom: 16 }}>
                  {getSummaryLabels().subMode} ｜ {getSummaryLabels().mapName}
                </p>
                <div style={{ fontFamily: 'var(--font-tactical)', fontSize: '2.2rem', fontWeight: 700, color: 'var(--gold-bright)', marginBottom: 20 }}>
                  00:0{queueSeconds}
                </div>
                <button
                  className="btn-ghost"
                  onClick={() => {
                    sfx.playClick();
                    setMatchPhase('idle');
                  }}
                >
                  取消配對
                </button>
              </>
            )}

            {matchPhase === 'found' && (
              <>
                <ShieldAlert size={46} color="var(--tactical-green)" style={{ marginBottom: 10 }} />
                <div style={{ fontSize: '0.82rem', color: '#6ee7b7', fontWeight: 800, letterSpacing: '0.1em' }}>
                  MATCH LOCKED // 戰局連線就緒
                </div>
                <h2 style={{ fontSize: '1.45rem', fontWeight: 900, margin: '6px 0 10px' }}>
                  配對成功！即將部署至【{getSummaryLabels().mapName}】
                </h2>
                <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: 22, lineHeight: 1.6 }}>
                  出戰特戰員：<strong>{profile.nickname}</strong>（手持：{currentLoadout?.primarySkin || currentLoadout?.primaryWeapon}）
                  <br />
                  由於本系統為前台模擬器，您可選擇直接返回準備室（選項 A），或執行模擬對戰結算領取真實經驗、金幣與排位積分（選項 B）：
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <button
                    id="simulate-battle-settle-btn"
                    className="btn-tactical"
                    disabled={settling}
                    style={{ width: '100%', padding: '13px 20px', fontSize: '1rem' }}
                    onClick={handleSimulateSettlement}
                  >
                    <Award size={18} /> {settling ? '戰局結算運算中...' : '模擬完成本場戰鬥並領取結算獎勵（金幣 / 排位 / 通行證）'}
                  </button>
                  <button
                    className="btn-ghost"
                    style={{ width: '100%' }}
                    onClick={() => {
                      sfx.playClick();
                      setMatchPhase('idle');
                    }}
                  >
                    僅測試配對完成，返回模式準備室
                  </button>
                </div>
              </>
            )}

            {matchPhase === 'settled' && settlement && (
              <>
                <div
                  style={{
                    fontSize: '0.85rem',
                    fontWeight: 900,
                    letterSpacing: '0.14em',
                    color: settlement.isVictory ? 'var(--gold-bright)' : '#f87171',
                  }}
                >
                  {settlement.isVictory ? 'MISSION VICTORY // 作戰大捷' : 'MISSION DEFEAT // 惜敗撤離'}
                </div>
                <h2 style={{ fontSize: '1.65rem', fontWeight: 900, margin: '6px 0 14px' }}>
                  {settlement.isVictory ? '勝利！戰術目標達成' : '戰鬥結束・重整旗鼓'}
                  {settlement.isMvp && (
                    <span
                      className="rarity-badge rarity-legendary"
                      style={{ marginLeft: 10, verticalAlign: 'middle', fontSize: '0.8rem' }}
                    >
                      ★ 全場 MVP
                    </span>
                  )}
                </h2>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: 10,
                    padding: 14,
                    background: 'var(--bg-obsidian)',
                    border: '1px solid var(--line-subtle)',
                    marginBottom: 16,
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>擊殺 KILLS</div>
                    <div style={{ fontFamily: 'var(--font-tactical)', fontSize: '1.5rem', fontWeight: 800 }}>{settlement.kills}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>陣亡 DEATHS</div>
                    <div style={{ fontFamily: 'var(--font-tactical)', fontSize: '1.5rem', fontWeight: 800 }}>{settlement.deaths}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>助攻 ASSISTS</div>
                    <div style={{ fontFamily: 'var(--font-tactical)', fontSize: '1.5rem', fontWeight: 800 }}>{settlement.assists}</div>
                  </div>
                </div>

                <div
                  style={{
                    textAlign: 'left',
                    padding: 14,
                    background: 'hsla(215, 24%, 12%, 0.9)',
                    border: '1px solid var(--line-strong)',
                    marginBottom: 18,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    fontSize: '0.9rem',
                  }}
                >
                  <div>
                    獲得金幣：<strong style={{ color: 'var(--gold-bright)' }}>+{settlement.earnedGold} 金幣</strong>
                    {settlement.firstClearBonus > 0 && `（含劇情首通獎勵 +${settlement.firstClearBonus}）`}
                  </div>
                  <div>帳號經驗：<strong>+{settlement.earnedXp} XP</strong>（目前 Lv.{profile.level}）</div>
                  <div>通行證進度：<strong>+{settlement.earnedBpXp} BP XP</strong>（冰封聖地 {profile.bpTier}/50）</div>
                  {settlement.rankDelta !== 0 && (
                    <div>
                      排位積分變動：
                      <strong style={{ color: settlement.rankDelta > 0 ? '#6ee7b7' : '#fca5a5' }}>
                        {settlement.rankDelta > 0 ? `+${settlement.rankDelta}` : settlement.rankDelta} 分
                      </strong>{' '}
                      （{settlement.oldRank} → <strong>{settlement.newRank}</strong>）
                      {settlement.rankUp && <span style={{ color: 'var(--gold-bright)', marginLeft: 6 }}>★ 恭喜晉升階級！</span>}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    className="btn-tactical"
                    style={{ flex: 1 }}
                    onClick={() => {
                      sfx.playClick();
                      setMatchPhase('idle');
                    }}
                  >
                    繼續整備下一場
                  </button>
                  <button
                    className="btn-ghost"
                    onClick={() => {
                      sfx.playClick();
                      onClose();
                    }}
                  >
                    返回主大廳
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
