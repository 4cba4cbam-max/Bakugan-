import { useEffect, useState } from 'react';

interface OpeningScreenProps {
  onComplete: () => void;
}

export function OpeningScreen({ onComplete }: OpeningScreenProps) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const startedAt = Date.now();
    const duration = 4600;
    const timer = window.setInterval(() => {
      const next = Math.min(100, Math.round(((Date.now() - startedAt) / duration) * 100));
      setProgress(next);
      if (next >= 100) {
        window.clearInterval(timer);
        window.setTimeout(onComplete, 250);
      }
    }, 60);
    return () => window.clearInterval(timer);
  }, [onComplete]);

  return (
    <main className="bakugan-opening" aria-label="شاشة بداية لعبة باكوغان">
      <div className="opening-art" />
      <div className="opening-vignette" />
      <div className="opening-energy opening-energy-one" />
      <div className="opening-energy opening-energy-two" />
      <div className="opening-brand">
        <div className="opening-kicker">THE BATTLE BEGINS</div>
        <div className="opening-logo">BAKUGAN</div>
        <div className="opening-subtitle">BATTLE • EVOLUTION • LEGENDS</div>
      </div>
      <div className="opening-loader">
        <div className="opening-loader-row">
          <span>جاري تهيئة عالم باكوغان</span>
          <span className="opening-percent">{progress}%</span>
        </div>
        <div className="opening-track"><div className="opening-fill" style={{ width: `${progress}%` }} /></div>
        <div className="opening-tip">استعد للمعركة، أيها المقاتل</div>
      </div>
    </main>
  );
}
