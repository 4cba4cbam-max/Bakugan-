import React from 'react';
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
  const handleGoogle = () => onGoogleLogin('', 'dan_kuso');
  const handleGuest = () => onGuestLogin('', 'dan_kuso');

  return (
    <div dir="rtl" className="fixed inset-0 z-50 flex items-center justify-center overflow-auto bg-black p-2">
      <div className="flex w-full max-w-5xl flex-col items-center">
        <div className="relative w-full" style={{maxWidth: 'min(86vw, calc((100dvh - 100px) * 1.2498))'}}>
          <img src="/images/bakugan-login.png" alt="BAKUGAN Battle Brawlers" className="block w-full select-none" draggable={false} />
          <button type="button" aria-label="تسجيل دخول عبر كوكل" disabled={loading} onClick={handleGoogle}
            className="absolute rounded-2xl bg-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:cursor-wait"
            style={{left:'5%', top:'57%', width:'44%', height:'22%'}} />
          <button type="button" aria-label="متابعة كضيف Ghost" disabled={loading} onClick={handleGuest}
            className="absolute rounded-2xl bg-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:cursor-wait"
            style={{left:'51%', top:'57%', width:'44%', height:'22%'}} />
        </div>
        {(errorMsg || loading) && <p role="status" className="mt-1 text-sm text-white">{loading ? 'جارٍ الدخول...' : errorMsg}</p>}
      </div>
    </div>
  );
};
