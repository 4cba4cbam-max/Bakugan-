import React, { useEffect, useMemo, useState } from "react";

export type CharacterGender = "male" | "female";
export type CharacterConfig = {
  gender: CharacterGender;
  hairColor: string;
  outfitColor: string;
  mask: "none" | "visor" | "half";
};

const DEFAULT_CONFIG: CharacterConfig = {
  gender: "male",
  hairColor: "#20242e",
  outfitColor: "#d83a32",
  mask: "none",
};

const HAIR_COLORS = [
  { name: "أسود", value: "#20242e" },
  { name: "بني", value: "#704329" },
  { name: "أشقر", value: "#e5b84c" },
  { name: "أحمر", value: "#b83b32" },
  { name: "أزرق", value: "#2865b8" },
  { name: "أبيض", value: "#e8e9ed" },
];

const OUTFIT_COLORS = [
  { name: "أحمر", value: "#d83a32" },
  { name: "أزرق", value: "#2764bd" },
  { name: "أسود", value: "#292d38" },
  { name: "أخضر", value: "#27865d" },
  { name: "بنفسجي", value: "#7946b7" },
  { name: "ذهبي", value: "#c28b2c" },
];

function AvatarPreview({ config }: { config: CharacterConfig }) {
  const female = config.gender === "female";
  return (
    <div className="bak-avatar-stage" aria-label="معاينة الشخصية">
      <div className="bak-energy energy-a" />
      <div className="bak-energy energy-b" />
      <svg className="bak-avatar" viewBox="0 0 300 430" role="img" aria-label={female ? "شخصية أنثى" : "شخصية ذكر"}>
        <defs>
          <linearGradient id="skin" x2="0" y2="1">
            <stop offset="0" stopColor="#f5c9a8"/><stop offset="1" stopColor="#c98768"/>
          </linearGradient>
          <linearGradient id="cloth" x2="0" y2="1">
            <stop offset="0" stopColor={config.outfitColor}/><stop offset="1" stopColor="#171b28"/>
          </linearGradient>
          <linearGradient id="hair" x2="0" y2="1">
            <stop offset="0" stopColor={config.hairColor}/><stop offset="1" stopColor="#11131b"/>
          </linearGradient>
        </defs>
        {/* Hair spikes */}
        <path d={female
          ? "M91 112 L70 56 L112 80 L128 28 L151 76 L184 37 L185 88 L221 69 L204 132 Z"
          : "M78 119 L52 56 L101 83 L108 25 L143 75 L165 18 L180 78 L224 48 L210 119 Z"}
          fill="url(#hair)" stroke="#080b12" strokeWidth="7" strokeLinejoin="round"/>
        {/* Neck and torso */}
        <path d="M128 175 L128 213 L171 213 L171 175" fill="url(#skin)"/>
        <path d={female
          ? "M116 202 L83 222 L58 338 L103 361 L150 348 L197 361 L242 338 L217 222 L184 202 L150 222 Z"
          : "M112 202 L69 222 L38 347 L91 369 L150 350 L209 369 L262 347 L231 222 L188 202 L150 222 Z"}
          fill="url(#cloth)" stroke="#0b1220" strokeWidth="8" strokeLinejoin="round"/>
        <path d="M112 211 L150 244 L188 211 L174 274 L150 292 L126 274 Z" fill="#e7edf7" opacity=".9"/>
        <path d="M150 244 L150 351" stroke="#f6d28b" strokeWidth="7"/>
        <path d="M78 237 L111 261 L96 319 L60 309 M222 237 L189 261 L204 319 L240 309" fill="none" stroke="#9fb5d7" strokeWidth="9" strokeLinecap="round"/>
        {/* Face */}
        <path d="M91 105 Q150 69 209 105 L202 169 Q193 211 150 218 Q107 211 98 169 Z" fill="url(#skin)" stroke="#171923" strokeWidth="6"/>
        <path d="M108 145 Q123 132 137 145 M163 145 Q178 132 192 145" fill="none" stroke="#24202a" strokeWidth="7" strokeLinecap="round"/>
        <path d="M140 174 Q150 182 160 174" fill="none" stroke="#8b4c48" strokeWidth="5" strokeLinecap="round"/>
        <path d={female ? "M94 119 Q150 92 206 119" : "M91 112 Q150 84 209 112"} fill="none" stroke={config.hairColor} strokeWidth="12"/>
        {config.mask !== "none" && (
          <g>
            <path d={config.mask === "visor" ? "M96 135 L204 135 L195 166 L105 166 Z" : "M102 150 L198 150 L187 180 L113 180 Z"}
              fill={config.mask === "visor" ? "#42c7df" : "#242b3a"} stroke="#d9f7ff" strokeWidth="5" opacity=".96"/>
            <path d="M112 151 L188 151" stroke="#fff" strokeWidth="3" opacity=".8"/>
          </g>
        )}
        {/* Shoulder armor */}
        <path d="M73 224 L111 209 L126 238 L99 263 L61 251 Z M227 224 L189 209 L174 238 L201 263 L239 251 Z"
          fill="#a8b6c9" stroke="#111827" strokeWidth="7"/>
        <path d="M121 308 L179 308" stroke="#f5d58c" strokeWidth="6" strokeLinecap="round"/>
      </svg>
      <div className="bak-avatar-label">{female ? "المقاتلة" : "المقاتل"} · معاينة مبدئية</div>
    </div>
  );
}

export default function CharacterCustomizer({
  initialValue,
  onConfirm,
}: {
  initialValue?: Partial<CharacterConfig>;
  onConfirm?: (config: CharacterConfig) => void;
}) {
  const [config, setConfig] = useState<CharacterConfig>(() => {
    try {
      const saved = localStorage.getItem("bakugan.character.v1");
      return { ...DEFAULT_CONFIG, ...(saved ? JSON.parse(saved) : {}), ...(initialValue || {}) };
    } catch {
      return { ...DEFAULT_CONFIG, ...(initialValue || {}) };
    }
  });

  useEffect(() => {
    localStorage.setItem("bakugan.character.v1", JSON.stringify(config));
  }, [config]);

  const set = <K extends keyof CharacterConfig,>(key: K, value: CharacterConfig[K]) =>
    setConfig((old) => ({ ...old, [key]: value }));

  return (
    <main className="bak-customizer" dir="rtl">
      <header className="bak-header">
        <div className="bak-kicker">BAKUGAN · PLAYER IDENTITY</div>
        <h1>اصنع مقاتلك</h1>
        <p>اختر شخصيتك وعدّل مظهرها قبل دخول عالم باكوغان.</p>
      </header>

      <div className="bak-layout">
        <section className="bak-preview"><AvatarPreview config={config} /></section>
        <section className="bak-controls">
          <div className="bak-group">
            <h2>نوع الشخصية</h2>
            <div className="bak-choice-row">
              <button className={config.gender === "male" ? "bak-choice active" : "bak-choice"} onClick={() => set("gender", "male")}>ذكر</button>
              <button className={config.gender === "female" ? "bak-choice active" : "bak-choice"} onClick={() => set("gender", "female")}>أنثى</button>
            </div>
          </div>

          <div className="bak-group">
            <h2>لون الشعر</h2>
            <div className="bak-swatches">
              {HAIR_COLORS.map((c) => <button key={c.value} title={c.name} aria-label={c.name}
                className={config.hairColor === c.value ? "bak-swatch selected" : "bak-swatch"}
                style={{ background: c.value }} onClick={() => set("hairColor", c.value)} />)}
            </div>
          </div>

          <div className="bak-group">
            <h2>لون الملابس</h2>
            <div className="bak-swatches">
              {OUTFIT_COLORS.map((c) => <button key={c.value} title={c.name} aria-label={c.name}
                className={config.outfitColor === c.value ? "bak-swatch selected" : "bak-swatch"}
                style={{ background: c.value }} onClick={() => set("outfitColor", c.value)} />)}
            </div>
          </div>

          <div className="bak-group">
            <h2>القناع</h2>
            <div className="bak-choice-row three">
              <button className={config.mask === "none" ? "bak-choice active" : "bak-choice"} onClick={() => set("mask", "none")}>بدون</button>
              <button className={config.mask === "visor" ? "bak-choice active" : "bak-choice"} onClick={() => set("mask", "visor")}>قناع كامل</button>
              <button className={config.mask === "half" ? "bak-choice active" : "bak-choice"} onClick={() => set("mask", "half")}>نصف قناع</button>
            </div>
          </div>

          <button className="bak-confirm" onClick={() => onConfirm?.(config)}>اعتماد الشخصية</button>
          <small className="bak-note">يتم حفظ اختياراتك محلياً على هذا الجهاز. اربط onConfirm بحساب اللاعب/قاعدة بيانات اللعبة للحفظ السحابي.</small>
        </section>
      </div>
    </main>
  );
}
