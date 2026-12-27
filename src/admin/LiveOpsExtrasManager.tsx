import React, { useState } from 'react';
import {
  Gift,
  ImagePlus,
  Music,
  Newspaper,
  Pin,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { LOBBY_THEMES } from '../data/visualCatalog.ts';
import { readFileAsBase64, uploadImageToMedia } from './mediaUpload.ts';
import type { NewsPostDef, RedeemCodeDef } from '../types.ts';

interface GrantableItem {
  id: string;
  name: string;
  itemType: string;
  rarity: string;
  baseWeapon?: string;
}

interface Props {
  token: string;
  gameConfig: {
    lobbyTheme?: string;
    customLobbyBg?: string;
    lobbyBgmUrl?: string;
    lobbyBgmName?: string;
    lobbyBgmVolume?: number;
  };
  redeemCodes: RedeemCodeDef[];
  newsPosts: NewsPostDef[];
  grantableItems: GrantableItem[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export default function LiveOpsExtrasManager({
  token,
  gameConfig,
  redeemCodes,
  newsPosts,
  grantableItems,
  onRefresh,
  onToast,
}: Props) {
  const [subTab, setSubTab] = useState<'theme' | 'codes' | 'news'>('theme');

  // Theme & BGM state
  const [uploadingBg, setUploadingBg] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);

  // Redeem code form
  const [codeDraft, setCodeDraft] = useState({
    code: '',
    title: '官方限定戰備序號',
    rewardGold: 1000,
    rewardStar: 200,
    rewardItemIdx: '',
    maxUses: 500,
    expiresAt: '2027-12-31',
    active: true,
  });

  // News post form
  const [postDraft, setPostDraft] = useState<Partial<NewsPostDef>>({
    id: '',
    title: '',
    tag: '最新消息',
    content: '',
    image: '',
    pinned: false,
    published: true,
  });
  const [savingPost, setSavingPost] = useState(false);

  const saveConfigPatch = async (patch: Record<string, unknown>, msg: string) => {
    const res = await fetch('/api/admin/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ pushPopup: false, config: patch }),
    });
    if (res.ok) {
      await onRefresh();
      onToast(msg);
    } else {
      onToast('更新失敗，請稍後再試');
    }
  };

  const handleUploadCustomBg = async (file: File) => {
    setUploadingBg(true);
    try {
      const url = await uploadImageToMedia(file, token, { maxWidth: 1600 });
      await saveConfigPatch(
        { customLobbyBg: url },
        '已上傳並即時套用自訂大廳背景圖！（0 秒同步全服）'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : '背景圖片上傳失敗');
    } finally {
      setUploadingBg(false);
    }
  };

  const handleUploadAudio = async (file: File) => {
    if (file.size > 14 * 1024 * 1024) {
      onToast('音訊檔案請小於 14MB（建議使用 MP3 壓縮）');
      return;
    }
    setUploadingAudio(true);
    try {
      const base64 = await readFileAsBase64(file);
      const res = await fetch('/api/admin/media/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type || 'audio/mpeg',
          dataBase64: base64,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || '音訊上傳失敗');
        return;
      }
      await saveConfigPatch(
        { lobbyBgmUrl: data.asset.url, lobbyBgmName: file.name },
        `大廳循環背景音樂已更新為：${file.name}（玩家大廳將自動循環播放）`
      );
    } finally {
      setUploadingAudio(false);
    }
  };

  const handleSaveCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeDraft.code.trim()) {
      onToast('請輸入序號代碼');
      return;
    }
    const rewardItem =
      codeDraft.rewardItemIdx !== '' ? grantableItems[Number(codeDraft.rewardItemIdx)] : null;
    const res = await fetch('/api/admin/codes/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        codeEntry: {
          code: codeDraft.code.trim().toUpperCase(),
          title: codeDraft.title,
          rewardGold: Number(codeDraft.rewardGold) || 0,
          rewardStar: Number(codeDraft.rewardStar) || 0,
          rewardItem,
          maxUses: Number(codeDraft.maxUses) || 0,
          expiresAt: codeDraft.expiresAt,
          active: codeDraft.active,
        },
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast(data.error || '儲存兌換碼失敗');
      return;
    }
    await onRefresh();
    onToast(`兌換碼【${data.savedCode.code}】已建立／更新！`);
    setCodeDraft({ ...codeDraft, code: '' });
  };

  const handleToggleCode = async (c: RedeemCodeDef) => {
    await fetch('/api/admin/codes/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ codeEntry: { ...c, active: !c.active } }),
    });
    await onRefresh();
    onToast(`序號 ${c.code} 已${!c.active ? '啟用' : '停用'}`);
  };

  const handleDeleteCode = async (code: string) => {
    if (!window.confirm(`確定刪除兌換碼 ${code}？`)) return;
    await fetch('/api/admin/codes/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ code }),
    });
    await onRefresh();
    onToast(`已刪除兌換碼 ${code}`);
  };

  const handleUploadNewsImage = async (file: File) => {
    try {
      const url = await uploadImageToMedia(file, token, { maxWidth: 1280 });
      setPostDraft((p) => ({ ...p, image: url }));
      onToast('貼文配圖已上傳成功！');
    } catch (err) {
      onToast(err instanceof Error ? err.message : '圖片上傳失敗');
    }
  };

  const handleSaveNews = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postDraft.title?.trim() || !postDraft.content?.trim()) {
      onToast('請填寫貼文標題與內文');
      return;
    }
    setSavingPost(true);
    try {
      const res = await fetch('/api/admin/news/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ post: postDraft }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || '發布失敗');
        return;
      }
      await onRefresh();
      onToast(`貼文「${postDraft.title}」已同步發布到前台 NEW 最新消息！`);
      setPostDraft({ id: '', title: '', tag: '最新消息', content: '', image: '', pinned: false, published: true });
    } finally {
      setSavingPost(false);
    }
  };

  const handleDeleteNews = async (id: string, title: string) => {
    if (!window.confirm(`確定刪除貼文「${title}」？`)) return;
    await fetch('/api/admin/news/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id }),
    });
    await onRefresh();
    onToast('已刪除新聞貼文');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* 子分頁 */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className={subTab === 'theme' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSubTab('theme')}>
          <Music size={16} /> 大廳背景主題 & 音樂上傳
        </button>
        <button className={subTab === 'news' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSubTab('news')}>
          <Newspaper size={16} /> NEW 最新消息貼文 ({newsPosts.length})
        </button>
        <button className={subTab === 'codes' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSubTab('codes')}>
          <Gift size={16} /> 兌換碼序號管理 ({redeemCodes.length})
        </button>
      </div>

      {/* 1. 大廳背景主題 & 音樂上傳 */}
      {subTab === 'theme' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 20 }}>
          <section style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20 }}>
            <h2 style={{ fontSize: '1.08rem', fontWeight: 900, color: '#f2c929', marginBottom: 8 }}>
              <Sparkles size={17} /> 一鍵切換大廳 3D 背景主題（0 秒同步全服）
            </h2>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: 14 }}>
              點擊下方任一場景，所有線上玩家的大廳背景會立刻熱切換；也可以自行上傳電腦圖片作為專屬背景。
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 10, marginBottom: 14 }}>
              {LOBBY_THEMES.map((t) => {
                const active = !gameConfig.customLobbyBg && (gameConfig.lobbyTheme || 'dusk_outpost') === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() =>
                      saveConfigPatch(
                        { lobbyTheme: t.id, customLobbyBg: '' },
                        `全服大廳主題已即時切換為【${t.name}】！`
                      )
                    }
                    style={{
                      padding: 0,
                      background: 'var(--bg-obsidian)',
                      border: active ? '2px solid #f2c929' : '1px solid var(--line-subtle)',
                      overflow: 'hidden',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <img src={t.bgImage} alt={t.name} style={{ width: '100%', height: 92, objectFit: 'cover', display: 'block' }} />
                    <div style={{ padding: '8px 10px' }}>
                      <div style={{ fontWeight: 900, fontSize: '0.88rem', color: active ? '#f2c929' : '#fff' }}>
                        {active ? '★ ' : ''}
                        {t.name}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>{t.subtitle}</div>
                    </div>
                  </button>
                );
              })}
            </div>
            <label className="btn-ghost" style={{ cursor: 'pointer', width: '100%', justifyContent: 'center' }}>
              <ImagePlus size={16} /> {uploadingBg ? '上傳中…' : '自行上傳自訂大廳背景圖'}
              <input
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadCustomBg(f);
                  e.target.value = '';
                }}
              />
            </label>
          </section>

          <section style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20 }}>
            <h2 style={{ fontSize: '1.08rem', fontWeight: 900, color: 'var(--ice-cyan)', marginBottom: 8 }}>
              <Music size={17} /> 大廳背景音樂上傳（自動循環播放）
            </h2>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: 14 }}>
              支援 MP3、WAV、OGG、M4A（上限 14MB）。上傳後會永久保存在雲端資料庫，所有玩家登入大廳後自動循環播放，玩家也可在左上角或設定調整音量與靜音。
            </p>
            <div style={{ padding: 14, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)', marginBottom: 14 }}>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: 6 }}>
                目前大廳曲目：
                <strong style={{ color: '#f2c929' }}>
                  {gameConfig.lobbyBgmName || (gameConfig.lobbyBgmUrl ? '自訂音訊' : '尚未設定')}
                </strong>
              </div>
              {gameConfig.lobbyBgmUrl && (
                <audio controls loop src={gameConfig.lobbyBgmUrl} style={{ width: '100%', marginTop: 6 }} />
              )}
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <label className="btn-tactical" style={{ cursor: 'pointer', flex: 1, justifyContent: 'center' }}>
                <Music size={16} /> {uploadingAudio ? '上傳音訊中…' : '選擇電腦音樂檔並上傳 (.mp3/.wav/.ogg)'}
                <input
                  type="file"
                  accept="audio/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadAudio(f);
                    e.target.value = '';
                  }}
                />
              </label>
              {gameConfig.lobbyBgmUrl && (
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ color: '#fca5a5' }}
                  onClick={() => saveConfigPatch({ lobbyBgmUrl: '', lobbyBgmName: '' }, '已清除大廳背景音樂')}
                >
                  <Trash2 size={15} /> 移除音樂
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {/* 2. NEW 最新消息貼文發布 */}
      {subTab === 'news' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 1fr) 1.1fr', gap: 20, alignItems: 'start' }}>
          <form
            onSubmit={handleSaveNews}
            style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <h2 style={{ fontSize: '1.05rem', fontWeight: 900, color: '#f2c929' }}>
              {postDraft.id ? '編輯新聞貼文' : '發布 NEW 最新消息貼文'}
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>
              <input
                placeholder="貼文標題"
                value={postDraft.title || ''}
                onChange={(e) => setPostDraft({ ...postDraft, title: e.target.value })}
                style={{ padding: 9, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
              />
              <input
                placeholder="標籤（例：更新公告）"
                value={postDraft.tag || ''}
                onChange={(e) => setPostDraft({ ...postDraft, tag: e.target.value })}
                style={{ padding: 9, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
              />
            </div>
            <textarea
              rows={5}
              placeholder="輸入貼文內容（支援換行分段）..."
              value={postDraft.content || ''}
              onChange={(e) => setPostDraft({ ...postDraft, content: e.target.value })}
              style={{ padding: 10, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff', lineHeight: 1.5 }}
            />
            {postDraft.image && (
              <img src={postDraft.image} alt="preview" style={{ width: '100%', height: 140, objectFit: 'cover', border: '1px solid var(--line-subtle)' }} />
            )}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <label className="btn-ghost" style={{ cursor: 'pointer', fontSize: '0.82rem' }}>
                <ImagePlus size={15} /> 上傳貼文配圖
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadNewsImage(f);
                    e.target.value = '';
                  }}
                />
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem' }}>
                <input
                  type="checkbox"
                  checked={Boolean(postDraft.pinned)}
                  onChange={(e) => setPostDraft({ ...postDraft, pinned: e.target.checked })}
                />
                置頂顯示
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem' }}>
                <input
                  type="checkbox"
                  checked={postDraft.published !== false}
                  onChange={(e) => setPostDraft({ ...postDraft, published: e.target.checked })}
                />
                立即公開
              </label>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="btn-tactical" disabled={savingPost} style={{ flex: 1 }}>
                <Save size={15} /> {savingPost ? '發布中…' : '發布 / 更新貼文（0 秒同步）'}
              </button>
              {postDraft.id && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setPostDraft({ id: '', title: '', tag: '最新消息', content: '', image: '', pinned: false, published: true })}
                >
                  取消編輯
                </button>
              )}
            </div>
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {newsPosts.map((p) => (
              <div
                key={p.id}
                style={{
                  padding: 14,
                  background: 'var(--bg-panel-solid)',
                  border: p.pinned ? '1px solid #f2c929' : '1px solid var(--line-subtle)',
                  display: 'flex',
                  gap: 12,
                  alignItems: 'center',
                }}
              >
                {p.image && <img src={p.image} alt={p.title} style={{ width: 92, height: 64, objectFit: 'cover', flexShrink: 0 }} />}
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                    {p.pinned && <Pin size={12} color="#f2c929" />}
                    {p.title}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 2 }}>
                    {p.tag} ｜ {p.published ? '公開中' : '草稿'} ｜ {p.createdAt.slice(0, 10)}
                  </div>
                </div>
                <button className="btn-ghost" style={{ padding: '6px 10px', fontSize: '0.76rem' }} onClick={() => setPostDraft(p)}>
                  編輯
                </button>
                <button
                  className="btn-ghost"
                  style={{ padding: '6px 8px', color: '#fca5a5' }}
                  onClick={() => handleDeleteNews(p.id, p.title)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. 兌換碼序號管理 */}
      {subTab === 'codes' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 1fr) 1.1fr', gap: 20, alignItems: 'start' }}>
          <form
            onSubmit={handleSaveCode}
            style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <h2 style={{ fontSize: '1.05rem', fontWeight: 900, color: '#f2c929' }}>
              <Plus size={16} /> 新增 / 更新兌換碼序號
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <input
                placeholder="序號代碼（例：NEWYEAR2027）"
                value={codeDraft.code}
                onChange={(e) => setCodeDraft({ ...codeDraft, code: e.target.value.toUpperCase() })}
                style={{ padding: 9, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#f2c929', fontFamily: 'var(--font-tactical)' }}
              />
              <input
                placeholder="禮包名稱"
                value={codeDraft.title}
                onChange={(e) => setCodeDraft({ ...codeDraft, title: e.target.value })}
                style={{ padding: 9, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>附贈金幣</label>
                <input
                  type="number"
                  min={0}
                  value={codeDraft.rewardGold}
                  onChange={(e) => setCodeDraft({ ...codeDraft, rewardGold: Number(e.target.value) })}
                  style={{ width: '100%', padding: 8, marginTop: 3, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>附贈星幣</label>
                <input
                  type="number"
                  min={0}
                  value={codeDraft.rewardStar}
                  onChange={(e) => setCodeDraft({ ...codeDraft, rewardStar: Number(e.target.value) })}
                  style={{ width: '100%', padding: 8, marginTop: 3, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>最多兌換人數 (0=無限)</label>
                <input
                  type="number"
                  min={0}
                  value={codeDraft.maxUses}
                  onChange={(e) => setCodeDraft({ ...codeDraft, maxUses: Number(e.target.value) })}
                  style={{ width: '100%', padding: 8, marginTop: 3, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>到期日</label>
                <input
                  type="date"
                  value={codeDraft.expiresAt}
                  onChange={(e) => setCodeDraft({ ...codeDraft, expiresAt: e.target.value })}
                  style={{ width: '100%', padding: 8, marginTop: 3, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
                />
              </div>
            </div>
            <select
              value={codeDraft.rewardItemIdx}
              onChange={(e) => setCodeDraft({ ...codeDraft, rewardItemIdx: e.target.value })}
              style={{ padding: 9, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
            >
              <option value="">-- 不附贈裝備（僅貨幣） --</option>
              {grantableItems.map((it, idx) => (
                <option key={it.id} value={String(idx)}>
                  [{it.rarity.toUpperCase()}] {it.name}
                </option>
              ))}
            </select>
            <button type="submit" className="btn-tactical">
              <Save size={15} /> 建立 / 儲存兌換碼
            </button>
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {redeemCodes.map((c) => (
              <div
                key={c.code}
                style={{
                  padding: 14,
                  background: 'var(--bg-panel-solid)',
                  border: c.active ? '1px solid rgba(110,231,183,0.4)' : '1px solid var(--line-subtle)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ fontWeight: 900, color: '#f2c929', fontFamily: 'var(--font-tactical)', fontSize: '1rem' }}>
                    {c.code} <span style={{ color: '#fff', fontSize: '0.84rem', fontFamily: 'inherit' }}>— {c.title}</span>
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                    金幣 +{c.rewardGold} ｜ 星幣 +{c.rewardStar} {c.rewardItem ? `｜ ${c.rewardItem.name}` : ''}
                    <br />
                    已領取：{c.usedCount} / {c.maxUses || '∞'} ｜ 到期：{c.expiresAt || '永久'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className="btn-ghost" style={{ padding: '6px 10px', fontSize: '0.76rem' }} onClick={() => handleToggleCode(c)}>
                    {c.active ? '停用' : '啟用'}
                  </button>
                  <button className="btn-ghost" style={{ padding: '6px 8px', color: '#fca5a5' }} onClick={() => handleDeleteCode(c.code)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
