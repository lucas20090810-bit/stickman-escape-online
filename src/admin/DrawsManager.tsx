import React, { useState } from 'react';
import {
  Box,
  ImagePlus,
  Pencil,
  Plus,
  Save,
  Search,
  Star,
  ToggleLeft,
  ToggleRight,
  Trash2,
  X,
} from 'lucide-react';
import { uploadImageToMedia } from './mediaUpload.ts';
import type { DrawRewardItem, LuckyDrawDef, SupplyCrateDef, WeaponDef } from '../types.ts';

interface Props {
  token: string;
  drawsVault: LuckyDrawDef[];
  cratesStore: SupplyCrateDef[];
  weaponsCatalog: WeaponDef[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

const createBlankDraw = (): LuckyDrawDef => ({
  id: '',
  title: '全新神化限時轉盤',
  drawType: 'mythic',
  collabTag: '',
  seasonTag: '',
  featuredWeapon: 'F2000 - 新星覺醒',
  secondaryFeatured: '',
  active: true,
  isLobbyFeatured: false,
  bannerImage: '/assets/mythic_f2000_dawn.jpg',
  prices: [30, 80, 120, 300, 500, 800, 1300, 2000, 2800, 4200],
  items: [
    { slot: 1, id: '', name: 'F2000 - 新星覺醒', itemType: 'weapon_skin', rarity: 'mythic', baseWeapon: 'F2000', weight: 1 },
    { slot: 2, id: '', name: '特戰傳奇角色造型', itemType: 'character', rarity: 'legendary', weight: 3 },
    { slot: 3, id: '', name: 'GKS - 星塵戰術版', itemType: 'weapon_skin', rarity: 'epic', baseWeapon: 'GKS', weight: 12 },
    { slot: 4, id: '', name: '武士刀 - 影斬', itemType: 'melee_skin', rarity: 'epic', baseWeapon: '武士刀', weight: 16 },
    { slot: 5, id: '', name: '煙霧瓶 - 極光', itemType: 'tactical_skin', rarity: 'epic', weight: 22 },
    { slot: 6, id: '', name: '黏性炸彈 - 星火', itemType: 'tactical_skin', rarity: 'epic', weight: 28 },
    { slot: 7, id: '', name: '名片 - 新星紀元', itemType: 'calling_card', rarity: 'epic', weight: 35 },
    { slot: 8, id: '', name: '頭像框 - 覺醒勳章', itemType: 'avatar_frame', rarity: 'epic', weight: 42 },
    { slot: 9, id: '', name: '戰備補給 880 金幣', itemType: 'gold', rarity: 'epic', weight: 50 },
    { slot: 10, id: '', name: '戰備補給 500 金幣', itemType: 'gold', rarity: 'epic', weight: 60 },
  ],
});

export default function DrawsManager({
  token,
  drawsVault,
  cratesStore,
  weaponsCatalog,
  onRefresh,
  onToast,
}: Props) {
  const [drawFilter, setDrawFilter] = useState<'all' | 'mythic' | 'dual_legendary' | 'archive' | 'legendary' | 'active_only'>('all');
  const [drawSearch, setDrawSearch] = useState('');
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [priceDraft, setPriceDraft] = useState<string>('');
  const [editingDraw, setEditingDraw] = useState<LuckyDrawDef | null>(null);
  const [savingDraw, setSavingDraw] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<string>('');

  const filteredDraws = drawsVault.filter((d) => {
    if (drawFilter === 'active_only' && !d.active) return false;
    if (drawFilter !== 'all' && drawFilter !== 'active_only' && d.drawType !== drawFilter) return false;
    if (drawSearch.trim()) {
      const q = drawSearch.trim().toLowerCase();
      return (
        d.title.toLowerCase().includes(q) ||
        d.featuredWeapon.toLowerCase().includes(q) ||
        (d.secondaryFeatured || '').toLowerCase().includes(q) ||
        (d.collabTag || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const toggleDraw = async (draw: LuckyDrawDef, nextActive: boolean) => {
    await fetch('/api/admin/draws/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ drawId: draw.id, active: nextActive }),
    });
    await onRefresh();
    onToast(`${draw.title} 已即時${nextActive ? '【回歸上架】' : '【封存下架】'}！`);
  };

  const setFeaturedDraw = async (draw: LuckyDrawDef) => {
    await fetch('/api/admin/draws/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ drawId: draw.id, active: true, isLobbyFeatured: true }),
    });
    await onRefresh();
    onToast(`大廳左上主打推薦已即時切換為：${draw.featuredWeapon}！`);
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
    await onRefresh();
    onToast('10 抽星幣價格已即時更新同步至前台！');
  };

  const toggleCrate = async (crate: SupplyCrateDef) => {
    await fetch('/api/admin/crates/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ crateId: crate.id, active: !crate.active }),
    });
    await onRefresh();
    onToast(`${crate.name} 已${!crate.active ? '上架' : '下架'}！`);
  };

  const handleSaveDraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDraw) return;
    setSavingDraw(true);
    try {
      const res = await fetch('/api/admin/draws/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ draw: editingDraw }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || '儲存轉盤失敗');
        return;
      }
      await onRefresh();
      setEditingDraw(null);
      onToast(`轉盤「${editingDraw.featuredWeapon}」已儲存並 0 秒同步到前台！（免重傳檔）`);
    } finally {
      setSavingDraw(false);
    }
  };

  const handleDeleteDraw = async (draw: LuckyDrawDef) => {
    if (!window.confirm(`確定要刪除轉盤「${draw.featuredWeapon}」嗎？`)) return;
    const res = await fetch('/api/admin/draws/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ drawId: draw.id }),
    });
    if (res.ok) {
      if (editingDraw?.id === draw.id) setEditingDraw(null);
      await onRefresh();
      onToast(`已刪除轉盤：${draw.featuredWeapon}`);
    }
  };

  const uploadBanner = async (file: File) => {
    if (!editingDraw) return;
    setUploadingSlot('banner');
    try {
      const url = await uploadImageToMedia(file, token, { maxWidth: 1280 });
      setEditingDraw((prev) => (prev ? { ...prev, bannerImage: url } : prev));
      onToast('轉盤封面圖片已上傳並存入雲端媒體庫！');
    } catch (err) {
      onToast(err instanceof Error ? err.message : '圖片上傳失敗');
    } finally {
      setUploadingSlot('');
    }
  };

  const uploadItemImage = async (idx: number, file: File) => {
    if (!editingDraw) return;
    setUploadingSlot(`slot_${idx}`);
    try {
      const url = await uploadImageToMedia(file, token, { preserveAlpha: true, maxWidth: 480 });
      setEditingDraw((prev) => {
        if (!prev) return prev;
        const nextItems = [...prev.items];
        nextItems[idx] = { ...nextItems[idx], image: url };
        return { ...prev, items: nextItems };
      });
      onToast(`第 ${idx + 1} 格獎勵圖片已上傳完成！`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : '圖片上傳失敗');
    } finally {
      setUploadingSlot('');
    }
  };

  const countByType = (t: LuckyDrawDef['drawType']) => drawsVault.filter((d) => d.drawType === t).length;

  return (
    <div>
      {/* 篩選與新增轉盤工具列 */}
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
            { k: 'all', label: `全部轉盤 (${drawsVault.length})` },
            { k: 'active_only', label: `目前上架中 (${drawsVault.filter((d) => d.active).length})` },
            { k: 'mythic', label: `神化武器 (${countByType('mythic')})` },
            { k: 'dual_legendary', label: `雙傳奇 (${countByType('dual_legendary')})` },
            { k: 'archive', label: `賽季典藏 (${countByType('archive')})` },
            { k: 'legendary', label: `傳奇武器 (${countByType('legendary')})` },
          ].map((f) => (
            <button
              key={f.k}
              type="button"
              className={drawFilter === f.k ? 'btn-tactical' : 'btn-ghost'}
              onClick={() => setDrawFilter(f.k as typeof drawFilter)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', padding: '6px 12px' }}>
            <Search size={16} color="var(--text-secondary)" />
            <input
              placeholder="搜尋武器或造型名..."
              value={drawSearch}
              onChange={(e) => setDrawSearch(e.target.value)}
              style={{ background: 'transparent', border: 'none', color: '#fff', outline: 'none', minWidth: 180 }}
            />
          </div>

          <button
            id="admin-new-draw-btn"
            type="button"
            className="btn-tactical"
            onClick={() => setEditingDraw(createBlankDraw())}
          >
            <Plus size={16} /> 新增全新轉盤（自訂圖片）
          </button>
        </div>
      </div>

      {/* 新增 / 編輯轉盤展開面板 */}
      {editingDraw && (
        <form
          onSubmit={handleSaveDraw}
          style={{
            marginBottom: 24,
            padding: 20,
            background: 'rgba(14, 19, 26, 0.98)',
            border: '1px solid #f2c929',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ fontSize: '1.12rem', fontWeight: 900, color: '#f2c929' }}>
              {editingDraw.id ? `編輯轉盤：${editingDraw.featuredWeapon}` : '建立全新幸運轉盤（免重傳檔，存檔即 0 秒上線）'}
            </h2>
            <button type="button" className="icon-sq-btn" onClick={() => setEditingDraw(null)}>
              <X size={16} />
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>轉盤標題</label>
              <input
                value={editingDraw.title}
                onChange={(e) => setEditingDraw({ ...editingDraw, title: e.target.value })}
                style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>主打武器 / 主獎名稱</label>
              <input
                value={editingDraw.featuredWeapon}
                onChange={(e) => setEditingDraw({ ...editingDraw, featuredWeapon: e.target.value })}
                style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>轉盤類型</label>
              <select
                value={editingDraw.drawType}
                onChange={(e) => setEditingDraw({ ...editingDraw, drawType: e.target.value as LuckyDrawDef['drawType'] })}
                style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
              >
                <option value="mythic">神化武器</option>
                <option value="legendary">傳奇武器</option>
                <option value="dual_legendary">雙傳奇回歸</option>
                <option value="archive">賽季典藏</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>聯動標籤（選填）</label>
              <input
                value={editingDraw.collabTag || ''}
                onChange={(e) => setEditingDraw({ ...editingDraw, collabTag: e.target.value })}
                placeholder="例如：聖誕限定"
                style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>雙傳奇副武器（選填）</label>
              <input
                value={editingDraw.secondaryFeatured || ''}
                onChange={(e) => setEditingDraw({ ...editingDraw, secondaryFeatured: e.target.value })}
                style={{ width: '100%', padding: 8, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
              />
            </div>
          </div>

          {/* 轉盤橫幅上傳 */}
          <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: 16, alignItems: 'center', padding: 12, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)' }}>
            <img
              src={editingDraw.bannerImage}
              alt="轉盤封面預覽"
              style={{ width: '100%', height: 112, objectFit: 'cover', border: '1px solid var(--line-strong)' }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>轉盤橫幅圖片（會顯示在大廳左上主打卡片與轉盤頁）</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <label className="btn-tactical" style={{ padding: '7px 14px', fontSize: '0.82rem', cursor: 'pointer' }}>
                  <ImagePlus size={15} /> {uploadingSlot === 'banner' ? '上傳中...' : '從電腦上傳轉盤封面圖'}
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) uploadBanner(f);
                      e.target.value = '';
                    }}
                  />
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', cursor: 'pointer', marginLeft: 8 }}>
                  <input
                    type="checkbox"
                    checked={editingDraw.active}
                    onChange={(e) => setEditingDraw({ ...editingDraw, active: e.target.checked })}
                  />
                  立即上架開放玩家抽獎
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', cursor: 'pointer', color: '#fef08a' }}>
                  <input
                    type="checkbox"
                    checked={editingDraw.isLobbyFeatured}
                    onChange={(e) => setEditingDraw({ ...editingDraw, isLobbyFeatured: e.target.checked })}
                  />
                  設為主大廳左上角推薦主打
                </label>
              </div>
            </div>
          </div>

          {/* 10 抽價格 */}
          <div style={{ padding: 12, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#f2c929', marginBottom: 8 }}>第 1 ~ 10 抽星幣價格設定</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, minmax(54px, 1fr))', gap: 6 }}>
              {editingDraw.prices.map((p, idx) => (
                <div key={idx}>
                  <div style={{ fontSize: '0.68rem', color: '#94a3b8', textAlign: 'center' }}>#{idx + 1}</div>
                  <input
                    type="number"
                    min={0}
                    value={p}
                    onChange={(e) => {
                      const next = [...editingDraw.prices];
                      next[idx] = Number(e.target.value) || 0;
                      setEditingDraw({ ...editingDraw, prices: next });
                    }}
                    style={{ width: '100%', padding: 6, textAlign: 'center', background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fff', fontSize: '0.8rem' }}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* 10 格獎品設定 + 個別格位傳圖 */}
          <div style={{ padding: 12, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)' }}>
            <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#f2c929', marginBottom: 8 }}>
              轉盤 10 格獎勵設定（可單獨為每一格上傳獎勵圖示）
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {editingDraw.items.map((it: DrawRewardItem, idx: number) => (
                <div
                  key={idx}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '38px 1.6fr 110px 96px 120px 64px 120px',
                    gap: 6,
                    alignItems: 'center',
                  }}
                >
                  <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#94a3b8', textAlign: 'center' }}>#{idx + 1}</span>
                  <input
                    value={it.name}
                    placeholder="獎品名稱"
                    onChange={(e) => {
                      const next = [...editingDraw.items];
                      next[idx] = { ...it, name: e.target.value };
                      setEditingDraw({ ...editingDraw, items: next });
                    }}
                    style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fff', fontSize: '0.8rem' }}
                  />
                  <select
                    value={it.itemType}
                    onChange={(e) => {
                      const next = [...editingDraw.items];
                      next[idx] = { ...it, itemType: e.target.value };
                      setEditingDraw({ ...editingDraw, items: next });
                    }}
                    style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fff', fontSize: '0.76rem' }}
                  >
                    <option value="weapon_skin">槍械造型</option>
                    <option value="character">特戰角色</option>
                    <option value="melee_skin">近戰造型</option>
                    <option value="tactical_skin">戰術道具</option>
                    <option value="calling_card">名片</option>
                    <option value="avatar_frame">頭像框</option>
                    <option value="gold">金幣</option>
                  </select>
                  <select
                    value={it.rarity}
                    onChange={(e) => {
                      const next = [...editingDraw.items];
                      next[idx] = { ...it, rarity: e.target.value as DrawRewardItem['rarity'] };
                      setEditingDraw({ ...editingDraw, items: next });
                    }}
                    style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fff', fontSize: '0.76rem' }}
                  >
                    <option value="mythic">神化</option>
                    <option value="legendary">傳奇</option>
                    <option value="epic">史詩</option>
                  </select>
                  <select
                    value={it.baseWeapon || ''}
                    onChange={(e) => {
                      const next = [...editingDraw.items];
                      next[idx] = { ...it, baseWeapon: e.target.value || undefined };
                      setEditingDraw({ ...editingDraw, items: next });
                    }}
                    style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fff', fontSize: '0.76rem' }}
                  >
                    <option value="">-- 對應原型槍 --</option>
                    {weaponsCatalog.map((w) => (
                      <option key={w.id} value={w.name}>{w.name}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    title="機率權重"
                    value={it.weight}
                    onChange={(e) => {
                      const next = [...editingDraw.items];
                      next[idx] = { ...it, weight: Number(e.target.value) || 1 };
                      setEditingDraw({ ...editingDraw, items: next });
                    }}
                    style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fde68a', fontSize: '0.8rem' }}
                  />
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    {it.image && <img src={it.image} alt="" style={{ width: 28, height: 28, objectFit: 'contain', background: '#0b0e13' }} />}
                    <label className="btn-ghost" style={{ padding: '4px 8px', fontSize: '0.72rem', cursor: 'pointer', flex: 1, textAlign: 'center' }}>
                      {uploadingSlot === `slot_${idx}` ? '上傳中' : it.image ? '換圖' : '傳圖'}
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) uploadItemImage(idx, f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button type="submit" className="btn-tactical" disabled={savingDraw} style={{ flex: 1 }}>
              <Save size={16} /> {savingDraw ? '儲存同步中...' : '儲存轉盤並 0 秒同步上線（免重傳檔）'}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setEditingDraw(null)}>
              取消
            </button>
          </div>
        </form>
      )}

      {/* 轉盤寶庫卡片清單 */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(335px, 1fr))', gap: 14, marginBottom: 32 }}>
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
            <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
              <img
                src={draw.bannerImage}
                alt={draw.featuredWeapon}
                style={{ width: 78, height: 54, objectFit: 'cover', border: '1px solid var(--line-subtle)', flexShrink: 0 }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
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
                  {draw.isLobbyFeatured && <span className="rarity-badge rarity-legendary">★ 主打</span>}
                </div>
                <div style={{ fontWeight: 900, fontSize: '0.98rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {draw.featuredWeapon}
                </div>
                {draw.secondaryFeatured && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--gold-bright)' }}>＋ {draw.secondaryFeatured}</div>
                )}
              </div>
              <button
                type="button"
                className={draw.active ? 'btn-tactical' : 'btn-ghost'}
                style={{ padding: '6px 10px', fontSize: '0.76rem', flexShrink: 0 }}
                onClick={() => toggleDraw(draw, !draw.active)}
              >
                {draw.active ? '下架' : '回歸'}
              </button>
            </div>

            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: 10 }}>
              10 抽星幣：{draw.prices.join(' / ')}
            </div>

            {editingPriceId === draw.id ? (
              <div style={{ marginBottom: 8 }}>
                <input
                  value={priceDraft}
                  onChange={(e) => setPriceDraft(e.target.value)}
                  placeholder="逗號分隔 10 個星幣價格..."
                  style={{ width: '100%', padding: 7, background: 'var(--bg-obsidian)', border: '1px solid var(--gold-primary)', color: '#fff', fontSize: '0.82rem', marginBottom: 6 }}
                />
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn-tactical" style={{ flex: 1, padding: '6px 10px', fontSize: '0.78rem' }} onClick={() => saveDrawPrices(draw.id, false)}>
                    儲存新價格
                  </button>
                  <button type="button" className="btn-ghost" style={{ padding: '6px 10px', fontSize: '0.78rem' }} onClick={() => setEditingPriceId(null)}>
                    取消
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ flex: 1, padding: '6px 8px', fontSize: '0.76rem' }}
                  onClick={() => setEditingDraw(structuredClone(draw))}
                >
                  <Pencil size={13} /> 編輯／換圖
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ padding: '6px 8px', fontSize: '0.76rem' }}
                  onClick={() => {
                    setEditingPriceId(draw.id);
                    setPriceDraft(draw.prices.join(', '));
                  }}
                >
                  改價格
                </button>
                {!draw.isLobbyFeatured && (
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ padding: '6px 8px', fontSize: '0.76rem', color: 'var(--gold-bright)' }}
                    onClick={() => setFeaturedDraw(draw)}
                  >
                    <Star size={13} /> 主打
                  </button>
                )}
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ padding: '6px 8px', color: '#fca5a5' }}
                  title="刪除轉盤"
                  onClick={() => handleDeleteDraw(draw)}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* 補給箱開關管理 */}
      <h2 style={{ fontSize: '1.1rem', marginBottom: 12, color: 'var(--ice-cyan)', display: 'flex', alignItems: 'center', gap: 8 }}>
        <Box size={19} /> 綜合補給箱即時開關 ({cratesStore.length} 款)
      </h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
        {cratesStore.map((crate) => (
          <div
            key={crate.id}
            style={{
              padding: 14,
              background: 'var(--bg-panel-solid)',
              border: crate.active ? '1px solid var(--ice-cyan)' : '1px solid var(--line-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>{crate.name}</div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                單抽 {crate.priceStarCoins} 星幣 ｜ 十連 {crate.tenPullPrice} 星幣
              </div>
            </div>
            <button type="button" className="btn-ghost" style={{ padding: '6px 10px' }} onClick={() => toggleCrate(crate)}>
              {crate.active ? <ToggleRight size={22} color="#6ee7b7" /> : <ToggleLeft size={22} color="var(--text-muted)" />}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
