import React, { useState } from 'react';
import { ImagePlus, Pencil, Plus, Save, Search, Shield, Trash2, Wrench, X } from 'lucide-react';
import { uploadImageToMedia } from './mediaUpload.ts';
import type { CharacterDef, WeaponDef } from '../types.ts';

interface Props {
  token: string;
  weaponsCatalog: WeaponDef[];
  charactersCatalog: CharacterDef[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

const CATEGORIES: { key: WeaponDef['category']; label: string }[] = [
  { key: 'ar', label: '突擊步槍' },
  { key: 'smg', label: '衝鋒槍' },
  { key: 'sniper', label: '狙擊槍' },
  { key: 'lmg', label: '輕機槍' },
  { key: 'shotgun', label: '霰彈槍' },
  { key: 'marksman', label: '射手步槍' },
  { key: 'pistol', label: '手槍' },
  { key: 'melee', label: '近戰武器' },
];

const createBlankWeapon = (): WeaponDef => ({
  id: '',
  name: '新式戰術步槍',
  category: 'ar',
  categoryLabel: '突擊步槍',
  stats: { damage: 58, fireRate: 76, accuracy: 74, mobility: 75, range: 68 },
  unlockedByDefault: false,
  unlockPriceGold: 800,
  image: '',
});

const createBlankCharacter = (): CharacterDef => ({
  id: '',
  name: '極地暗影特戰員',
  rarity: 'legendary',
  image: '/assets/operator_tactical_soldier.jpg',
  cutoutImage: '/assets/cutout_soldier.webp',
  bio: '全新特遣作戰專家，支援主大廳動態立繪展示。',
  unlockedByDefault: true,
});

export default function ArsenalFactory({
  token,
  weaponsCatalog,
  charactersCatalog,
  onRefresh,
  onToast,
}: Props) {
  const [subTab, setSubTab] = useState<'weapons' | 'characters'>('weapons');
  const [catFilter, setCatFilter] = useState<'all' | WeaponDef['category']>('all');
  const [search, setSearch] = useState('');

  const [editingWeapon, setEditingWeapon] = useState<WeaponDef | null>(null);
  const [editingChar, setEditingChar] = useState<CharacterDef | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const filteredWeapons = weaponsCatalog.filter((w) => {
    if (catFilter !== 'all' && w.category !== catFilter) return false;
    if (search.trim()) {
      return w.name.toLowerCase().includes(search.trim().toLowerCase());
    }
    return true;
  });

  const handleSaveWeapon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWeapon) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/weapons/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ weapon: editingWeapon }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || '儲存武器失敗');
        return;
      }
      await onRefresh();
      setEditingWeapon(null);
      onToast(`武器「${editingWeapon.name}」已存入資料庫並 0 秒同步全服！`);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteWeapon = async (w: WeaponDef) => {
    if (!window.confirm(`確定要移除武器「${w.name}」嗎？`)) return;
    const res = await fetch('/api/admin/weapons/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ weaponId: w.id }),
    });
    if (res.ok) {
      if (editingWeapon?.id === w.id) setEditingWeapon(null);
      await onRefresh();
      onToast(`已移除武器：${w.name}`);
    }
  };

  const handleSaveChar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingChar) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/characters/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ character: editingChar }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || '儲存角色失敗');
        return;
      }
      await onRefresh();
      setEditingChar(null);
      onToast(`角色「${editingChar.name}」已 0 秒同步到全服角色庫！`);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteChar = async (c: CharacterDef) => {
    if (!window.confirm(`確定要移除角色「${c.name}」嗎？`)) return;
    const res = await fetch('/api/admin/characters/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ characterId: c.id }),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast(data.error || '刪除角色失敗');
      return;
    }
    if (editingChar?.id === c.id) setEditingChar(null);
    await onRefresh();
    onToast(`已移除角色：${c.name}`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className={subTab === 'weapons' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSubTab('weapons')}>
            <Wrench size={16} /> 武器庫管理 ({weaponsCatalog.length} 把槍械/近戰)
          </button>
          <button type="button" className={subTab === 'characters' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSubTab('characters')}>
            <Shield size={16} /> 特戰員角色庫 ({charactersCatalog.length} 位)
          </button>
        </div>

        {subTab === 'weapons' ? (
          <button id="admin-new-weapon-btn" type="button" className="btn-tactical" onClick={() => setEditingWeapon(createBlankWeapon())}>
            <Plus size={16} /> 新增全新槍枝
          </button>
        ) : (
          <button id="admin-new-char-btn" type="button" className="btn-tactical" onClick={() => setEditingChar(createBlankCharacter())}>
            <Plus size={16} /> 新增全新角色
          </button>
        )}
      </div>

      {/* ================= 1. 武器新增與管理 ================= */}
      {subTab === 'weapons' && (
        <>
          {editingWeapon && (
            <form
              onSubmit={handleSaveWeapon}
              style={{
                padding: 20,
                background: 'rgba(14, 19, 26, 0.98)',
                border: '1px solid #f2c929',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ fontSize: '1.08rem', fontWeight: 900, color: '#f2c929' }}>
                  {editingWeapon.id ? `編輯武器：${editingWeapon.name}` : '新增全新槍枝／近戰武器（免重傳檔）'}
                </h2>
                <button type="button" className="icon-sq-btn" onClick={() => setEditingWeapon(null)}>
                  <X size={16} />
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>武器名稱</label>
                  <input
                    value={editingWeapon.name}
                    onChange={(e) => setEditingWeapon({ ...editingWeapon, name: e.target.value })}
                    style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>武器分類</label>
                  <select
                    value={editingWeapon.category}
                    onChange={(e) => setEditingWeapon({ ...editingWeapon, category: e.target.value as WeaponDef['category'] })}
                    style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>解鎖價格（金幣）</label>
                  <input
                    type="number"
                    min={0}
                    value={editingWeapon.unlockPriceGold ?? 800}
                    onChange={(e) => setEditingWeapon({ ...editingWeapon, unlockPriceGold: Number(e.target.value) || 0 })}
                    style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fde68a' }}
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', paddingTop: 20 }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(editingWeapon.unlockedByDefault)}
                      onChange={(e) => setEditingWeapon({ ...editingWeapon, unlockedByDefault: e.target.checked })}
                    />
                    新玩家預設免費持有
                  </label>
                </div>
              </div>

              {/* 五維數值 */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(90px, 1fr))', gap: 10 }}>
                {([
                  { key: 'damage', label: '傷害' },
                  { key: 'fireRate', label: '射速' },
                  { key: 'accuracy', label: '精準' },
                  { key: 'mobility', label: '機動' },
                  { key: 'range', label: '射程' },
                ] as const).map((st) => (
                  <div key={st.key} style={{ padding: 8, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)' }}>
                    <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>{st.label}</div>
                    <input
                      type="number"
                      min={10}
                      max={100}
                      value={editingWeapon.stats[st.key]}
                      onChange={(e) =>
                        setEditingWeapon({
                          ...editingWeapon,
                          stats: { ...editingWeapon.stats, [st.key]: Number(e.target.value) || 50 },
                        })
                      }
                      style={{ width: '100%', padding: 5, marginTop: 4, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fff' }}
                    />
                  </div>
                ))}
              </div>

              {/* 武器圖片上傳 */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', padding: 12, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)' }}>
                {editingWeapon.image && (
                  <img
                    src={editingWeapon.image}
                    alt={editingWeapon.name}
                    style={{ width: 120, height: 68, objectFit: 'contain', background: '#0b0e13', border: '1px solid var(--line-strong)', padding: 4 }}
                  />
                )}
                <label className="btn-tactical" style={{ padding: '7px 14px', fontSize: '0.82rem', cursor: 'pointer' }}>
                  <ImagePlus size={15} /> {uploading ? '上傳中...' : '上傳武器展示圖片'}
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      setUploading(true);
                      try {
                        const url = await uploadImageToMedia(f, token, { preserveAlpha: true, maxWidth: 720 });
                        setEditingWeapon((prev) => (prev ? { ...prev, image: url } : prev));
                        onToast('武器圖片已上傳完成！');
                      } catch (err) {
                        onToast(err instanceof Error ? err.message : '圖片上傳失敗');
                      } finally {
                        setUploading(false);
                      }
                    }}
                  />
                </label>
                {editingWeapon.image && (
                  <button type="button" className="btn-ghost" style={{ fontSize: '0.78rem' }} onClick={() => setEditingWeapon({ ...editingWeapon, image: '' })}>
                    清除圖片
                  </button>
                )}
              </div>

              <button type="submit" className="btn-tactical" disabled={saving}>
                <Save size={16} /> {saving ? '同步中...' : '儲存武器並 0 秒同步至玩家武器庫'}
              </button>
            </form>
          )}

          {/* 篩選列 */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className={catFilter === 'all' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setCatFilter('all')}>
                全部 ({weaponsCatalog.length})
              </button>
              {CATEGORIES.map((c) => (
                <button key={c.key} type="button" className={catFilter === c.key ? 'btn-tactical' : 'btn-ghost'} onClick={() => setCatFilter(c.key)}>
                  {c.label} ({weaponsCatalog.filter((w) => w.category === c.key).length})
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', padding: '6px 12px' }}>
              <Search size={15} color="var(--text-secondary)" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜尋槍名..."
                style={{ background: 'transparent', border: 'none', color: '#fff', outline: 'none' }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))', gap: 12 }}>
            {filteredWeapons.map((w) => (
              <div key={w.id} style={{ padding: 14, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '0.96rem' }}>{w.name}</strong>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{w.categoryLabel}</span>
                </div>
                {w.image && (
                  <img src={w.image} alt={w.name} style={{ width: '100%', height: 64, objectFit: 'contain', background: '#0b0e13', padding: 4 }} />
                )}
                <div style={{ fontSize: '0.75rem', color: '#cbd5e1' }}>
                  傷害 {w.stats.damage} ｜ 射速 {w.stats.fireRate} ｜ {w.unlockedByDefault ? '預設持有' : `${w.unlockPriceGold ?? 800} 金幣解鎖`}
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                  <button type="button" className="btn-ghost" style={{ flex: 1, padding: '5px 8px', fontSize: '0.76rem' }} onClick={() => setEditingWeapon(structuredClone(w))}>
                    <Pencil size={12} /> 編輯
                  </button>
                  <button type="button" className="btn-ghost" style={{ padding: '5px 8px', color: '#fca5a5' }} onClick={() => handleDeleteWeapon(w)}>
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ================= 2. 角色新增與管理 ================= */}
      {subTab === 'characters' && (
        <>
          {editingChar && (
            <form
              onSubmit={handleSaveChar}
              style={{
                padding: 20,
                background: 'rgba(14, 19, 26, 0.98)',
                border: '1px solid #f2c929',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ fontSize: '1.08rem', fontWeight: 900, color: '#f2c929' }}>
                  {editingChar.id ? `編輯角色：${editingChar.name}` : '新增全新特戰員角色（免重傳檔）'}
                </h2>
                <button type="button" className="icon-sq-btn" onClick={() => setEditingChar(null)}>
                  <X size={16} />
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>角色名稱</label>
                  <input
                    value={editingChar.name}
                    onChange={(e) => setEditingChar({ ...editingChar, name: e.target.value })}
                    style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>稀有度</label>
                  <select
                    value={editingChar.rarity}
                    onChange={(e) => setEditingChar({ ...editingChar, rarity: e.target.value as CharacterDef['rarity'] })}
                    style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                  >
                    <option value="mythic">神化</option>
                    <option value="legendary">傳奇</option>
                    <option value="epic">史詩</option>
                    <option value="common">一般先鋒</option>
                  </select>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', paddingTop: 20 }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(editingChar.unlockedByDefault)}
                      onChange={(e) => setEditingChar({ ...editingChar, unlockedByDefault: e.target.checked })}
                    />
                    所有玩家預設解鎖可用
                  </label>
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>角色簡介</label>
                <input
                  value={editingChar.bio}
                  onChange={(e) => setEditingChar({ ...editingChar, bio: e.target.value })}
                  style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
                <div style={{ padding: 12, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: 8 }}>角色卡封面＆頭像</div>
                  <img src={editingChar.image} alt="" style={{ width: '100%', height: 120, objectFit: 'cover', objectPosition: 'top', marginBottom: 8 }} />
                  <label className="btn-ghost" style={{ width: '100%', cursor: 'pointer', fontSize: '0.8rem' }}>
                    <ImagePlus size={14} /> 上傳角色封面圖
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        const url = await uploadImageToMedia(f, token, { maxWidth: 960 });
                        setEditingChar((prev) => (prev ? { ...prev, image: url } : prev));
                        onToast('角色封面圖已上傳！');
                      }}
                    />
                  </label>
                </div>

                <div style={{ padding: 12, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: 8 }}>大廳透明去背立繪（建議去背 PNG/WebP）</div>
                  <img
                    src={editingChar.cutoutImage || editingChar.image}
                    alt=""
                    style={{ width: '100%', height: 120, objectFit: 'contain', background: '#11161d', marginBottom: 8 }}
                  />
                  <label className="btn-tactical" style={{ width: '100%', cursor: 'pointer', fontSize: '0.8rem' }}>
                    <ImagePlus size={14} /> 上傳去背立繪（保留透明）
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        const url = await uploadImageToMedia(f, token, { preserveAlpha: true, maxWidth: 1080 });
                        setEditingChar((prev) => (prev ? { ...prev, cutoutImage: url } : prev));
                        onToast('角色透明去背立繪已上傳！');
                      }}
                    />
                  </label>
                </div>
              </div>

              <button type="submit" className="btn-tactical" disabled={saving}>
                <Save size={16} /> {saving ? '同步中...' : '儲存角色並 0 秒同步至全服角色庫'}
              </button>
            </form>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 14 }}>
            {charactersCatalog.map((c) => (
              <div key={c.id} style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                <div style={{ position: 'relative', height: 160, background: '#0b0e13' }}>
                  <img src={c.image} alt={c.name} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top' }} />
                  <span className={`rarity-badge rarity-${c.rarity}`} style={{ position: 'absolute', top: 8, left: 8 }}>
                    {c.rarity}
                  </span>
                </div>
                <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
                  <strong style={{ fontSize: '0.98rem' }}>{c.name}</strong>
                  <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', lineHeight: 1.45, flex: 1 }}>{c.bio}</p>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn-ghost" style={{ flex: 1, padding: '6px 8px', fontSize: '0.78rem' }} onClick={() => setEditingChar(structuredClone(c))}>
                      <Pencil size={13} /> 編輯／換立繪
                    </button>
                    {c.id !== 'char_default_operator' && (
                      <button type="button" className="btn-ghost" style={{ padding: '6px 8px', color: '#fca5a5' }} onClick={() => handleDeleteChar(c)}>
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
