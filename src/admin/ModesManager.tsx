import { useEffect, useState } from 'react';
import { BookOpen, Crosshair, Flame, MapPin, Plus, Save, Skull, Swords, ToggleLeft, ToggleRight, Trash2 } from 'lucide-react';
import type { ModesCatalog } from '../types.ts';

interface LimitedItem {
  id: string;
  name: string;
  active: boolean;
}

interface Props {
  token: string;
  modesCatalog: ModesCatalog;
  limitedModes: LimitedItem[];
  limitedMaps: LimitedItem[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export default function ModesManager({
  token,
  modesCatalog,
  limitedModes,
  limitedMaps,
  onRefresh,
  onToast,
}: Props) {
  const [subTab, setSubTab] = useState<'ltm' | 'mp' | 'br' | 'pve' | 'story'>('ltm');
  const [draftModes, setDraftModes] = useState<ModesCatalog>(() => structuredClone(modesCatalog));
  const [draftLtmModes, setDraftLtmModes] = useState<LimitedItem[]>(() => structuredClone(limitedModes));
  const [draftLtmMaps, setDraftLtmMaps] = useState<LimitedItem[]>(() => structuredClone(limitedMaps));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // 新增輸入框暫存
  const [newLtmMode, setNewLtmMode] = useState('');
  const [newLtmMap, setNewLtmMap] = useState('');
  const [newMpMode, setNewMpMode] = useState('');
  const [newMpPractice, setNewMpPractice] = useState('');
  const [newMpMap, setNewMpMap] = useState('');
  const [newPveMode, setNewPveMode] = useState('');
  const [newPveLayer, setNewPveLayer] = useState('');
  const [newPveDiff, setNewPveDiff] = useState('');

  useEffect(() => {
    if (!dirty) {
      setDraftModes(structuredClone(modesCatalog));
      setDraftLtmModes(structuredClone(limitedModes));
      setDraftLtmMaps(structuredClone(limitedMaps));
    }
  }, [modesCatalog, limitedModes, limitedMaps, dirty]);

  const handleSaveAll = async (
    nextModes = draftModes,
    nextLtmModes = draftLtmModes,
    nextLtmMaps = draftLtmMaps,
    msg = '遊戲模式、地圖與劇情章節已 0 秒同步到全服玩家！'
  ) => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/modes/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          modesCatalog: nextModes,
          limitedModes: nextLtmModes,
          limitedMaps: nextLtmMaps,
        }),
      });
      if (res.ok) {
        setDirty(false);
        await onRefresh();
        onToast(msg);
      } else {
        onToast('儲存模式設定失敗，請稍後再試');
      }
    } finally {
      setSaving(false);
    }
  };

  const renderStringChips = (
    title: string,
    items: string[],
    inputVal: string,
    setInputVal: (v: string) => void,
    placeholder: string,
    onChangeList: (next: string[]) => void
  ) => (
    <section style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 18 }}>
      <h3 style={{ fontSize: '0.98rem', fontWeight: 900, color: 'var(--gold-bright)', marginBottom: 12 }}>
        {title} ({items.length})
      </h3>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <input
          value={inputVal}
          onChange={(e) => setInputVal(e.target.value)}
          placeholder={placeholder}
          style={{ flex: 1, padding: '8px 10px', background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff', fontSize: '0.84rem' }}
        />
        <button
          type="button"
          className="btn-tactical"
          style={{ padding: '7px 14px', fontSize: '0.82rem' }}
          onClick={() => {
            const clean = inputVal.trim();
            if (!clean || items.includes(clean)) return;
            setDirty(true);
            onChangeList([...items, clean]);
            setInputVal('');
          }}
        >
          <Plus size={15} /> 新增
        </button>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {items.map((item, idx) => (
          <div
            key={`${item}_${idx}`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '6px 10px',
              background: 'var(--bg-obsidian)',
              border: '1px solid var(--line-subtle)',
              fontSize: '0.84rem',
            }}
          >
            <span>{item}</span>
            <button
              type="button"
              style={{ background: 'transparent', border: 'none', color: '#fca5a5', cursor: 'pointer', display: 'inline-flex' }}
              title="移除"
              onClick={() => {
                setDirty(true);
                onChangeList(items.filter((_, i) => i !== idx));
              }}
            >
              <Trash2 size={13} />
            </button>
          </div>
        ))}
      </div>
    </section>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* 上方模式分類切換 + 一鍵儲存同步 */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          padding: 14,
          background: 'var(--bg-panel-solid)',
          border: '1px solid var(--line-strong)',
        }}
      >
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className={subTab === 'ltm' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSubTab('ltm')}>
            <Flame size={15} /> 限時玩法 & 地圖開關
          </button>
          <button type="button" className={subTab === 'mp' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSubTab('mp')}>
            <Swords size={15} /> 多人模式 ({draftModes.multiplayer.coreModes.length} 玩法 / {draftModes.multiplayer.coreMaps.length} 圖)
          </button>
          <button type="button" className={subTab === 'br' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSubTab('br')}>
            <Crosshair size={15} /> 戰場模式 ({draftModes.battleRoyale.subModes.length} 子模式)
          </button>
          <button type="button" className={subTab === 'pve' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSubTab('pve')}>
            <Skull size={15} /> 打怪模式 ({draftModes.pveMonster.layers.length} 層域)
          </button>
          <button type="button" className={subTab === 'story' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSubTab('story')}>
            <BookOpen size={15} /> 劇情模式 ({draftModes.storyCampaigns.length} 戰役)
          </button>
        </div>

        <button
          id="admin-save-modes-btn"
          type="button"
          className="btn-tactical"
          disabled={saving}
          onClick={() => handleSaveAll()}
        >
          <Save size={16} /> {saving ? '同步中...' : '儲存全部設定並 0 秒同步全服'}
        </button>
      </div>

      {/* 1. 限時玩法與地圖開關 + 新增 */}
      {subTab === 'ltm' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 22 }}>
          <section style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20 }}>
            <h2 style={{ fontSize: '1.05rem', marginBottom: 12, color: 'var(--gold-bright)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Flame size={18} /> 限時特別模式開關 & 新增
            </h2>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <input
                value={newLtmMode}
                onChange={(e) => setNewLtmMode(e.target.value)}
                placeholder="新增限時玩法（如：聖誕雪仗混戰）"
                style={{ flex: 1, padding: '8px 10px', background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff', fontSize: '0.84rem' }}
              />
              <button
                type="button"
                className="btn-tactical"
                style={{ padding: '7px 14px', fontSize: '0.82rem' }}
                onClick={() => {
                  const name = newLtmMode.trim();
                  if (!name) return;
                  const next = [{ id: `ltm_${Date.now()}`, name, active: true }, ...draftLtmModes];
                  setDraftLtmModes(next);
                  setNewLtmMode('');
                  handleSaveAll(draftModes, next, draftLtmMaps, `已新增並開放限時模式「${name}」`);
                }}
              >
                <Plus size={14} /> 新增
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {draftLtmModes.map((m) => (
                <div
                  key={m.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    padding: '9px 11px',
                    background: m.active ? 'hsla(152, 65%, 22%, 0.45)' : 'var(--bg-obsidian)',
                    border: m.active ? '1px solid var(--tactical-green)' : '1px solid var(--line-subtle)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      const next = draftLtmModes.map((x) => (x.id === m.id ? { ...x, active: !x.active } : x));
                      setDraftLtmModes(next);
                      handleSaveAll(draftModes, next, draftLtmMaps);
                    }}
                    style={{
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      background: 'transparent',
                      border: 'none',
                      color: '#fff',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ fontWeight: 700, fontSize: '0.86rem' }}>{m.name}</span>
                    {m.active ? <ToggleRight size={20} color="#6ee7b7" /> : <ToggleLeft size={20} color="var(--text-muted)" />}
                  </button>
                  <button
                    type="button"
                    style={{ background: 'transparent', border: 'none', color: '#fca5a5', cursor: 'pointer' }}
                    onClick={() => {
                      const next = draftLtmModes.filter((x) => x.id !== m.id);
                      setDraftLtmModes(next);
                      handleSaveAll(draftModes, next, draftLtmMaps, `已移除限時模式「${m.name}」`);
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20 }}>
            <h2 style={{ fontSize: '1.05rem', marginBottom: 12, color: 'var(--ice-cyan)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <MapPin size={18} /> 限時節慶地圖開關 & 新增
            </h2>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <input
                value={newLtmMap}
                onChange={(e) => setNewLtmMap(e.target.value)}
                placeholder="新增限時地圖（如：聖誕核武鎮 - 極光）"
                style={{ flex: 1, padding: '8px 10px', background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff', fontSize: '0.84rem' }}
              />
              <button
                type="button"
                className="btn-tactical"
                style={{ padding: '7px 14px', fontSize: '0.82rem' }}
                onClick={() => {
                  const name = newLtmMap.trim();
                  if (!name) return;
                  const next = [{ id: `ltmap_${Date.now()}`, name, active: true }, ...draftLtmMaps];
                  setDraftLtmMaps(next);
                  setNewLtmMap('');
                  handleSaveAll(draftModes, draftLtmModes, next, `已新增並開放限時地圖「${name}」`);
                }}
              >
                <Plus size={14} /> 新增
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {draftLtmMaps.map((mp) => (
                <div
                  key={mp.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '9px 12px',
                    background: mp.active ? 'hsla(196, 70%, 24%, 0.45)' : 'var(--bg-obsidian)',
                    border: mp.active ? '1px solid var(--ice-cyan)' : '1px solid var(--line-subtle)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      const next = draftLtmMaps.map((x) => (x.id === mp.id ? { ...x, active: !x.active } : x));
                      setDraftLtmMaps(next);
                      handleSaveAll(draftModes, draftLtmModes, next);
                    }}
                    style={{
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      background: 'transparent',
                      border: 'none',
                      color: '#fff',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>{mp.name}</span>
                    {mp.active ? <ToggleRight size={22} color="#6ee7b7" /> : <ToggleLeft size={22} color="var(--text-muted)" />}
                  </button>
                  <button
                    type="button"
                    style={{ background: 'transparent', border: 'none', color: '#fca5a5', cursor: 'pointer' }}
                    onClick={() => {
                      const next = draftLtmMaps.filter((x) => x.id !== mp.id);
                      setDraftLtmMaps(next);
                      handleSaveAll(draftModes, draftLtmModes, next, `已移除限時地圖「${mp.name}」`);
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* 2. 多人模式 */}
      {subTab === 'mp' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {renderStringChips(
            '多人核心玩法',
            draftModes.multiplayer.coreModes,
            newMpMode,
            setNewMpMode,
            '輸入新玩法名稱（例如：團隊死鬥 10v10）',
            (next) => setDraftModes({ ...draftModes, multiplayer: { ...draftModes.multiplayer, coreModes: next } })
          )}
          {renderStringChips(
            '多人練習／自訂房玩法',
            draftModes.multiplayer.practiceModes,
            newMpPractice,
            setNewMpPractice,
            '輸入新練習玩法名稱',
            (next) => setDraftModes({ ...draftModes, multiplayer: { ...draftModes.multiplayer, practiceModes: next } })
          )}
          {renderStringChips(
            '多人常駐地圖清單',
            draftModes.multiplayer.coreMaps,
            newMpMap,
            setNewMpMap,
            '輸入新地圖名稱（例如：雪地要塞）',
            (next) => setDraftModes({ ...draftModes, multiplayer: { ...draftModes.multiplayer, coreMaps: next } })
          )}
        </div>
      )}

      {/* 3. 戰場模式 */}
      {subTab === 'br' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <button
            type="button"
            className="btn-ghost"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => {
              setDirty(true);
              setDraftModes({
                ...draftModes,
                battleRoyale: {
                  subModes: [
                    ...draftModes.battleRoyale.subModes,
                    {
                      id: `br_sub_${Date.now()}`,
                      name: '全新戰場玩法',
                      teamSizes: ['1人 (單人)', '4人 (四排)'],
                      rules: ['經典'],
                      maps: ['焦土戰線'],
                    },
                  ],
                },
              });
            }}
          >
            <Plus size={15} /> 新增戰場子模式
          </button>

          {draftModes.battleRoyale.subModes.map((sub, idx) => (
            <section key={sub.id} style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 10 }}>
                <input
                  value={sub.name}
                  onChange={(e) => {
                    setDirty(true);
                    const next = [...draftModes.battleRoyale.subModes];
                    next[idx] = { ...sub, name: e.target.value };
                    setDraftModes({ ...draftModes, battleRoyale: { subModes: next } });
                  }}
                  style={{ fontWeight: 900, fontSize: '1rem', padding: '7px 10px', background: 'var(--bg-obsidian)', border: '1px solid var(--gold-primary)', color: '#fff', flex: 1 }}
                />
                {draftModes.battleRoyale.subModes.length > 1 && (
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ color: '#fca5a5' }}
                    onClick={() => {
                      setDirty(true);
                      setDraftModes({
                        ...draftModes,
                        battleRoyale: { subModes: draftModes.battleRoyale.subModes.filter((_, i) => i !== idx) },
                      });
                    }}
                  >
                    <Trash2 size={14} /> 刪除此子模式
                  </button>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>編隊人數選項（用逗號分隔）</label>
                  <input
                    value={sub.teamSizes.join('、')}
                    onChange={(e) => {
                      setDirty(true);
                      const next = [...draftModes.battleRoyale.subModes];
                      next[idx] = { ...sub, teamSizes: e.target.value.split(/[,，、]/).map((s) => s.trim()).filter(Boolean) };
                      setDraftModes({ ...draftModes, battleRoyale: { subModes: next } });
                    }}
                    style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>規則模式（用逗號分隔）</label>
                  <input
                    value={sub.rules.join('、')}
                    onChange={(e) => {
                      setDirty(true);
                      const next = [...draftModes.battleRoyale.subModes];
                      next[idx] = { ...sub, rules: e.target.value.split(/[,，、]/).map((s) => s.trim()).filter(Boolean) };
                      setDraftModes({ ...draftModes, battleRoyale: { subModes: next } });
                    }}
                    style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>戰場地圖清單（用逗號分隔）</label>
                  <input
                    value={sub.maps.join('、')}
                    onChange={(e) => {
                      setDirty(true);
                      const next = [...draftModes.battleRoyale.subModes];
                      next[idx] = { ...sub, maps: e.target.value.split(/[,，、]/).map((s) => s.trim()).filter(Boolean) };
                      setDraftModes({ ...draftModes, battleRoyale: { subModes: next } });
                    }}
                    style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                </div>
              </div>
            </section>
          ))}
        </div>
      )}

      {/* 4. 打怪模式 */}
      {subTab === 'pve' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {renderStringChips(
            '打怪挑戰模式',
            draftModes.pveMonster.modes,
            newPveMode,
            setNewPveMode,
            '新增打怪模式（例如：Boss 車輪戰）',
            (next) => setDraftModes({ ...draftModes, pveMonster: { ...draftModes.pveMonster, modes: next } })
          )}
          {renderStringChips(
            '異變層域 / 地圖',
            draftModes.pveMonster.layers,
            newPveLayer,
            setNewPveLayer,
            '新增層域名稱（例如：極地冰窟層）',
            (next) => setDraftModes({ ...draftModes, pveMonster: { ...draftModes.pveMonster, layers: next } })
          )}
          {renderStringChips(
            '挑戰難度分級',
            draftModes.pveMonster.difficulties,
            newPveDiff,
            setNewPveDiff,
            '新增難度（例如：地獄級）',
            (next) => setDraftModes({ ...draftModes, pveMonster: { ...draftModes.pveMonster, difficulties: next } })
          )}
        </div>
      )}

      {/* 5. 劇情模式戰役與章節 */}
      {subTab === 'story' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <button
            type="button"
            className="btn-ghost"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => {
              setDirty(true);
              setDraftModes({
                ...draftModes,
                storyCampaigns: [
                  ...draftModes.storyCampaigns,
                  {
                    id: `story_${Date.now()}`,
                    title: '全新獨立戰役',
                    subtitle: '機密特別行動',
                    rewardPreview: '首通每章獎勵 600 金幣',
                    chapters: [
                      { num: 1, title: '序章：暗夜潛入', briefing: '特遣部隊潛入未知雪域據點展開調查。', rewardGold: 600 },
                    ],
                  },
                ],
              });
            }}
          >
            <Plus size={15} /> 新增一部劇情戰役
          </button>

          {draftModes.storyCampaigns.map((camp, cIdx) => (
            <section key={camp.id} style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 18 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.2fr 1.4fr auto', gap: 10, marginBottom: 14, alignItems: 'end' }}>
                <div>
                  <label style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>戰役名稱</label>
                  <input
                    value={camp.title}
                    onChange={(e) => {
                      setDirty(true);
                      const next = [...draftModes.storyCampaigns];
                      next[cIdx] = { ...camp, title: e.target.value };
                      setDraftModes({ ...draftModes, storyCampaigns: next });
                    }}
                    style={{ width: '100%', padding: 7, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff', fontWeight: 800 }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>副標題</label>
                  <input
                    value={camp.subtitle}
                    onChange={(e) => {
                      setDirty(true);
                      const next = [...draftModes.storyCampaigns];
                      next[cIdx] = { ...camp, subtitle: e.target.value };
                      setDraftModes({ ...draftModes, storyCampaigns: next });
                    }}
                    style={{ width: '100%', padding: 7, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>獎勵預告說明</label>
                  <input
                    value={camp.rewardPreview}
                    onChange={(e) => {
                      setDirty(true);
                      const next = [...draftModes.storyCampaigns];
                      next[cIdx] = { ...camp, rewardPreview: e.target.value };
                      setDraftModes({ ...draftModes, storyCampaigns: next });
                    }}
                    style={{ width: '100%', padding: 7, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                </div>
                {draftModes.storyCampaigns.length > 1 && (
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ color: '#fca5a5', padding: '7px 10px' }}
                    onClick={() => {
                      setDirty(true);
                      setDraftModes({
                        ...draftModes,
                        storyCampaigns: draftModes.storyCampaigns.filter((_, i) => i !== cIdx),
                      });
                    }}
                  >
                    <Trash2 size={14} /> 刪除戰役
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <strong style={{ fontSize: '0.84rem', color: 'var(--gold-bright)' }}>章節列表 ({camp.chapters.length} 章)</strong>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                  onClick={() => {
                    setDirty(true);
                    const nextNum = (camp.chapters[camp.chapters.length - 1]?.num || 0) + 1;
                    const nextCamps = [...draftModes.storyCampaigns];
                    nextCamps[cIdx] = {
                      ...camp,
                      chapters: [
                        ...camp.chapters,
                        { num: nextNum, title: `第 ${nextNum} 幕行動`, briefing: '輸入此章節戰術簡報說明。', rewardGold: 600 },
                      ],
                    };
                    setDraftModes({ ...draftModes, storyCampaigns: nextCamps });
                  }}
                >
                  <Plus size={13} /> 新增章節
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {camp.chapters.map((ch, chIdx) => (
                  <div key={chIdx} style={{ display: 'grid', gridTemplateColumns: '60px 1.2fr 2.2fr 88px 34px', gap: 6, alignItems: 'center' }}>
                    <input
                      type="number"
                      min={1}
                      value={ch.num}
                      onChange={(e) => {
                        setDirty(true);
                        const nextCamps = [...draftModes.storyCampaigns];
                        const nextCh = [...camp.chapters];
                        nextCh[chIdx] = { ...ch, num: Number(e.target.value) || 1 };
                        nextCamps[cIdx] = { ...camp, chapters: nextCh };
                        setDraftModes({ ...draftModes, storyCampaigns: nextCamps });
                      }}
                      style={{ padding: 6, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)', color: '#f2c929', fontSize: '0.8rem' }}
                    />
                    <input
                      value={ch.title}
                      onChange={(e) => {
                        setDirty(true);
                        const nextCamps = [...draftModes.storyCampaigns];
                        const nextCh = [...camp.chapters];
                        nextCh[chIdx] = { ...ch, title: e.target.value };
                        nextCamps[cIdx] = { ...camp, chapters: nextCh };
                        setDraftModes({ ...draftModes, storyCampaigns: nextCamps });
                      }}
                      style={{ padding: 6, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)', color: '#fff', fontSize: '0.8rem' }}
                    />
                    <input
                      value={ch.briefing}
                      onChange={(e) => {
                        setDirty(true);
                        const nextCamps = [...draftModes.storyCampaigns];
                        const nextCh = [...camp.chapters];
                        nextCh[chIdx] = { ...ch, briefing: e.target.value };
                        nextCamps[cIdx] = { ...camp, chapters: nextCh };
                        setDraftModes({ ...draftModes, storyCampaigns: nextCamps });
                      }}
                      style={{ padding: 6, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)', color: '#cbd5e1', fontSize: '0.8rem' }}
                    />
                    <input
                      type="number"
                      min={0}
                      title="首通金幣"
                      value={ch.rewardGold}
                      onChange={(e) => {
                        setDirty(true);
                        const nextCamps = [...draftModes.storyCampaigns];
                        const nextCh = [...camp.chapters];
                        nextCh[chIdx] = { ...ch, rewardGold: Number(e.target.value) || 0 };
                        nextCamps[cIdx] = { ...camp, chapters: nextCh };
                        setDraftModes({ ...draftModes, storyCampaigns: nextCamps });
                      }}
                      style={{ padding: 6, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)', color: '#fde68a', fontSize: '0.8rem' }}
                    />
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ padding: 6, color: '#fca5a5' }}
                      onClick={() => {
                        setDirty(true);
                        const nextCamps = [...draftModes.storyCampaigns];
                        nextCamps[cIdx] = { ...camp, chapters: camp.chapters.filter((_, i) => i !== chIdx) };
                        setDraftModes({ ...draftModes, storyCampaigns: nextCamps });
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
