import * as THREE from 'three';
import { ELEMENT_COLORS } from '../shared/catalog.ts';
import type { ElementType } from '../shared/types.ts';
import { createParticleSpriteTexture } from './ProceduralTextures.ts';

interface Particle {
  mesh: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  gravity: number;
  drag?: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
  initialOpacity: number;
}

export class VfxSystem {
  private group = new THREE.Group();
  private particles: Particle[] = [];
  private rings: ShockwaveRing[] = [];
  private spriteTex: THREE.CanvasTexture;
  private ringGeo: THREE.RingGeometry;
  private thinRingGeo: THREE.RingGeometry;

  constructor(scene: THREE.Scene) {
    this.spriteTex = createParticleSpriteTexture();
    this.ringGeo = new THREE.RingGeometry(0.45, 0.72, 36);
    this.thinRingGeo = new THREE.RingGeometry(0.68, 0.76, 40);
    scene.add(this.group);
  }

  public spawnBurst(
    origin: THREE.Vector3,
    element: ElementType | 'Neutral',
    count = 36,
    speed = 5.5,
  ) {
    const palette = ELEMENT_COLORS[element];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.spriteTex,
        color: i % 3 === 0 ? palette.accentHex : palette.hex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(origin);

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.78;
      const mag = speed * (0.45 + Math.random() * 0.9);

      const vx = Math.sin(phi) * Math.cos(theta) * mag;
      const vy = Math.cos(phi) * mag * 0.85 + 1.2;
      const vz = Math.sin(phi) * Math.sin(theta) * mag;

      const startScale = 0.26 + Math.random() * 0.44;
      sprite.scale.setScalar(startScale);
      this.group.add(sprite);

      this.particles.push({
        mesh: sprite,
        vx,
        vy,
        vz,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.42,
        startScale,
        endScale: 0.04,
        gravity: element === 'Ventus' || element === 'Haos' ? -1.1 : 5.4,
        drag: 1.4,
      });
    }
  }

  public spawnDashTrail(
    origin: THREE.Vector3,
    backwardDir: THREE.Vector3,
    element: ElementType | 'Neutral',
    count = 6,
  ) {
    const palette = ELEMENT_COLORS[element];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.spriteTex,
        color: i % 2 === 0 ? palette.accentHex : palette.hex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(
        origin.x + (Math.random() - 0.5) * 0.85,
        Math.max(0.14, origin.y + Math.random() * 0.55),
        origin.z + (Math.random() - 0.5) * 0.85,
      );
      const scale = 0.34 + Math.random() * 0.36;
      sprite.scale.setScalar(scale);
      this.group.add(sprite);

      this.particles.push({
        mesh: sprite,
        vx: backwardDir.x * (2.6 + Math.random() * 2.2) + (Math.random() - 0.5) * 1.1,
        vy: 0.65 + Math.random() * 1.25,
        vz: backwardDir.z * (2.6 + Math.random() * 2.2) + (Math.random() - 0.5) * 1.1,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.2,
        startScale: scale,
        endScale: 0.05,
        gravity: -0.4,
        drag: 2.8,
      });
    }
  }

  public spawnInhaleCharge(
    snoutPos: THREE.Vector3,
    element: ElementType | 'Neutral',
  ) {
    const palette = ELEMENT_COLORS[element];
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.spriteTex,
        color: i % 2 === 0 ? 0xffffff : palette.accentHex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const offset = new THREE.Vector3(
        (Math.random() - 0.5) * 1.8,
        (Math.random() - 0.5) * 1.4,
        (Math.random() - 0.5) * 1.8,
      );
      sprite.position.copy(snoutPos).add(offset);
      const startScale = 0.24 + Math.random() * 0.2;
      sprite.scale.setScalar(startScale);
      this.group.add(sprite);

      // Draw embers inward toward the mouth
      this.particles.push({
        mesh: sprite,
        vx: -offset.x * 4.4,
        vy: -offset.y * 4.4,
        vz: -offset.z * 4.4,
        life: 0,
        maxLife: 0.21,
        startScale,
        endScale: 0.06,
        gravity: 0,
      });
    }
  }

  public spawnBeam(
    from: THREE.Vector3,
    to: THREE.Vector3,
    element: ElementType | 'Neutral',
  ) {
    const palette = ELEMENT_COLORS[element];
    const steps = 26;
    const dir = new THREE.Vector3().subVectors(to, from);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const pos = new THREE.Vector3().copy(from).addScaledVector(dir, t);
      pos.x += (Math.random() - 0.5) * 0.22;
      pos.y += (Math.random() - 0.5) * 0.22;
      pos.z += (Math.random() - 0.5) * 0.22;

      const mat = new THREE.SpriteMaterial({
        map: this.spriteTex,
        color: i % 2 === 0 ? palette.accentHex : palette.hex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(pos);
      const scale = 0.44 + Math.sin(t * Math.PI) * 0.5;
      sprite.scale.setScalar(scale);
      this.group.add(sprite);

      this.particles.push({
        mesh: sprite,
        vx: (Math.random() - 0.5) * 1.4,
        vy: 0.8 + Math.random() * 1.4,
        vz: (Math.random() - 0.5) * 1.4,
        life: 0,
        maxLife: 0.35 + t * 0.25,
        startScale: scale,
        endScale: 0.05,
        gravity: 0.5,
      });
    }
    this.spawnShockwave(to, element, 3.8);
  }

  public spawnFireBreath(
    mouthOrigin: THREE.Vector3,
    target: THREE.Vector3,
    burstScale = 1.0,
    element: ElementType | 'Neutral' = 'Pyrus',
  ) {
    const dir = new THREE.Vector3().subVectors(target, mouthOrigin);
    const dist = Math.max(0.5, dir.length());
    const forward = dir.clone().normalize();
    const fireColors =
      element === 'Haos'
        ? [0xffffff, 0xfef08a, 0xe0f2fe, 0xfacc15]
        : [0xfef08a, 0xf97316, 0xef4444, 0xdc2626];

    const count = Math.round(16 * burstScale);
    for (let i = 0; i < count; i++) {
      const color = fireColors[Math.floor(Math.random() * fireColors.length)];
      const mat = new THREE.SpriteMaterial({
        map: this.spriteTex,
        color,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(mouthOrigin).addScaledVector(forward, Math.random() * 0.5);

      const speed = dist * (1.92 + Math.random() * 0.68);
      const spread = 0.9 + Math.random() * 0.85;
      const vx = forward.x * speed + (Math.random() - 0.5) * spread;
      const vy = forward.y * speed + (Math.random() - 0.3) * spread + 0.42;
      const vz = forward.z * speed + (Math.random() - 0.5) * spread;

      const startScale = 0.44 + Math.random() * 0.36;
      sprite.scale.setScalar(startScale);
      this.group.add(sprite);

      this.particles.push({
        mesh: sprite,
        vx,
        vy,
        vz,
        life: 0,
        maxLife: 0.38 + Math.random() * 0.24,
        startScale,
        endScale: 1.25 + Math.random() * 0.55,
        gravity: -1.65,
      });
    }
  }

  public spawnFirePillar(origin: THREE.Vector3, intensity = 1.0) {
    const fireColors = [0xffffff, 0xfef08a, 0xf97316, 0xef4444, 0xdc2626];
    const count = Math.round(18 * intensity);
    for (let i = 0; i < count; i++) {
      const color = fireColors[Math.floor(Math.random() * fireColors.length)];
      const mat = new THREE.SpriteMaterial({
        map: this.spriteTex,
        color,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const angle = Math.random() * Math.PI * 2;
      const radius = (0.2 + Math.random() * 1.45) * intensity;
      sprite.position.set(
        origin.x + Math.cos(angle) * radius,
        origin.y + 0.12 + Math.random() * 0.45,
        origin.z + Math.sin(angle) * radius,
      );
      const startScale = 0.48 + Math.random() * 0.48;
      sprite.scale.setScalar(startScale);
      this.group.add(sprite);

      this.particles.push({
        mesh: sprite,
        vx: -Math.sin(angle) * 2.1 + (Math.random() - 0.5) * 0.9,
        vy: 3.4 + Math.random() * 3.8 * intensity,
        vz: Math.cos(angle) * 2.1 + (Math.random() - 0.5) * 0.9,
        life: 0,
        maxLife: 0.44 + Math.random() * 0.26,
        startScale,
        endScale: 1.35 + Math.random() * 0.45,
        gravity: -2.2,
      });
    }
  }

  public spawnKineticStrike(
    impactPos: THREE.Vector3,
    attackDir: THREE.Vector3,
    element: ElementType | 'Neutral',
    heavy = true,
    defending = false,
  ) {
    const dir = attackDir.clone().normalize();
    const palette = ELEMENT_COLORS[element];

    if (defending) {
      // Defensive shield parry flash right in front of the defender
      const parryPos = impactPos.clone().addScaledVector(dir, -1.25);
      parryPos.y += 0.35;
      this.spawnVerticalShockwave(parryPos, dir, 'Haos', 2.8);
      for (let i = 0; i < 24; i++) {
        const mat = new THREE.SpriteMaterial({
          map: this.spriteTex,
          color: i % 2 === 0 ? 0xffffff : 0x38bdf8,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const sprite = new THREE.Sprite(mat);
        sprite.position.copy(parryPos);
        const tangent = new THREE.Vector3(
          (Math.random() - 0.5) * 2.2,
          (Math.random() - 0.2) * 2.0,
          (Math.random() - 0.5) * 2.2,
        )
          .addScaledVector(dir, -1.8)
          .normalize()
          .multiplyScalar(4.2 + Math.random() * 4.5);

        const startScale = 0.22 + Math.random() * 0.24;
        sprite.scale.setScalar(startScale);
        this.group.add(sprite);
        this.particles.push({
          mesh: sprite,
          vx: tangent.x,
          vy: tangent.y,
          vz: tangent.z,
          life: 0,
          maxLife: 0.26 + Math.random() * 0.18,
          startScale,
          endScale: 0.03,
          gravity: 6.5,
          drag: 2.2,
        });
      }
      return;
    }

    // Core flash + directional blowout sparks along strike vector
    const flashMat = new THREE.SpriteMaterial({
      map: this.spriteTex,
      color: 0xffffff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flashSprite = new THREE.Sprite(flashMat);
    flashSprite.position.copy(impactPos);
    const flashScale = heavy ? 2.85 : 1.95;
    flashSprite.scale.setScalar(flashScale);
    this.group.add(flashSprite);
    this.particles.push({
      mesh: flashSprite,
      vx: 0,
      vy: 0.4,
      vz: 0,
      life: 0,
      maxLife: 0.16,
      startScale: flashScale,
      endScale: 0.2,
      gravity: 0,
    });

    const sparkCount = heavy ? 34 : 20;
    for (let i = 0; i < sparkCount; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.spriteTex,
        color: i % 3 === 0 ? 0xffffff : i % 2 === 0 ? palette.accentHex : palette.hex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(impactPos);

      const speed = (heavy ? 6.8 : 4.6) + Math.random() * 5.2;
      const vx = dir.x * speed + (Math.random() - 0.5) * 5.5;
      const vy = Math.random() * 4.2 + 0.8;
      const vz = dir.z * speed + (Math.random() - 0.5) * 5.5;
      const startScale = 0.22 + Math.random() * 0.34;
      sprite.scale.setScalar(startScale);
      this.group.add(sprite);

      this.particles.push({
        mesh: sprite,
        vx,
        vy,
        vz,
        life: 0,
        maxLife: 0.3 + Math.random() * 0.28,
        startScale,
        endScale: 0.03,
        gravity: 6.2,
        drag: 1.8,
      });
    }

    this.spawnVerticalShockwave(impactPos, dir, element, heavy ? 3.5 : 2.3);
    this.spawnShockwave(
      new THREE.Vector3(impactPos.x, 0.09, impactPos.z),
      element,
      heavy ? 4.4 : 2.9,
    );
  }

  public spawnMeleeImpact(
    impactPos: THREE.Vector3,
    element: ElementType | 'Neutral' = 'Neutral',
    heavy = true,
    attackDir?: THREE.Vector3,
    defending = false,
  ) {
    const dir = attackDir ?? new THREE.Vector3(0, 0, -1);
    this.spawnKineticStrike(impactPos, dir, element, heavy, defending);
  }

  public spawnClawCrossSlash(
    impactPos: THREE.Vector3,
    element: ElementType | 'Neutral' = 'Haos',
    secondSlash = false,
  ) {
    const palette = ELEMENT_COLORS[element];
    const slope = secondSlash ? 1 : -1;
    for (let i = 0; i < 22; i++) {
      const t = i / 21 - 0.5;
      const mat = new THREE.SpriteMaterial({
        map: this.spriteTex,
        color: i % 2 === 0 ? 0xffffff : palette.accentHex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(
        impactPos.x + t * 1.9,
        impactPos.y + 0.45 + slope * t * 1.45,
        impactPos.z + (Math.random() - 0.5) * 0.35,
      );
      const scale = 0.32 + (1 - Math.abs(t) * 1.5) * 0.3;
      sprite.scale.setScalar(Math.max(0.16, scale));
      this.group.add(sprite);

      this.particles.push({
        mesh: sprite,
        vx: t * 3.4 + (Math.random() - 0.5) * 1.6,
        vy: slope * t * 2.2 + 1.1,
        vz: (Math.random() - 0.5) * 2.2,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.16,
        startScale: Math.max(0.16, scale),
        endScale: 0.03,
        gravity: 3.6,
      });
    }
  }

  public spawnAxeSlash(
    impactPos: THREE.Vector3,
    element: ElementType | 'Neutral' = 'Darkus',
  ) {
    const palette = ELEMENT_COLORS[element];
    for (let i = 0; i < 28; i++) {
      const t = i / 27 - 0.5;
      const mat = new THREE.SpriteMaterial({
        map: this.spriteTex,
        color: i % 3 === 0 ? 0xf5d0fe : palette.hex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(
        impactPos.x + t * 2.1,
        impactPos.y + 0.55 - t * 1.55,
        impactPos.z + (Math.random() - 0.5) * 0.45,
      );
      const scale = 0.38 + (1 - Math.abs(t) * 1.6) * 0.36;
      sprite.scale.setScalar(Math.max(0.18, scale));
      this.group.add(sprite);

      this.particles.push({
        mesh: sprite,
        vx: t * 4.2 + (Math.random() - 0.5) * 2.2,
        vy: -t * 2.6 + 1.4 + Math.random() * 2.0,
        vz: (Math.random() - 0.5) * 2.8,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.22,
        startScale: Math.max(0.18, scale),
        endScale: 0.04,
        gravity: 4.5,
      });
    }
    this.spawnBurst(impactPos, element, 38, 6.5);
    this.spawnShockwave(new THREE.Vector3(impactPos.x, 0.09, impactPos.z), element, 4.5);
  }

  public spawnVerticalShockwave(
    origin: THREE.Vector3,
    facingDir: THREE.Vector3,
    element: ElementType | 'Neutral',
    maxScale = 3.2,
  ) {
    const palette = ELEMENT_COLORS[element];
    const mat = new THREE.MeshBasicMaterial({
      color: palette.accentHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.thinRingGeo, mat);
    mesh.position.copy(origin);
    mesh.lookAt(
      origin.x + facingDir.x,
      origin.y + facingDir.y,
      origin.z + facingDir.z,
    );
    this.group.add(mesh);

    this.rings.push({
      mesh,
      life: 0,
      maxLife: 0.36,
      maxScale,
      initialOpacity: 0.92,
    });
  }

  public spawnShockwave(
    origin: THREE.Vector3,
    element: ElementType | 'Neutral',
    maxScale = 3.2,
  ) {
    const palette = ELEMENT_COLORS[element];
    const mat = new THREE.MeshBasicMaterial({
      color: palette.accentHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.set(origin.x, Math.max(0.075, origin.y), origin.z);
    mesh.rotation.x = -Math.PI / 2;
    this.group.add(mesh);

    this.rings.push({
      mesh,
      life: 0,
      maxLife: 0.55,
      maxScale,
      initialOpacity: 0.88,
    });
  }

  public spawnDarkCyclone(
    targetPos: THREE.Vector3,
    casterPos?: THREE.Vector3,
    mode: 'drain' | 'energy_wipe' = 'drain',
  ) {
    // Ground and rising Darkus vortex shockwaves
    for (let ringIdx = 0; ringIdx < 4; ringIdx++) {
      const mat = new THREE.MeshBasicMaterial({
        color: ringIdx % 2 === 0 ? 0xa855f7 : 0x6b21a8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.thinRingGeo, mat);
      mesh.position.set(targetPos.x, 0.25 + ringIdx * 0.85, targetPos.z);
      mesh.rotation.x = -Math.PI / 2 + (Math.random() - 0.5) * 0.18;
      this.group.add(mesh);

      this.rings.push({
        mesh,
        life: -ringIdx * 0.06,
        maxLife: 0.65,
        maxScale: 2.2 + ringIdx * 0.55,
        initialOpacity: 0.92,
      });
    }

    // Swirling dark-violet & magenta cyclone spiral column
    const spiralCount = 54;
    for (let i = 0; i < spiralCount; i++) {
      const t = i / spiralCount;
      const angle = t * Math.PI * 8;
      const radius = 0.55 + t * 1.45;
      const mat = new THREE.SpriteMaterial({
        map: this.spriteTex,
        color: i % 4 === 0 ? 0xe879f9 : i % 2 === 0 ? 0x9333ea : 0x3b0764,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(
        targetPos.x + Math.cos(angle) * radius,
        0.2 + t * 3.6,
        targetPos.z + Math.sin(angle) * radius,
      );
      const scale = 0.36 + t * 0.45;
      sprite.scale.setScalar(scale);
      this.group.add(sprite);

      const tangentX = -Math.sin(angle);
      const tangentZ = Math.cos(angle);
      this.particles.push({
        mesh: sprite,
        vx: tangentX * 5.2 + Math.cos(angle) * 1.4,
        vy: 2.8 + t * 1.8,
        vz: tangentZ * 5.2 + Math.sin(angle) * 1.4,
        life: 0,
        maxLife: 0.52 + Math.random() * 0.28,
        startScale: scale,
        endScale: 0.06,
        gravity: -0.6,
        drag: 1.5,
      });
    }

    if (mode === 'drain' && casterPos) {
      // Return drained life/shadow wisps straight back into Percival
      const dir = new THREE.Vector3().subVectors(casterPos, targetPos);
      for (let i = 0; i < 20; i++) {
        const mat = new THREE.SpriteMaterial({
          map: this.spriteTex,
          color: i % 2 === 0 ? 0xc084fc : 0xf472b6,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const sprite = new THREE.Sprite(mat);
        sprite.position.set(
          targetPos.x + (Math.random() - 0.5) * 1.2,
          1.1 + Math.random() * 1.1,
          targetPos.z + (Math.random() - 0.5) * 1.2,
        );
        const startScale = 0.32 + Math.random() * 0.2;
        sprite.scale.setScalar(startScale);
        this.group.add(sprite);

        this.particles.push({
          mesh: sprite,
          vx: dir.x * 2.1 + (Math.random() - 0.5) * 0.9,
          vy: 1.0 + Math.random() * 1.2,
          vz: dir.z * 2.1 + (Math.random() - 0.5) * 0.9,
          life: 0,
          maxLife: 0.48,
          startScale,
          endScale: 0.08,
          gravity: 1.2,
        });
      }
    }
  }

  public spawnGreenWindStrike(
    wingOrigin: THREE.Vector3,
    target: THREE.Vector3,
    sideSign: -1 | 1,
  ) {
    const dir = new THREE.Vector3().subVectors(target, wingOrigin);
    const dist = Math.max(0.6, dir.length());
    const forward = dir.clone().normalize();
    const right = new THREE.Vector3(-forward.z, 0, forward.x).normalize();
    const windColors = [0xecfdf5, 0x6ee7b7, 0x34d399, 0x10b981, 0x22c55e];

    // Luminous green crescent wind blade + streaking energy particles from beating wings
    for (let i = 0; i < 14; i++) {
      const t = i / 13 - 0.5;
      const color = windColors[i % windColors.length];
      const mat = new THREE.SpriteMaterial({
        map: this.spriteTex,
        color,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position
        .copy(wingOrigin)
        .addScaledVector(forward, Math.random() * 0.45 + (1 - Math.abs(t)) * 0.35)
        .addScaledVector(right, t * 1.15 * sideSign);
      sprite.position.y += (Math.random() - 0.5) * 0.42;

      const speed = dist * (2.25 + Math.random() * 0.65);
      const curveInward = -sideSign * (1.4 + Math.random() * 1.1);
      const vx = forward.x * speed + right.x * curveInward + (Math.random() - 0.5) * 0.8;
      const vy = forward.y * speed + (Math.random() - 0.4) * 0.9;
      const vz = forward.z * speed + right.z * curveInward + (Math.random() - 0.5) * 0.8;

      const startScale = 0.42 + (1 - Math.abs(t)) * 0.34;
      sprite.scale.setScalar(startScale);
      this.group.add(sprite);

      this.particles.push({
        mesh: sprite,
        vx,
        vy,
        vz,
        life: 0,
        maxLife: 0.32 + Math.random() * 0.14,
        startScale,
        endScale: 0.85 + Math.random() * 0.35,
        gravity: -0.6,
      });
    }
  }

  public spawnGreenWindImpact(
    impactPos: THREE.Vector3,
    attackDir: THREE.Vector3,
    heavy = true,
  ) {
    const dir = attackDir.clone().normalize();
    const windColors = [0xffffff, 0xa7f3d0, 0x34d399, 0x10b981, 0x16a34a];

    // Expanding emerald cyclone rings around hit opponent
    const ringCount = heavy ? 4 : 2;
    for (let r = 0; r < ringCount; r++) {
      const mat = new THREE.MeshBasicMaterial({
        color: r % 2 === 0 ? 0x6ee7b7 : 0x10b981,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.thinRingGeo, mat);
      mesh.position.set(impactPos.x, Math.max(0.18, impactPos.y - 0.45 + r * 0.65), impactPos.z);
      mesh.rotation.x = -Math.PI / 2 + (Math.random() - 0.5) * 0.25;
      this.group.add(mesh);
      this.rings.push({
        mesh,
        life: -r * 0.04,
        maxLife: 0.52,
        maxScale: (heavy ? 2.6 : 1.9) + r * 0.45,
        initialOpacity: 0.94,
      });
    }

    this.spawnVerticalShockwave(impactPos, dir, 'Ventus', heavy ? 4.2 : 2.9);
    this.spawnShockwave(
      new THREE.Vector3(impactPos.x, 0.09, impactPos.z),
      'Ventus',
      heavy ? 4.8 : 3.2,
    );

    const spiralCount = heavy ? 44 : 26;
    for (let i = 0; i < spiralCount; i++) {
      const t = i / spiralCount;
      const angle = t * Math.PI * 6;
      const radius = 0.35 + t * (heavy ? 1.55 : 1.05);
      const mat = new THREE.SpriteMaterial({
        map: this.spriteTex,
        color: windColors[i % windColors.length],
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(
        impactPos.x + Math.cos(angle) * radius,
        Math.max(0.2, impactPos.y - 0.4 + t * 2.6),
        impactPos.z + Math.sin(angle) * radius,
      );
      const scale = 0.38 + (heavy ? 0.32 : 0.18);
      sprite.scale.setScalar(scale);
      this.group.add(sprite);

      const tangentX = -Math.sin(angle);
      const tangentZ = Math.cos(angle);
      this.particles.push({
        mesh: sprite,
        vx: tangentX * 5.6 + dir.x * 2.4 + Math.cos(angle) * 1.6,
        vy: 2.2 + Math.random() * 2.4,
        vz: tangentZ * 5.6 + dir.z * 2.4 + Math.sin(angle) * 1.6,
        life: 0,
        maxLife: 0.38 + Math.random() * 0.22,
        startScale: scale,
        endScale: 0.06,
        gravity: -0.9,
        drag: 1.6,
      });
    }
  }

  public update(delta: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += delta;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const progress = p.life / p.maxLife;
      if (p.drag) {
        const damp = Math.max(0, 1 - p.drag * delta);
        p.vx *= damp;
        p.vz *= damp;
      }
      p.vy -= p.gravity * delta;
      p.mesh.position.x += p.vx * delta;
      p.mesh.position.y = Math.max(0.06, p.mesh.position.y + p.vy * delta);
      p.mesh.position.z += p.vz * delta;

      const s = THREE.MathUtils.lerp(p.startScale, p.endScale, progress);
      p.mesh.scale.setScalar(s);
      p.mesh.material.opacity = 1 - progress;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += delta;
      if (r.life < 0) {
        r.mesh.visible = false;
        continue;
      }
      r.mesh.visible = true;
      if (r.life >= r.maxLife) {
        this.group.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const t = r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(1 + ease * r.maxScale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * r.initialOpacity;
    }
  }

  public dispose() {
    this.particles.forEach((p) => {
      this.group.remove(p.mesh);
      p.mesh.material.dispose();
    });
    this.rings.forEach((r) => {
      this.group.remove(r.mesh);
      (r.mesh.material as THREE.Material).dispose();
    });
    this.particles = [];
    this.rings = [];
    this.spriteTex.dispose();
    this.ringGeo.dispose();
    this.thinRingGeo.dispose();
  }
}
