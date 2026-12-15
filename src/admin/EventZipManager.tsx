import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Download,
  Eye,
  FileArchive,
  FileCode2,
  ImagePlus,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { readFileAsBase64, uploadImageToMedia } from './mediaUpload.ts';
import type {
  EventCustomRewardDef,
  EventMilestoneDef,
  EventMissionDef,
  EventSignInDayDef,
  LuckyDrawDef,
  ReturnEventDef,
} from '../types.ts';

interface GrantableItem {
  id: string;
  name: string;
  itemType: string;
  rarity: string;
  baseWeapon?: string;
}

interface Props {
  token: string;
  eventsCatalog: ReturnEventDef[];
  drawsVault: LuckyDrawDef[];
  grantableItems: GrantableItem[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

const createBlankEventTemplate = (mode: 'template' | 'custom_bundle' = 'template'): ReturnEventDef => ({
  id: '',
  title: mode === 'custom_bundle' ? '全新自訂排版活動' : '全新限時回歸作戰',
  subtitle: '登入遊戲大廳並完成指定任務，即可領取免費金幣、星幣與專屬武器造型！',
  tag: '限時活動',
  theme: 'dusk_gold',
  startDate: '2026-12-20',
  endDate: '2026-12-30',
  active: true,
  allowEarlyClaim: true,
  bannerImage: '/assets/event_christmas_return_banner.jpg',
  linkedDrawId: 'draw_mythic_1',
  eventMode: mode,
  customRewards: [
    {
      id: 'gift_welcome',
      label: '自訂活動見面大禮',
      reward: { gold: 1000, star: 200 },
    },
  ],
  signInDays: [
    { day: 1, label: '第 1 日補給', reward: { gold: 800 } },
    { day: 2, label: '第 2 日星幣', reward: { star: 200 } },
    { day: 3, label: '第 3 日軍需', reward: { gold: 1200 } },
    { day: 4, label: '第 4 日星幣', reward: { star: 300 } },
    { day: 5, label: '第 5 日補給', reward: { gold: 1500 } },
    { day: 6, label: '第 6 日軍需', reward: { star: 500 } },
    { day: 7, label: '第 7 日最終大獎', reward: { gold: 3000, star: 800 } },
  ],
  missions: [
    { id: 'm_login', title: '每日報到登入大廳', type: 'login', target: 1, points: 25, reward: { gold: 500 } },
    { id: 'm_match1', title: '完成 1 場任意對戰', type: 'matches', target: 1, points: 25, reward: { star: 150 } },
  ],
  milestones: [
    { id: 'ms_25', requiredPoints: 25, label: '25 積分補給', reward: { gold: 1000 } },
    { id: 'ms_50', requiredPoints: 50, label: '50 積分大獎', reward: { star: 500 } },
  ],
});

export default function EventZipManager({
  token,
  eventsCatalog,
  drawsVault,
  grantableItems,
  onRefresh,
  onToast,
}: Props) {
  const [eventDraft, setEventDraft] = useState<ReturnEventDef>(() =>
    eventsCatalog[0] ? structuredClone(eventsCatalog[0]) : createBlankEventTemplate()
  );
  const initRef = useRef(false);
  const [savingEvent, setSavingEvent] = useState(false);
  const [uploadingBundle, setUploadingBundle] = useState(false);
  const [uploadedFileList, setUploadedFileList] = useState<string[]>([]);
  const [showBundlePreview, setShowBundlePreview] = useState(false);

  useEffect(() => {
    if (!initRef.current && eventsCatalog.length > 0) {
      initRef.current = true;
      setEventDraft(structuredClone(eventsCatalog[0]));
    }
  }, [eventsCatalog]);

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventDraft.title.trim()) {
      onToast('請輸入活動名稱');
      return;
    }
    setSavingEvent(true);
    try {
      const res = await fetch('/api/admin/events/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ event: eventDraft }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || '儲存活動失敗');
        return;
      }
      if (data.savedEvent) {
        setEventDraft(structuredClone(data.savedEvent));
      }
      await onRefresh();
      onToast(`活動「${eventDraft.title}」已儲存並 0 秒同步到所有玩家前台！（免重傳檔案）`);
    } finally {
      setSavingEvent(false);
    }
  };

  const handleToggleEvent = async (ev: ReturnEventDef) => {
    const res = await fetch('/api/admin/events/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ eventId: ev.id, active: !ev.active }),
    });
    if (res.ok) {
      await onRefresh();
      onToast(`活動「${ev.title}」已即時${!ev.active ? '【上架開放】' : '【下架封存】'}！`);
    }
  };

  const handleDeleteEvent = async (ev: ReturnEventDef) => {
    if (!window.confirm(`確定要永久刪除活動「${ev.title}」嗎？`)) return;
    const res = await fetch('/api/admin/events/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ eventId: ev.id }),
    });
    if (res.ok) {
      if (eventDraft.id === ev.id) {
        setEventDraft(createBlankEventTemplate());
      }
      await onRefresh();
      onToast(`已刪除活動「${ev.title}」，並已即時同步至前台！`);
    }
  };

  const handleUploadZip = async (file: File) => {
    setUploadingBundle(true);
    try {
      const b64 = await readFileAsBase64(file);
      const res = await fetch('/api/admin/events/upload-bundle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          eventId: eventDraft.id || undefined,
          event: { ...eventDraft, eventMode: 'custom_bundle' },
          zipBase64: b64,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || '上傳 .zip 活動包失敗');
        return;
      }
      if (data.savedEvent) {
        setEventDraft(structuredClone(data.savedEvent));
      }
      setUploadedFileList(data.files || []);
      setShowBundlePreview(true);
      await onRefresh();
      onToast(`已成功解析並同步 ${data.files?.length || 0} 個活動檔案（0 秒上線，免重傳 GitHub）！`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : '上傳 .zip 失敗');
    } finally {
      setUploadingBundle(false);
    }
  };

  const handleUploadHtml = async (file: File) => {
    setUploadingBundle(true);
    try {
      const htmlText = await file.text();
      const res = await fetch('/api/admin/events/upload-bundle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          eventId: eventDraft.id || undefined,
          event: { ...eventDraft, eventMode: 'custom_bundle' },
          htmlContent: htmlText,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || '上傳 HTML 失敗');
        return;
      }
      if (data.savedEvent) setEventDraft(structuredClone(data.savedEvent));
      setUploadedFileList(data.files || ['index.html']);
      setShowBundlePreview(true);
      await onRefresh();
      onToast('自訂 HTML 活動頁已儲存並 0 秒同步至全服！');
    } finally {
      setUploadingBundle(false);
    }
  };

  const handleDownloadSampleZip = async () => {
    const res = await fetch('/api/admin/events/sample-zip', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      onToast('下載範例失敗');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample-custom-event.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onToast('已下載範例活動包 sample-custom-event.zip（解壓即可參考或直接修改）！');
  };

  const isCustomBundle = eventDraft.eventMode === 'custom_bundle';

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 370px) 1fr', gap: 22, alignItems: 'start' }}>
      {/* 左欄：活動列表與新增按鈕 */}
      <aside style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div
          style={{
            padding: 15,
            background: 'rgba(16, 23, 30, 0.94)',
            border: '1px solid rgba(242, 201, 41, 0.45)',
            borderLeft: '4px solid #f2c929',
          }}
        >
          <div style={{ fontWeight: 900, fontSize: '0.94rem', color: '#f2c929', marginBottom: 4 }}>
            支援「整個 .zip 活動資料夾」直接上傳！
          </div>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            想換完全不同的排版？把你的 <code>index.html</code> + <code>style.css</code> + 圖片資料夾壓成 <code>.zip</code> 上傳，立刻 0 秒同步玩家前台，永遠免重傳遊戲！
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button
            type="button"
            className="btn-tactical"
            style={{ padding: '9px 10px', fontSize: '0.8rem' }}
            onClick={() => {
              setEventDraft(createBlankEventTemplate('custom_bundle'));
              setUploadedFileList([]);
              setShowBundlePreview(false);
              onToast('已建立空白「.zip 自訂排版活動」，請在右側上傳壓縮包！');
            }}
          >
            <FileArchive size={15} /> 新增 .zip 自訂活動
          </button>
          <button
            type="button"
            className="btn-ghost"
            style={{ padding: '9px 10px', fontSize: '0.8rem' }}
            onClick={() => {
              setEventDraft(createBlankEventTemplate('template'));
              setUploadedFileList([]);
              setShowBundlePreview(false);
              onToast('已建立空白「快速簽到範本」活動！');
            }}
          >
            <Plus size={15} /> 新增簽到範本
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {eventsCatalog.map((ev) => (
            <div
              key={ev.id}
              style={{
                background: 'var(--bg-panel-solid)',
                border:
                  eventDraft.id === ev.id
                    ? '1px solid #f2c929'
                    : ev.active
                    ? '1px solid rgba(110, 231, 183, 0.4)'
                    : '1px solid var(--line-subtle)',
                overflow: 'hidden',
              }}
            >
              <div style={{ position: 'relative', height: 90, background: '#0b1016' }}>
                <img
                  src={ev.bannerImage}
                  alt={ev.title}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', opacity: ev.active ? 1 : 0.45 }}
                />
                <span
                  className={`rarity-badge ${ev.active ? 'rarity-legendary' : 'rarity-common'}`}
                  style={{ position: 'absolute', top: 8, left: 8 }}
                >
                  {ev.active ? '進行中' : '已下架'}
                </span>
                {ev.eventMode === 'custom_bundle' && (
                  <span className="rarity-badge rarity-epic" style={{ position: 'absolute', top: 8, right: 8 }}>
                    ZIP 自訂版型
                  </span>
                )}
              </div>
              <div style={{ padding: 12 }}>
                <div style={{ fontWeight: 900, fontSize: '0.94rem', color: '#fff' }}>{ev.title}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 3, fontFamily: 'var(--font-tactical)' }}>
                  {ev.tag} ｜ {ev.startDate} ~ {ev.endDate}
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn-tactical"
                    style={{ flex: 1, padding: '6px 10px', fontSize: '0.78rem' }}
                    onClick={() => {
                      setEventDraft(structuredClone(ev));
                      setShowBundlePreview(false);
                      onToast(`已載入活動「${ev.title}」`);
                    }}
                  >
                    編輯內容
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                    onClick={() => handleToggleEvent(ev)}
                  >
                    {ev.active ? '下架' : '上架'}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ padding: '6px 8px', color: '#fca5a5' }}
                    onClick={() => handleDeleteEvent(ev)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* 右欄：活動編輯器 */}
      <form
        onSubmit={handleSaveEvent}
        style={{
          background: 'var(--bg-panel-solid)',
          border: '1px solid var(--line-strong)',
          padding: 22,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h2 style={{ fontSize: '1.12rem', fontWeight: 900, color: 'var(--gold-bright)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Calendar size={18} /> {eventDraft.id ? `編輯活動：${eventDraft.title}` : '建立全新活動頁面'}
          </h2>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'var(--font-tactical)' }}>
            ID: {eventDraft.id || '自動產生'}
          </span>
        </div>

        {/* 活動運作模式切換 */}
        <div style={{ display: 'flex', gap: 10, padding: 10, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={!isCustomBundle ? 'btn-tactical' : 'btn-ghost'}
            style={{ flex: 1, padding: '8px 14px', fontSize: '0.84rem' }}
            onClick={() => setEventDraft({ ...eventDraft, eventMode: 'template' })}
          >
            模式 A：快速套版（7日簽到＋任務＋海報）
          </button>
          <button
            id="admin-event-mode-zip"
            type="button"
            className={isCustomBundle ? 'btn-tactical' : 'btn-ghost'}
            style={{ flex: 1, padding: '8px 14px', fontSize: '0.84rem' }}
            onClick={() => setEventDraft({ ...eventDraft, eventMode: 'custom_bundle' })}
          >
            模式 B：上傳整個 .zip 活動資料夾（完全自訂排版）
          </button>
        </div>

        {/* 基本資訊 */}
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
          <div>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>活動主標題</label>
            <input
              value={eventDraft.title}
              onChange={(e) => setEventDraft({ ...eventDraft, title: e.target.value })}
              style={{ width: '100%', padding: 9, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
            />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>活動標籤</label>
            <input
              value={eventDraft.tag}
              onChange={(e) => setEventDraft({ ...eventDraft, tag: e.target.value })}
              style={{ width: '100%', padding: 9, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
          <div>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>開始日期</label>
            <input
              type="date"
              value={eventDraft.startDate}
              onChange={(e) => setEventDraft({ ...eventDraft, startDate: e.target.value })}
              style={{ width: '100%', padding: 9, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
            />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>結束日期</label>
            <input
              type="date"
              value={eventDraft.endDate}
              onChange={(e) => setEventDraft({ ...eventDraft, endDate: e.target.value })}
              style={{ width: '100%', padding: 9, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
            />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>聯動轉盤</label>
            <select
              value={eventDraft.linkedDrawId || ''}
              onChange={(e) => setEventDraft({ ...eventDraft, linkedDrawId: e.target.value || undefined })}
              style={{ width: '100%', padding: 9, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
            >
              <option value="">-- 不聯動轉盤 --</option>
              {drawsVault.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.featuredWeapon} ({d.title})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', padding: '10px 14px', background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={eventDraft.active}
              onChange={(e) => setEventDraft({ ...eventDraft, active: e.target.checked })}
            />
            立即在前台上架顯示
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', cursor: 'pointer', color: '#fef08a' }}>
            <input
              type="checkbox"
              checked={eventDraft.allowEarlyClaim}
              onChange={(e) => setEventDraft({ ...eventDraft, allowEarlyClaim: e.target.checked })}
            />
            允許活動日期前搶先領取獎勵
          </label>
        </div>

        {/* 活動小卡片縮圖上傳（顯示於大廳左側與活動列表） */}
        <div style={{ padding: 14, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)' }}>
          <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#fff', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
            <ImagePlus size={16} color="#f2c929" /> 活動入口封面圖片（存入雲端媒體庫，顯示於大廳與左側列表）
          </div>
          <img
            src={eventDraft.bannerImage}
            alt="活動封面預覽"
            style={{ width: '100%', height: 136, objectFit: 'cover', border: '1px solid var(--line-strong)', marginBottom: 10 }}
          />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <label className="btn-tactical" style={{ padding: '7px 14px', fontSize: '0.82rem', cursor: 'pointer' }}>
              <ImagePlus size={15} /> 從電腦選圖片上傳
              <input
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    const url = await uploadImageToMedia(file, token, { maxWidth: 1280 });
                    setEventDraft((prev) => ({ ...prev, bannerImage: url }));
                    onToast('活動圖片已上傳並產生永久網址（請記得儲存活動）');
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : '圖片上傳失敗');
                  }
                }}
              />
            </label>
            <button
              type="button"
              className="btn-ghost"
              style={{ fontSize: '0.78rem' }}
              onClick={() => setEventDraft({ ...eventDraft, bannerImage: '/assets/event_christmas_return_banner.jpg' })}
            >
              預設聖誕回歸海報
            </button>
            <button
              type="button"
              className="btn-ghost"
              style={{ fontSize: '0.78rem' }}
              onClick={() => setEventDraft({ ...eventDraft, bannerImage: '/assets/codm_dusk_outpost_bg.jpg' })}
            >
              黃昏哨站背景
            </button>
          </div>
        </div>

        {/* ==================== 模式 B：上傳 .zip 活動資料夾 ==================== */}
        {isCustomBundle ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ padding: 16, background: 'rgba(14, 21, 30, 0.96)', border: '1px solid #f2c929' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                <strong style={{ fontSize: '0.96rem', color: '#f2c929' }}>
                  上傳自訂活動整個資料夾（.zip 壓縮檔，含 index.html + CSS + 多張圖片）
                </strong>
                <button type="button" className="btn-ghost" style={{ fontSize: '0.78rem', padding: '5px 10px' }} onClick={handleDownloadSampleZip}>
                  <Download size={14} /> 下載範例活動 .zip
                </button>
              </div>

              <div style={{ fontSize: '0.82rem', color: '#cbd5e1', marginBottom: 12 }}>
                目前狀態：
                {eventDraft.bundleEntry ? (
                  <span style={{ color: '#6ee7b7', fontWeight: 700 }}>
                    ✓ 已載入自訂入口 <code>{eventDraft.bundleEntry}</code>（共 {eventDraft.bundleFilesCount || 1} 個檔案，版本 v{eventDraft.bundleVersion || 1}）
                  </span>
                ) : (
                  <span style={{ color: '#fca5a5' }}>尚未上傳活動壓縮檔（請從下方選擇 .zip 上傳）</span>
                )}
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <label className="btn-tactical" style={{ cursor: 'pointer', fontSize: '0.84rem' }}>
                  <FileArchive size={16} /> {uploadingBundle ? '解析上傳中...' : '上傳整個 .zip 活動資料夾'}
                  <input
                    id="admin-upload-event-zip"
                    type="file"
                    accept=".zip"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) handleUploadZip(f);
                    }}
                  />
                </label>

                <label className="btn-ghost" style={{ cursor: 'pointer', fontSize: '0.82rem' }}>
                  <FileCode2 size={15} /> 上傳單一 .html 檔案
                  <input
                    type="file"
                    accept=".html,.htm"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) handleUploadHtml(f);
                    }}
                  />
                </label>

                {eventDraft.id && eventDraft.bundleEntry && (
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ fontSize: '0.82rem' }}
                    onClick={() => setShowBundlePreview((v) => !v)}
                  >
                    <Eye size={15} /> {showBundlePreview ? '收合預覽' : '即時預覽活動畫面'}
                  </button>
                )}
              </div>

              {uploadedFileList.length > 0 && (
                <div style={{ marginTop: 10, fontSize: '0.76rem', color: '#94a3b8' }}>
                  已收錄檔案：{uploadedFileList.join('、')}
                </div>
              )}

              {showBundlePreview && eventDraft.id && eventDraft.bundleEntry && (
                <iframe
                  key={`${eventDraft.id}_${eventDraft.bundleVersion || 1}`}
                  src={`/event-bundles/${eventDraft.id}/${eventDraft.bundleEntry}?v=${eventDraft.bundleVersion || 1}`}
                  sandbox="allow-scripts allow-forms allow-popups"
                  title="自訂活動預覽"
                  style={{ width: '100%', height: 340, border: '1px solid rgba(255,255,255,0.2)', marginTop: 12, background: '#0b1016' }}
                />
              )}
            </div>

            {/* 自訂活動獎品防作弊配置表 */}
            <div style={{ padding: 14, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <strong style={{ fontSize: '0.9rem', color: 'var(--gold-bright)' }}>
                  自訂獎品編號對照表 ({(eventDraft.customRewards || []).length} 項)
                </strong>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                  onClick={() => {
                    const added: EventCustomRewardDef = {
                      id: `reward_${(eventDraft.customRewards?.length || 0) + 1}`,
                      label: '自訂任務獎勵',
                      reward: { gold: 1000 },
                    };
                    setEventDraft({ ...eventDraft, customRewards: [...(eventDraft.customRewards || []), added] });
                  }}
                >
                  <Plus size={13} /> 新增獎品編號
                </button>
              </div>
              <p style={{ fontSize: '0.76rem', color: '#94a3b8', marginBottom: 10 }}>
                在你上傳的 HTML/JS 頁面裡只要寫 <code>await StickmanEvent.claim('獎品ID')</code>，系統就會依下方獎品發放到玩家帳號並防止重複領取：
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(eventDraft.customRewards || []).map((cr, idx) => (
                  <div key={idx} style={{ display: 'grid', gridTemplateColumns: '130px 1.2fr 84px 84px 1.4fr 34px', gap: 6, alignItems: 'center' }}>
                    <input
                      value={cr.id}
                      placeholder="獎品ID"
                      onChange={(e) => {
                        const next = [...(eventDraft.customRewards || [])];
                        next[idx] = { ...cr, id: e.target.value };
                        setEventDraft({ ...eventDraft, customRewards: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#f2c929', fontSize: '0.8rem' }}
                    />
                    <input
                      value={cr.label}
                      placeholder="說明名稱"
                      onChange={(e) => {
                        const next = [...(eventDraft.customRewards || [])];
                        next[idx] = { ...cr, label: e.target.value };
                        setEventDraft({ ...eventDraft, customRewards: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fff', fontSize: '0.8rem' }}
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="金幣"
                      value={cr.reward.gold || 0}
                      onChange={(e) => {
                        const next = [...(eventDraft.customRewards || [])];
                        next[idx] = { ...cr, reward: { ...cr.reward, gold: Number(e.target.value) || undefined } };
                        setEventDraft({ ...eventDraft, customRewards: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fde68a', fontSize: '0.8rem' }}
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="星幣"
                      value={cr.reward.star || 0}
                      onChange={(e) => {
                        const next = [...(eventDraft.customRewards || [])];
                        next[idx] = { ...cr, reward: { ...cr.reward, star: Number(e.target.value) || undefined } };
                        setEventDraft({ ...eventDraft, customRewards: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#7dd3fc', fontSize: '0.8rem' }}
                    />
                    <select
                      value={cr.reward.item?.id || ''}
                      onChange={(e) => {
                        const picked = grantableItems.find((it) => it.id === e.target.value) || null;
                        const next = [...(eventDraft.customRewards || [])];
                        next[idx] = { ...cr, reward: { ...cr.reward, item: picked } };
                        setEventDraft({ ...eventDraft, customRewards: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fff', fontSize: '0.78rem' }}
                    >
                      <option value="">-- 無附贈裝備 --</option>
                      {cr.reward.item && !grantableItems.some((it) => it.id === cr.reward.item?.id) && (
                        <option value={cr.reward.item.id}>{cr.reward.item.name}</option>
                      )}
                      {grantableItems.map((it) => (
                        <option key={it.id} value={it.id}>
                          [{it.rarity.toUpperCase()}] {it.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ padding: 6, color: '#fca5a5' }}
                      onClick={() => {
                        setEventDraft({
                          ...eventDraft,
                          customRewards: (eventDraft.customRewards || []).filter((_, i) => i !== idx),
                        });
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* ==================== 模式 A：快速套版（七日簽到＋任務＋里程碑） ==================== */
          <>
            <div>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>副標題／玩法說明</label>
              <input
                value={eventDraft.subtitle}
                onChange={(e) => setEventDraft({ ...eventDraft, subtitle: e.target.value })}
                style={{ width: '100%', padding: 9, marginTop: 4, background: 'var(--bg-obsidian)', border: '1px solid var(--line-strong)', color: '#fff' }}
              />
            </div>

            <div style={{ padding: 14, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <strong style={{ fontSize: '0.9rem', color: 'var(--gold-bright)' }}>回歸每日簽到獎勵 ({eventDraft.signInDays.length} 天)</strong>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                  onClick={() => {
                    const nextDay = (eventDraft.signInDays[eventDraft.signInDays.length - 1]?.day || 0) + 1;
                    const added: EventSignInDayDef = { day: nextDay, label: `第 ${nextDay} 天補給`, reward: { gold: 1000 } };
                    setEventDraft({ ...eventDraft, signInDays: [...eventDraft.signInDays, added] });
                  }}
                >
                  <Plus size={13} /> 新增天數
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {eventDraft.signInDays.map((d, idx) => (
                  <div key={idx} style={{ display: 'grid', gridTemplateColumns: '64px 1.2fr 88px 88px 1.5fr 36px', gap: 6, alignItems: 'center' }}>
                    <input
                      type="number"
                      value={d.day}
                      onChange={(e) => {
                        const next = [...eventDraft.signInDays];
                        next[idx] = { ...d, day: Number(e.target.value) };
                        setEventDraft({ ...eventDraft, signInDays: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fff', fontSize: '0.8rem' }}
                    />
                    <input
                      value={d.label}
                      placeholder="標題"
                      onChange={(e) => {
                        const next = [...eventDraft.signInDays];
                        next[idx] = { ...d, label: e.target.value };
                        setEventDraft({ ...eventDraft, signInDays: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fff', fontSize: '0.8rem' }}
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="金幣"
                      value={d.reward.gold || 0}
                      onChange={(e) => {
                        const next = [...eventDraft.signInDays];
                        next[idx] = { ...d, reward: { ...d.reward, gold: Number(e.target.value) || undefined } };
                        setEventDraft({ ...eventDraft, signInDays: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fde68a', fontSize: '0.8rem' }}
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="星幣"
                      value={d.reward.star || 0}
                      onChange={(e) => {
                        const next = [...eventDraft.signInDays];
                        next[idx] = { ...d, reward: { ...d.reward, star: Number(e.target.value) || undefined } };
                        setEventDraft({ ...eventDraft, signInDays: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#7dd3fc', fontSize: '0.8rem' }}
                    />
                    <select
                      value={d.reward.item?.id || ''}
                      onChange={(e) => {
                        const picked = grantableItems.find((it) => it.id === e.target.value) || null;
                        const next = [...eventDraft.signInDays];
                        next[idx] = { ...d, reward: { ...d.reward, item: picked } };
                        setEventDraft({ ...eventDraft, signInDays: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fff', fontSize: '0.78rem' }}
                    >
                      <option value="">-- 無附贈造型 --</option>
                      {d.reward.item && !grantableItems.some((it) => it.id === d.reward.item?.id) && (
                        <option value={d.reward.item.id}>{d.reward.item.name}</option>
                      )}
                      {grantableItems.map((it) => (
                        <option key={it.id} value={it.id}>
                          [{it.rarity.toUpperCase()}] {it.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ padding: 6, color: '#fca5a5' }}
                      onClick={() => {
                        setEventDraft({
                          ...eventDraft,
                          signInDays: eventDraft.signInDays.filter((_, i) => i !== idx),
                        });
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ padding: 14, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <strong style={{ fontSize: '0.9rem', color: 'var(--gold-bright)' }}>回歸任務清單 ({eventDraft.missions.length} 項)</strong>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                  onClick={() => {
                    const added: EventMissionDef = {
                      id: `m_${Date.now()}`,
                      title: '完成實戰對局',
                      type: 'matches',
                      target: 1,
                      points: 25,
                      reward: { gold: 800 },
                    };
                    setEventDraft({ ...eventDraft, missions: [...eventDraft.missions, added] });
                  }}
                >
                  <Plus size={13} /> 新增任務
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {eventDraft.missions.map((m, idx) => (
                  <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.6fr 96px 60px 64px 76px 76px 36px', gap: 6, alignItems: 'center' }}>
                    <input
                      value={m.title}
                      onChange={(e) => {
                        const next = [...eventDraft.missions];
                        next[idx] = { ...m, title: e.target.value };
                        setEventDraft({ ...eventDraft, missions: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fff', fontSize: '0.8rem' }}
                    />
                    <select
                      value={m.type}
                      onChange={(e) => {
                        const next = [...eventDraft.missions];
                        next[idx] = { ...m, type: e.target.value as EventMissionDef['type'] };
                        setEventDraft({ ...eventDraft, missions: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fff', fontSize: '0.78rem' }}
                    >
                      <option value="login">登入</option>
                      <option value="matches">出戰場數</option>
                      <option value="wins">勝場數</option>
                      <option value="loadout">配裝檢整</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={m.target}
                      onChange={(e) => {
                        const next = [...eventDraft.missions];
                        next[idx] = { ...m, target: Number(e.target.value) || 1 };
                        setEventDraft({ ...eventDraft, missions: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fff', fontSize: '0.8rem' }}
                    />
                    <input
                      type="number"
                      min={5}
                      value={m.points}
                      onChange={(e) => {
                        const next = [...eventDraft.missions];
                        next[idx] = { ...m, points: Number(e.target.value) || 0 };
                        setEventDraft({ ...eventDraft, missions: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#f2c929', fontSize: '0.8rem' }}
                    />
                    <input
                      type="number"
                      min={0}
                      value={m.reward.gold || 0}
                      onChange={(e) => {
                        const next = [...eventDraft.missions];
                        next[idx] = { ...m, reward: { ...m.reward, gold: Number(e.target.value) || undefined } };
                        setEventDraft({ ...eventDraft, missions: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fde68a', fontSize: '0.8rem' }}
                    />
                    <input
                      type="number"
                      min={0}
                      value={m.reward.star || 0}
                      onChange={(e) => {
                        const next = [...eventDraft.missions];
                        next[idx] = { ...m, reward: { ...m.reward, star: Number(e.target.value) || undefined } };
                        setEventDraft({ ...eventDraft, missions: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#7dd3fc', fontSize: '0.8rem' }}
                    />
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ padding: 6, color: '#fca5a5' }}
                      onClick={() => {
                        setEventDraft({
                          ...eventDraft,
                          missions: eventDraft.missions.filter((_, i) => i !== idx),
                        });
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ padding: 14, background: 'var(--bg-obsidian)', border: '1px solid var(--line-subtle)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <strong style={{ fontSize: '0.9rem', color: 'var(--gold-bright)' }}>積分里程碑大獎 ({eventDraft.milestones.length} 階)</strong>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                  onClick={() => {
                    const added: EventMilestoneDef = {
                      id: `ms_${Date.now()}`,
                      requiredPoints: 100,
                      label: '進階里程碑獎勵',
                      reward: { star: 500 },
                    };
                    setEventDraft({ ...eventDraft, milestones: [...eventDraft.milestones, added] });
                  }}
                >
                  <Plus size={13} /> 新增里程碑
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {eventDraft.milestones.map((ms, idx) => (
                  <div key={idx} style={{ display: 'grid', gridTemplateColumns: '74px 1.2fr 84px 84px 1.4fr 36px', gap: 6, alignItems: 'center' }}>
                    <input
                      type="number"
                      min={0}
                      value={ms.requiredPoints}
                      onChange={(e) => {
                        const next = [...eventDraft.milestones];
                        next[idx] = { ...ms, requiredPoints: Number(e.target.value) || 0 };
                        setEventDraft({ ...eventDraft, milestones: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#f2c929', fontSize: '0.8rem' }}
                    />
                    <input
                      value={ms.label}
                      onChange={(e) => {
                        const next = [...eventDraft.milestones];
                        next[idx] = { ...ms, label: e.target.value };
                        setEventDraft({ ...eventDraft, milestones: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fff', fontSize: '0.8rem' }}
                    />
                    <input
                      type="number"
                      min={0}
                      value={ms.reward.gold || 0}
                      onChange={(e) => {
                        const next = [...eventDraft.milestones];
                        next[idx] = { ...ms, reward: { ...ms.reward, gold: Number(e.target.value) || undefined } };
                        setEventDraft({ ...eventDraft, milestones: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fde68a', fontSize: '0.8rem' }}
                    />
                    <input
                      type="number"
                      min={0}
                      value={ms.reward.star || 0}
                      onChange={(e) => {
                        const next = [...eventDraft.milestones];
                        next[idx] = { ...ms, reward: { ...ms.reward, star: Number(e.target.value) || undefined } };
                        setEventDraft({ ...eventDraft, milestones: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#7dd3fc', fontSize: '0.8rem' }}
                    />
                    <select
                      value={ms.reward.item?.id || ''}
                      onChange={(e) => {
                        const picked = grantableItems.find((it) => it.id === e.target.value) || null;
                        const next = [...eventDraft.milestones];
                        next[idx] = { ...ms, reward: { ...ms.reward, item: picked } };
                        setEventDraft({ ...eventDraft, milestones: next });
                      }}
                      style={{ padding: 6, background: 'var(--bg-panel-solid)', border: '1px solid var(--line-subtle)', color: '#fff', fontSize: '0.78rem' }}
                    >
                      <option value="">-- 無附贈造型 --</option>
                      {ms.reward.item && !grantableItems.some((it) => it.id === ms.reward.item?.id) && (
                        <option value={ms.reward.item.id}>{ms.reward.item.name}</option>
                      )}
                      {grantableItems.map((it) => (
                        <option key={it.id} value={it.id}>
                          [{it.rarity.toUpperCase()}] {it.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ padding: 6, color: '#fca5a5' }}
                      onClick={() => {
                        setEventDraft({
                          ...eventDraft,
                          milestones: eventDraft.milestones.filter((_, i) => i !== idx),
                        });
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        <button type="submit" className="btn-tactical" disabled={savingEvent} style={{ width: '100%' }}>
          <Save size={16} /> {savingEvent ? '儲存同步中...' : '儲存活動並 0 秒同步全服（免重傳檔）'}
        </button>
      </form>
    </div>
  );
}
