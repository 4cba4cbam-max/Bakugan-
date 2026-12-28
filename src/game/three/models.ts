import * as THREE from 'three';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { CHARACTER_MAP, normalizeCharacterId } from '../characters';
import { CharacterId, PortalDef, WorldCollectibleDef, WorldPropDef } from '../../types/game';

export function createGroundTexture(
  primary: string,
  secondary: string,
  accent: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle organic energy plates
  for (let i = 0; i < 120; i++) {
    const x = (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1 * 512;
    const y = (((Math.sin(i * 78.233) * 43758.5453) % 1) + 1) % 1 * 512;
    const r = 10 + (i % 24);
    ctx.fillStyle = secondary;
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bakugan Hexagonal Arena Energy Grid
  const hexR = 32;
  const dx = hexR * 1.5;
  const dy = hexR * Math.sqrt(3);
  ctx.lineWidth = 1.8;

  for (let col = -1; col < 14; col++) {
    for (let row = -1; row < 12; row++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI / 3) * k;
        const px = cx + Math.cos(ang) * hexR;
        const py = cy + Math.sin(ang) * hexR;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = (col + row) % 5 === 0 ? accent : '#0f172a';
      ctx.globalAlpha = (col + row) % 5 === 0 ? 0.24 : 0.22;
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function createPortalVortexTexture(colorHex: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const col = new THREE.Color(colorHex);
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);

  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 126);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.28, `rgba(${r}, ${g}, ${b}, 0.95)`);
  grad.addColorStop(0.7, `rgba(${r}, ${g}, ${b}, 0.48)`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 3;
  for (let arm = 0; arm < 6; arm++) {
    ctx.beginPath();
    for (let t = 0; t < 35; t++) {
      const ang = (arm * Math.PI) / 3 + t * 0.18;
      const rad = 10 + t * 3.1;
      const px = 128 + Math.cos(ang) * rad;
      const py = 128 + Math.sin(ang) * rad;
      if (t === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadow(radius = 0.72): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 24);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.02;
  // Use the character's directional shadow, not a circular contact decal.
  mesh.visible = false;
  return mesh;
}

export interface CharacterModelRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  cape: THREE.Mesh;
  companionOrb: THREE.Group;
  updateAnimation?: (moving: boolean, walkCycle: number, nowMs: number, dt: number, running?: boolean) => void;
}

function createBakuganSphere(
  shellColor: number,
  coreColor: number,
  radius = 0.24
): THREE.Group {
  const orb = new THREE.Group();

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: shellColor,
    roughness: 0.25,
    metalness: 0.45,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.85,
    roughness: 0.2,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: coreColor,
    emissive: coreColor,
    emissiveIntensity: 1.25,
    roughness: 0.15,
  });

  const topDome = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.44),
    shellMat
  );
  topDome.position.y = 0.015;
  orb.add(topDome);

  const botDome = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 20, 12, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44),
    shellMat
  );
  botDome.position.y = -0.015;
  orb.add(botDome);

  const innerCore = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.82, 16, 12), glowMat);
  orb.add(innerCore);

  const eqRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 1.03, radius * 0.12, 8, 28),
    trimMat
  );
  eqRing.rotation.x = Math.PI / 2;
  orb.add(eqRing);

  const finGeo = new THREE.BoxGeometry(radius * 0.9, radius * 0.14, radius * 0.45);
  const finL = new THREE.Mesh(finGeo, shellMat);
  finL.position.set(-radius * 1.15, 0.05, -0.02);
  finL.rotation.z = 0.35;
  const finR = new THREE.Mesh(finGeo, shellMat);
  finR.position.set(radius * 1.15, 0.05, -0.02);
  finR.rotation.z = -0.35;
  orb.add(finL, finR);

  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.26, 0), glowMat);
  crest.position.set(0, radius * 0.3, radius * 0.92);
  orb.add(crest);

  return orb;
}

export const HERO_SCALE = 0.78;

export function createCharacterMesh(_rawCharId: CharacterId): CharacterModelRig {
  const def = CHARACTER_MAP.dan_kuso;
  const group = new THREE.Group();
  group.scale.setScalar(HERO_SCALE);
  const bodyPivot = new THREE.Group();
  // Hidden initially so the legacy procedural capsule never flashes while Dan's 3D OBJ loads
  bodyPivot.visible = false;
  group.add(bodyPivot);
  group.add(createContactShadow(0.75));

  const fabricMat = new THREE.MeshStandardMaterial({
    color: def.cloakColor,
    roughness: 0.82,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  const armorMat = new THREE.MeshPhysicalMaterial({
    color: def.armorColor,
    roughness: 0.32,
    metalness: 0.55,
    clearcoat: 0.75,
    clearcoatRoughness: 0.18,
  });
  const metalTrimMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.9,
  });
  const accentGlowMat = new THREE.MeshStandardMaterial({
    color: def.accentColor,
    emissive: def.accentColor,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.4,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf4c794,
    roughness: 0.65,
    metalness: 0.0,
  });
  const darkPantsMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.85,
    metalness: 0.08,
  });

  const buildLeg = (side: -1 | 1): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.18, 0.82, 0);

    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.115, 0.24, 6, 10),
      darkPantsMat
    );
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    legPivot.add(thigh);

    const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.14), armorMat);
    kneePad.position.set(0, -0.38, 0.07);
    legPivot.add(kneePad);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.095, 0.34, 12), armorMat);
    shin.position.y = -0.56;
    shin.castShadow = true;
    legPivot.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.32), darkPantsMat);
    boot.position.set(0, -0.74, 0.05);
    boot.castShadow = true;
    legPivot.add(boot);

    const soleTrim = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.04, 0.33), accentGlowMat);
    soleTrim.position.set(0, -0.8, 0.05);
    legPivot.add(soleTrim);

    return legPivot;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.31, 0.3, 14), darkPantsMat);
  waist.position.y = 0.94;
  bodyPivot.add(waist);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 8, 24), metalTrimMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.88;
  bodyPivot.add(belt);

  const beltBuckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), accentGlowMat);
  beltBuckle.position.set(0, 0.88, 0.31);
  bodyPivot.add(beltBuckle);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.27, 0.56, 14), fabricMat);
  chest.position.y = 1.28;
  chest.castShadow = true;
  bodyPivot.add(chest);

  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.36), armorMat);
  chestPlate.position.set(0, 1.35, 0.08);
  chestPlate.castShadow = true;
  bodyPivot.add(chestPlate);

  const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 1), accentGlowMat);
  chestCore.position.set(0, 1.36, 0.27);
  bodyPivot.add(chestCore);

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.3, 0.16, 14, 1, true, Math.PI * 0.25, Math.PI * 1.5),
    fabricMat
  );
  collar.position.set(0, 1.58, -0.02);
  collar.rotation.y = Math.PI;
  bodyPivot.add(collar);

  for (const side of [-1, 1] as const) {
    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.21, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      armorMat
    );
    pauldron.position.set(side * 0.42, 1.5, 0);
    pauldron.rotation.z = -side * 0.28;
    pauldron.castShadow = true;
    bodyPivot.add(pauldron);

    const pRim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 6, 18), accentGlowMat);
    pRim.position.set(side * 0.42, 1.49, 0);
    pRim.rotation.x = Math.PI / 2;
    pRim.rotation.y = side * 0.28;
    bodyPivot.add(pRim);
  }

  const capeGeo = new THREE.PlaneGeometry(0.74, 1.05, 4, 6);
  capeGeo.translate(0, -0.5, 0);
  const posAttr = capeGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    const flare = 1 + (-y) * 0.28;
    posAttr.setX(i, posAttr.getX(i) * flare);
  }
  capeGeo.computeVertexNormals();
  const cape = new THREE.Mesh(capeGeo, fabricMat);
  cape.position.set(0, 1.54, -0.25);
  cape.rotation.x = 0.16;
  cape.castShadow = true;
  bodyPivot.add(cape);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.44, 1.46, 0);
  const lUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.24, 6, 10), fabricMat);
  lUpper.position.y = -0.18;
  lUpper.castShadow = true;
  leftArm.add(lUpper);

  const gauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.22), armorMat);
  gauntlet.position.set(-0.02, -0.42, 0.04);
  leftArm.add(gauntlet);
  const gauntletCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.05, 12),
    accentGlowMat
  );
  gauntletCore.rotation.z = Math.PI / 2;
  gauntletCore.position.set(-0.12, -0.4, 0.04);
  leftArm.add(gauntletCore);

  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), skinMat);
  lHand.position.y = -0.58;
  leftArm.add(lHand);
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.44, 1.46, 0);
  const rUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.24, 6, 10), fabricMat);
  rUpper.position.y = -0.18;
  rUpper.castShadow = true;
  rightArm.add(rUpper);
  const rBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.24, 10), armorMat);
  rBracer.position.y = -0.42;
  rightArm.add(rBracer);
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), skinMat);
  rHand.position.y = -0.58;
  rightArm.add(rHand);

  const handOrb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), accentGlowMat);
  handOrb.position.set(0, -0.62, 0.14);
  rightArm.add(handOrb);
  bodyPivot.add(rightArm);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.14, 10), skinMat);
  neck.position.y = 1.62;
  bodyPivot.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.275, 20, 16), skinMat);
  head.scale.set(0.98, 1.04, 0.96);
  head.position.y = 1.88;
  head.castShadow = true;
  bodyPivot.add(head);

  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const irisMat = new THREE.MeshBasicMaterial({ color: 0x92400e });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

  for (const side of [-1, 1] as const) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.095, 1.87, 0.245);
    eyeGroup.rotation.y = side * 0.16;

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), scleraMat);
    sclera.scale.set(1.0, 1.25, 0.45);
    eyeGroup.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), irisMat);
    iris.scale.set(1.0, 1.2, 0.5);
    iris.position.z = 0.014;
    eyeGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), pupilMat);
    pupil.scale.set(1.0, 1.15, 0.5);
    pupil.position.z = 0.022;
    eyeGroup.add(pupil);

    const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), scleraMat);
    catchlight.position.set(0.014, 0.018, 0.028);
    eyeGroup.add(catchlight);

    bodyPivot.add(eyeGroup);
  }

  const hairMat = new THREE.MeshStandardMaterial({
    color: def.hairColor,
    roughness: 0.68,
    metalness: 0.1,
  });

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.295, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
    hairMat
  );
  hairCap.position.set(0, 1.9, -0.02);
  hairCap.rotation.x = -0.22;
  bodyPivot.add(hairCap);

  const spikeGeo = new THREE.ConeGeometry(0.09, 0.3, 6);
  [-0.55, -0.22, 0.15, 0.48].forEach((ang, i) => {
    const sp = new THREE.Mesh(spikeGeo, hairMat);
    sp.position.set(Math.sin(ang) * 0.22, 2.13 - (i % 2) * 0.04, 0.13);
    sp.rotation.z = -ang * 0.8;
    sp.rotation.x = 0.55;
    bodyPivot.add(sp);
  });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.285, 0.07, 16), darkPantsMat);
  band.position.y = 2.02;
  bodyPivot.add(band);
  const goggleMat = new THREE.MeshStandardMaterial({
    color: 0x2dd4bf,
    emissive: 0x14b8a6,
    emissiveIntensity: 0.75,
  });
  for (const side of [-1, 1] as const) {
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.05, 12), goggleMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(side * 0.11, 2.03, 0.27);
    bodyPivot.add(lens);
  }

  const companionOrb = createBakuganSphere(def.cloakColor, def.accentColor, 0.11);
  companionOrb.position.set(0.58, 1.72, -0.06);
  group.add(companionOrb);

  const rig: CharacterModelRig = {
    group,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    cape,
    companionOrb,
  };

  if (_rawCharId === 'star_mage') {
    attachSolModelAsync(rig);
  } else {
    attachDan3DModelAsync(rig);
  }

  return rig;
}

export function preloadDanTemplate(): Promise<void> {
  return loadDanTemplate().then(() => undefined);
}

interface DanTemplatePart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  renderOrder: number;
}

interface DanTemplateData {
  parts: DanTemplatePart[];
  scale: number;
  minY: number;
}

let danTemplatePromise: Promise<DanTemplateData> | null = null;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function buildDanSkinAttributes(geometry: THREE.BufferGeometry): void {
  const pos = geometry.getAttribute('position');
  const count = pos.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);

  // Bone indices:
  // 0:Hips 1:Spine 2:Chest 3:Neck 4:Head
  // 5:UpperArmL 6:ForearmL 7:HandL
  // 8:UpperArmR 9:ForearmR 10:HandR
  // 11:ThighL 12:ShinL 13:FootL
  // 14:ThighR 15:ShinR 16:FootR
  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(x);

    let i0 = 0, i1 = 0, i2 = 0, i3 = 0;
    let w0 = 0, w1 = 0, w2 = 0, w3 = 0;

    if (y >= 117 && ax < 20) {
      const wHead = smoothstep(121, 127, y);
      const wNeck = smoothstep(116, 121, y) * (1 - wHead);
      const wChest = Math.max(0, 1 - wHead - wNeck);
      i0 = 2; w0 = wChest;
      i1 = 3; w1 = wNeck;
      i2 = 4; w2 = wHead;
    } else if (ax >= 13 && y >= 98 && y <= 122) {
      const isRight = x >= 0;
      const bUpper = isRight ? 8 : 5;
      const bFore = isRight ? 9 : 6;
      const bHand = isRight ? 10 : 7;

      const wArm = smoothstep(12.5, 16.5, ax);
      const tFore = Math.min(1, smoothstep(22, 27, ax) * 0.65 + smoothstep(4, 12, z) * 0.65);
      const tHand = Math.min(1, smoothstep(18, 25, z) * smoothstep(24, 28, ax));

      i0 = 2; w0 = 1 - wArm;
      i1 = bUpper; w1 = wArm * Math.max(0, 1 - tFore);
      i2 = bFore; w2 = wArm * Math.max(0, tFore - tHand);
      i3 = bHand; w3 = wArm * tHand;
    } else if (y >= 70) {
      const tSpine = smoothstep(73, 84, y);
      const tChest = smoothstep(95, 108, y);
      i0 = 0; w0 = 1 - tSpine;
      i1 = 1; w1 = tSpine * (1 - tChest);
      i2 = 2; w2 = tChest;
    } else {
      const isRight = x >= 0;
      const bThigh = isRight ? 14 : 11;
      const bShin = isRight ? 15 : 12;
      const bFoot = isRight ? 16 : 13;

      const wHips = smoothstep(61, 70, y) * (ax < 4.5 ? 0.62 : 0.32);
      const wLeg = 1 - wHips;
      const tThigh = smoothstep(34, 42, y);
      const tFoot = 1 - smoothstep(7, 13, y);
      const wThigh = wLeg * tThigh;
      const wFoot = wLeg * Math.min(1 - tThigh, tFoot);
      const wShin = wLeg * Math.max(0, 1 - tThigh - wFoot);

      i0 = 0; w0 = wHips;
      i1 = bThigh; w1 = wThigh;
      i2 = bShin; w2 = wShin;
      i3 = bFoot; w3 = wFoot;
    }

    const sum = w0 + w1 + w2 + w3;
    if (sum > 0.0001) {
      const inv = 1 / sum;
      w0 *= inv; w1 *= inv; w2 *= inv; w3 *= inv;
    } else {
      i0 = 0; w0 = 1;
    }

    const off = i * 4;
    skinIndices[off] = i0;
    skinIndices[off + 1] = i1;
    skinIndices[off + 2] = i2;
    skinIndices[off + 3] = i3;
    skinWeights[off] = w0;
    skinWeights[off + 1] = w1;
    skinWeights[off + 2] = w2;
    skinWeights[off + 3] = w3;
  }

  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
}

function normalizeDanMaterial(srcMat: THREE.Material): THREE.MeshStandardMaterial {
  const phong = srcMat as THREE.MeshPhongMaterial;
  const matName = (srcMat.name || '').toLowerCase();
  const map = phong.map || null;
  if (map) {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    map.needsUpdate = true;
  }

  const isFace = matName.includes('slot01');
  const isEye = matName.includes('slot00');
  const isEyebrow = matName.includes('slot09');
  const isGoggle = matName.includes('slot04');
  const isItem = matName.includes('slot07');

  const std = new THREE.MeshStandardMaterial({
    name: srcMat.name,
    color: 0xffffff,
    map,
    roughness: isGoggle ? 0.22 : isItem ? 0.38 : 0.82,
    metalness: isGoggle ? 0.25 : isItem ? 0.28 : 0.04,
    envMapIntensity: 0.65,
    side: THREE.DoubleSide,
    transparent: isEyebrow,
    alphaTest: isFace ? 0.35 : isEyebrow ? 0.15 : 0,
    depthWrite: !isEyebrow,
    polygonOffset: isEye || isEyebrow,
    polygonOffsetFactor: isEyebrow ? -2 : isEye ? 1 : 0,
    polygonOffsetUnits: isEyebrow ? -2 : isEye ? 1 : 0,
  });
  std.userData.sharedAsset = true;
  if (map) {
    map.userData = { ...(map.userData || {}), sharedAsset: true };
  }
  return std;
}

function loadDanTemplate(): Promise<DanTemplateData> {
  if (danTemplatePromise) return danTemplatePromise;

  danTemplatePromise = new Promise<DanTemplateData>((resolve, reject) => {
    const mtlLoader = new MTLLoader();
    mtlLoader.setPath('/models/characters/dan/');
    mtlLoader.setResourcePath('/models/characters/dan/');
    mtlLoader.load(
      'Model.mtl',
      (materials) => {
        materials.preload();
        const objLoader = new OBJLoader();
        objLoader.setMaterials(materials);
        objLoader.setPath('/models/characters/dan/');
        objLoader.load(
          'Model.obj',
          (obj) => {
            const matCache = new Map<string, THREE.MeshStandardMaterial>();
            const getNormMat = (m: THREE.Material) => {
              const key = m.name || m.uuid;
              let cached = matCache.get(key);
              if (!cached) {
                cached = normalizeDanMaterial(m);
                matCache.set(key, cached);
              }
              return cached;
            };

            const box = new THREE.Box3().setFromObject(obj);
            const height = Math.max(1, box.max.y - box.min.y);
            const scale = 2.15 / height;
            const parts: DanTemplatePart[] = [];

            obj.traverse((child) => {
              const mesh = child as THREE.Mesh;
              if (!mesh.isMesh || !mesh.geometry) return;

              let geom = mesh.geometry.clone();
              // Weld duplicate vertices across shared OBJ faces for smooth anime normals and fast skinning
              if (geom.attributes.normal) {
                geom.deleteAttribute('normal');
              }
              geom = mergeVertices(geom, 1e-3);
              geom.computeVertexNormals();
              // Assign bone weights in raw OBJ coordinates, then bake normalization scale into geometry
              // so modelRoot.scale remains 1 and SkinnedMesh bindMatrix never cancels out scaling.
              buildDanSkinAttributes(geom);
              geom.translate(0, -box.min.y, 0);
              geom.scale(scale, scale, scale);
              geom.computeBoundingBox();
              geom.computeBoundingSphere();
              geom.userData.sharedAsset = true;

              const rawMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              const normMats = rawMats.map(getNormMat);
              const hasEyebrow = normMats.some((m) => (m.name || '').toLowerCase().includes('slot09'));

              parts.push({
                geometry: geom,
                material: normMats.length === 1 ? normMats[0] : normMats,
                renderOrder: hasEyebrow ? 3 : 0,
              });
            });

            resolve({ parts, scale, minY: box.min.y });
          },
          undefined,
          reject
        );
      },
      undefined,
      reject
    );
  }).catch((err) => {
    danTemplatePromise = null;
    throw err;
  });

  return danTemplatePromise;
}

function attachDan3DModelAsync(rig: CharacterModelRig): void {
  loadDanTemplate()
    .then((tpl) => {
      if (rig.group.userData.disposed) return;

      // Clear temporary procedural body parts while keeping shadow & Bakugan companionOrb intact
      while (rig.bodyPivot.children.length > 0) {
        const child = rig.bodyPivot.children[0];
        rig.bodyPivot.remove(child);
        child.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.geometry && !m.geometry.userData?.sharedAsset) m.geometry.dispose();
        });
      }

      const s = tpl.scale;
      const hipsBaseY = (74 - tpl.minY) * s;
      const modelRoot = new THREE.Group();

      // Build Skeleton in normalized hero space (matching baked geometry)
      const hips = new THREE.Bone(); hips.name = 'Hips'; hips.position.set(0, hipsBaseY, 0);
      const spine = new THREE.Bone(); spine.name = 'Spine'; spine.position.set(0, 14 * s, 0);
      const chest = new THREE.Bone(); chest.name = 'Chest'; chest.position.set(0, 16 * s, 0);
      const neck = new THREE.Bone(); neck.name = 'Neck'; neck.position.set(0, 16 * s, 0);
      const head = new THREE.Bone(); head.name = 'Head'; head.position.set(0, 9 * s, 1 * s);

      hips.add(spine);
      spine.add(chest);
      chest.add(neck);
      neck.add(head);

      const upperArmL = new THREE.Bone(); upperArmL.name = 'UpperArmL'; upperArmL.position.set(-13.5 * s, 6 * s, 1.5 * s);
      const forearmL = new THREE.Bone(); forearmL.name = 'ForearmL'; forearmL.position.set(-12 * s, -2 * s, 0);
      const handL = new THREE.Bone(); handL.name = 'HandL'; handL.position.set(-5.5 * s, 0, 20.5 * s);
      chest.add(upperArmL);
      upperArmL.add(forearmL);
      forearmL.add(handL);

      const upperArmR = new THREE.Bone(); upperArmR.name = 'UpperArmR'; upperArmR.position.set(13.5 * s, 6 * s, 1.5 * s);
      const forearmR = new THREE.Bone(); forearmR.name = 'ForearmR'; forearmR.position.set(12 * s, -2 * s, 0);
      const handR = new THREE.Bone(); handR.name = 'HandR'; handR.position.set(5.5 * s, 0, 20.5 * s);
      chest.add(upperArmR);
      upperArmR.add(forearmR);
      forearmR.add(handR);

      const thighL = new THREE.Bone(); thighL.name = 'ThighL'; thighL.position.set(-7.5 * s, -6 * s, 1.5 * s);
      const shinL = new THREE.Bone(); shinL.name = 'ShinL'; shinL.position.set(-1.5 * s, -30 * s, 0.3 * s);
      const footL = new THREE.Bone(); footL.name = 'FootL'; footL.position.set(-1.5 * s, -28 * s, 2.2 * s);
      hips.add(thighL);
      thighL.add(shinL);
      shinL.add(footL);

      const thighR = new THREE.Bone(); thighR.name = 'ThighR'; thighR.position.set(7.5 * s, -6 * s, 1.5 * s);
      const shinR = new THREE.Bone(); shinR.name = 'ShinR'; shinR.position.set(1.5 * s, -30 * s, 0.3 * s);
      const footR = new THREE.Bone(); footR.name = 'FootR'; footR.position.set(1.5 * s, -28 * s, 2.2 * s);
      hips.add(thighR);
      thighR.add(shinR);
      shinR.add(footR);

      const bones = [
        hips, spine, chest, neck, head,
        upperArmL, forearmL, handL,
        upperArmR, forearmR, handR,
        thighL, shinL, footL,
        thighR, shinR, footR,
      ];

      modelRoot.add(hips);
      modelRoot.updateMatrixWorld(true);
      const skeleton = new THREE.Skeleton(bones);

      for (const part of tpl.parts) {
        const sm = new THREE.SkinnedMesh(part.geometry, part.material);
        sm.castShadow = true;
        sm.receiveShadow = true;
        sm.frustumCulled = false;
        sm.renderOrder = part.renderOrder;
        sm.bind(skeleton, new THREE.Matrix4());
        modelRoot.add(sm);
      }

      // Natural ready brawler rest pose (arms relaxed down from OBJ T/L-pose)
      upperArmL.rotation.set(0.25, 0.18, 1.05);
      forearmL.rotation.set(0.42, -0.15, 0);
      upperArmR.rotation.set(0.25, -0.18, -1.05);
      forearmR.rotation.set(0.42, 0.15, 0);

      rig.bodyPivot.add(modelRoot);
      rig.bodyPivot.visible = true;

      rig.updateAnimation = (moving: boolean, walkCycle: number, nowMs: number, dt: number, running = false) => {
        const blend = 1 - Math.exp(-dt * 9);
        if (moving) {
          const swing = Math.sin(walkCycle);
          const opposite = Math.cos(walkCycle);
          const bounce = Math.abs(opposite);
          const liftL = Math.max(0, opposite);
          const liftR = Math.max(0, -opposite);

          // A softer, more grounded run cycle: hips, chest and head counter-balance
          // instead of moving as one rigid block.
          hips.position.y += (hipsBaseY + bounce * 1.5 * s - hips.position.y) * blend;
          hips.rotation.y += (swing * 0.055 - hips.rotation.y) * blend;
          hips.rotation.z += (opposite * 0.025 - hips.rotation.z) * blend;
          chest.rotation.x += ((running ? 0.16 : 0.075) + bounce * 0.012 - chest.rotation.x) * blend;
          chest.rotation.y += (-swing * 0.075 - chest.rotation.y) * blend;
          chest.rotation.z += (-opposite * 0.018 - chest.rotation.z) * blend;
          head.rotation.x += (-0.035 - head.rotation.x) * blend;
          head.rotation.y += (-swing * 0.025 - head.rotation.y) * blend;

          // Legs: -x rotates thigh forward (+Z), +x bends knee backward (-Z)
          // Clear heel lift and knee flex: animate hip, knee and ankle
          // as separate joints for a readable planted-foot walking cycle.
          const stride = running ? 0.72 : 0.52;
          const targetThighL = swing * stride - liftL * 0.10;
          const targetThighR = -swing * stride - liftR * 0.10;
          const targetShinL = 0.04 + liftL * (running ? 0.72 : 0.58);
          const targetShinR = 0.04 + liftR * (running ? 0.72 : 0.58);

          thighL.rotation.x += (targetThighL - thighL.rotation.x) * blend;
          thighR.rotation.x += (targetThighR - thighR.rotation.x) * blend;
          shinL.rotation.x += (targetShinL - shinL.rotation.x) * blend;
          shinR.rotation.x += (targetShinR - shinR.rotation.x) * blend;
          footL.rotation.x += (-targetShinL * 0.48 - swing * 0.16 - footL.rotation.x) * blend;
          footR.rotation.x += (-targetShinR * 0.48 + swing * 0.16 - footR.rotation.x) * blend;

          // Arms swing opposite to legs
          upperArmL.rotation.x += (0.2 - swing * 0.42 - upperArmL.rotation.x) * blend;
          upperArmR.rotation.x += (0.2 + swing * 0.42 - upperArmR.rotation.x) * blend;
          upperArmL.rotation.y += (0.18 + opposite * 0.035 - upperArmL.rotation.y) * blend;
          upperArmR.rotation.y += (-0.18 - opposite * 0.035 - upperArmR.rotation.y) * blend;
          upperArmL.rotation.z += (1.02 - upperArmL.rotation.z) * blend;
          upperArmR.rotation.z += (-1.02 - upperArmR.rotation.z) * blend;
          forearmL.rotation.x += (0.38 - Math.max(0, -swing) * 0.34 - forearmL.rotation.x) * blend;
          forearmR.rotation.x += (0.38 - Math.max(0, swing) * 0.34 - forearmR.rotation.x) * blend;
        } else {
          const t = nowMs * 0.0028;
          hips.position.y += (hipsBaseY + Math.sin(t) * 1.1 * s - hips.position.y) * blend;
          hips.rotation.y *= 1 - blend;
          hips.rotation.z += (Math.sin(t * 0.7) * 0.012 - hips.rotation.z) * blend;
          chest.rotation.x += (0.025 + Math.sin(t) * 0.022 - chest.rotation.x) * blend;
          chest.rotation.y += (Math.sin(t * 0.55) * 0.018 - chest.rotation.y) * blend;
          chest.rotation.z += (Math.sin(t * 0.8) * 0.012 - chest.rotation.z) * blend;
          head.rotation.x += (Math.sin(t * 0.8) * 0.02 - head.rotation.x) * blend;
          head.rotation.y += (Math.sin(t * 0.45) * 0.06 - head.rotation.y) * blend;

          thighL.rotation.x *= 1 - blend;
          thighR.rotation.x *= 1 - blend;
          shinL.rotation.x *= 1 - blend;
          shinR.rotation.x *= 1 - blend;
          footL.rotation.x *= 1 - blend;
          footR.rotation.x *= 1 - blend;

          upperArmL.rotation.x += (0.25 - upperArmL.rotation.x) * blend;
          upperArmR.rotation.x += (0.25 - upperArmR.rotation.x) * blend;
          upperArmL.rotation.z += (1.05 + Math.sin(t) * 0.03 - upperArmL.rotation.z) * blend;
          upperArmR.rotation.z += (-1.05 - Math.sin(t) * 0.03 - upperArmR.rotation.z) * blend;
          forearmL.rotation.x += (0.42 - forearmL.rotation.x) * blend;
          forearmR.rotation.x += (0.42 - forearmR.rotation.x) * blend;
        }
      };
    })
    .catch((err) => {
      rig.bodyPivot.visible = true;
      console.error('Failed to load Dan 3D model, keeping fallback rig:', err);
    });
}

export function createNpc3DMesh(cloakColor: number, accentColor: number): THREE.Group {
  const group = new THREE.Group();
  group.scale.setScalar(0.78);
  group.add(createContactShadow(0.72));

  const robe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.45, 1.38, 14),
    new THREE.MeshStandardMaterial({ color: cloakColor, roughness: 0.78 })
  );
  robe.position.y = 0.7;
  robe.castShadow = true;
  group.add(robe);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.29, 0.06, 8, 16),
    new THREE.MeshStandardMaterial({ color: accentColor, metalness: 0.65, roughness: 0.25 })
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.36;
  group.add(collar);

  const crest = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.09, 0),
    new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 1.0,
    })
  );
  crest.position.set(0, 1.18, 0.32);
  group.add(crest);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 16, 14),
    new THREE.MeshStandardMaterial({ color: 0xf4c794, roughness: 0.68 })
  );
  head.position.y = 1.66;
  head.castShadow = true;
  group.add(head);

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (const s of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), eyeMat);
    eye.position.set(s * 0.09, 1.67, 0.24);
    group.add(eye);
  }

  const hat = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.45, 12),
    new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.45, metalness: 0.3 })
  );
  hat.position.y = 2.02;
  group.add(hat);

  return group;
}

export function createPortal3DMesh(portal: PortalDef): {
  group: THREE.Group;
  vortex: THREE.Mesh;
  ring: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.position.set(portal.x, 0, portal.z);
  group.rotation.y = portal.rotationY;
  group.scale.setScalar(0.92);

  if (portal.targetWorldId === 'hidden') {
    // A flat, walk-through time rift, not an upright doorway.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    // Jagged black fissure with branching cracks, painted on the ground.
    const polygon = (pts: number[][], fill: string) => {
      ctx.beginPath();
      pts.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    };
    polygon([[18,151],[64,122],[86,127],[111,95],[130,111],[158,77],[172,94],[236,60],[193,113],[170,115],[143,151],[122,139],[94,166],[72,151]], '#000000');
    polygon([[80,130],[52,91],[91,119],[108,121]], '#09090c');
    polygon([[135,137],[161,177],[150,143],[167,137]], '#050508');
    polygon([[164,94],[152,48],[177,87]], '#08080c');
    const tex = new THREE.CanvasTexture(canvas);
    const vortex = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({
      map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2,
    }));
    vortex.rotation.x = -Math.PI / 2;
    vortex.position.y = 0.07;
    group.add(vortex);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.01, 0.02, 3), new THREE.MeshBasicMaterial({visible: false}));
    group.add(ring);
    return { group, vortex, ring };
  }

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.55,
    metalness: 0.45,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: portal.color,
    emissive: portal.emissive,
    emissiveIntensity: 0.95,
    metalness: 0.7,
    roughness: 0.22,
  });

  // Hexagonal Bakugan Portal Platform
  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.85, 0.38, 6), stoneMat);
  base.position.y = 0.19;
  base.receiveShadow = true;
  group.add(base);

  const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 4.4, 0.85), stoneMat);
  leftPillar.position.set(-2.1, 2.35, 0);
  leftPillar.castShadow = true;
  const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 4.4, 0.85), stoneMat);
  rightPillar.position.set(2.1, 2.35, 0);
  rightPillar.castShadow = true;
  group.add(leftPillar, rightPillar);

  const runeStripGeo = new THREE.BoxGeometry(0.2, 3.7, 0.94);
  const stripL = new THREE.Mesh(runeStripGeo, trimMat);
  stripL.position.set(-2.1, 2.35, 0);
  const stripR = new THREE.Mesh(runeStripGeo, trimMat);
  stripR.position.set(2.1, 2.35, 0);
  group.add(stripL, stripR);

  const arch = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.42, 10, 24, Math.PI), stoneMat);
  arch.position.y = 4.4;
  arch.castShadow = true;
  group.add(arch);

  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), trimMat);
  crest.position.y = 6.75;
  group.add(crest);

  const vortexTex = createPortalVortexTexture(portal.color);
  const vortexMat = new THREE.MeshBasicMaterial({
    map: vortexTex,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const vortex = new THREE.Mesh(new THREE.CircleGeometry(2.05, 32), vortexMat);
  vortex.position.y = 2.75;
  group.add(vortex);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.94, 0.09, 8, 32), trimMat);
  ring.position.y = 2.75;
  group.add(ring);

  const pLight = new THREE.PointLight(portal.color, 4.8, 15, 1.5);
  pLight.position.set(0, 2.8, 1.2);
  group.add(pLight);

  return { group, vortex, ring };
}

export function createCollectible3DMesh(item: WorldCollectibleDef): THREE.Group {
  const group = new THREE.Group();
  group.position.set(item.x, 0, item.z);
  group.scale.setScalar(0.55);

  // Floating Bakugan Attribute Sphere
  const core = createBakuganSphere(0x1e293b, item.color, 0.36);
  core.position.y = 0.95;
  group.add(core);

  // Holographic Gate Card Ring beneath the Bakugan Sphere
  const ringMat = new THREE.MeshStandardMaterial({
    color: item.color,
    emissive: item.color,
    emissiveIntensity: 0.95,
    metalness: 0.4,
    roughness: 0.2,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.05, 8, 6), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.14;
  group.add(ring);

  group.userData.core = core;
  group.userData.ring = ring;
  return group;
}

export function createProp3DMesh(prop: WorldPropDef): THREE.Group {
  const group = new THREE.Group();
  const s = prop.scale || 1;
  group.position.set(prop.x, 0, prop.z);
  group.scale.setScalar(s);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72, metalness: 0.25 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.88 });

  if (prop.kind === 'bakugan_core') {
    const col = prop.color || 0x38bdf8;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.1, 0.6, 6), stoneMat);
    ped.position.y = 0.3;
    ped.receiveShadow = true;
    ped.castShadow = true;
    group.add(ped);

    const energyRingMat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 1.0,
      metalness: 0.6,
      roughness: 0.2,
    });

    const ringBase = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.1, 8, 6), energyRingMat);
    ringBase.rotation.x = Math.PI / 2;
    ringBase.position.y = 0.64;
    group.add(ringBase);

    const orb = createBakuganSphere(0x1e293b, col, 0.82);
    orb.position.y = 2.45;
    group.add(orb);

    const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.06, 8, 32), energyRingMat);
    orbitRing.position.y = 2.45;
    orbitRing.rotation.x = Math.PI * 0.35;
    group.add(orbitRing);

    const light = new THREE.PointLight(col, 4.5, 16, 1.5);
    light.position.y = 2.7;
    group.add(light);

    group.userData.orb = orb;
    group.userData.orbitRing = orbitRing;
  } else if (prop.kind === 'gate_pad') {
    const col = prop.color || 0xf59e0b;
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.5,
      metalness: 0.5,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 4.2), padMat);
    pad.position.y = 0.04;
    pad.receiveShadow = true;
    group.add(pad);

    const frameMat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 1.05,
    });
    const border = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.32, 6), frameMat);
    border.rotation.x = -Math.PI / 2;
    border.position.y = 0.1;
    group.add(border);
  } else if (prop.kind === 'fountain') {
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.65, 24), stoneMat);
    rim.position.y = 0.32;
    rim.receiveShadow = true;
    rim.castShadow = true;
    group.add(rim);

    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(2.85, 2.85, 0.52, 24),
      new THREE.MeshStandardMaterial({
        color: prop.color || 0x38bdf8,
        emissive: prop.color || 0x0284c7,
        emissiveIntensity: 0.4,
        roughness: 0.12,
        metalness: 0.2,
      })
    );
    water.position.y = 0.36;
    group.add(water);

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 2.8, 12), stoneMat);
    spire.position.y = 1.4;
    spire.castShadow = true;
    group.add(spire);

    const orb = createBakuganSphere(0x1e293b, prop.color || 0x38bdf8, 0.48);
    orb.position.y = 3.45;
    group.add(orb);
    group.userData.orb = orb;
  } else if (prop.kind === 'pillar') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 1.5), stoneMat);
    base.position.y = 0.25;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.56, 4.2, 8), stoneMat);
    shaft.position.y = 2.5;
    shaft.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 1.4), stoneMat);
    cap.position.y = 4.7;
    group.add(base, shaft, cap);
  } else if (prop.kind === 'brazier') {
    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.65, 1.1, 6),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.4 })
    );
    stand.position.y = 0.55;
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.38, 0.85, 8),
      new THREE.MeshStandardMaterial({
        color: prop.color || 0xf97316,
        emissive: prop.color || 0xea580c,
        emissiveIntensity: 1.5,
      })
    );
    flame.position.y = 1.45;
    const light = new THREE.PointLight(prop.color || 0xf97316, 2.6, 12, 1.7);
    light.position.y = 1.8;
    group.add(stand, flame, light);
    group.userData.flame = flame;
  } else if (prop.kind === 'tree') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 2.4, 8), woodMat);
    trunk.position.y = 1.2;
    trunk.castShadow = true;
    const crown1 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.6, 1),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 })
    );
    crown1.position.y = 3.2;
    crown1.castShadow = true;
    const crown2 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.15, 1),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85 })
    );
    crown2.position.set(0.3, 4.1, 0.2);
    group.add(trunk, crown1, crown2);
  } else if (prop.kind === 'pine') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.0, 8), woodMat);
    trunk.position.y = 1.0;
    const c1 = new THREE.Mesh(
      new THREE.ConeGeometry(1.7, 2.4, 8),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.85 })
    );
    c1.position.y = 2.6;
    c1.castShadow = true;
    const c2 = new THREE.Mesh(
      new THREE.ConeGeometry(1.25, 2.0, 8),
      new THREE.MeshStandardMaterial({ color: 0x115e59, roughness: 0.85 })
    );
    c2.position.y = 3.9;
    c2.castShadow = true;
    group.add(trunk, c1, c2);
  } else if (prop.kind === 'palm') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 3.6, 8), woodMat);
    trunk.position.y = 1.8;
    trunk.rotation.z = 0.08;
    trunk.castShadow = true;
    group.add(trunk);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 });
    for (let i = 0; i < 5; i++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.0, 5), leafMat);
      leaf.position.set(-0.15, 3.6, 0);
      leaf.rotation.z = Math.PI * 0.42;
      leaf.rotation.y = (i / 5) * Math.PI * 2;
      group.add(leaf);
    }
  } else if (prop.kind === 'crystal') {
    const cMat = new THREE.MeshStandardMaterial({
      color: prop.color || 0x38bdf8,
      emissive: prop.color || 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.15,
      metalness: 0.35,
    });
    const spire1 = new THREE.Mesh(new THREE.ConeGeometry(0.65, 3.2, 6), cMat);
    spire1.position.y = 1.6;
    spire1.castShadow = true;
    const spire2 = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.1, 6), cMat);
    spire2.position.set(0.6, 1.0, 0.2);
    spire2.rotation.z = -0.25;
    group.add(spire1, spire2);
  } else if (prop.kind === 'obelisk') {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.5, 2.0), stoneMat);
    plinth.position.y = 0.25;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.85, 4.6, 6), stoneMat);
    shaft.position.y = 2.8;
    shaft.castShadow = true;
    const apex = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.5, 0),
      new THREE.MeshStandardMaterial({
        color: prop.color || 0xf59e0b,
        emissive: prop.color || 0xf59e0b,
        emissiveIntensity: 1.05,
      })
    );
    apex.position.y = 5.6;
    group.add(plinth, shaft, apex);
    group.userData.orb = apex;
  } else if (prop.kind === 'wind_mill') {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.35, 5.2, 10), stoneMat);
    tower.position.y = 2.6;
    tower.castShadow = true;
    group.add(tower);

    const blades = new THREE.Group();
    blades.position.set(0, 4.4, 1.0);
    const bladeMat = new THREE.MeshStandardMaterial({
      color: prop.color || 0xa7f3d0,
      emissive: prop.color || 0x10b981,
      emissiveIntensity: 0.4,
      roughness: 0.3,
    });
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.4, 0.08), bladeMat);
      arm.position.set(
        Math.cos((i * Math.PI) / 2) * 1.2,
        Math.sin((i * Math.PI) / 2) * 1.2,
        0
      );
      arm.rotation.z = (i * Math.PI) / 2 + Math.PI / 2;
      blades.add(arm);
    }
    group.add(blades);
    group.userData.blades = blades;
  } else if (prop.kind === 'lava_pool' || prop.kind === 'water_pool') {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.45, 8, 28), stoneMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.18;
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(4.1, 28),
      new THREE.MeshStandardMaterial({
        color: prop.color || 0xea580c,
        emissive: prop.color || 0xea580c,
        emissiveIntensity: prop.kind === 'lava_pool' ? 1.1 : 0.45,
        roughness: 0.2,
      })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.08;
    group.add(rim, pool);
  } else if (prop.kind === 'cottage') {
    const walls = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 2.8, 4.2),
      new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.85 })
    );
    walls.position.y = 1.4;
    walls.castShadow = true;
    walls.receiveShadow = true;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(3.8, 2.2, 4),
      new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.8 })
    );
    roof.position.y = 3.85;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    const winMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.0,
    });
    const win1 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.15), winMat);
    win1.position.set(-1.1, 1.5, 2.1);
    const win2 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.15), winMat);
    win2.position.set(1.1, 1.5, 2.1);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.7, 0.16), woodMat);
    door.position.set(0, 0.85, 2.1);
    group.add(walls, roof, win1, win2, door);
  } else {
    const r1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.3, 0), stoneMat);
    r1.position.y = 0.75;
    r1.castShadow = true;
    const r2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), stoneMat);
    r2.position.set(0.9, 0.45, 0.4);
    group.add(r1, r2);
  }

  return group;
}

export interface AnimatedOceanHandle {
  mesh: THREE.Mesh;
  update: (elapsedSec: number) => void;
}

export function createAnimatedOceanMesh(
  isSoftwareGl: boolean,
  maxAnisotropy: number
): AnimatedOceanHandle {
  // Procedural seamless caustic/water texture
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#0a4a6e');
    grad.addColorStop(0.5, '#0e6994');
    grad.addColorStop(1, '#083b59');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(125, 211, 252, 0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      const y = (i / 24) * 256;
      ctx.beginPath();
      for (let x = 0; x <= 256; x += 16) {
        const wy = y + Math.sin((x / 256) * Math.PI * 4 + i * 0.7) * 8;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
  }

  const waterTex = new THREE.CanvasTexture(canvas);
  waterTex.wrapS = THREE.RepeatWrapping;
  waterTex.wrapT = THREE.RepeatWrapping;
  waterTex.repeat.set(30, 30);
  waterTex.colorSpace = THREE.SRGBColorSpace;
  waterTex.anisotropy = Math.min(8, maxAnisotropy);

  const segs = isSoftwareGl ? 64 : 112;
  const geo = new THREE.PlaneGeometry(560, 560, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const timeUniform = { value: 0 };

  const mat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    map: waterTex,
    roughness: 0.14,
    metalness: 0.24,
    transparent: true,
    opacity: 0.87,
    envMapIntensity: 1.55,
    depthWrite: true,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;

    shader.vertexShader =
      `
      uniform float uTime;
      varying float vWaveHeight;
      varying vec2 vWorldXZ;
      ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float w1 = sin(transformed.x * 0.14 + uTime * 1.35) * cos(transformed.z * 0.12 + uTime * 1.05) * 0.24;
      float w2 = sin((transformed.x * 0.23 - transformed.z * 0.19) + uTime * 1.85) * 0.12;
      float w3 = cos(transformed.z * 0.36 - uTime * 2.2) * 0.06;
      float waveH = w1 + w2 + w3;
      transformed.y += waveH;
      vWaveHeight = waveH;
      vWorldXZ = transformed.xz;
      `
    );

    shader.fragmentShader =
      `
      uniform float uTime;
      varying float vWaveHeight;
      varying vec2 vWorldXZ;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      float c1 = sin(vWorldXZ.x * 0.42 + uTime * 1.6) * cos(vWorldXZ.y * 0.44 - uTime * 1.25);
      float c2 = cos((vWorldXZ.x + vWorldXZ.y) * 0.32 - uTime * 1.45);
      float caustic = smoothstep(0.45, 0.95, abs(c1 + c2) * 0.52);
      float crest = smoothstep(0.14, 0.36, vWaveHeight);
      vec3 deepTint = vec3(0.04, 0.28, 0.45);
      vec3 brightAqua = vec3(0.32, 0.82, 0.98);
      vec3 foamWhite = vec3(0.84, 0.96, 1.0);
      diffuseColor.rgb = mix(deepTint, diffuseColor.rgb * 1.15, 0.65);
      diffuseColor.rgb = mix(diffuseColor.rgb, brightAqua, caustic * 0.36);
      diffuseColor.rgb = mix(diffuseColor.rgb, foamWhite, crest * 0.55);
      `
    );
  };

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -0.02;
  mesh.receiveShadow = !isSoftwareGl;

  return {
    mesh,
    update: (elapsedSec: number) => {
      timeUniform.value = elapsedSec;
      waterTex.offset.x = (elapsedSec * 0.014) % 1;
      waterTex.offset.y = (elapsedSec * 0.009) % 1;
    },
  };
}

export interface HydranoidChamberHandle {
  group: THREE.Group;
  update: (elapsedSec: number) => void;
}

interface HydranoidBoneDef {
  name: string;
  head: [number, number, number];
  tail: [number, number, number];
  parentIdx: number;
}

interface HydranoidTemplateData {
  parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] }>;
  scale: number;
  minY: number;
  zMid: number;
  bones: HydranoidBoneDef[];
}

let hydranoidTemplatePromise: Promise<HydranoidTemplateData> | null = null;

function buildHydranoidBoneDefs(): HydranoidBoneDef[] {
  const defs: HydranoidBoneDef[] = [
    // 0..5 Core spine & head
    { name: 'Root', head: [0, 30, 0], tail: [0, 38, 0], parentIdx: -1 },
    { name: 'Pelvis', head: [0, 35, -12], tail: [0, 45, 2], parentIdx: 0 },
    { name: 'Spine_Lower', head: [0, 45, 2], tail: [0, 55, 22], parentIdx: 1 },
    { name: 'Spine_Upper', head: [0, 55, 22], tail: [0, 69, 48], parentIdx: 2 },
    { name: 'Neck', head: [0, 69, 48], tail: [0, 91, 91], parentIdx: 3 },
    { name: 'Head', head: [0, 91, 91], tail: [0, 116, 120], parentIdx: 4 },
    // 6..9 Left Arm
    { name: 'Shoulder.L', head: [-13, 69, 48], tail: [-27, 62, 43], parentIdx: 3 },
    { name: 'UpperArm.L', head: [-27, 62, 43], tail: [-34, 48, 39], parentIdx: 6 },
    { name: 'Forearm.L', head: [-34, 48, 39], tail: [-35, 32, 35], parentIdx: 7 },
    { name: 'Hand.L', head: [-35, 32, 35], tail: [-35, 25, 30], parentIdx: 8 },
    // 10..13 Right Arm
    { name: 'Shoulder.R', head: [13, 69, 48], tail: [27, 62, 43], parentIdx: 3 },
    { name: 'UpperArm.R', head: [27, 62, 43], tail: [34, 48, 39], parentIdx: 10 },
    { name: 'Forearm.R', head: [34, 48, 39], tail: [35, 32, 35], parentIdx: 11 },
    { name: 'Hand.R', head: [35, 32, 35], tail: [35, 25, 30], parentIdx: 12 },
    // 14..16 Left Leg
    { name: 'Thigh.L', head: [-13, 37, -8], tail: [-16, 20, -12], parentIdx: 1 },
    { name: 'Shin.L', head: [-16, 20, -12], tail: [-16, 5, -2], parentIdx: 14 },
    { name: 'Foot.L', head: [-16, 5, -2], tail: [-16, 3, 12], parentIdx: 15 },
    // 17..19 Right Leg
    { name: 'Thigh.R', head: [13, 37, -8], tail: [16, 20, -12], parentIdx: 1 },
    { name: 'Shin.R', head: [16, 20, -12], tail: [16, 5, -2], parentIdx: 17 },
    { name: 'Foot.R', head: [16, 5, -2], tail: [16, 3, 12], parentIdx: 18 },
  ];

  // 20..35 Tail: 16 articulated segments
  const tailStart = -18;
  const tailEnd = -230;
  const tailCount = 16;
  const step = (tailEnd - tailStart) / tailCount;
  for (let i = 0; i < tailCount; i++) {
    const z0 = tailStart + i * step;
    const z1 = tailStart + (i + 1) * step;
    defs.push({
      name: `Tail_${String(i + 1).padStart(2, '0')}`,
      head: [0, 60, z0],
      tail: [0, 60, z1],
      parentIdx: i === 0 ? 1 : 20 + i - 1,
    });
  }
  return defs;
}

function pointSegmentDistSq(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const denom = abx * abx + aby * aby + abz * abz;
  if (denom < 1e-10) {
    const dx = px - ax;
    const dy = py - ay;
    const dz = pz - az;
    return dx * dx + dy * dy + dz * dz;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / denom));
  const cx = px - (ax + t * abx);
  const cy = py - (ay + t * aby);
  const cz = pz - (az + t * abz);
  return cx * cx + cy * cy + cz * cz;
}

function buildHydranoidSkinAttributes(
  geometry: THREE.BufferGeometry,
  bones: HydranoidBoneDef[]
): void {
  const pos = geometry.getAttribute('position');
  const count = pos.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);
  const bLen = bones.length;

  for (let v = 0; v < count; v++) {
    const px = pos.getX(v);
    const py = pos.getY(v);
    const pz = pos.getZ(v);

    let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
    let d0 = Infinity, d1 = Infinity, d2 = Infinity, d3 = Infinity;

    for (let bi = 0; bi < bLen; bi++) {
      const b = bones[bi];
      const dSq = pointSegmentDistSq(
        px, py, pz,
        b.head[0], b.head[1], b.head[2],
        b.tail[0], b.tail[1], b.tail[2]
      );
      if (dSq < d0) {
        d3 = d2; b3 = b2;
        d2 = d1; b2 = b1;
        d1 = d0; b1 = b0;
        d0 = dSq; b0 = bi;
      } else if (dSq < d1) {
        d3 = d2; b3 = b2;
        d2 = d1; b2 = b1;
        d1 = dSq; b1 = bi;
      } else if (dSq < d2) {
        d3 = d2; b3 = b2;
        d2 = dSq; b2 = bi;
      } else if (dSq < d3) {
        d3 = dSq; b3 = bi;
      }
    }

    const w0Raw = 1 / Math.pow(Math.sqrt(d0) + 0.75, 2);
    const w1Raw = 1 / Math.pow(Math.sqrt(d1) + 0.75, 2);
    const w2Raw = 1 / Math.pow(Math.sqrt(d2) + 0.75, 2);
    const w3Raw = 1 / Math.pow(Math.sqrt(d3) + 0.75, 2);
    const sum = w0Raw + w1Raw + w2Raw + w3Raw;
    const inv = sum > 0 ? 1 / sum : 1;

    const off = v * 4;
    skinIndices[off] = b0;
    skinIndices[off + 1] = b1;
    skinIndices[off + 2] = b2;
    skinIndices[off + 3] = b3;
    skinWeights[off] = w0Raw * inv;
    skinWeights[off + 1] = w1Raw * inv;
    skinWeights[off + 2] = w2Raw * inv;
    skinWeights[off + 3] = w3Raw * inv;
  }

  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
}

function loadHydranoidTemplate(): Promise<HydranoidTemplateData> {
  if (hydranoidTemplatePromise) return hydranoidTemplatePromise;

  hydranoidTemplatePromise = new Promise<HydranoidTemplateData>((resolve, reject) => {
    const mtlLoader = new MTLLoader();
    mtlLoader.setPath('/models/world/hydranoid/');
    mtlLoader.setResourcePath('/models/world/hydranoid/');
    mtlLoader.load(
      'Model.mtl',
      (materials) => {
        materials.preload();
        const objLoader = new OBJLoader();
        objLoader.setMaterials(materials);
        objLoader.setPath('/models/world/hydranoid/');
        objLoader.load(
          'Model.obj',
          (obj) => {
            const boneDefs = buildHydranoidBoneDefs();
            const box = new THREE.Box3().setFromObject(obj);
            const zSpan = Math.max(1, box.max.z - box.min.z);
            const zMid = (box.min.z + box.max.z) * 0.5;
            const scale = 14.2 / zSpan;

            const matCache = new Map<string, THREE.MeshStandardMaterial>();
            const getNormMat = (m: THREE.Material) => {
              const key = m.name || m.uuid;
              let cached = matCache.get(key);
              if (!cached) {
                const phong = m as THREE.MeshPhongMaterial;
                const map = phong.map || null;
                if (map) {
                  map.colorSpace = THREE.SRGBColorSpace;
                  map.anisotropy = 8;
                  map.needsUpdate = true;
                  map.userData = { ...(map.userData || {}), sharedAsset: true };
                }
                cached = new THREE.MeshStandardMaterial({
                  name: m.name,
                  color: 0xffffff,
                  map,
                  roughness: 0.42,
                  metalness: 0.28,
                  envMapIntensity: 0.95,
                  side: THREE.DoubleSide,
                });
                cached.userData.sharedAsset = true;
                matCache.set(key, cached);
              }
              return cached;
            };

            const parts: HydranoidTemplateData['parts'] = [];
            obj.traverse((child) => {
              const mesh = child as THREE.Mesh;
              if (!mesh.isMesh || !mesh.geometry) return;

              let geom = mesh.geometry.clone();
              if (geom.attributes.normal) {
                geom.deleteAttribute('normal');
              }
              geom = mergeVertices(geom, 1e-3);
              geom.computeVertexNormals();
              buildHydranoidSkinAttributes(geom, boneDefs);
              geom.translate(0, -box.min.y, 0);
              geom.scale(scale, scale, scale);
              geom.computeBoundingBox();
              geom.computeBoundingSphere();
              geom.userData.sharedAsset = true;

              const rawMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              const normMats = rawMats.map(getNormMat);
              parts.push({
                geometry: geom,
                material: normMats.length === 1 ? normMats[0] : normMats,
              });
            });

            resolve({ parts, scale, minY: box.min.y, zMid, bones: boneDefs });
          },
          undefined,
          reject
        );
      },
      undefined,
      reject
    );
  }).catch((err) => {
    hydranoidTemplatePromise = null;
    throw err;
  });

  return hydranoidTemplatePromise;
}

export function createHydranoidContainmentChamber(isSoftwareGl: boolean): HydranoidChamberHandle {
  const group = new THREE.Group();
  const radius = 7.75;
  const pedestalHeight = 0.46;
  const innerDeckHeight = 0.22;
  const deckTopY = pedestalHeight + innerDeckHeight; // 0.68
  const modelLiftY = 0.14; // Raise Hydranoid cleanly above the floor deck so claws never sink
  const glassHeight = 8.8;

  // Outer Containment Base
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.46,
    metalness: 0.68,
  });
  // Lighter contrasted inner standing floor deck so Hydranoid reads crisply on top of it
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.56,
    metalness: 0.32,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x7c3aed,
    emissiveIntensity: 0.95,
    roughness: 0.25,
    metalness: 0.6,
  });

  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(radius + 0.05, radius + 0.45, pedestalHeight, 48),
    baseMat
  );
  pedestal.position.y = pedestalHeight * 0.5;
  pedestal.receiveShadow = !isSoftwareGl;
  pedestal.castShadow = !isSoftwareGl;
  group.add(pedestal);

  const innerDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(radius - 0.16, radius - 0.04, innerDeckHeight, 48),
    deckMat
  );
  innerDeck.position.y = pedestalHeight + innerDeckHeight * 0.5;
  innerDeck.receiveShadow = !isSoftwareGl;
  innerDeck.castShadow = !isSoftwareGl;
  group.add(innerDeck);

  // Soft contact shadow disc directly on the deck beneath Hydranoid
  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(5.6, 48),
    new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = deckTopY + 0.008;
  group.add(contactShadow);

  // Subtle floor ring inlay on top of the standing deck
  const deckInlayMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const deckInlay = new THREE.Mesh(
    new THREE.RingGeometry(radius - 1.3, radius - 1.12, 64),
    deckInlayMat
  );
  deckInlay.rotation.x = -Math.PI / 2;
  deckInlay.position.y = deckTopY + 0.015;
  group.add(deckInlay);

  // Outer lower glow ring positioned along the stepped bevel below deckTopY so it never obscures feet
  const lowerGlowRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius + 0.06, 0.09, 10, 56),
    trimMat
  );
  lowerGlowRing.rotation.x = Math.PI / 2;
  lowerGlowRing.position.y = pedestalHeight + 0.03;
  group.add(lowerGlowRing);

  // Top metallic containment crown
  const topCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(radius + 0.18, radius + 0.05, 0.36, 48),
    baseMat
  );
  topCrown.position.y = deckTopY + glassHeight + 0.18;
  topCrown.castShadow = !isSoftwareGl;
  group.add(topCrown);

  const upperGlowRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius + 0.08, 0.1, 10, 56),
    trimMat
  );
  upperGlowRing.rotation.x = Math.PI / 2;
  upperGlowRing.position.y = deckTopY + glassHeight;
  group.add(upperGlowRing);

  // Translucent Glass Cylinder Wall
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xa5f3fc,
    transparent: true,
    opacity: 0.22,
    roughness: 0.06,
    metalness: 0.1,
    reflectivity: 0.9,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const glassCylinder = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, glassHeight, 48, 1, true),
    glassMat
  );
  glassCylinder.position.y = deckTopY + glassHeight * 0.5;
  glassCylinder.renderOrder = 4;
  group.add(glassCylinder);

  const glassTopLid = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 48),
    new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.15,
      roughness: 0.08,
      metalness: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  glassTopLid.rotation.x = -Math.PI / 2;
  glassTopLid.position.y = deckTopY + glassHeight + 0.36;
  glassTopLid.renderOrder = 4;
  group.add(glassTopLid);

  // Rig animation callback populated once OBJ/MTL resolves
  let animateRig: ((elapsedSec: number) => void) | null = null;

  loadHydranoidTemplate()
    .then((tpl) => {
      if (group.userData.disposed) return;

      const s = tpl.scale;
      const modelRoot = new THREE.Group();
      modelRoot.position.set(0, deckTopY + modelLiftY, -tpl.zMid * s);

      const bones: THREE.Bone[] = tpl.bones.map((def, idx) => {
        const b = new THREE.Bone();
        b.name = def.name;
        if (def.parentIdx < 0) {
          b.position.set(
            def.head[0] * s,
            (def.head[1] - tpl.minY) * s,
            def.head[2] * s
          );
        } else {
          const p = tpl.bones[def.parentIdx];
          b.position.set(
            (def.head[0] - p.head[0]) * s,
            (def.head[1] - p.head[1]) * s,
            (def.head[2] - p.head[2]) * s
          );
        }
        if (idx === 0) modelRoot.add(b);
        return b;
      });

      for (let i = 0; i < tpl.bones.length; i++) {
        const pIdx = tpl.bones[i].parentIdx;
        if (pIdx >= 0) {
          bones[pIdx].add(bones[i]);
        }
      }

      modelRoot.updateMatrixWorld(true);
      const skeleton = new THREE.Skeleton(bones);

      for (const part of tpl.parts) {
        const sm = new THREE.SkinnedMesh(part.geometry, part.material);
        sm.castShadow = !isSoftwareGl;
        sm.receiveShadow = !isSoftwareGl;
        sm.frustumCulled = false;
        sm.bind(skeleton, new THREE.Matrix4());
        modelRoot.add(sm);
      }

      group.add(modelRoot);

      const spineLower = bones[2];
      const spineUpper = bones[3];
      const neck = bones[4];
      const head = bones[5];
      const upperArmL = bones[7];
      const forearmL = bones[8];
      const upperArmR = bones[11];
      const forearmR = bones[12];
      const tailBones = bones.slice(20);

      animateRig = (t: number) => {
        // Keep spine pitch <= 0 so breathing lifts the upper chest slightly instead of dipping front claws down
        spineLower.rotation.x = -0.014 - Math.sin(t * 1.4) * 0.014;
        spineUpper.rotation.x = -0.016 - Math.sin(t * 1.4 - 0.3) * 0.016;
        neck.rotation.y = Math.sin(t * 0.7) * 0.06;
        head.rotation.y = Math.sin(t * 0.7 - 0.4) * 0.09;
        head.rotation.x = Math.sin(t * 1.1) * 0.03;

        upperArmL.rotation.z = Math.sin(t * 1.2) * 0.04;
        upperArmR.rotation.z = -Math.sin(t * 1.2) * 0.04;
        forearmL.rotation.x = -0.04 + Math.sin(t * 1.5) * 0.035;
        forearmR.rotation.x = -0.04 + Math.cos(t * 1.5) * 0.035;

        for (let i = 0; i < tailBones.length; i++) {
          const factor = (i + 1) / tailBones.length;
          // Gentle upward curve keeps the long tail poised inside the glass cylinder
          tailBones[i].rotation.x = 0.032 + Math.sin(t * 1.6 - i * 0.32) * 0.018;
          tailBones[i].rotation.y = Math.sin(t * 1.3 - i * 0.28) * (0.045 * (0.5 + factor));
        }
      };
    })
    .catch((err) => {
      console.error('Failed to load Hydranoid OBJ/MTL:', err);
    });

  return {
    group,
    update: (elapsedSec: number) => {
      trimMat.emissiveIntensity = 0.8 + Math.sin(elapsedSec * 2.4) * 0.25;
      if (animateRig) {
        animateRig(elapsedSec);
      }
    },
  };
}



/** Sol uses its own GLB and animations, independent of the Dan skeleton. */
function attachSolModelAsync(rig: CharacterModelRig): void {
  void import('three/addons/loaders/GLTFLoader.js')
    .then(({ GLTFLoader }) => new GLTFLoader().loadAsync('/models/birds/sol.glb'))
    .then((gltf) => {
      if (rig.group.userData.disposed) return;
      const model = gltf.scene;
      model.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const scale = 1.9 / Math.max(size.y, 0.001);
      const holder = new THREE.Group();
      holder.scale.setScalar(scale);
      model.position.x -= center.x;
      model.position.y -= bounds.min.y;
      model.position.z -= center.z;
      model.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      holder.add(model);
      rig.bodyPivot.clear();
      rig.bodyPivot.add(holder);
      rig.bodyPivot.visible = true;
      const mixer = new THREE.AnimationMixer(model);
      if (gltf.animations.length) mixer.clipAction(gltf.animations[0]).play();
      rig.updateAnimation = (_moving, _cycle, _now, dt) => mixer.update(dt);
    })
    .catch((err) => {
      console.error('Sol model failed to load; using Dan:', err);
      attachDan3DModelAsync(rig);
    });
}
