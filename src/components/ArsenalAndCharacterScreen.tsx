import React, { useState } from 'react';
import { ArrowLeft, Check, Lock, Shield, Sparkles, Unlock, Wrench } from 'lucide-react';
import { sfx } from '../utils/sound.ts';
import type { BootstrapData, LoadoutConfig, UserProfile, WeaponDef } from '../types.ts';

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
  const [subPanel, setSubPanel] = useState<'weapons' | 'tactical' | 'scorestreak' | 'operator_skill'>('weapons');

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

                          {wpn.image && (
                            <img
                              src={wpn.image}
                              alt={wpn.name}
                              style={{
                                width: '100%',
                                height: 84,
                                objectFit: 'contain',
                                background: 'rgba(10, 14, 20, 0.72)',
                                border: '1px solid var(--line-subtle)',
                                marginBottom: 8,
                                padding: 4,
                              }}
                            />
                          )}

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
