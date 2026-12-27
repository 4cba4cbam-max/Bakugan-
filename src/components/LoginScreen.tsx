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
    <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center overflow-auto bg-black p-2">
      <div className="flex w-full max-w-5xl flex-col items-center">
        <div className="relative w-full" style={{maxWidth: 'min(100%, calc((100dvh - 90px) * 1.2498))'}}>
          <img src="/images/bakugan-login.png" alt="BAKUGAN Battle Brawlers" className="block w-full select-none" draggable={false} />
          <button type="button" aria-label="تسجيل دخول عبر كوكل" disabled={loading} onClick={handleGoogle}
            className="absolute rounded-2xl bg-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:cursor-wait"
            style={{left:'5%', top:'57%', width:'44%', height:'22%'}} />
          <button type="button" aria-label="متابعة كضيف Ghost" disabled={loading} onClick={handleGuest}
            className="absolute rounded-2xl bg-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:cursor-wait"
            style={{left:'51%', top:'57%', width:'44%', height:'22%'}} />
        </div>
        <input id="username-input" aria-label="اسم اللاعب" maxLength={24} value={username}
          onChange={(e) => { setUsername(e.target.value); setValidationError(null); }}
          placeholder="اكتب اسم اللاعب" className="mt-1 w-52 rounded-lg border border-cyan-500 bg-blue-950 px-3 py-2 text-center text-white" />
        {(validationError || errorMsg || loading) && <p role="status" className="mt-1 text-sm text-white">{loading ? 'جارٍ الدخول...' : validationError || errorMsg}</p>}
      </div>
    </div>
  );
};
