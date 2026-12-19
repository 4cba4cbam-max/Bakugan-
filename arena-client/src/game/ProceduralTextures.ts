import * as THREE from 'three';
import { ELEMENT_COLORS } from '../shared/catalog.ts';
import type { ElementType } from '../shared/types.ts';

export function createArenaFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Obsidian metallic base gradient
  const grad = ctx.createRadialGradient(512, 512, 30, 512, 512, 512);
  grad.addColorStop(0, '#182235');
  grad.addColorStop(0.55, '#0f1624');
  grad.addColorStop(1, '#080c14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle brushed metal noise lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.018)';
  ctx.lineWidth = 1;
  for (let y = 0; y < size; y += 3) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  // Hex / tactical grid lines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.11)';
  ctx.lineWidth = 1.5;
  const step = 64;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Concentric arena duel rings
  ctx.strokeStyle = 'rgba(248, 113, 113, 0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(512, 512, 165, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(512, 512, 330, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(250, 204, 21, 0.25)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(512, 512, 465, 0, Math.PI * 2);
  ctx.stroke();

  // Centerline divider between P1 and P2 territories
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 3;
  ctx.setLineDash([18, 12]);
  ctx.beginPath();
  ctx.moveTo(48, 512);
  ctx.lineTo(976, 512);
  ctx.stroke();
  ctx.setLineDash([]);

  // Center Bakugan core emblem
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(512, 512, 56, 0, Math.PI * 2);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createGateCardTexture(
  name: string,
  element: ElementType,
  bonusValue: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const w = 512;
  const h = 720;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const palette = ELEMENT_COLORS[element];

  // Outer metallic card frame
  ctx.fillStyle = '#0d1320';
  ctx.fillRect(0, 0, w, h);

  // Inner elemental gradient
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#1e293b');
  grad.addColorStop(0.5, '#0f172a');
  grad.addColorStop(1, '#1e293b');
  ctx.fillStyle = grad;
  ctx.fillRect(20, 20, w - 40, h - 40);

  // Glowing frame border
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  // Diagonal tech stripes
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 16;
  for (let i = -h; i < w + h; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 24);
    ctx.lineTo(i + h * 0.45, h - 24);
    ctx.stroke();
  }

  // Element emblem circle
  ctx.save();
  ctx.translate(w / 2, h * 0.42);
  ctx.fillStyle = `${palette.primary}33`;
  ctx.beginPath();
  ctx.arc(0, 0, 128, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = palette.glow;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(0, 0, 118, 0, Math.PI * 2);
  ctx.stroke();

  // Inner geometric element glyph
  ctx.fillStyle = palette.glow;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 - Math.PI / 6;
    const r = i % 2 === 0 ? 78 : 42;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Card Title & Attribute
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(name.toUpperCase(), w / 2, 100);

  ctx.fillStyle = palette.glow;
  ctx.font = 'bold 28px "Chakra Petch", sans-serif';
  ctx.fillText(`${element.toUpperCase()} GATE`, w / 2, h - 130);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 40px "JetBrains Mono", monospace';
  ctx.fillText(`+${bonusValue}G`, w / 2, h - 72);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createBattleCardTexture(
  name: string,
  element: ElementType | 'Neutral',
  effectText: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const w = 384;
  const h = 540;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const palette = ELEMENT_COLORS[element];

  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, w, h);

  const bg = ctx.createRadialGradient(w / 2, h * 0.44, 16, w / 2, h * 0.44, 240);
  bg.addColorStop(0, `${palette.primary}aa`);
  bg.addColorStop(0.55, `${palette.primary}33`);
  bg.addColorStop(1, '#090f1d');
  ctx.fillStyle = bg;
  ctx.fillRect(14, 14, w - 28, h - 28);

  // Diagonal brushed foil stripes
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 14;
  for (let i = -h; i < w + h; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, 18);
    ctx.lineTo(i + h * 0.42, h - 18);
    ctx.stroke();
  }

  // Outer & inner metallic bevel frames
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.strokeStyle = palette.glow;
  ctx.lineWidth = 7;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  // Central luminous attribute crest
  ctx.save();
  ctx.translate(w / 2, h * 0.47);
  ctx.strokeStyle = palette.glow;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 88, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = `${palette.primary}66`;
  ctx.beginPath();
  ctx.arc(0, 0, 68, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -46);
  ctx.lineTo(36, 0);
  ctx.lineTo(0, 46);
  ctx.lineTo(-36, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Header & Footer Plates
  ctx.fillStyle = 'rgba(5, 10, 20, 0.84)';
  ctx.fillRect(28, 32, w - 56, 60);
  ctx.fillRect(28, h - 100, w - 56, 66);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 25px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(name.slice(0, 22), w / 2, 70);

  ctx.fillStyle = palette.glow;
  ctx.font = 'bold 24px "JetBrains Mono", monospace';
  ctx.fillText(effectText.slice(0, 24), w / 2, h - 58);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.98)');
  grad.addColorStop(0.34, 'rgba(0, 0, 0, 0.90)');
  grad.addColorStop(0.62, 'rgba(0, 0, 0, 0.56)');
  grad.addColorStop(0.84, 'rgba(0, 0, 0, 0.20)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createParticleSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.75)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
