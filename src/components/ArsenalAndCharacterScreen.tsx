import React, { useState } from 'react';
import { ArrowLeft, Check, Lock, Shield, Sparkles, Unlock, Wrench } from 'lucide-react';
import { sfx } from '../utils/sound.ts';
import {
  GUNSMITH_ATTACHMENTS,
  GUNSMITH_SLOTS,
  getComputedWeaponStats,
  getWeaponImage,
} from '../data/visualCatalog.ts';
import type { BootstrapData, LoadoutConfig, UserProfile, WeaponAttachments, WeaponDef } from '../types.ts';

interface Props {
  initialTab: 'arsenal' | 'character';
  bootstrap: BootstrapData;
  profile: UserProfile;
  token: string;
  onClose: () => void;
  onProfileUpdate: (p: UserProfile) => void;
  onToast: (msg: string) => void;
}

const GUN_CATEGORIES: { key: WeaponDef['category']; label: string }[] = [
  { key: 'ar', label: '突擊步槍' },
  { key: 'smg', label: '衝鋒槍' },
  { key: 'sniper', label: '狙擊槍' },
  { key: 'lmg', label: '輕機槍' },
  { key: 'shotgun', label: '霰彈槍' },
  { key: 'marksman', label: '射手步槍' },
  { key: 'pistol', label: '手槍' },
  { key: 'melee', label: '近戰武器' },
];

export default function ArsenalAndCharacterScreen({
  initialTab,
  bootstrap,
  profile,
  token,
  onClose,
  onProfileUpdate,
  onToast,
}: Props) {
  const [tab, setTab] = useState<'arsenal' | 'character'>(initialTab);
  const [loadoutIdx, setLoadoutIdx] = useState<number>(profile.activeLoadoutIdx || 0);
  const [catKey, setCatKey] = useState<WeaponDef['category']>('ar');
  const [subPanel, setSubPanel] = useState<'weapons' | 'gunsmith' | 'tactical' | 'scorestreak' | 'operator_skill'>('weapons');
  const [activeSlot, setActiveSlot] = useState<keyof WeaponAttachments>('optic');

  const currentLoadouts: LoadoutConfig[] = profile.loadouts;
  const activeLoadout = currentLoadouts[loadoutIdx] || currentLoadouts[0];

  const ownedItemIds = new Set(profile.inventory.map((i) => i.item_id));
  const ownedWeaponBaseNames = new Set(
    profile.inventory
      .filter((i) => i.item_type === 'weapon_base' || i.item_type === 'melee_base' || i.base_weapon)
      .map((i) => i.base_weapon || i.item_name)
  );

  const saveLoadoutChanges = async (
    nextLoadouts: LoadoutConfig[],
    nextIdx = loadoutIdx,
    nextChar = profile.equippedCharacter
  ) => {
    const res = await fetch('/api/loadout/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        activeLoadoutIdx: nextIdx,
        loadouts: nextLoadouts,
        equippedCharacter: nextChar,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      sfx.playEquip();
      onProfileUpdate(data.profile);
    }
  };

  const handleUnlockBaseWeapon = async (wpn: WeaponDef) => {
    sfx.playClick();
    const res = await fetch('/api/arsenal/unlock-base', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ weaponId: wpn.id }),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast(data.error || '解鎖失敗');
      return;
    }
    sfx.playRewardFanfare(false);
    onProfileUpdate(data.profile);
    onToast(`已花費 ${(data.priceGold ?? wpn.unlockPriceGold ?? 800).toLocaleString()} 金幣解鎖【${wpn.name}】！`);
  };

  const equipWeapon = (wpn: WeaponDef, skinName = '') => {
    const updated = currentLoadouts.map((ld, idx) => {
      if (idx !== loadoutIdx) return ld;
      if (wpn.category === 'pistol') {
        return { ...ld, secondaryWeapon: skinName || wpn.name };
      }
      if (wpn.category === 'melee') {
        return { ...ld, meleeWeapon: skinName || wpn.name };
      }
      return { ...ld, primaryWeapon: wpn.name, primarySkin: skinName };
    });
    saveLoadoutChanges(updated, loadoutIdx);
    onToast(`已裝備【${skinName || wpn.name}】至 ${activeLoadout.name}`);
  };

  const toggleScorestreak = (name: string) => {
    const current = activeLoadout.scorestreaks || [];
    let next: string[];
    if (current.includes(name)) {
      if (current.length <= 1) return;
      next = current.filter((x) => x !== name);
    } else {
      next = current.length >= 3 ? [...current.slice(1), name] : [...current, name];
    }
    const updated = currentLoadouts.map((ld, idx) => (idx === loadoutIdx ? { ...ld, scorestreaks: next } : ld));
    saveLoadoutChanges(updated, loadoutIdx);
  };

  const weaponsInCat = bootstrap.weapons.filter((w) => w.category === catKey);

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
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className={tab === 'arsenal' ? 'btn-tactical' : 'btn-ghost'}
              onClick={() => {
                sfx.playClick();
                setTab('arsenal');
              }}
            >
              <Wrench size={16} /> 武器庫與戰術背包 ({bootstrap.weapons.length} 把武器)
            </button>
            <button
              className={tab === 'character' ? 'btn-tactical' : 'btn-ghost'}
              onClick={() => {
                sfx.playClick();
                setTab('character');
              }}
            >
              <Shield size={16} /> 特戰員角色庫 ({bootstrap.characters.length} 位)
            </button>
          </div>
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
        {tab === 'arsenal' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* 5 套背包切換列 */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10,
                padding: '12px 16px',
                background: 'var(--bg-panel-solid)',
                border: '1px solid var(--line-strong)',
              }}
            >
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {currentLoadouts.map((ld, idx) => (
                  <button
                    key={idx}
                    className={loadoutIdx === idx ? 'btn-tactical' : 'btn-ghost'}
                    onClick={() => {
                      sfx.playClick();
                      setLoadoutIdx(idx);
                      saveLoadoutChanges(currentLoadouts, idx);
                    }}
                  >
                    {ld.name} {profile.activeLoadoutIdx === idx && '★ 出戰中'}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                目前主武器：<strong style={{ color: 'var(--gold-bright)' }}>{activeLoadout.primarySkin || activeLoadout.primaryWeapon}</strong> ｜
                副手：<strong>{activeLoadout.secondaryWeapon}</strong> ｜ 近戰：<strong>{activeLoadout.meleeWeapon}</strong>
              </div>
            </div>

            {/* 裝備大類切換 (槍械近戰 / 戰術道具 / 連殺技能 / 終極技能) */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className={subPanel === 'weapons' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSubPanel('weapons')}>
                槍械與近戰武器
              </button>
              <button
                id="arsenal-gunsmith-btn"
                className={subPanel === 'gunsmith' ? 'btn-tactical' : 'btn-ghost'}
                onClick={() => setSubPanel('gunsmith')}
              >
                <Wrench size={14} /> 槍匠配件改裝（4 槽位）
              </button>
              <button className={subPanel === 'tactical' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSubPanel('tactical')}>
                戰術道具 ({activeLoadout.tactical})
              </button>
              <button className={subPanel === 'scorestreak' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSubPanel('scorestreak')}>
                連殺技能 3 選 ({activeLoadout.scorestreaks.join(' / ')})
              </button>
              <button className={subPanel === 'operator_skill' ? 'btn-tactical' : 'btn-ghost'} onClick={() => setSubPanel('operator_skill')}>
                終極技能 ({activeLoadout.operatorSkill})
              </button>
            </div>

            {subPanel === 'weapons' && (
              <>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {GUN_CATEGORIES.map((c) => (
                    <button
                      key={c.key}
                      className={catKey === c.key ? 'btn-tactical' : 'btn-ghost'}
                      onClick={() => {
                        sfx.playClick();
                        setCatKey(c.key);
                      }}
                    >
                      {c.label} ({bootstrap.weapons.filter((w) => w.category === c.key).length})
                    </button>
                  ))}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 14 }}>
                  {weaponsInCat.map((wpn) => {
                    const isUnlocked = Boolean(wpn.unlockedByDefault) || ownedItemIds.has(wpn.id) || ownedWeaponBaseNames.has(wpn.name);
                    const ownedSkins = profile.inventory.filter(
                      (inv) =>
                        (inv.item_type === 'weapon_skin' || inv.item_type === 'melee_skin') &&
                        inv.base_weapon === wpn.name
                    );
                    const isEquippedBase =
                      (activeLoadout.primaryWeapon === wpn.name && !activeLoadout.primarySkin) ||
                      activeLoadout.secondaryWeapon === wpn.name ||
                      activeLoadout.meleeWeapon === wpn.name;

                    return (
                      <div
                        key={wpn.id}
                        style={{
                          padding: 16,
                          background: 'var(--bg-panel-solid)',
                          border:
                            activeLoadout.primaryWeapon === wpn.name
                              ? '1px solid var(--gold-bright)'
                              : '1px solid var(--line-subtle)',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: 12,
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                            <h3 style={{ fontSize: '1.08rem', fontWeight: 900 }}>{wpn.name}</h3>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{wpn.categoryLabel}</span>
                          </div>

                          <img
                            src={getWeaponImage(wpn)}
                            alt={wpn.name}
                            style={{
                              width: '100%',
                              height: 112,
                              objectFit: 'cover',
                              background: 'rgba(10, 14, 20, 0.9)',
                              border: '1px solid var(--line-subtle)',
                              marginBottom: 10,
                              display: 'block',
                            }}
                          />

                          {/* 五維槍匠數值條 */}
                          <div style={{ display: 'grid', gridTemplateColumns: '44px 1fr 28px', gap: '4px 8px', alignItems: 'center', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                            {[
                              { label: '傷害', val: wpn.stats.damage },
                              { label: '射速', val: wpn.stats.fireRate },
                              { label: '精準', val: wpn.stats.accuracy },
                              { label: '機動', val: wpn.stats.mobility },
                              { label: '射程', val: wpn.stats.range },
                            ].map((st) => (
                              <React.Fragment key={st.label}>
                                <span>{st.label}</span>
                                <div style={{ height: 5, background: 'var(--bg-obsidian)' }}>
                                  <div style={{ width: `${st.val}%`, height: '100%', background: 'var(--gold-primary)' }} />
                                </div>
                                <span style={{ fontFamily: 'var(--font-tactical)', textAlign: 'right' }}>{st.val}</span>
                              </React.Fragment>
                            ))}
                          </div>

                          {/* 已擁有的神化 / 傳奇 / 典藏 / 史詩造型藍圖 */}
                          {ownedSkins.length > 0 && (
                            <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--line-subtle)' }}>
                              <div style={{ fontSize: '0.76rem', color: 'var(--gold-bright)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
                                <Sparkles size={13} /> 已擁有專屬造型藍圖（點擊直接裝備）：
                              </div>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                {ownedSkins.map((sk) => {
                                  const skinEquipped =
                                    activeLoadout.primarySkin === sk.item_name || activeLoadout.meleeWeapon === sk.item_name;
                                  return (
                                    <button
                                      key={sk.item_id}
                                      className={skinEquipped ? 'btn-tactical' : 'btn-ghost'}
                                      style={{ justifyContent: 'space-between', padding: '6px 10px', fontSize: '0.8rem' }}
                                      onClick={() => equipWeapon(wpn, sk.item_name)}
                                    >
                                      <span>{sk.item_name}</span>
                                      <span className={`rarity-badge rarity-${sk.rarity}`}>{sk.rarity}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>

                        <div>
                          {isUnlocked ? (
                            <button
                              className={isEquippedBase ? 'btn-tactical' : 'btn-ghost'}
                              style={{ width: '100%' }}
                              onClick={() => equipWeapon(wpn, '')}
                            >
                              {isEquippedBase ? (
                                <>
                                  <Check size={15} /> 已裝備原版制式
                                </>
                              ) : (
                                '裝備制式原槍'
                              )}
                            </button>
                          ) : (
                            <button
                              className="btn-ghost"
                              style={{ width: '100%', color: 'var(--gold-bright)' }}
                              onClick={() => handleUnlockBaseWeapon(wpn)}
                            >
                              <Unlock size={15} /> 花費 {(wpn.unlockPriceGold ?? 800).toLocaleString()} 金幣解鎖
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {subPanel === 'gunsmith' && (() => {
              const primaryWpn =
                bootstrap.weapons.find((w) => w.name === activeLoadout.primaryWeapon) || bootstrap.weapons[0];
              const equippedAtt = activeLoadout.attachments || {};
              const computed = getComputedWeaponStats(primaryWpn, equippedAtt);
              const slotOptions = GUNSMITH_ATTACHMENTS.filter((a) => a.slot === activeSlot);

              const setSlotAttachment = (slot: keyof WeaponAttachments, id: string) => {
                const updated = currentLoadouts.map((ld, idx) =>
                  idx === loadoutIdx
                    ? { ...ld, attachments: { ...(ld.attachments || {}), [slot]: id } }
                    : ld
                );
                saveLoadoutChanges(updated, loadoutIdx);
                const attName = GUNSMITH_ATTACHMENTS.find((a) => a.id === id)?.name || id;
                onToast(`已安裝配件【${attName}】至 ${primaryWpn.name}`);
              };

              return (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 1.15fr) 1fr', gap: 18, alignItems: 'start' }}>
                  <div style={{ background: 'var(--bg-panel-solid)', border: '1px solid var(--line-strong)', padding: 18 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#f2c929', fontFamily: 'var(--font-tactical)' }}>GUNSMITH // 槍匠改裝台</div>
                        <h3 style={{ fontSize: '1.25rem', fontWeight: 900 }}>{activeLoadout.primarySkin || primaryWpn.name}</h3>
                      </div>
                      <button
                        className="btn-ghost"
                        style={{ fontSize: '0.78rem', padding: '5px 10px' }}
                        onClick={() => {
                          const updated = currentLoadouts.map((ld, idx) =>
                            idx === loadoutIdx ? { ...ld, attachments: {} } : ld
                          );
                          saveLoadoutChanges(updated, loadoutIdx);
                          onToast('已重置此背包配件回原廠配置');
                        }}
                      >
                        重置原廠
                      </button>
                    </div>

                    <div style={{ position: 'relative', marginBottom: 14, border: '1px solid var(--line-subtle)', overflow: 'hidden' }}>
                      <img
                        src={getWeaponImage(primaryWpn)}
                        alt={primaryWpn.name}
                        style={{ width: '100%', height: 220, objectFit: 'cover', display: 'block' }}
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 14 }}>
                      {GUNSMITH_SLOTS.map((sl) => {
                        const chosenId = equippedAtt[sl.key];
                        const chosen = GUNSMITH_ATTACHMENTS.find((a) => a.id === chosenId);
                        const isActive = activeSlot === sl.key;
                        return (
                          <button
                            key={sl.key}
                            type="button"
                            className={isActive ? 'btn-tactical' : 'btn-ghost'}
                            style={{ flexDirection: 'column', gap: 2, padding: '8px 6px', fontSize: '0.76rem' }}
                            onClick={() => setActiveSlot(sl.key)}
                          >
                            <span style={{ fontWeight: 900 }}>{sl.label}</span>
                            <span style={{ fontSize: '0.68rem', opacity: 0.85, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {chosen ? chosen.name.slice(0, 5) : '原廠'}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '48px 1fr 64px', gap: '6px 10px', alignItems: 'center', fontSize: '0.8rem' }}>
                      {[
                        { label: '傷害', base: primaryWpn.stats.damage, cur: computed.damage },
                        { label: '射速', base: primaryWpn.stats.fireRate, cur: computed.fireRate },
                        { label: '精準', base: primaryWpn.stats.accuracy, cur: computed.accuracy },
                        { label: '機動', base: primaryWpn.stats.mobility, cur: computed.mobility },
                        { label: '射程', base: primaryWpn.stats.range, cur: computed.range },
                      ].map((s) => {
                        const diff = s.cur - s.base;
                        return (
                          <React.Fragment key={s.label}>
                            <span style={{ color: 'var(--text-secondary)' }}>{s.label}</span>
                            <div style={{ height: 7, background: 'var(--bg-obsidian)', position: 'relative' }}>
                              <div style={{ width: `${s.cur}%`, height: '100%', background: diff > 0 ? '#10b981' : diff < 0 ? '#f87171' : 'var(--gold-primary)' }} />
                            </div>
                            <span style={{ fontFamily: 'var(--font-tactical)', textAlign: 'right', color: diff > 0 ? '#6ee7b7' : diff < 0 ? '#fca5a5' : '#e2e8f0' }}>
                              {s.cur} {diff !== 0 && `(${diff > 0 ? '+' : ''}${diff})`}
                            </span>
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ fontWeight: 900, color: '#f2c929', fontSize: '0.96rem' }}>
                      選擇【{GUNSMITH_SLOTS.find((s) => s.key === activeSlot)?.label}】配件
                    </div>
                    {slotOptions.map((att) => {
                      const isEquipped =
                        equippedAtt[att.slot] === att.id ||
                        (!equippedAtt[att.slot] && att.id.endsWith('_none'));
                      const deltas = [
                        att.delta.damage ? `傷害 ${att.delta.damage > 0 ? '+' : ''}${att.delta.damage}` : '',
                        att.delta.fireRate ? `射速 ${att.delta.fireRate > 0 ? '+' : ''}${att.delta.fireRate}` : '',
                        att.delta.accuracy ? `精準 ${att.delta.accuracy > 0 ? '+' : ''}${att.delta.accuracy}` : '',
                        att.delta.mobility ? `機動 ${att.delta.mobility > 0 ? '+' : ''}${att.delta.mobility}` : '',
                        att.delta.range ? `射程 ${att.delta.range > 0 ? '+' : ''}${att.delta.range}` : '',
                      ].filter(Boolean);
                      return (
                        <div
                          key={att.id}
                          style={{
                            padding: 14,
                            background: 'var(--bg-panel-solid)',
                            border: isEquipped ? '1px solid #f2c929' : '1px solid var(--line-subtle)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 8,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong style={{ fontSize: '0.95rem' }}>{att.name}</strong>
                            {isEquipped && <span className="rarity-badge rarity-legendary">裝備中</span>}
                          </div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{att.description}</div>
                          {deltas.length > 0 && (
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {deltas.map((d) => (
                                <span
                                  key={d}
                                  style={{
                                    fontSize: '0.72rem',
                                    padding: '2px 7px',
                                    background: d.includes('+') ? 'rgba(16,185,129,0.2)' : 'rgba(239,68,68,0.2)',
                                    color: d.includes('+') ? '#6ee7b7' : '#fca5a5',
                                    fontWeight: 700,
                                  }}
                                >
                                  {d}
                                </span>
                              ))}
                            </div>
                          )}
                          <button
                            type="button"
                            className={isEquipped ? 'btn-tactical' : 'btn-ghost'}
                            style={{ width: '100%', padding: '7px 12px', fontSize: '0.82rem' }}
                            onClick={() => setSlotAttachment(att.slot, att.id)}
                          >
                            {isEquipped ? '目前使用中' : '安裝此配件'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {subPanel === 'tactical' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 14 }}>
                {bootstrap.equipment
                  .filter((e) => e.type === 'tactical')
                  .map((eq) => {
                    const eqp = activeLoadout.tactical === eq.name;
                    return (
                      <div key={eq.id} style={{ padding: 16, background: 'var(--bg-panel-solid)', border: eqp ? '1px solid var(--gold-bright)' : '1px solid var(--line-subtle)' }}>
                        <h3 style={{ fontWeight: 900, marginBottom: 6 }}>{eq.name}</h3>
                        <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', marginBottom: 14 }}>{eq.description}</p>
                        <button
                          className={eqp ? 'btn-tactical' : 'btn-ghost'}
                          style={{ width: '100%' }}
                          onClick={() => {
                            const updated = currentLoadouts.map((ld, idx) => (idx === loadoutIdx ? { ...ld, tactical: eq.name } : ld));
                            saveLoadoutChanges(updated);
                          }}
                        >
                          {eqp ? '已裝備' : '選擇裝備'}
                        </button>
                      </div>
                    );
                  })}
              </div>
            )}

            {subPanel === 'scorestreak' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
                {bootstrap.equipment
                  .filter((e) => e.type === 'scorestreak')
                  .map((eq) => {
                    const eqp = activeLoadout.scorestreaks.includes(eq.name);
                    return (
                      <div key={eq.id} style={{ padding: 16, background: 'var(--bg-panel-solid)', border: eqp ? '1px solid var(--gold-bright)' : '1px solid var(--line-subtle)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                          <h3 style={{ fontWeight: 900 }}>{eq.name}</h3>
                          <span style={{ fontFamily: 'var(--font-tactical)', color: 'var(--gold-bright)' }}>需求 {eq.cost} 分</span>
                        </div>
                        <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', marginBottom: 14 }}>{eq.description}</p>
                        <button className={eqp ? 'btn-tactical' : 'btn-ghost'} style={{ width: '100%' }} onClick={() => toggleScorestreak(eq.name)}>
                          {eqp ? '✓ 已編入連殺序列' : '編入連殺 (最多 3 項)'}
                        </button>
                      </div>
                    );
                  })}
              </div>
            )}

            {subPanel === 'operator_skill' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
                {bootstrap.equipment
                  .filter((e) => e.type === 'operator_skill')
                  .map((eq) => {
                    const eqp = activeLoadout.operatorSkill === eq.name;
                    return (
                      <div key={eq.id} style={{ padding: 16, background: 'var(--bg-panel-solid)', border: eqp ? '1px solid var(--gold-bright)' : '1px solid var(--line-subtle)' }}>
                        <h3 style={{ fontWeight: 900, marginBottom: 6 }}>{eq.name}</h3>
                        <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', marginBottom: 14 }}>{eq.description}</p>
                        <button
                          className={eqp ? 'btn-tactical' : 'btn-ghost'}
                          style={{ width: '100%' }}
                          onClick={() => {
                            const updated = currentLoadouts.map((ld, idx) =>
                              idx === loadoutIdx ? { ...ld, operatorSkill: eq.name } : ld
                            );
                            saveLoadoutChanges(updated);
                          }}
                        >
                          {eqp ? '已裝備終極技能' : '裝備此終極技能'}
                        </button>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        ) : (
          /* ================= 角色特戰員選擇中心 ================= */
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(265px, 1fr))', gap: 18 }}>
            {bootstrap.characters.map((char) => {
              const owned =
                Boolean(char.unlockedByDefault) ||
                char.id === 'char_default_operator' ||
                ownedItemIds.has(char.id) ||
                profile.inventory.some((i) => i.item_name === char.name);
              const isEquipped = profile.equippedCharacter === char.id;
              return (
                <div
                  key={char.id}
                  style={{
                    background: 'var(--bg-panel-solid)',
                    border: isEquipped ? '1px solid var(--gold-bright)' : '1px solid var(--line-strong)',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <div style={{ height: 240, background: '#07090d', position: 'relative', overflow: 'hidden' }}>
                    <img
                      src={char.image}
                      alt={char.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top', filter: owned ? 'none' : 'grayscale(0.75) brightness(0.6)' }}
                    />
                    <span className={`rarity-badge rarity-${char.rarity}`} style={{ position: 'absolute', top: 10, left: 10 }}>
                      {char.rarity === 'mythic' ? '神化角色' : char.rarity === 'legendary' ? '傳奇角色' : '特戰先鋒'}
                    </span>
                  </div>
                  <div style={{ padding: 16, flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
                    <div>
                      <h3 style={{ fontSize: '1.1rem', fontWeight: 900, marginBottom: 6 }}>{char.name}</h3>
                      <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{char.bio}</p>
                    </div>
                    {owned ? (
                      <button
                        className={isEquipped ? 'btn-tactical' : 'btn-ghost'}
                        style={{ width: '100%' }}
                        onClick={() => {
                          saveLoadoutChanges(currentLoadouts, loadoutIdx, char.id);
                          onToast(`大廳出戰特戰員已更換為【${char.name}】！`);
                        }}
                      >
                        {isEquipped ? '★ 目前大廳展示中' : '派駐至大廳出戰'}
                      </button>
                    ) : (
                      <div
                        style={{
                          padding: '9px 12px',
                          background: 'var(--bg-obsidian)',
                          color: 'var(--text-muted)',
                          fontSize: '0.8rem',
                          textAlign: 'center',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                        }}
                      >
                        <Lock size={14} /> 可透過幸運轉盤 / BP 通行證或後台信箱獲得
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
