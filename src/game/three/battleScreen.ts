import * as THREE from 'three';
import {
  ArenaScreenMatchSummary,
  ArenaScreensStatePayload,
  BattleScreenDef,
} from '../../types/game';

export interface LobbyBattleScreenHandle {
  def: BattleScreenDef;
  group: THREE.Group;
  hitMeshes: THREE.Object3D[];
  pillars: Array<{ x: number; z: number; radius: number }>;
  update: (nowMs: number, state: ArenaScreensStatePayload) => void;
}

const ATTRIBUTE_HEX: Record<string, string> = {
  Pyrus: '#ef4444',
  Haos: '#facc15',
  Aquos: '#38bdf8',
  Subterra: '#d97706',
  Ventus: '#10b981',
  Darkus: '#a855f7',
};

function formatElapsed(startedAt: number, nowEpochMs: number): string {
  const sec = Math.max(0, Math.floor((nowEpochMs - startedAt) / 1000));
  const mm = Math.floor(sec / 60)
    .toString()
    .padStart(2, '0');
  const ss = (sec % 60).toString().padStart(2, '0');
  return `${mm}:${ss}`;
}

function drawRoundedPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function renderVerticalScreenCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  def: BattleScreenDef,
  state: ArenaScreensStatePayload,
  phase: number
) {
  ctx.clearRect(0, 0, w, h);

  // Skyscraper OLED vertical dark backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#070b18');
  bg.addColorStop(0.45, '#0f172a');
  bg.addColorStop(0.82, '#131d38');
  bg.addColorStop(1, '#090d1c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Architectural vertical & horizontal grid lines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1.5;
  for (let gx = 0; gx <= w; gx += 64) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 0; gy <= h; gy += 96) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  // Pick live or recent match
  const activeCount = state.activeMatches.length;
  const recentCount = state.recentMatches.length;
  let match: ArenaScreenMatchSummary | null = null;
  if (activeCount > 0) {
    match = state.activeMatches[def.matchSlot % activeCount];
  } else if (recentCount > 0) {
    match = state.recentMatches[def.matchSlot % recentCount];
  }

  const isLive = match?.status === 'in_progress';
  const accentHex = isLive ? '#fb7185' : '#fbbf24';

  // Animated vertical edge neon strips inside canvas
  const edgeGlow = 0.55 + Math.sin(phase * 2.5) * 0.25;
  ctx.fillStyle = isLive
    ? `rgba(244, 63, 94, ${edgeGlow.toFixed(2)})`
    : `rgba(56, 189, 248, ${edgeGlow.toFixed(2)})`;
  ctx.fillRect(8, 24, 6, h - 48);
  ctx.fillRect(w - 14, 24, 6, h - 48);

  // Top Skyscraper Header Banner
  const headerH = Math.round(h * 0.11);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
  ctx.fillRect(14, 14, w - 28, headerH);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(14, 14 + headerH);
  ctx.lineTo(w - 14, 14 + headerH);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 28px Cairo, sans-serif';
  ctx.fillText(def.labelAr, w / 2, 14 + headerH * 0.36);

  ctx.font = 'bold 22px Cairo, sans-serif';
  if (isLive && match) {
    ctx.fillStyle = '#fb7185';
    ctx.fillText(`مباشر الآن · ${formatElapsed(match.startedAt, Date.now())}`, w / 2, 14 + headerH * 0.72);
  } else if (match?.status === 'completed') {
    ctx.fillStyle = '#34d399';
    ctx.fillText('آخر نتيجة معتمدة من الساحة', w / 2, 14 + headerH * 0.72);
  } else {
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(`شبكة البث الحي · متصلون: ${state.onlineCount}`, w / 2, 14 + headerH * 0.72);
  }

  // Animated vertical pulse chevrons down the tower spine
  const pulseStep = (phase * 0.55) % 1;
  ctx.strokeStyle = isLive ? 'rgba(244, 63, 94, 0.28)' : 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 10; i++) {
    const frac = (i / 10 + pulseStep) % 1;
    const cy = headerH + 60 + frac * (h - headerH - 220);
    ctx.beginPath();
    ctx.moveTo(w * 0.25, cy + 28);
    ctx.lineTo(w * 0.5, cy);
    ctx.lineTo(w * 0.75, cy + 28);
    ctx.stroke();
  }

  if (match) {
    const [p1, p2] = match.players;
    const c1 = ATTRIBUTE_HEX[p1.bakuganAttribute] || '#f59e0b';
    const c2 = ATTRIBUTE_HEX[p2.bakuganAttribute] || '#38bdf8';

    const cardW = w - 64;
    const cardH = Math.round(h * 0.22);
    const card1Y = Math.round(h * 0.16);
    const vsY = Math.round(h * 0.44);
    const card2Y = Math.round(h * 0.5);

    // Player 1 Upper Card
    drawRoundedPanel(ctx, 32, card1Y, cardW, cardH, 24);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = c1;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = c1;
    ctx.font = 'bold 22px Cairo, sans-serif';
    ctx.fillText(`${p1.bakuganAttribute} · Lv.${p1.level}`, w / 2, card1Y + cardH * 0.22);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 36px Cairo, sans-serif';
    ctx.fillText(p1.username.slice(0, 16), w / 2, card1Y + cardH * 0.46);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 22px Cairo, sans-serif';
    ctx.fillText(p1.bakuganName.slice(0, 24), w / 2, card1Y + cardH * 0.68);

    if (match.status === 'completed' && typeof match.result?.p1RoundsWon === 'number') {
      ctx.fillStyle = match.result.winnerUid === p1.uid ? '#34d399' : '#94a3b8';
      ctx.font = 'bold 46px Orbitron, sans-serif';
      ctx.fillText(String(match.result.p1RoundsWon), w / 2, card1Y + cardH * 0.86);
    }

    // Center VS Core
    ctx.beginPath();
    ctx.arc(w / 2, vsY, 54, 0, Math.PI * 2);
    ctx.fillStyle = '#090d1c';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = accentHex;
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 38px Orbitron, sans-serif';
    ctx.fillText('VS', w / 2, vsY + 2);

    // Player 2 Lower Card
    drawRoundedPanel(ctx, 32, card2Y, cardW, cardH, 24);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = c2;
    ctx.stroke();

    ctx.fillStyle = c2;
    ctx.font = 'bold 22px Cairo, sans-serif';
    ctx.fillText(`${p2.bakuganAttribute} · Lv.${p2.level}`, w / 2, card2Y + cardH * 0.22);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 36px Cairo, sans-serif';
    ctx.fillText(p2.username.slice(0, 16), w / 2, card2Y + cardH * 0.46);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 22px Cairo, sans-serif';
    ctx.fillText(p2.bakuganName.slice(0, 24), w / 2, card2Y + cardH * 0.68);

    if (match.status === 'completed' && typeof match.result?.p2RoundsWon === 'number') {
      ctx.fillStyle = match.result.winnerUid === p2.uid ? '#34d399' : '#94a3b8';
      ctx.font = 'bold 46px Orbitron, sans-serif';
      ctx.fillText(String(match.result.p2RoundsWon), w / 2, card2Y + cardH * 0.86);
    }

    // Lower Street-Level Summary Panel
    const footY = Math.round(h * 0.77);
    const footH = Math.round(h * 0.17);
    drawRoundedPanel(ctx, 32, footY, cardW, footH, 22);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = accentHex;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px Cairo, sans-serif';
    if (match.status === 'completed') {
      const winnerLabel = match.result?.winnerUsername
        ? `الفائز: ${match.result.winnerUsername}`
        : 'انتهت المواجهة';
      ctx.fillText(winnerLabel, w / 2, footY + footH * 0.36);
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 20px Cairo, sans-serif';
      ctx.fillText(`غرفة ${match.battleRoomId}`, w / 2, footY + footH * 0.68);
    } else {
      ctx.fillText(`بث حي · ${match.battleRoomId}`, w / 2, footY + footH * 0.36);
      ctx.fillStyle = '#fb7185';
      ctx.font = 'bold 20px Cairo, sans-serif';
      ctx.fillText('اضغط على الشاشة لفتح نافذة المشاهدة', w / 2, footY + footH * 0.68);
    }
  } else {
    // Upper Skyscraper Hero Emblem Panel
    const upperY = Math.round(h * 0.18);
    const upperH = Math.round(h * 0.25);
    drawRoundedPanel(ctx, 32, upperY, w - 64, upperH, 26);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 44px Orbitron, sans-serif';
    ctx.fillText('VESTROIA', w / 2, upperY + upperH * 0.28);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 28px Cairo, sans-serif';
    ctx.fillText('ساحة باكوغان الكبرى', w / 2, upperY + upperH * 0.54);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 22px Cairo, sans-serif';
    ctx.fillText('البث المباشر للنزالات', w / 2, upperY + upperH * 0.78);

    // Middle Vertical Energy Core
    const midY = Math.round(h * 0.53);
    const coreRadius = 74 + Math.sin(phase * 2.2) * 5;
    ctx.beginPath();
    ctx.arc(w / 2, midY, coreRadius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 34px Orbitron, sans-serif';
    ctx.fillText('ARENA', w / 2, midY + 2);

    // Lower Street-Level Readable Board (just above shop canopy!)
    const lowY = Math.round(h * 0.67);
    const lowH = Math.round(h * 0.26);
    drawRoundedPanel(ctx, 32, lowY, w - 64, lowH, 24);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 23px Cairo, sans-serif';
    ctx.fillText('شبكة البث المباشر لساحة باكوغان', w / 2, lowY + lowH * 0.22);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 32px Cairo, sans-serif';
    ctx.fillText('بانتظار النزال القادم', w / 2, lowY + lowH * 0.48);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 21px Cairo, sans-serif';
    ctx.fillText('اضغط على الشاشة أو اقترب للمشاهدة', w / 2, lowY + lowH * 0.76);
  }
}

function renderScreenCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  def: BattleScreenDef,
  state: ArenaScreensStatePayload,
  phase: number
) {
  if (h > w * 1.25) {
    renderVerticalScreenCanvas(ctx, w, h, def, state, phase);
    return;
  }

  ctx.clearRect(0, 0, w, h);

  // Deep stadium OLED backdrop gradient
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#070b18');
  bg.addColorStop(0.5, '#0f172a');
  bg.addColorStop(1, '#090d1c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle hexagonal tactical grid lines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1.5;
  for (let gx = 0; gx <= w; gx += 64) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 0; gy <= h; gy += 64) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  const activeCount = state.activeMatches.length;
  const recentCount = state.recentMatches.length;
  let match: ArenaScreenMatchSummary | null = null;
  if (activeCount > 0) {
    match = state.activeMatches[def.matchSlot % activeCount];
  } else if (recentCount > 0) {
    match = state.recentMatches[def.matchSlot % recentCount];
  }

  // Top Stadium Broadcast Header Strip
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillRect(0, 0, w, 74);
  ctx.strokeStyle = match?.status === 'in_progress' ? '#f43f5e' : '#f59e0b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 74);
  ctx.lineTo(w, 74);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  ctx.font = 'bold 28px Cairo, sans-serif';
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(def.labelAr, w - 34, 37);

  ctx.textAlign = 'left';
  ctx.font = 'bold 22px Cairo, sans-serif';
  if (match?.status === 'in_progress') {
    ctx.fillStyle = '#fb7185';
    ctx.fillText(`مباشر الآن · ${formatElapsed(match.startedAt, Date.now())}`, 34, 37);
  } else if (match?.status === 'completed') {
    ctx.fillStyle = '#34d399';
    ctx.fillText('آخر نتيجة معتمدة من الساحة', 34, 37);
  } else {
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(`متصلون الآن: ${state.onlineCount}`, 34, 37);
  }

  if (match) {
    const [p1, p2] = match.players;
    const c1 = ATTRIBUTE_HEX[p1.bakuganAttribute] || '#f59e0b';
    const c2 = ATTRIBUTE_HEX[p2.bakuganAttribute] || '#38bdf8';

    drawRoundedPanel(ctx, 36, 104, 390, 290, 22);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = c1;
    ctx.stroke();

    drawRoundedPanel(ctx, w - 426, 104, 390, 290, 22);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = c2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = c1;
    ctx.font = 'bold 20px Cairo, sans-serif';
    ctx.fillText(`${p1.bakuganAttribute} · Lv.${p1.level}`, 231, 148);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Cairo, sans-serif';
    ctx.fillText(p1.username.slice(0, 16), 231, 204);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 22px Cairo, sans-serif';
    ctx.fillText(p1.bakuganName.slice(0, 26), 231, 262);

    if (match.status === 'completed' && typeof match.result?.p1RoundsWon === 'number') {
      ctx.fillStyle = match.result.winnerUid === p1.uid ? '#34d399' : '#94a3b8';
      ctx.font = 'bold 44px Orbitron, sans-serif';
      ctx.fillText(String(match.result.p1RoundsWon), 231, 336);
    } else {
      ctx.fillStyle = c1;
      ctx.font = 'bold 22px Cairo, sans-serif';
      ctx.fillText('المتحدي الأول', 231, 336);
    }

    ctx.fillStyle = c2;
    ctx.font = 'bold 20px Cairo, sans-serif';
    ctx.fillText(`${p2.bakuganAttribute} · Lv.${p2.level}`, w - 231, 148);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Cairo, sans-serif';
    ctx.fillText(p2.username.slice(0, 16), w - 231, 204);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 22px Cairo, sans-serif';
    ctx.fillText(p2.bakuganName.slice(0, 26), w - 231, 262);

    if (match.status === 'completed' && typeof match.result?.p2RoundsWon === 'number') {
      ctx.fillStyle = match.result.winnerUid === p2.uid ? '#34d399' : '#94a3b8';
      ctx.font = 'bold 44px Orbitron, sans-serif';
      ctx.fillText(String(match.result.p2RoundsWon), w - 231, 336);
    } else {
      ctx.fillStyle = c2;
      ctx.font = 'bold 22px Cairo, sans-serif';
      ctx.fillText('المتحدي الثاني', w - 231, 336);
    }

    ctx.beginPath();
    ctx.arc(w / 2, 248, 56, 0, Math.PI * 2);
    ctx.fillStyle = '#090d1c';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = match.status === 'in_progress' ? '#fb7185' : '#fbbf24';
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 38px Orbitron, sans-serif';
    ctx.fillText('VS', w / 2, 250);

    drawRoundedPanel(ctx, 36, 418, w - 72, 62, 14);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 22px Cairo, sans-serif';
    if (match.status === 'completed') {
      const winnerLabel = match.result?.winnerUsername
        ? `الفائز: ${match.result.winnerUsername} · غرفة ${match.battleRoomId}`
        : `انتهت المواجهة · غرفة ${match.battleRoomId}`;
      ctx.fillText(winnerLabel, w / 2, 449);
    } else {
      const barSpan = 160;
      const pulseW = 55 + Math.sin(phase * 3.2) * 35;
      ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
      ctx.fillRect(w - 56 - barSpan, 442, barSpan, 14);
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(w - 56 - pulseW, 442, pulseW, 14);

      ctx.fillStyle = '#f8fafc';
      ctx.fillText(
        `بث حي لغرفة ${match.battleRoomId} · اضغط على الشاشة لفتح نافذة المشاهدة`,
        w / 2 - 40,
        449
      );
    }
  } else {
    drawRoundedPanel(ctx, 64, 114, w - 128, 286, 24);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 24px Cairo, sans-serif';
    ctx.fillText('شبكة البث المباشر لساحة باكوغان', w / 2, 168);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px Cairo, sans-serif';
    ctx.fillText('بانتظار النزال القادم في اللوبي', w / 2, 240);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '23px Cairo, sans-serif';
    ctx.fillText(
      'عند التقاء لاعبين والضغط على FIGHT، ينتقل القتال والنتائج مباشرة إلى هذه الشاشات',
      w / 2,
      308
    );

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 22px Cairo, sans-serif';
    ctx.fillText('اقترب أو اضغط على الشاشة لاستعراض النزالات والنتائج', w / 2, 356);

    const sweepX = ((Math.sin(phase * 1.4) * 0.5 + 0.5) * (w - 320)) + 80;
    const sweepGrad = ctx.createLinearGradient(sweepX, 0, sweepX + 160, 0);
    sweepGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    sweepGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.85)');
    sweepGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = sweepGrad;
    ctx.fillRect(64, 434, w - 128, 8);
  }
}

export function createLobbyBattleScreenMesh(
  def: BattleScreenDef,
  isSoftwareGl: boolean,
  maxAnisotropy: number
): LobbyBattleScreenHandle {
  const group = new THREE.Group();
  group.position.set(def.x, 0, def.z);
  group.rotation.y = def.rotationY;

  const screenW = def.width;
  const screenH = def.height;
  const isVerticalTower = screenH > screenW * 1.5;
  const screenCenterY = def.elevationY + screenH * 0.5;
  const halfSpan = screenW * 0.5 + 0.55;

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.62,
    metalness: 0.48,
  });
  const brushedTitaniumMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.28,
    metalness: 0.82,
  });
  const glowTrimMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.15,
    roughness: 0.25,
    metalness: 0.5,
  });
  const amberBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0.4,
  });

  const pillars: Array<{ x: number; z: number; radius: number }> = [];
  const cosR = Math.cos(def.rotationY);
  const sinR = Math.sin(def.rotationY);
  const toWorldXZ = (lx: number, lz: number) => ({
    x: def.x + lx * cosR + lz * sinR,
    z: def.z - lx * sinR + lz * cosR,
  });

  const buildPylon = (lx: number, colRadius: number) => {
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(colRadius * 1.45, colRadius * 1.75, 0.55, 16),
      darkSteelMat
    );
    pedestal.position.set(lx, 0.275, 0);
    pedestal.castShadow = !isSoftwareGl;
    pedestal.receiveShadow = !isSoftwareGl;
    group.add(pedestal);

    const contactShadow = new THREE.Mesh(
      new THREE.CircleGeometry(colRadius * 2.1, 20),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(lx, 0.02, 0);
    group.add(contactShadow);

    const pylonH = def.elevationY + screenH + 0.35;
    const pylon = new THREE.Mesh(
      new THREE.CylinderGeometry(colRadius * 0.85, colRadius * 1.05, pylonH, 14),
      brushedTitaniumMat
    );
    pylon.position.set(lx, 0.55 + pylonH * 0.5 - 0.3, 0);
    pylon.castShadow = !isSoftwareGl;
    group.add(pylon);

    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(colRadius * 1.15, 0.07, 8, 20),
      glowTrimMat
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.set(lx, 0.58, 0);
    group.add(collar);

    const worldPos = toWorldXZ(lx, 0);
    pillars.push({ x: worldPos.x, z: worldPos.z, radius: colRadius * 1.65 });
  };

  if (!def.wallMounted) {
    if (def.archClearance) {
      buildPylon(-halfSpan, 0.62);
      buildPylon(halfSpan, 0.62);
    } else {
      buildPylon(-screenW * 0.34, 0.55);
      buildPylon(screenW * 0.34, 0.55);
    }

    const braceGeo = new THREE.BoxGeometry(0.24, 1.35, 0.24);
    for (const side of [-1, 1] as const) {
      const brace = new THREE.Mesh(braceGeo, brushedTitaniumMat);
      brace.position.set(side * (def.archClearance ? halfSpan - 0.55 : screenW * 0.3), def.elevationY - 0.3, -0.2);
      brace.rotation.z = side * 0.52;
      group.add(brace);
    }
  } else {
    // Wall-mounted heavy titanium anchor brackets distributed up the skyscraper facade
    const bracketGeo = new THREE.BoxGeometry(0.46, 0.46, 0.72);
    const yFactors = isVerticalTower ? [-0.38, -0.13, 0.13, 0.38] : [-0.28, 0.28];
    for (const bx of [-screenW * 0.36, 0, screenW * 0.36]) {
      for (const yf of yFactors) {
        const bracket = new THREE.Mesh(bracketGeo, brushedTitaniumMat);
        bracket.position.set(bx, screenCenterY + screenH * yf, -0.58);
        group.add(bracket);
      }
    }
  }

  // Outer Stadium Chassis Housing & Inner Metallic Bezel
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(screenW + 0.95, screenH + 0.9, 0.65),
    darkSteelMat
  );
  chassis.position.set(0, screenCenterY, -0.18);
  chassis.castShadow = !isSoftwareGl;
  chassis.receiveShadow = !isSoftwareGl;
  group.add(chassis);

  const innerBezel = new THREE.Mesh(
    new THREE.BoxGeometry(screenW + 0.36, screenH + 0.36, 0.22),
    brushedTitaniumMat
  );
  innerBezel.position.set(0, screenCenterY, 0.12);
  group.add(innerBezel);

  // Top, Bottom & Full-Height Vertical Neon Trim Rails
  const barGeo = new THREE.BoxGeometry(screenW + 0.55, isVerticalTower ? 0.28 : 0.14, 0.28);
  const topBar = new THREE.Mesh(barGeo, glowTrimMat);
  topBar.position.set(0, screenCenterY + screenH * 0.5 + 0.26, 0.16);
  const botBar = new THREE.Mesh(barGeo, glowTrimMat);
  botBar.position.set(0, screenCenterY - screenH * 0.5 - 0.26, 0.16);
  group.add(topBar, botBar);

  if (isVerticalTower) {
    const sideRailGeo = new THREE.BoxGeometry(0.22, screenH + 0.4, 0.28);
    for (const side of [-1, 1] as const) {
      const rail = new THREE.Mesh(sideRailGeo, glowTrimMat);
      rail.position.set(side * (screenW * 0.5 + 0.28), screenCenterY, 0.16);
      group.add(rail);
    }
  }

  const crownWing = new THREE.Mesh(
    new THREE.BoxGeometry(screenW * 0.56, isVerticalTower ? 0.68 : 0.42, 0.52),
    brushedTitaniumMat
  );
  crownWing.position.set(0, screenCenterY + screenH * 0.5 + (isVerticalTower ? 0.8 : 0.64), -0.06);
  group.add(crownWing);

  for (const side of [-1, 1] as const) {
    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(isVerticalTower ? 0.44 : 0.28, 0),
      amberBeaconMat
    );
    beacon.position.set(side * (screenW * 0.5 + 0.38), screenCenterY + screenH * 0.5 + 0.62, 0.14);
    group.add(beacon);
  }

  // Rear Armored Cooling Fins
  for (let i = -2; i <= 2; i++) {
    const fin = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, screenH * 0.72, 0.22),
      brushedTitaniumMat
    );
    fin.position.set(i * (screenW * 0.18), screenCenterY, -0.56);
    group.add(fin);
  }

  // Dynamic High-Resolution LED Broadcast CanvasTexture matching mesh aspect
  const canvas = document.createElement('canvas');
  if (screenH > screenW * 1.25) {
    canvas.width = 512;
    canvas.height = Math.min(2048, Math.max(768, Math.round(512 * (screenH / screenW))));
  } else {
    canvas.width = 1024;
    canvas.height = 512;
  }
  const ctx2d = canvas.getContext('2d')!;
  const initialState: ArenaScreensStatePayload = {
    activeMatches: [],
    recentMatches: [],
    onlineCount: 1,
  };
  renderScreenCanvas(ctx2d, canvas.width, canvas.height, def, initialState, 0);

  const screenTex = new THREE.CanvasTexture(canvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.anisotropy = Math.min(8, maxAnisotropy);
  screenTex.minFilter = THREE.LinearMipmapLinearFilter;
  screenTex.magFilter = THREE.LinearFilter;

  const displayMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissiveMap: screenTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.94,
    roughness: 0.32,
    metalness: 0.05,
  });

  const displayMesh = new THREE.Mesh(new THREE.PlaneGeometry(screenW, screenH), displayMat);
  displayMesh.position.set(0, screenCenterY, 0.245);
  displayMesh.userData.battleScreenId = def.id;
  group.add(displayMesh);

  let lastSignature = '';
  let lastDrawAt = 0;

  return {
    def,
    group,
    hitMeshes: [displayMesh, chassis],
    pillars,
    update: (nowMs: number, state: ArenaScreensStatePayload) => {
      const hasLive = state.activeMatches.length > 0;
      const topLive = state.activeMatches[def.matchSlot % Math.max(1, state.activeMatches.length)];
      const topRecent = state.recentMatches[def.matchSlot % Math.max(1, state.recentMatches.length)];
      const sig = `${state.onlineCount}|${state.activeMatches.length}|${topLive?.battleRoomId || ''}|${state.recentMatches.length}|${topRecent?.battleRoomId || ''}|${topRecent?.result?.winnerUid || ''}`;
      const minInterval = hasLive ? 250 : 1200;

      if (sig !== lastSignature || nowMs - lastDrawAt >= minInterval) {
        lastSignature = sig;
        lastDrawAt = nowMs;
        renderScreenCanvas(ctx2d, canvas.width, canvas.height, def, state, nowMs * 0.001);
        screenTex.needsUpdate = true;
      }

      if (hasLive) {
        glowTrimMat.emissive.setHex(0xe11d48);
        glowTrimMat.color.setHex(0xfb7185);
        glowTrimMat.emissiveIntensity = 1.05 + Math.sin(nowMs * 0.005) * 0.35;
      } else {
        glowTrimMat.emissive.setHex(0x0284c7);
        glowTrimMat.color.setHex(0x38bdf8);
        glowTrimMat.emissiveIntensity = 0.95 + Math.sin(nowMs * 0.0025) * 0.2;
      }
    },
  };
}
