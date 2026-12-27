import React, { useState } from 'react';
import { UserRound } from 'lucide-react';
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
    if (valid) { onGoogleLogin(valid, 'dan_kuso'); }
  };

  const handleGuest = () => {
    const valid = validateUsername();
    if (valid) { onGuestLogin(valid, 'dan_kuso'); }
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center overflow-auto bg-black p-3">
      <div className="relative my-auto w-full max-w-4xl text-center">
        <div className="relative z-10 mx-auto -mb-5 flex flex-col items-center">
          <div className="flex h-24 w-24 items-center justify-center rounded-full border-[6px] border-white bg-red-600 text-5xl font-black text-white shadow-[0_0_16px_#ef4444] sm:h-36 sm:w-36">爆</div>
          <h1 dir="ltr" className="relative -mt-10 border-y-4 border-slate-300 bg-white px-6 text-4xl font-black tracking-wider text-black sm:text-6xl">BAKUGAN</h1>
          <div dir="ltr" className="bg-white px-4 py-1 text-xs font-black tracking-widest text-black sm:text-base">BATTLE BRAWLERS</div>
        </div>
        <div className="rounded-[2rem] border-4 border-slate-300 bg-[#052563] px-4 pb-5 pt-9 shadow-[0_0_24px_#007bff,inset_0_0_20px_#00bfff] sm:px-8">
          <label htmlFor="username-input" className="mb-2 block text-sm font-bold text-white">اسم اللاعب</label>
          <input id="username-input" maxLength={24} value={username}
            onChange={(e) => { setUsername(e.target.value); setValidationError(null); }}
            placeholder="اكتب اسمك" className="mx-auto mb-4 block w-full max-w-sm rounded-xl border-2 border-cyan-400 bg-blue-950 px-4 py-2 text-center text-white" />
          {(validationError || errorMsg) && <p className="mb-3 text-sm text-red-200">{validationError || errorMsg}</p>}
          <div dir="ltr" className="grid grid-cols-2 gap-3">
            <button disabled={loading} onClick={handleGoogle} className="flex items-center justify-center gap-2 rounded-2xl border-4 border-cyan-400 bg-white px-2 py-4 font-black text-blue-950 shadow-[0_0_12px_#00bfff] disabled:opacity-50 sm:gap-5 sm:text-2xl">
              <span className="text-3xl font-black text-blue-600">G</span><span dir="rtl">{loading ? 'جارٍ الدخول...' : 'تسجيل دخول عبر كوكل'}</span>
            </button>
            <button disabled={loading} onClick={handleGuest} className="flex items-center justify-center gap-2 rounded-2xl border-4 border-amber-400 bg-yellow-400 px-2 py-4 font-black text-blue-950 shadow-[0_0_12px_#00bfff] disabled:opacity-50 sm:gap-5 sm:text-2xl">
              <UserRound className="h-8 w-8 fill-blue-950" /><span dir="rtl">{loading ? 'جارٍ الدخول...' : 'متابعة كضيف (Ghost)'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
