import React, { useState } from 'react';
import { Flame, Shield, UserCheck } from 'lucide-react';
import CharacterCustomizer, { type CharacterConfig } from './CharacterCustomizer';
import './character-customizer.css';
import { CharacterId } from '../types/game';

interface LoginScreenProps {
  loading: boolean;
  errorMsg: string | null;
  onGoogleLogin: (username: string, characterId: CharacterId) => void;
  onGuestLogin: (username: string, characterId: CharacterId) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  loading,
  errorMsg,
  onGoogleLogin,
  onGuestLogin,
}) => {
  const [username, setUsername] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const [appearance, setAppearance] = useState<CharacterConfig>(() => {
    try {
      const saved = localStorage.getItem('bakugan.character.v1');
      return saved ? JSON.parse(saved) as CharacterConfig : { gender: 'male', hairColor: '#20242e', outfitColor: '#d83a32', mask: 'none' };
    } catch { return { gender: 'male', hairColor: '#20242e', outfitColor: '#d83a32', mask: 'none' }; }
  });
  const persistAppearance = (next: CharacterConfig) => {
    setAppearance(next);
    localStorage.setItem('bakugan.character.v1', JSON.stringify(next));
  };

  const validateUsername = (): string | null => {
    const trimmed = username.trim();
    if (trimmed.length < 2) {
      setValidationError('يرجى كتابة اسم المستخدم (حرفان على الأقل).');
      return null;
    }
    if (trimmed.length > 24) {
      setValidationError('الاسم يجب أن يكون 24 حرفاً أو أقل.');
      return null;
    }
    setValidationError(null);
    return trimmed;
  };

  const handleGoogle = () => {
    const valid = validateUsername();
    if (valid) { localStorage.setItem('bakugan.character.v1', JSON.stringify(appearance)); onGoogleLogin(valid, 'dan_kuso'); }
  };

  const handleGuest = () => {
    const valid = validateUsername();
    if (valid) { localStorage.setItem('bakugan.character.v1', JSON.stringify(appearance)); onGuestLogin(valid, 'dan_kuso'); }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 flex items-center justify-center overflow-y-auto bg-slate-950 p-3 sm:p-5"
    >
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top,_rgba(245,158,11,0.16),_transparent_55%),radial-gradient(circle_at_bottom,_rgba(220,38,38,0.12),_transparent_60%)]" />

      <div className="relative z-10 my-auto w-full max-w-4xl rounded-2xl border border-amber-400/25 bg-slate-900/95 p-4 shadow-2xl sm:p-6">
        <div className="border-b border-slate-800 pb-3">
          <div className="flex items-center gap-1.5 text-amber-400">
            <Flame className="h-4 w-4" />
            <span className="text-xs font-semibold">لوبي فيسترويا · أونلاين 3D</span>
          </div>
          <h1 className="font-display mt-1 text-xl font-extrabold text-white">
            مدينة فيسترويا · باكوغان
          </h1>
        </div>

        {/* Player appearance selection */}
        <div className="mt-4 overflow-hidden rounded-xl border border-cyan-400/25">
          <CharacterCustomizer initialValue={appearance} onConfirm={persistAppearance} />
        </div>

        {/* Username & Login Actions */}
        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/65 p-3.5">
          <label htmlFor="username-input" className="block text-xs font-bold text-slate-200">
            اسم المستخدم (إلزامي)
          </label>
          <input
            id="username-input"
            type="text"
            maxLength={24}
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              if (validationError) setValidationError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleGuest();
            }}
            placeholder="مثال: فارس_باكوغان"
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-amber-400 sm:text-sm"
          />

          {(validationError || errorMsg) && (
            <div className="mt-2.5 rounded-lg border border-rose-500/40 bg-rose-950/60 px-2.5 py-1.5 text-[11px] text-rose-200">
              {validationError || errorMsg}
            </div>
          )}

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogle}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-3 py-2.5 text-xs font-bold text-slate-900 shadow transition hover:bg-slate-100 disabled:opacity-50 sm:text-sm"
            >
              <Shield className="h-4 w-4 shrink-0 text-amber-600" />
              <span>{loading ? 'جارٍ الدخول...' : 'الدخول بحساب كوكل'}</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={handleGuest}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-amber-400/50 bg-amber-500/20 px-3 py-2.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/30 disabled:opacity-50 sm:text-sm"
            >
              <UserCheck className="h-4 w-4 shrink-0" />
              <span>{loading ? 'جارٍ التجهيز...' : 'الدخول كضيف (كوست)'}</span>
            </button>
          </div>

          <p className="mt-2.5 text-center text-[11px] text-slate-400">
            بعد الدخول: المس واسحب في أي مكان على الشاشة للمشي بدون أزرار.
          </p>
        </div>
      </div>
    </div>
  );
};
