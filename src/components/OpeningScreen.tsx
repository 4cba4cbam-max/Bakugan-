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
    <main className="bakugan-opening" aria-label="شاشة بداية اللعبة">
      <div className="opening-art" />
      <div className="opening-vignette" />
      <div className="opening-energy opening-energy-one" />
      <div className="opening-energy opening-energy-two" />
      <div className="opening-loader opening-loader-minimal" aria-label={`Loading ${progress}%`}>
        <div className="opening-track opening-track-minimal">
          <div className="opening-fill opening-fill-minimal" style={{ width: `${progress}%` }} />
        </div>
      </div>
    </main>
  );
}
