import React, { useState } from 'react';
import { Crosshair, Shield, UserPlus } from 'lucide-react';
import { sfx } from '../utils/sound.ts';
import Lobby3DScene from './Lobby3DScene.tsx';
import type { UserProfile } from '../types.ts';

interface Props {
  gameTitle: string;
  publisher: string;
  version: string;
  onAuthSuccess: (token: string, profile: UserProfile) => void;
}

export default function AuthScreen({ gameTitle, publisher, version, onAuthSuccess }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    sfx.playClick();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body = mode === 'login' ? { username, password } : { username, password, nickname };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '操作失敗');
      } else {
        sfx.playEquip();
        onAuthSuccess(data.token, data.profile);
      }
    } catch {
      setError('無法連線至遊戲伺服器，請稍後再試');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        position: 'relative',
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '22px 32px',
        background: '#070d16',
      }}
    >
      <Lobby3DScene
        mode="auth"
        characterId="char_mythic_frost"
        characterRarity="mythic"
        characterCutout="/assets/cutout_frost.webp"
        weaponSkin="F2000 - 凜冽破曉"
      />
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 1,
          pointerEvents: 'none',
          background:
            'radial-gradient(circle at 52% 45%, rgba(14, 18, 23, 0.18) 0%, rgba(10, 14, 18, 0.78) 100%)',
        }}
      />

      {/* 頂部版本資訊 */}
      <div style={{ position: 'relative', zIndex: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Shield size={20} color="var(--gold-primary)" />
          <span style={{ fontFamily: 'var(--font-tactical)', letterSpacing: '0.1em', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
            {publisher}
          </span>
        </div>
        <div style={{ fontFamily: 'var(--font-tactical)', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
          VER {version} ｜ 3D 戰術機庫已連線
        </div>
      </div>

      {/* 中央戰術登入面板 */}
      <div style={{ position: 'relative', zIndex: 10, maxWidth: 440, width: '100%', margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              color: 'var(--gold-primary)',
              fontFamily: 'var(--font-tactical)',
              letterSpacing: '0.18em',
              fontSize: '0.84rem',
              marginBottom: 6,
            }}
          >
            <Crosshair size={16} /> TACTICAL FRONTLINE OPERATIONS
          </div>
          <h1
            style={{
              fontSize: '2.5rem',
              fontWeight: 900,
              letterSpacing: '0.08em',
              textShadow: '0 6px 24px rgba(0,0,0,0.9)',
            }}
          >
            {gameTitle}
          </h1>
        </div>

        <div className="modal-card" style={{ padding: 26 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 20 }}>
            <button
              type="button"
              className={mode === 'login' ? 'btn-tactical' : 'btn-ghost'}
              onClick={() => {
                sfx.playClick();
                setMode('login');
                setError('');
              }}
            >
              特戰員登入
            </button>
            <button
              type="button"
              className={mode === 'register' ? 'btn-tactical' : 'btn-ghost'}
              onClick={() => {
                sfx.playClick();
                setMode('register');
                setError('');
              }}
            >
              <UserPlus size={16} /> 註冊新帳號
            </button>
          </div>

          {error && (
            <div
              style={{
                padding: '10px 12px',
                marginBottom: 14,
                background: 'var(--mythic-dim)',
                border: '1px solid var(--mythic-red)',
                color: '#fecaca',
                fontSize: '0.86rem',
              }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 6 }}>
                遊戲帳號
              </label>
              <input
                id="player-auth-username"
                required
                placeholder="請輸入帳號（創辦人測試帳號：admin）"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                style={{
                  width: '100%',
                  padding: '11px 13px',
                  background: 'var(--bg-obsidian)',
                  border: '1px solid var(--line-strong)',
                  color: '#fff',
                  fontSize: '0.94rem',
                }}
              />
            </div>

            {mode === 'register' && (
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 6 }}>
                  戰士遊戲暱稱（將顯示於大廳與排行榜）
                </label>
                <input
                  id="player-auth-nickname"
                  required
                  placeholder="例如：幽靈特戰員"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '11px 13px',
                    background: 'var(--bg-obsidian)',
                    border: '1px solid var(--line-strong)',
                    color: '#fff',
                    fontSize: '0.94rem',
                  }}
                />
              </div>
            )}

            <div style={{ marginBottom: 20 }}>
              <label style={{ display: 'block', fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 6 }}>
                登入密碼
              </label>
              <input
                id="player-auth-password"
                required
                type="password"
                placeholder={mode === 'login' ? '請輸入密碼（預設測試密碼：admin123）' : '請設定至少 4 位數密碼'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{
                  width: '100%',
                  padding: '11px 13px',
                  background: 'var(--bg-obsidian)',
                  border: '1px solid var(--line-strong)',
                  color: '#fff',
                  fontSize: '0.94rem',
                }}
              />
            </div>

            {mode === 'register' && (
              <div style={{ fontSize: '0.8rem', color: 'var(--gold-bright)', marginBottom: 14 }}>
                ★ 新兵入伍預設配發 3,000 金幣 ＋ 基礎特戰武器庫 ＋ 信箱報到補給禮！
              </div>
            )}

            <button
              id="player-auth-submit"
              type="submit"
              disabled={loading}
              className="btn-tactical"
              style={{ width: '100%', padding: '13px 20px', fontSize: '1.02rem' }}
            >
              {loading ? '戰術伺服器驗證中...' : mode === 'login' ? '進入遊戲大廳' : '完成註冊並進入大廳'}
            </button>
          </form>
        </div>
      </div>

      {/* 底部版權標章 */}
      <div style={{ position: 'relative', zIndex: 10, display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
        <span>{publisher} ® ALL RIGHTS RESERVED.</span>
        <span>ONLINE REAL-TIME 3D ENGINE</span>
      </div>
    </div>
  );
}
