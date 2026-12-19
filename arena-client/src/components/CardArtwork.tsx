import React from 'react';
import { ELEMENT_COLORS } from '../shared/catalog.ts';
import type { BattleCardCategory, ElementType } from '../shared/types.ts';

interface Props {
  element: ElementType | 'Neutral';
  category: BattleCardCategory;
  artworkUrl?: string;
  alt?: string;
  className?: string;
}

export const CardArtwork: React.FC<Props> = ({
  element,
  category,
  artworkUrl,
  alt = '',
  className = 'w-full h-full',
}) => {
  const palette = ELEMENT_COLORS[element];

  if (artworkUrl) {
    return (
      <div className={`${className} relative overflow-hidden bg-slate-950`}>
        <img
          src={artworkUrl}
          alt={alt}
          className="w-full h-full object-cover object-[50%_34%] scale-[1.12] transition-transform duration-300"
          draggable={false}
        />
        <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_14px_rgba(0,0,0,0.65)]" />
      </div>
    );
  }

  return (
    <svg
      viewBox="0 0 120 84"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`bg-${element}-${category}`} cx="50%" cy="48%" r="60%">
          <stop offset="0%" stopColor={palette.primary} stopOpacity="0.68" />
          <stop offset="60%" stopColor={palette.primary} stopOpacity="0.18" />
          <stop offset="100%" stopColor="#050811" stopOpacity="0.98" />
        </radialGradient>
      </defs>
      <rect width="120" height="84" rx="6" fill={`url(#bg-${element}-${category})`} />
      <circle
        cx="60"
        cy="42"
        r="27"
        fill="none"
        stroke={palette.glow}
        strokeWidth="1.5"
        strokeOpacity="0.6"
        strokeDasharray="4 3"
      />

      {category === 'ENERGY' && (
        <g stroke={palette.glow} strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="64,18 46,45 60,45 55,66 74,39 60,39" fill={palette.primary} fillOpacity="0.45" />
        </g>
      )}

      {category === 'ATTACK_BOOST' && (
        <g stroke={palette.glow} strokeWidth="2.2" fill={palette.primary} fillOpacity="0.35">
          <path d="M60 16 L84 44 L70 44 L70 68 L50 68 L50 44 L36 44 Z" />
        </g>
      )}

      {category === 'FREEZE' && (
        <g stroke="#7dd3fc" strokeWidth="2.2" strokeLinecap="round">
          <line x1="60" y1="16" x2="60" y2="68" />
          <line x1="36" y1="29" x2="84" y2="55" />
          <line x1="84" y1="29" x2="36" y2="55" />
          <polygon points="60,29 71,42 60,55 49,42" fill="#38bdf8" fillOpacity="0.35" />
        </g>
      )}

      {category === 'ENERGY_DRAIN' && (
        <g stroke={palette.glow} strokeWidth="2" fill="none">
          <circle cx="60" cy="42" r="16" fill={palette.primary} fillOpacity="0.35" />
          <path d="M32 42 Q46 24 60 42 T88 42" strokeWidth="2.4" />
          <circle cx="60" cy="42" r="5" fill="#ffffff" />
        </g>
      )}

      {category === 'ELEMENTAL' && (
        <g stroke={palette.glow} strokeWidth="2" fill={palette.primary} fillOpacity="0.45">
          {element === 'Pyrus' && (
            <path d="M60 16 C72 30 78 44 72 58 C68 65 52 65 48 58 C42 44 50 32 60 16 Z" />
          )}
          {element === 'Aquos' && (
            <path d="M60 17 C73 36 78 48 73 58 C68 65 52 65 47 58 C42 48 47 36 60 17 Z" />
          )}
          {element === 'Haos' && (
            <polygon points="60,15 66,34 86,34 70,46 76,65 60,53 44,65 50,46 34,34 54,34" />
          )}
          {element === 'Darkus' && (
            <path d="M68 18 A22 22 0 1 0 68 66 A15 15 0 1 1 68 18 Z" />
          )}
          {element === 'Ventus' && (
            <path d="M34 48 Q52 20 86 28 Q68 42 54 64 Q44 52 34 48 Z" />
          )}
          {element === 'Subterra' && (
            <polygon points="60,18 82,36 74,62 46,62 38,36" />
          )}
        </g>
      )}

      {category === 'RARE_SPECIAL' && (
        <g stroke="#fde047" strokeWidth="2" fill={palette.primary} fillOpacity="0.48">
          <polygon points="60,14 70,32 90,42 70,52 60,70 50,52 30,42 50,32" />
          <circle cx="60" cy="42" r="8" fill="#fef08a" />
        </g>
      )}
    </svg>
  );
};
