import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { ELEMENT_COLORS } from '../shared/catalog.ts';
import type { ElementType } from '../shared/types.ts';

export interface CustomGlbSlot {
  closedUrl?: string;
  closedName?: string;
  openedUrl?: string;
  openedName?: string;
}

class ModelAssetVault {
  private loader = new GLTFLoader();
  private customSlots = new Map<string, CustomGlbSlot>();
  private parsedCache = new Map<
    string,
    { scene: THREE.Group; animations: THREE.AnimationClip[] }
  >();
  private builtInSpeciesCache = new Map<
    string,
    { scene: THREE.Group; animations: THREE.AnimationClip[] }
  >();
  private preloadPromise: Promise<void> | null = null;
  private onLoadedListeners = new Set<() => void>();

  private maxAnisotropy = 8;

  public preloadBuiltInSpecies(onReady?: () => void, maxAnisotropy = 8): Promise<void> {
    this.maxAnisotropy = Math.max(1, maxAnisotropy);
    if (onReady) {
      this.onLoadedListeners.add(onReady);
    }
    if (
      this.builtInSpeciesCache.has('drago-ignis:opened') &&
      this.builtInSpeciesCache.has('drago-maxus:opened') &&
      this.builtInSpeciesCache.has('zephyr-falcon:opened') &&
      this.builtInSpeciesCache.has('zephyr-falcon-sparks:opened') &&
      this.builtInSpeciesCache.has('ventus-skyress:opened') &&
      this.builtInSpeciesCache.has('hydra-tide:opened') &&
      this.builtInSpeciesCache.has('shadow-reaper:opened') &&
      this.builtInSpeciesCache.has('darkus-percival:opened') &&
      this.builtInSpeciesCache.has('lumina-knight:opened') &&
      this.builtInSpeciesCache.has('silent-naga:opened')
    ) {
      onReady?.();
      return Promise.resolve();
    }
    if (!this.preloadPromise) {
      this.preloadPromise = Promise.all([
        this.loadBuiltInObjModel('drago-ignis:opened', '/arena/models/bakugan/', 6.0),
        this.loadBuiltInObjModel('drago-maxus:opened', '/arena/models/bakugan/maxus-dragonoid/', 6.6, -1.65),
        this.loadBuiltInObjModel('zephyr-falcon:opened', '/arena/models/bakugan/ingram/', 3.15),
        this.loadBuiltInObjModel('zephyr-falcon-sparks:opened', '/arena/models/bakugan/ingram-sparks/', 4.05, -1.16),
        this.loadBuiltInObjModel('ventus-skyress:opened', '/arena/models/bakugan/skyress/', 5.25, -1.72),
        this.loadBuiltInObjModel('hydra-tide:opened', '/arena/models/bakugan/predator/', 2.75),
        this.loadBuiltInObjModel('shadow-reaper:opened', '/arena/models/bakugan/reaper/', 3.65),
        this.loadBuiltInObjModel('darkus-percival:opened', '/arena/models/bakugan/percival/', 3.25),
        this.loadBuiltInObjModel('lumina-knight:opened', '/arena/models/bakugan/tigrerra/', 4.9),
        this.loadBuiltInObjModel('silent-naga:opened', '/arena/models/bakugan/naga/', 5.4, -1.35),
      ]).then(() => undefined);
    }
    return this.preloadPromise;
  }

  private async loadBuiltInObjModel(
    cacheKey: string,
    basePath: string,
    targetHeight: number,
    zOffset = 0,
  ): Promise<void> {
    try {
      const mtlLoader = new MTLLoader();
      mtlLoader.setPath(basePath);
      mtlLoader.setResourcePath(basePath);
      const materials = await mtlLoader.loadAsync('Model.mtl');
      materials.preload();

      const objLoader = new OBJLoader();
      objLoader.setMaterials(materials);
      objLoader.setPath(basePath);
      const obj = await objLoader.loadAsync('Model.obj');

      obj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          if (!mesh.geometry.attributes.normal) {
            mesh.geometry.computeVertexNormals();
          }
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            if (!mat) continue;
            mat.side = THREE.DoubleSide;
            const phong = mat as THREE.MeshPhongMaterial;
            if ('shininess' in phong) {
              phong.shininess = 46;
            }
            if ('specular' in phong && phong.specular) {
              phong.specular.setHex(0x64748b);
            }
            if (phong.map) {
              phong.map.colorSpace = THREE.SRGBColorSpace;
              phong.map.anisotropy = this.maxAnisotropy;
              phong.map.generateMipmaps = true;
              phong.map.minFilter = THREE.LinearMipmapLinearFilter;
              phong.map.magFilter = THREE.LinearFilter;
              phong.map.needsUpdate = true;
              // Prevent Metasequoia Kd 0.5 from darkening the diffuse texture
              phong.color.setHex(0xffffff);
            }
          }
        }
      });

      if (cacheKey === 'zephyr-falcon:opened') {
        prepareMasterIngramSkinGeometry(obj);
      } else if (cacheKey === 'zephyr-falcon-sparks:opened') {
        prepareCosmicIngramSkinGeometry(obj);
      } else if (cacheKey === 'drago-maxus:opened') {
        prepareMaxusDragonoidSkinGeometry(obj);
      } else if (cacheKey === 'darkus-percival:opened') {
        preparePercivalSkinGeometry(obj);
      } else if (cacheKey === 'ventus-skyress:opened') {
        prepareSkyressSkinGeometry(obj);
      }

      const normalized = this.normalizeImportedModel(obj, targetHeight, zOffset);
      this.builtInSpeciesCache.set(cacheKey, {
        scene: normalized,
        animations: [],
      });
      this.onLoadedListeners.forEach((cb) => cb());
    } catch (err) {
      console.error(`Failed to load ${basePath}Model.obj for ${cacheKey}:`, err);
    }
  }

  public async registerCustomFile(
    speciesId: string,
    kind: 'closed' | 'opened',
    file: File,
  ): Promise<void> {
    const buffer = await file.arrayBuffer();
    const gltf = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>(
      (resolve, reject) => {
        this.loader.parse(
          buffer,
          '',
          (res) => resolve({ scene: res.scene, animations: res.animations }),
          reject,
        );
      },
    );

    const key = `${speciesId}:${kind}`;
    const normalized = this.normalizeImportedModel(gltf.scene, kind === 'closed' ? 0.72 : 2.35);
    this.parsedCache.set(key, { scene: normalized, animations: gltf.animations });

    const existing = this.customSlots.get(speciesId) ?? {};
    if (kind === 'closed') {
      existing.closedName = file.name;
      existing.closedUrl = key;
    } else {
      existing.openedName = file.name;
      existing.openedUrl = key;
    }
    this.customSlots.set(speciesId, existing);
  }

  public clearCustomSlot(speciesId: string, kind: 'closed' | 'opened') {
    const key = `${speciesId}:${kind}`;
    this.parsedCache.delete(key);
    const existing = this.customSlots.get(speciesId);
    if (!existing) return;
    if (kind === 'closed') {
      delete existing.closedName;
      delete existing.closedUrl;
    } else {
      delete existing.openedName;
      delete existing.openedUrl;
    }
  }

  public getSlotInfo(speciesId: string): CustomGlbSlot {
    return this.customSlots.get(speciesId) ?? {};
  }

  public getCustomModel(
    speciesId: string,
    kind: 'closed' | 'opened',
  ): { group: THREE.Group; animations: THREE.AnimationClip[]; bounds?: NormalizedRigBounds } | null {
    const key = `${speciesId}:${kind}`;
    const entry = this.parsedCache.get(key) ?? this.builtInSpeciesCache.get(key);
    if (!entry) return null;
    const cloned = entry.scene.clone(true);
    const bounds = entry.scene.userData.rigBounds as NormalizedRigBounds | undefined;
    return {
      group: cloned,
      animations: entry.animations,
      bounds,
    };
  }

  private normalizeImportedModel(
    model: THREE.Group,
    targetHeight: number,
    zOffset = 0,
  ): THREE.Group {
    const wrapper = new THREE.Group();
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const scale = targetHeight / maxDim;
    model.scale.setScalar(scale);
    model.position.set(
      -center.x * scale,
      -box.min.y * scale,
      -center.z * scale + zOffset,
    );

    model.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    wrapper.userData.rigBounds = {
      center: center.clone(),
      minY: box.min.y,
      scale,
      halfW: (size.x * scale) / 2,
      normH: size.y * scale,
      normD: size.z * scale,
    } satisfies NormalizedRigBounds;

    wrapper.add(model);
    return wrapper;
  }
}

export const modelVault = new ModelAssetVault();

interface NormalizedRigBounds {
  center: THREE.Vector3;
  minY: number;
  scale: number;
  halfW: number;
  normH: number;
  normD: number;
}

export interface SpeciesMotionProfile {
  canFly: boolean;
  wingMinX: number;
  wingMaxX: number;
  wingMinY: number;
  flapAmp: number;
  flapSpeed: number;
  hoverHeight: number;
  tailAmp: number;
  tailLift: number;
  hasWeapon: boolean;
  armMinX: number;
  armMinY: number;
  armMaxY: number;
  legMaxY: number;
  backWingsOffset: number;
  capeAmp?: number;
  wingBackOnly?: boolean;
  attackStyle:
    | 'fire_breath'
    | 'maxus_titan'
    | 'melee_rush'
    | 'boxer_melee'
    | 'ingram_combo'
    | 'skyress_wing_storm'
    | 'tiger_pounce'
    | 'aerial_dive';
}

export function getSpeciesMotionProfile(speciesId: string): SpeciesMotionProfile {
  switch (speciesId) {
    case 'drago-ignis':
      return {
        canFly: true,
        wingMinX: 0.56,
        wingMaxX: 2.85,
        wingMinY: 1.5,
        flapAmp: 0.72,
        flapSpeed: 5.2,
        hoverHeight: 1.1,
        tailAmp: 0.44,
        tailLift: 0.16,
        hasWeapon: false,
        armMinX: 0.4,
        armMinY: 1.0,
        armMaxY: 2.0,
        legMaxY: 0.8,
        backWingsOffset: 0,
        attackStyle: 'fire_breath',
      };
    case 'drago-maxus':
      return {
        canFly: false,
        wingMinX: 0.8,
        wingMaxX: 2.2,
        wingMinY: 2.0,
        flapAmp: 0.0,
        flapSpeed: 4.5,
        hoverHeight: 0.0,
        tailAmp: 0.34,
        tailLift: 0.08,
        hasWeapon: false,
        armMinX: 0.7,
        armMinY: 1.2,
        armMaxY: 3.1,
        legMaxY: 1.25,
        backWingsOffset: 0,
        attackStyle: 'maxus_titan',
      };
    case 'zephyr-falcon':
      return {
        canFly: true,
        wingMinX: 0.06,
        wingMaxX: 0.7,
        wingMinY: 0.25,
        flapAmp: 0.48,
        flapSpeed: 7.8,
        hoverHeight: 2.25,
        tailAmp: 0.18,
        tailLift: 0.08,
        hasWeapon: false,
        armMinX: 0.34,
        armMinY: 1.5,
        armMaxY: 2.6,
        legMaxY: 1.25,
        backWingsOffset: 0,
        wingBackOnly: true,
        attackStyle: 'ingram_combo',
      };
    case 'zephyr-falcon-sparks':
      return {
        canFly: true,
        wingMinX: 0.06,
        wingMaxX: 0.7,
        wingMinY: 0.25,
        flapAmp: 0.52,
        flapSpeed: 7.4,
        hoverHeight: 2.35,
        tailAmp: 0.24,
        tailLift: 0.1,
        hasWeapon: false,
        armMinX: 0.34,
        armMinY: 1.4,
        armMaxY: 2.4,
        legMaxY: 1.15,
        backWingsOffset: 0,
        wingBackOnly: true,
        attackStyle: 'ingram_combo',
      };
    case 'ventus-skyress':
      return {
        canFly: true,
        wingMinX: 0.45,
        wingMaxX: 2.25,
        wingMinY: 0.55,
        flapAmp: 0.54,
        flapSpeed: 4.8,
        hoverHeight: 1.75,
        tailAmp: 0.42,
        tailLift: 0.14,
        hasWeapon: false,
        armMinX: 0.25,
        armMinY: 0.5,
        armMaxY: 1.2,
        legMaxY: 0.35,
        backWingsOffset: 0,
        attackStyle: 'skyress_wing_storm',
      };
    case 'shadow-reaper':
      return {
        canFly: true,
        wingMinX: 0.42,
        wingMaxX: 1.75,
        wingMinY: 0.65,
        flapAmp: 0.56,
        flapSpeed: 5.6,
        hoverHeight: 0.95,
        tailAmp: 0.1,
        tailLift: 0.04,
        hasWeapon: true,
        armMinX: 0.32,
        armMinY: 0.45,
        armMaxY: 1.8,
        legMaxY: 0.8,
        backWingsOffset: 0,
        attackStyle: 'melee_rush',
      };
    case 'darkus-percival':
      return {
        canFly: false,
        wingMinX: 0.34,
        wingMaxX: 1.18,
        wingMinY: 0.98,
        flapAmp: 0.0,
        flapSpeed: 4.5,
        hoverHeight: 0.0,
        tailAmp: 0.0,
        tailLift: 0.0,
        hasWeapon: false,
        armMinX: 0.32,
        armMinY: 1.15,
        armMaxY: 2.55,
        legMaxY: 1.1,
        backWingsOffset: 0,
        capeAmp: 0.22,
        attackStyle: 'boxer_melee',
      };
    case 'lumina-knight':
      return {
        canFly: false,
        wingMinX: 0.55,
        wingMaxX: 0.9,
        wingMinY: 1.9,
        flapAmp: 0.0,
        flapSpeed: 5.2,
        hoverHeight: 0.0,
        tailAmp: 0.46,
        tailLift: 0.18,
        hasWeapon: false,
        armMinX: 0.24,
        armMinY: 0.65,
        armMaxY: 1.55,
        legMaxY: 0.85,
        backWingsOffset: 0,
        attackStyle: 'tiger_pounce',
      };
    case 'silent-naga':
      return {
        canFly: true,
        wingMinX: 0.58,
        wingMaxX: 1.95,
        wingMinY: 3.15,
        flapAmp: 0.72,
        flapSpeed: 5.2,
        hoverHeight: 1.15,
        tailAmp: 0.46,
        tailLift: 0.18,
        hasWeapon: false,
        armMinX: 0.4,
        armMinY: 1.8,
        armMaxY: 3.5,
        legMaxY: 1.2,
        backWingsOffset: 0,
        attackStyle: 'fire_breath',
      };
    case 'hydra-tide':
    default:
      return {
        canFly: false,
        wingMinX: 0.24,
        wingMaxX: 0.8,
        wingMinY: 0.95,
        flapAmp: 0.0,
        flapSpeed: 4.8,
        hoverHeight: 0.0,
        tailAmp: 0.22,
        tailLift: 0.06,
        hasWeapon: false,
        armMinX: 0.26,
        armMinY: 0.9,
        armMaxY: 2.15,
        legMaxY: 0.95,
        backWingsOffset: 0,
        attackStyle: 'boxer_melee',
      };
  }
}

interface MonsterShaderUniforms {
  uTime: { value: number };
  uFlapAmp: { value: number };
  uFlapSpeed: { value: number };
  uWingFlare: { value: number };
  uSpineFlex: { value: number };
  uWingSweep: { value: number };
  uTailAmp: { value: number };
  uTailLift: { value: number };
  uWeaponSwing: { value: number };
  uHasWeapon: { value: number };
  uLeftPunch: { value: number };
  uRightPunch: { value: number };
  uKick: { value: number };
  uArmMinX: { value: number };
  uArmMinY: { value: number };
  uArmMaxY: { value: number };
  uLegMaxY: { value: number };
  uBackWingsOffset: { value: number };
  uWingBackOnly: { value: number };
  uCrouch: { value: number };
  uGuardPose: { value: number };
  uModelCenter: { value: THREE.Vector3 };
  uModelMinY: { value: number };
  uModelScale: { value: number };
  uWingMinX: { value: number };
  uWingMaxX: { value: number };
  uWingMinY: { value: number };
}

function attachWingMotionShader(
  group: THREE.Group,
  bounds: NormalizedRigBounds | undefined,
  profile: SpeciesMotionProfile,
  elementColorHex: number,
): {
  uniforms: MonsterShaderUniforms;
  materials: THREE.Material[];
} {
  const uniforms: MonsterShaderUniforms = {
    uTime: { value: 0 },
    uFlapAmp: { value: profile.flapAmp * 0.22 },
    uFlapSpeed: { value: profile.flapSpeed },
    uWingFlare: { value: 0 },
    uSpineFlex: { value: 0 },
    uWingSweep: { value: 0 },
    uTailAmp: { value: profile.tailAmp },
    uTailLift: { value: profile.tailLift },
    uWeaponSwing: { value: 0 },
    uHasWeapon: { value: profile.hasWeapon ? 1.0 : 0.0 },
    uLeftPunch: { value: 0 },
    uRightPunch: { value: 0 },
    uKick: { value: 0 },
    uArmMinX: { value: profile.armMinX },
    uArmMinY: { value: profile.armMinY },
    uArmMaxY: { value: profile.armMaxY },
    uLegMaxY: { value: profile.legMaxY },
    uBackWingsOffset: { value: profile.backWingsOffset },
    uWingBackOnly: { value: profile.wingBackOnly ? 1.0 : 0.0 },
    uCrouch: { value: 0 },
    uGuardPose: { value: 0 },
    uModelCenter: { value: bounds?.center.clone() ?? new THREE.Vector3() },
    uModelMinY: { value: bounds?.minY ?? 0 },
    uModelScale: { value: bounds?.scale ?? 1 },
    uWingMinX: { value: profile.wingMinX },
    uWingMaxX: { value: Math.max(profile.wingMinX + 0.25, profile.wingMaxX) },
    uWingMinY: { value: profile.wingMinY },
  };

  const clonedMaterials: THREE.Material[] = [];

  group.traverse((child) => {
    if ((child as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const srcMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const nextMats = srcMats.map((srcMat) => {
      if (!srcMat) return srcMat;
      const mat = srcMat.clone();
      const phong = mat as THREE.MeshPhongMaterial;
      if ('emissive' in phong && phong.emissive) {
        phong.emissive.setHex(elementColorHex);
        phong.emissiveIntensity = 0.03;
      }

      mat.customProgramCacheKey = () => 'bakugan-wing-rig-v7';
      mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
uniform float uTime;
uniform float uFlapAmp;
uniform float uFlapSpeed;
uniform float uWingFlare;
uniform float uSpineFlex;
uniform float uWingSweep;
uniform float uTailAmp;
uniform float uTailLift;
uniform float uWeaponSwing;
uniform float uHasWeapon;
uniform float uLeftPunch;
uniform float uRightPunch;
uniform float uKick;
uniform float uArmMinX;
uniform float uArmMinY;
uniform float uArmMaxY;
uniform float uLegMaxY;
uniform float uBackWingsOffset;
uniform float uWingBackOnly;
uniform float uCrouch;
uniform float uGuardPose;
uniform vec3 uModelCenter;
uniform float uModelMinY;
uniform float uModelScale;
uniform float uWingMinX;
uniform float uWingMaxX;
uniform float uWingMinY;`,
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
float bkgInvScale = 1.0 / max(uModelScale, 0.0001);
vec3 bkgNormPos = vec3(
  (transformed.x - uModelCenter.x) * uModelScale,
  (transformed.y - uModelMinY) * uModelScale,
  (transformed.z - uModelCenter.z) * uModelScale
);
float bkgFootLock = smoothstep(0.06, 0.36, bkgNormPos.y);
float bkgBackGate = mix(1.0, smoothstep(-0.08, -0.18, bkgNormPos.z), uWingBackOnly);
float bkgWingMask = smoothstep(uWingMinX, uWingMaxX, abs(bkgNormPos.x)) * smoothstep(uWingMinY, uWingMinY + 0.35, bkgNormPos.y) * bkgBackGate;
float bkgSide = bkgNormPos.x >= 0.0 ? 1.0 : -1.0;
float bkgWave = sin(uTime * uFlapSpeed - bkgWingMask * 1.15);
float bkgDy = (bkgWave * uFlapAmp + uWingFlare) * bkgWingMask;
float bkgDz = (cos(uTime * uFlapSpeed - bkgWingMask * 0.9) * uFlapAmp * 0.36 - uWingSweep - uBackWingsOffset) * bkgWingMask;
float bkgDx = mix(-bkgSide * abs(bkgDy) * 0.16, bkgSide * (0.28 * bkgWingMask + bkgWave * uFlapAmp * 0.55), uWingBackOnly) * bkgWingMask;

// Dedicated articulated tail wave (Drago, Naga, & Tigrerra rear tail)
float bkgTailMask = smoothstep(-0.55, -1.95, bkgNormPos.z)
  * (1.0 - smoothstep(0.32, 0.62, abs(bkgNormPos.x)))
  * (1.0 - smoothstep(1.68, 2.15, bkgNormPos.y));
float bkgTailSway = sin(uTime * 3.8 - bkgNormPos.z * 1.75) * uTailAmp * bkgTailMask;
float bkgTailUp = (uTailLift + sin(uTime * 4.5 - bkgNormPos.z * 1.35) * uTailAmp * 0.42) * bkgTailMask;

// Dedicated weapon/axe swing for Reaper (left-hand forward blade: z > 0.42, x < -0.32)
float bkgWeaponMask = uHasWeapon
  * smoothstep(0.42, 1.15, bkgNormPos.z)
  * smoothstep(-0.32, -0.82, bkgNormPos.x)
  * smoothstep(0.45, 0.95, bkgNormPos.y);
float bkgWeapDy = uWeaponSwing * 0.72 * bkgWeaponMask;
float bkgWeapDz = -uWeaponSwing * 0.38 * bkgWeaponMask;
float bkgWeapDx = max(0.0, -uWeaponSwing) * 0.52 * bkgWeaponMask;

// Boxer & Claw Punch + Guard Brace deformation
float bkgArmYMask = smoothstep(uArmMinY, uArmMinY + 0.18, bkgNormPos.y)
  * (1.0 - smoothstep(uArmMaxY - 0.18, uArmMaxY + 0.15, bkgNormPos.y));
float bkgLeftArmMask = smoothstep(-uArmMinX, -uArmMinX - 0.35, bkgNormPos.x) * bkgArmYMask;
float bkgRightArmMask = smoothstep(uArmMinX, uArmMinX + 0.35, bkgNormPos.x) * bkgArmYMask;
float bkgGuardFwd = uGuardPose * (bkgLeftArmMask + bkgRightArmMask);
float bkgPunchDz = uLeftPunch * 1.18 * bkgLeftArmMask + uRightPunch * 1.18 * bkgRightArmMask + bkgGuardFwd * 0.32;
float bkgPunchDx = uLeftPunch * 0.26 * bkgLeftArmMask - uRightPunch * 0.26 * bkgRightArmMask + (bkgLeftArmMask - bkgRightArmMask) * uGuardPose * 0.18;
float bkgPunchDy = (uLeftPunch * bkgLeftArmMask + uRightPunch * bkgRightArmMask) * 0.18 + bkgGuardFwd * 0.16;

// High Flying Foot Kick deformation (Ingram right leg shoots forward & up)
float bkgKickMask = smoothstep(0.02, 0.14, bkgNormPos.x)
  * smoothstep(0.02, 0.16, bkgNormPos.y)
  * (1.0 - smoothstep(uLegMaxY - 0.18, uLegMaxY + 0.12, bkgNormPos.y));
float bkgKickDz = uKick * 0.96 * bkgKickMask;
float bkgKickDy = uKick * 0.6 * bkgKickMask;

// Weight compression & crouch coiling before explosive dashes or shield braces
float bkgCrouchMask = smoothstep(0.14, 1.45, bkgNormPos.y);
float bkgCrouchDy = -uCrouch * 0.34 * bkgCrouchMask;
float bkgCrouchDz = uCrouch * 0.12 * smoothstep(0.4, 1.8, bkgNormPos.y);

float bkgArmLock = mix(1.0, 1.0 - smoothstep(0.18, 0.30, abs(bkgNormPos.x)), uWingBackOnly);
float bkgBreath = sin(uTime * 3.1) * 0.032 * bkgFootLock * bkgArmLock;
float bkgArchZ = uSpineFlex * smoothstep(0.35, 2.2, bkgNormPos.y) * bkgArmLock;

transformed.x += (bkgDx + bkgTailSway + bkgWeapDx + bkgPunchDx) * bkgInvScale;
transformed.y += (bkgDy + bkgBreath + bkgTailUp + bkgWeapDy + bkgPunchDy + bkgKickDy + bkgCrouchDy) * bkgInvScale;
transformed.z += (bkgDz + bkgArchZ + bkgWeapDz + bkgPunchDz + bkgKickDz + bkgCrouchDz) * bkgInvScale;`,
          );
      };
      mat.needsUpdate = true;
      clonedMaterials.push(mat);
      return mat;
    });

    mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
  });

  return { uniforms, materials: clonedMaterials };
}

const INGRAM_BONE = {
  HIPS: 0,
  SPINE: 1,
  CHEST: 2,
  HEAD: 3,
  ARM_L_UPPER: 4,
  ARM_L_FORE: 5,
  ARM_R_UPPER: 6,
  ARM_R_FORE: 7,
  WING_L_ROOT: 8,
  WING_L_MID: 9,
  WING_L_TIP: 10,
  WING_R_ROOT: 11,
  WING_R_MID: 12,
  WING_R_TIP: 13,
  LEG_L: 14,
  KNEE_L: 15,
  LEG_R: 16,
  KNEE_R: 17,
  COAT_TAIL: 18,
} as const;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smoothstep01 = (edge0: number, edge1: number, x: number) => {
  const t = clamp01((x - edge0) / (edge1 - edge0 || 1));
  return t * t * (3 - 2 * t);
};

function prepareMasterIngramSkinGeometry(obj: THREE.Group): void {
  obj.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const geom = mesh.geometry;
    const pos = geom.attributes.position;
    const uv = geom.attributes.uv;
    if (!pos) return;

    const vertCount = pos.count;
    const triCount = Math.floor(vertCount / 3);
    const parent = new Int32Array(triCount);
    for (let i = 0; i < triCount; i++) parent[i] = i;
    const find = (x: number): number => {
      let r = x;
      while (parent[r] !== r) r = parent[r];
      while (parent[x] !== r) {
        const next = parent[x];
        parent[x] = r;
        x = next;
      }
      return r;
    };
    const unite = (a: number, b: number) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    };

    const posKey = (i: number) =>
      `${Math.round(pos.getX(i) * 10)},${Math.round(pos.getY(i) * 10)},${Math.round(pos.getZ(i) * 10)}`;

    const keyToTri = new Map<string, number>();
    for (let t = 0; t < triCount; t++) {
      for (let k = 0; k < 3; k++) {
        const key = posKey(t * 3 + k);
        const existing = keyToTri.get(key);
        if (existing !== undefined) {
          unite(t, existing);
        } else {
          keyToTri.set(key, t);
        }
      }
    }

    interface CompBounds {
      xMin: number;
      xMax: number;
      yMin: number;
      yMax: number;
      zMin: number;
      zMax: number;
      xSum: number;
      count: number;
      role: 'HEAD' | 'THIGH_L' | 'THIGH_R' | 'SHIN_L' | 'SHIN_R' | 'BODY';
    }
    const compMap = new Map<number, CompBounds>();
    const featherKeys = new Set<string>();

    for (let t = 0; t < triCount; t++) {
      const r = find(t);
      let cb = compMap.get(r);
      if (!cb) {
        cb = {
          xMin: 1e9,
          xMax: -1e9,
          yMin: 1e9,
          yMax: -1e9,
          zMin: 1e9,
          zMax: -1e9,
          xSum: 0,
          count: 0,
          role: 'BODY',
        };
        compMap.set(r, cb);
      }

      let isFeatherTri = Boolean(uv);
      for (let k = 0; k < 3; k++) {
        const vi = t * 3 + k;
        const x = pos.getX(vi);
        const y = pos.getY(vi);
        const z = pos.getZ(vi);
        cb.xMin = Math.min(cb.xMin, x);
        cb.xMax = Math.max(cb.xMax, x);
        cb.yMin = Math.min(cb.yMin, y);
        cb.yMax = Math.max(cb.yMax, y);
        cb.zMin = Math.min(cb.zMin, z);
        cb.zMax = Math.max(cb.zMax, z);
        cb.xSum += x;
        cb.count++;
        if (uv) {
          const u = uv.getX(vi);
          const v = uv.getY(vi);
          if (!(u < 0.255 && v > 0.3 && z < 65 && y < 1450)) {
            isFeatherTri = false;
          }
        }
      }
      if (isFeatherTri) {
        for (let k = 0; k < 3; k++) {
          featherKeys.add(posKey(t * 3 + k));
        }
      }
    }

    for (const cb of compMap.values()) {
      const maxAbsX = Math.max(Math.abs(cb.xMin), Math.abs(cb.xMax));
      const cx = cb.xSum / Math.max(1, cb.count);
      if (cb.yMin >= 1380 && maxAbsX < 150) {
        cb.role = 'HEAD';
      } else if (cb.yMax <= 710 && cb.zMin > -25) {
        if (cb.yMax <= 280) {
          cb.role = cx < 0 ? 'SHIN_L' : 'SHIN_R';
        } else {
          cb.role = cx < 0 ? 'THIGH_L' : 'THIGH_R';
        }
      }
    }

    const skinIndices = new Uint16Array(vertCount * 4);
    const skinWeights = new Float32Array(vertCount * 4);
    const cachedWeights = new Map<string, [number[], number[]]>();

    const writeWeights = (vi: number, pairs: Array<[number, number]>) => {
      const sorted = pairs
        .filter(([, w]) => w > 0.0001)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4);
      let sum = 0;
      for (const [, w] of sorted) sum += w;
      if (sum <= 0) {
        sorted.push([INGRAM_BONE.HIPS, 1]);
        sum = 1;
      }
      const idxs = [0, 0, 0, 0];
      const wts = [0, 0, 0, 0];
      for (let j = 0; j < sorted.length; j++) {
        idxs[j] = sorted[j][0];
        wts[j] = sorted[j][1] / sum;
      }
      for (let j = 0; j < 4; j++) {
        skinIndices[vi * 4 + j] = idxs[j];
        skinWeights[vi * 4 + j] = wts[j];
      }
      return [idxs, wts] as [number[], number[]];
    };

    for (let t = 0; t < triCount; t++) {
      const comp = compMap.get(find(t))!;
      for (let k = 0; k < 3; k++) {
        const vi = t * 3 + k;
        if (comp.role === 'HEAD') {
          writeWeights(vi, [[INGRAM_BONE.HEAD, 1]]);
          continue;
        }
        if (comp.role === 'THIGH_L') {
          writeWeights(vi, [[INGRAM_BONE.LEG_L, 1]]);
          continue;
        }
        if (comp.role === 'THIGH_R') {
          writeWeights(vi, [[INGRAM_BONE.LEG_R, 1]]);
          continue;
        }
        if (comp.role === 'SHIN_L') {
          writeWeights(vi, [[INGRAM_BONE.KNEE_L, 1]]);
          continue;
        }
        if (comp.role === 'SHIN_R') {
          writeWeights(vi, [[INGRAM_BONE.KNEE_R, 1]]);
          continue;
        }

        const key = posKey(vi);
        const cached = cachedWeights.get(key);
        if (cached) {
          for (let j = 0; j < 4; j++) {
            skinIndices[vi * 4 + j] = cached[0][j];
            skinWeights[vi * 4 + j] = cached[1][j];
          }
          continue;
        }

        const x = pos.getX(vi);
        const y = pos.getY(vi);
        const z = pos.getZ(vi);
        const ax = Math.abs(x);

        let result: [number[], number[]];
        if (featherKeys.has(key) || (z < -170 && y < 1450)) {
          if (ax < 18 || y > 1385) {
            result = writeWeights(vi, [[INGRAM_BONE.CHEST, 1]]);
          } else {
            const isLeft = x < 0;
            const bRoot = isLeft ? INGRAM_BONE.WING_L_ROOT : INGRAM_BONE.WING_R_ROOT;
            const bMid = isLeft ? INGRAM_BONE.WING_L_MID : INGRAM_BONE.WING_R_MID;
            const bTip = isLeft ? INGRAM_BONE.WING_L_TIP : INGRAM_BONE.WING_R_TIP;
            const span = clamp01((1420 - y) / 1274);
            const anchorChest = 1 - smoothstep01(1385, 1310, y);
            const wRoot = Math.max(0, 1 - span * 2.15) * (1 - anchorChest);
            const wMid = Math.max(0, 1 - Math.abs(span - 0.5) * 2.1) * (1 - anchorChest);
            const wTip = Math.max(0, (span - 0.45) * 1.95) * (1 - anchorChest);
            result = writeWeights(vi, [
              [INGRAM_BONE.CHEST, anchorChest],
              [bRoot, wRoot],
              [bMid, wMid],
              [bTip, wTip],
            ]);
          }
        } else if (ax > 135 && y > 880 && z > 15) {
          const isLeft = x < 0;
          const bUpper = isLeft ? INGRAM_BONE.ARM_L_UPPER : INGRAM_BONE.ARM_R_UPPER;
          const bFore = isLeft ? INGRAM_BONE.ARM_L_FORE : INGRAM_BONE.ARM_R_FORE;
          const armFactor = smoothstep01(135, 215, ax);
          const foreFactor = smoothstep01(345, 435, ax);
          result = writeWeights(vi, [
            [INGRAM_BONE.CHEST, 1 - armFactor],
            [bUpper, armFactor * (1 - foreFactor)],
            [bFore, armFactor * foreFactor],
          ]);
        } else if (y > 1380 && ax < 140) {
          const headFactor = smoothstep01(1380, 1445, y);
          result = writeWeights(vi, [
            [INGRAM_BONE.CHEST, 1 - headFactor],
            [INGRAM_BONE.HEAD, headFactor],
          ]);
        } else if (y < 680 && z < 45) {
          const coatFactor = smoothstep01(680, 520, y) * smoothstep01(45, -15, z);
          result = writeWeights(vi, [
            [INGRAM_BONE.HIPS, 1 - coatFactor],
            [INGRAM_BONE.COAT_TAIL, coatFactor],
          ]);
        } else {
          const wChest = smoothstep01(950, 1180, y);
          const wHips = 1 - smoothstep01(700, 880, y);
          const wSpine = Math.max(0.001, 1 - wChest - wHips);
          result = writeWeights(vi, [
            [INGRAM_BONE.HIPS, wHips],
            [INGRAM_BONE.SPINE, wSpine],
            [INGRAM_BONE.CHEST, wChest],
          ]);
        }
        cachedWeights.set(key, result);
      }
    }

    geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    mesh.userData.ingramSkinned = true;
  });
}

function buildMasterIngramSkinnedInstance(
  group: THREE.Group,
  elementColorHex: number,
): {
  bones: THREE.Bone[];
  materials: THREE.Material[];
} {
  const materials: THREE.Material[] = [];
  const bones: THREE.Bone[] = [];

  const mkBone = (name: string, x: number, y: number, z: number, parent?: THREE.Bone) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    if (parent) parent.add(b);
    bones.push(b);
    return b;
  };

  // Coordinates are in raw OBJ space; parent model wrapper handles world scaling & grounding
  const hips = mkBone('Hips', 0, 680, 110); // 0
  const spine = mkBone('Spine', 0, 200, 5, hips); // 1 (0, 880, 115)
  const chest = mkBone('Chest', 0, 300, 5, spine); // 2 (0, 1180, 120)
  mkBone('Head', 0, 250, 10, chest); // 3 (0, 1430, 130)

  const armLU = mkBone('Arm_L_Upper', -145, 160, 0, chest); // 4 (-145, 1340, 120)
  mkBone('Arm_L_Fore', -240, -150, 0, armLU); // 5 (-385, 1190, 120)
  const armRU = mkBone('Arm_R_Upper', 145, 160, 0, chest); // 6 (145, 1340, 120)
  mkBone('Arm_R_Fore', 240, -150, 0, armRU); // 7 (385, 1190, 120)

  const wingLR = mkBone('Wing_L_Root', -52, 210, -72, chest); // 8 (-52, 1390, 48)
  const wingLM = mkBone('Wing_L_Mid', -98, -430, -188, wingLR); // 9 (-150, 960, -140)
  mkBone('Wing_L_Tip', -160, -480, -170, wingLM); // 10 (-310, 480, -310)

  const wingRR = mkBone('Wing_R_Root', 52, 210, -72, chest); // 11 (52, 1390, 48)
  const wingRM = mkBone('Wing_R_Mid', 98, -430, -188, wingRR); // 12 (150, 960, -140)
  mkBone('Wing_R_Tip', 160, -480, -170, wingRM); // 13 (310, 480, -310)

  const legL = mkBone('Leg_L', -125, -60, 0, hips); // 14 (-125, 620, 110)
  mkBone('Knee_L', -20, -370, -5, legL); // 15 (-145, 250, 105)
  const legR = mkBone('Leg_R', 125, -60, 0, hips); // 16 (125, 620, 110)
  mkBone('Knee_R', 20, -370, -5, legR); // 17 (145, 250, 105)

  mkBone('Coat_Tail', 0, -60, -130, hips); // 18 (0, 620, -20)

  let targetMesh: THREE.Mesh | null = null;
  group.traverse((child) => {
    if (!targetMesh && (child as THREE.Mesh).isMesh && child.userData.ingramSkinned) {
      targetMesh = child as THREE.Mesh;
    }
  });

  if (targetMesh) {
    const mesh = targetMesh as THREE.Mesh;
    const srcMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clonedMats = srcMats.map((m) => {
      if (!m) return m;
      const cloned = m.clone();
      const phong = cloned as THREE.MeshPhongMaterial;
      if ('emissive' in phong && phong.emissive) {
        phong.emissive.setHex(elementColorHex);
        phong.emissiveIntensity = 0.03;
      }
      return cloned;
    });
    for (const m of clonedMats) {
      if (m) materials.push(m);
    }

    const skinned = new THREE.SkinnedMesh(
      mesh.geometry,
      Array.isArray(mesh.material) ? clonedMats : clonedMats[0],
    );
    skinned.name = mesh.name || 'Master_Ingram_Skinned';
    skinned.position.copy(mesh.position);
    skinned.rotation.copy(mesh.rotation);
    skinned.scale.copy(mesh.scale);
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.frustumCulled = false;

    const parent = mesh.parent;
    if (parent) {
      parent.add(skinned);
      parent.remove(mesh);
    }

    skinned.add(hips);
    skinned.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);
    skinned.bind(skeleton);
  }

  return { bones, materials };
}

function prepareCosmicIngramSkinGeometry(obj: THREE.Group): void {
  obj.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const geom = mesh.geometry;
    const pos = geom.attributes.position;
    if (!pos) return;

    const vertCount = pos.count;
    const triCount = Math.floor(vertCount / 3);
    const parent = new Int32Array(triCount);
    for (let i = 0; i < triCount; i++) parent[i] = i;
    const find = (x: number): number => {
      let r = x;
      while (parent[r] !== r) r = parent[r];
      while (parent[x] !== r) {
        const next = parent[x];
        parent[x] = r;
        x = next;
      }
      return r;
    };
    const unite = (a: number, b: number) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    };

    const posKey = (i: number) =>
      `${Math.round(pos.getX(i) * 10)},${Math.round(pos.getY(i) * 10)},${Math.round(pos.getZ(i) * 10)}`;

    const keyToTri = new Map<string, number>();
    for (let t = 0; t < triCount; t++) {
      for (let k = 0; k < 3; k++) {
        const key = posKey(t * 3 + k);
        const existing = keyToTri.get(key);
        if (existing !== undefined) {
          unite(t, existing);
        } else {
          keyToTri.set(key, t);
        }
      }
    }

    interface CompInfo {
      zMin: number;
      xSum: number;
      count: number;
      role: 'WING_L' | 'WING_R' | 'TAIL_PLUME' | 'BODY';
    }
    const compMap = new Map<number, CompInfo>();

    for (let t = 0; t < triCount; t++) {
      const r = find(t);
      let cb = compMap.get(r);
      if (!cb) {
        cb = { zMin: 1e9, xSum: 0, count: 0, role: 'BODY' };
        compMap.set(r, cb);
      }
      for (let k = 0; k < 3; k++) {
        const vi = t * 3 + k;
        cb.zMin = Math.min(cb.zMin, pos.getZ(vi));
        cb.xSum += pos.getX(vi);
        cb.count++;
      }
    }

    for (const cb of compMap.values()) {
      const cx = cb.xSum / Math.max(1, cb.count);
      if (cb.count <= 45 * 3 && Math.abs(cx) > 20 && cb.zMin < -300) {
        cb.role = cx < 0 ? 'WING_L' : 'WING_R';
      } else if (cb.count <= 100 * 3 && cb.zMin < -300) {
        cb.role = 'TAIL_PLUME';
      }
    }

    const skinIndices = new Uint16Array(vertCount * 4);
    const skinWeights = new Float32Array(vertCount * 4);
    const cachedWeights = new Map<string, [number[], number[]]>();

    const writeWeights = (vi: number, pairs: Array<[number, number]>) => {
      const sorted = pairs
        .filter(([, w]) => w > 0.0001)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4);
      let sum = 0;
      for (const [, w] of sorted) sum += w;
      if (sum <= 0) {
        sorted.push([INGRAM_BONE.HIPS, 1]);
        sum = 1;
      }
      const idxs = [0, 0, 0, 0];
      const wts = [0, 0, 0, 0];
      for (let j = 0; j < sorted.length; j++) {
        idxs[j] = sorted[j][0];
        wts[j] = sorted[j][1] / sum;
      }
      for (let j = 0; j < 4; j++) {
        skinIndices[vi * 4 + j] = idxs[j];
        skinWeights[vi * 4 + j] = wts[j];
      }
      return [idxs, wts] as [number[], number[]];
    };

    for (let t = 0; t < triCount; t++) {
      const comp = compMap.get(find(t))!;
      for (let k = 0; k < 3; k++) {
        const vi = t * 3 + k;
        const x = pos.getX(vi);
        const y = pos.getY(vi);
        const z = pos.getZ(vi);

        if (comp.role === 'WING_L' || comp.role === 'WING_R') {
          const isLeft = comp.role === 'WING_L';
          const bRoot = isLeft ? INGRAM_BONE.WING_L_ROOT : INGRAM_BONE.WING_R_ROOT;
          const bMid = isLeft ? INGRAM_BONE.WING_L_MID : INGRAM_BONE.WING_R_MID;
          const bTip = isLeft ? INGRAM_BONE.WING_L_TIP : INGRAM_BONE.WING_R_TIP;
          const span = clamp01((20 - z) / 1600);
          const wRoot = Math.max(0.001, 1 - span * 2.05);
          const wMid = Math.max(0, 1 - Math.abs(span - 0.5) * 2.1);
          const wTip = Math.max(0, (span - 0.45) * 1.95);
          writeWeights(vi, [
            [bRoot, wRoot],
            [bMid, wMid],
            [bTip, wTip],
          ]);
          continue;
        }

        if (comp.role === 'TAIL_PLUME') {
          const tailFactor = smoothstep01(-60, -280, z);
          const wChest = smoothstep01(900, 1140, y);
          const wHips = 1 - smoothstep01(700, 860, y);
          const wSpine = Math.max(0.001, 1 - wChest - wHips);
          writeWeights(vi, [
            [INGRAM_BONE.COAT_TAIL, tailFactor],
            [INGRAM_BONE.HIPS, wHips * (1 - tailFactor)],
            [INGRAM_BONE.SPINE, wSpine * (1 - tailFactor)],
            [INGRAM_BONE.CHEST, wChest * (1 - tailFactor)],
          ]);
          continue;
        }

        const key = posKey(vi);
        const cached = cachedWeights.get(key);
        if (cached) {
          for (let j = 0; j < 4; j++) {
            skinIndices[vi * 4 + j] = cached[0][j];
            skinWeights[vi * 4 + j] = cached[1][j];
          }
          continue;
        }

        const ax = Math.abs(x);
        let result: [number[], number[]];

        if (z < -200 && y < 700) {
          const tailFactor = smoothstep01(-180, -320, z);
          result = writeWeights(vi, [
            [INGRAM_BONE.HIPS, 1 - tailFactor],
            [INGRAM_BONE.COAT_TAIL, tailFactor],
          ]);
        } else if (ax > 160 && y > 710 && z > -170) {
          const isLeft = x < 0;
          const bUpper = isLeft ? INGRAM_BONE.ARM_L_UPPER : INGRAM_BONE.ARM_R_UPPER;
          const bFore = isLeft ? INGRAM_BONE.ARM_L_FORE : INGRAM_BONE.ARM_R_FORE;
          const armFactor = smoothstep01(160, 225, ax) * smoothstep01(710, 805, y);
          const foreFactor = smoothstep01(340, 425, ax);
          result = writeWeights(vi, [
            [INGRAM_BONE.CHEST, 1 - armFactor],
            [bUpper, armFactor * (1 - foreFactor)],
            [bFore, armFactor * foreFactor],
          ]);
        } else if (y > 1410 && ax < 125 && z > -180) {
          const headFactor = smoothstep01(1410, 1465, y);
          result = writeWeights(vi, [
            [INGRAM_BONE.CHEST, 1 - headFactor],
            [INGRAM_BONE.HEAD, headFactor],
          ]);
        } else if (y < 680 && z >= -220) {
          const isLeft = x < 0;
          const bLeg = isLeft ? INGRAM_BONE.LEG_L : INGRAM_BONE.LEG_R;
          const bKnee = isLeft ? INGRAM_BONE.KNEE_L : INGRAM_BONE.KNEE_R;
          const hipLock = clamp01(
            smoothstep01(530, 665, y) +
              (1 - smoothstep01(20, 55, ax)) * smoothstep01(480, 560, y),
          );
          const legFactor = 1 - hipLock;
          const kneeFactor = smoothstep01(330, 235, y);
          result = writeWeights(vi, [
            [INGRAM_BONE.HIPS, hipLock],
            [bLeg, legFactor * (1 - kneeFactor)],
            [bKnee, legFactor * kneeFactor],
          ]);
        } else {
          const wChest = smoothstep01(940, 1160, y);
          const wHips = 1 - smoothstep01(680, 880, y);
          const wSpine = Math.max(0.001, 1 - wChest - wHips);
          result = writeWeights(vi, [
            [INGRAM_BONE.HIPS, wHips],
            [INGRAM_BONE.SPINE, wSpine],
            [INGRAM_BONE.CHEST, wChest],
          ]);
        }

        cachedWeights.set(key, result);
      }
    }

    geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    mesh.userData.cosmicIngramSkinned = true;
  });
}

function buildCosmicIngramSkinnedInstance(
  group: THREE.Group,
  elementColorHex: number,
): {
  bones: THREE.Bone[];
  materials: THREE.Material[];
} {
  const materials: THREE.Material[] = [];
  const bones: THREE.Bone[] = [];

  const mkBone = (name: string, x: number, y: number, z: number, parent?: THREE.Bone) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    if (parent) parent.add(b);
    bones.push(b);
    return b;
  };

  // Raw OBJ space anchors matching Cosmic Ingram's proportions
  const hips = mkBone('Hips', 0, 640, 20); // 0
  const spine = mkBone('Spine', 0, 220, 0, hips); // 1 (0, 860, 20)
  const chest = mkBone('Chest', 0, 300, 10, spine); // 2 (0, 1160, 30)
  mkBone('Head', 0, 290, 20, chest); // 3 (0, 1450, 50)

  const armLU = mkBone('Arm_L_Upper', -180, 180, 10, chest); // 4 (-180, 1340, 40)
  mkBone('Arm_L_Fore', -200, -190, 20, armLU); // 5 (-380, 1150, 60)
  const armRU = mkBone('Arm_R_Upper', 180, 180, 10, chest); // 6 (180, 1340, 40)
  mkBone('Arm_R_Fore', 200, -190, 20, armRU); // 7 (380, 1150, 60)

  const wingLR = mkBone('Wing_L_Root', -55, 160, -45, chest); // 8 (-55, 1320, -15)
  const wingLM = mkBone('Wing_L_Mid', -30, 0, -540, wingLR); // 9 (-85, 1320, -555)
  mkBone('Wing_L_Tip', -30, 0, -540, wingLM); // 10 (-115, 1320, -1095)

  const wingRR = mkBone('Wing_R_Root', 55, 160, -45, chest); // 11 (55, 1320, -15)
  const wingRM = mkBone('Wing_R_Mid', 30, 0, -540, wingRR); // 12 (85, 1320, -555)
  mkBone('Wing_R_Tip', 30, 0, -540, wingRM); // 13 (115, 1320, -1095)

  const legL = mkBone('Leg_L', -145, -40, 5, hips); // 14 (-145, 600, 25)
  mkBone('Knee_L', 0, -320, -5, legL); // 15 (-145, 280, 20)
  const legR = mkBone('Leg_R', 145, -40, 5, hips); // 16 (145, 600, 25)
  mkBone('Knee_R', 0, -320, -5, legR); // 17 (145, 280, 20)

  mkBone('Coat_Tail', 0, -60, -140, hips); // 18 (0, 580, -120)

  let targetMesh: THREE.Mesh | null = null;
  group.traverse((child) => {
    if (!targetMesh && (child as THREE.Mesh).isMesh && child.userData.cosmicIngramSkinned) {
      targetMesh = child as THREE.Mesh;
    }
  });

  if (targetMesh) {
    const mesh = targetMesh as THREE.Mesh;
    const srcMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clonedMats = srcMats.map((m) => {
      if (!m) return m;
      const cloned = m.clone();
      const phong = cloned as THREE.MeshPhongMaterial;
      if ('emissive' in phong && phong.emissive) {
        phong.emissive.setHex(elementColorHex);
        phong.emissiveIntensity = 0.04;
      }
      return cloned;
    });
    for (const m of clonedMats) {
      if (m) materials.push(m);
    }

    const skinned = new THREE.SkinnedMesh(
      mesh.geometry,
      Array.isArray(mesh.material) ? clonedMats : clonedMats[0],
    );
    skinned.name = mesh.name || 'Cosmic_Ingram_Skinned';
    skinned.position.copy(mesh.position);
    skinned.rotation.copy(mesh.rotation);
    skinned.scale.copy(mesh.scale);
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.frustumCulled = false;

    const parent = mesh.parent;
    if (parent) {
      parent.add(skinned);
      parent.remove(mesh);
    }

    skinned.add(hips);
    skinned.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);
    skinned.bind(skeleton);
  }

  return { bones, materials };
}

const MAXUS_BONE = {
  ROOT: 0,
  SPINE: 1,
  CHEST: 2,
  HEAD: 3,
  ARM_L_UPPER: 4,
  ARM_L_FORE: 5,
  ARM_R_UPPER: 6,
  ARM_R_FORE: 7,
  CANNON_L: 8,
  CANNON_R: 9,
  LEG_L: 10,
  FOOT_L: 11,
  LEG_R: 12,
  FOOT_R: 13,
  TAIL_1: 14,
  TAIL_2: 15,
  TAIL_3: 16,
} as const;

function prepareMaxusDragonoidSkinGeometry(obj: THREE.Group): void {
  obj.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const geom = mesh.geometry;
    const pos = geom.attributes.position;
    if (!pos) return;

    const vertCount = pos.count;
    const triCount = Math.floor(vertCount / 3);
    const parent = new Int32Array(triCount);
    for (let i = 0; i < triCount; i++) parent[i] = i;
    const find = (x: number): number => {
      let r = x;
      while (parent[r] !== r) r = parent[r];
      while (parent[x] !== r) {
        const next = parent[x];
        parent[x] = r;
        x = next;
      }
      return r;
    };
    const unite = (a: number, b: number) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    };

    const posKey = (i: number) =>
      `${Math.round(pos.getX(i) * 10)},${Math.round(pos.getY(i) * 10)},${Math.round(pos.getZ(i) * 10)}`;

    const keyToTri = new Map<string, number>();
    for (let t = 0; t < triCount; t++) {
      for (let k = 0; k < 3; k++) {
        const key = posKey(t * 3 + k);
        const existing = keyToTri.get(key);
        if (existing !== undefined) {
          unite(t, existing);
        } else {
          keyToTri.set(key, t);
        }
      }
    }

    interface CompStats {
      xSum: number;
      ySum: number;
      zSum: number;
      count: number;
      rigidBone: number | null;
    }
    const compMap = new Map<number, CompStats>();
    for (let t = 0; t < triCount; t++) {
      const r = find(t);
      let cb = compMap.get(r);
      if (!cb) {
        cb = { xSum: 0, ySum: 0, zSum: 0, count: 0, rigidBone: null };
        compMap.set(r, cb);
      }
      for (let k = 0; k < 3; k++) {
        const vi = t * 3 + k;
        cb.xSum += pos.getX(vi);
        cb.ySum += pos.getY(vi);
        cb.zSum += pos.getZ(vi);
        cb.count++;
      }
    }

    for (const cb of compMap.values()) {
      if (cb.count >= 400 * 3) continue; // Main body/tail mesh uses smooth per-vertex skinning
      const cx = cb.xSum / Math.max(1, cb.count);
      const cy = cb.ySum / Math.max(1, cb.count);
      const cz = cb.zSum / Math.max(1, cb.count);
      const acx = Math.abs(cx);

      if (acx > 260 && cy > 1250 && cz < -110) {
        cb.rigidBone = cx < 0 ? MAXUS_BONE.CANNON_L : MAXUS_BONE.CANNON_R;
      } else if (acx > 720 && cy > 500 && cy < 1360) {
        cb.rigidBone = cx < 0 ? MAXUS_BONE.ARM_L_FORE : MAXUS_BONE.ARM_R_FORE;
      } else if (acx > 300 && cy >= 520 && cy < 1420) {
        cb.rigidBone = cx < 0 ? MAXUS_BONE.ARM_L_UPPER : MAXUS_BONE.ARM_R_UPPER;
      } else if (cy < 280 && acx > 200 && cz > -360) {
        cb.rigidBone = cx < 0 ? MAXUS_BONE.FOOT_L : MAXUS_BONE.FOOT_R;
      } else if (cy < 620 && acx > 140 && cz > -360) {
        cb.rigidBone = cx < 0 ? MAXUS_BONE.LEG_L : MAXUS_BONE.LEG_R;
      } else if (cy > 1380 && acx < 280 && cz > -280) {
        cb.rigidBone = MAXUS_BONE.HEAD;
      } else if (cz < -380 && cy < 1050) {
        cb.rigidBone =
          cz < -1250
            ? MAXUS_BONE.TAIL_3
            : cz < -750
              ? MAXUS_BONE.TAIL_2
              : MAXUS_BONE.TAIL_1;
      } else {
        cb.rigidBone =
          cy > 950
            ? MAXUS_BONE.CHEST
            : cy > 560
              ? MAXUS_BONE.SPINE
              : MAXUS_BONE.ROOT;
      }
    }

    const skinIndices = new Uint16Array(vertCount * 4);
    const skinWeights = new Float32Array(vertCount * 4);
    const cachedWeights = new Map<string, [number[], number[]]>();

    const writeWeights = (vi: number, pairs: Array<[number, number]>) => {
      const sorted = pairs
        .filter(([, w]) => w > 0.0001)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4);
      let sum = 0;
      for (const [, w] of sorted) sum += w;
      if (sum <= 0) {
        sorted.push([MAXUS_BONE.ROOT, 1]);
        sum = 1;
      }
      const idxs = [0, 0, 0, 0];
      const wts = [0, 0, 0, 0];
      for (let j = 0; j < sorted.length; j++) {
        idxs[j] = sorted[j][0];
        wts[j] = sorted[j][1] / sum;
      }
      for (let j = 0; j < 4; j++) {
        skinIndices[vi * 4 + j] = idxs[j];
        skinWeights[vi * 4 + j] = wts[j];
      }
      return [idxs, wts] as [number[], number[]];
    };

    for (let t = 0; t < triCount; t++) {
      const comp = compMap.get(find(t))!;
      for (let k = 0; k < 3; k++) {
        const vi = t * 3 + k;
        if (comp.rigidBone !== null) {
          writeWeights(vi, [[comp.rigidBone, 1]]);
          continue;
        }

        const key = posKey(vi);
        const cached = cachedWeights.get(key);
        if (cached) {
          for (let j = 0; j < 4; j++) {
            skinIndices[vi * 4 + j] = cached[0][j];
            skinWeights[vi * 4 + j] = cached[1][j];
          }
          continue;
        }

        const x = pos.getX(vi);
        const y = pos.getY(vi);
        const z = pos.getZ(vi);
        const ax = Math.abs(x);
        let result: [number[], number[]];

        if (z < -260 && y < 1100) {
          const span = clamp01((-260 - z) / 1600);
          const wRoot = 1 - smoothstep01(-240, -450, z);
          const wT1 = Math.max(0, 1 - span * 2.1) * (1 - wRoot);
          const wT2 = Math.max(0, 1 - Math.abs(span - 0.5) * 2.1) * (1 - wRoot);
          const wT3 = Math.max(0, (span - 0.45) * 1.95) * (1 - wRoot);
          result = writeWeights(vi, [
            [MAXUS_BONE.ROOT, wRoot],
            [MAXUS_BONE.TAIL_1, wT1],
            [MAXUS_BONE.TAIL_2, wT2],
            [MAXUS_BONE.TAIL_3, wT3],
          ]);
        } else if (y > 1380 && ax < 240 && z > -240) {
          const headF = smoothstep01(1380, 1480, y);
          result = writeWeights(vi, [
            [MAXUS_BONE.CHEST, 1 - headF],
            [MAXUS_BONE.HEAD, headF],
          ]);
        } else if (ax > 300 && y >= 650 && z > -320) {
          const isLeft = x < 0;
          const bUpper = isLeft ? MAXUS_BONE.ARM_L_UPPER : MAXUS_BONE.ARM_R_UPPER;
          const bFore = isLeft ? MAXUS_BONE.ARM_L_FORE : MAXUS_BONE.ARM_R_FORE;
          const armF = smoothstep01(300, 420, ax);
          const foreF = smoothstep01(680, 820, ax);
          result = writeWeights(vi, [
            [MAXUS_BONE.CHEST, 1 - armF],
            [bUpper, armF * (1 - foreF)],
            [bFore, armF * foreF],
          ]);
        } else if (ax > 200 && y < 650 && z > -340) {
          const isLeft = x < 0;
          const bLeg = isLeft ? MAXUS_BONE.LEG_L : MAXUS_BONE.LEG_R;
          const bFoot = isLeft ? MAXUS_BONE.FOOT_L : MAXUS_BONE.FOOT_R;
          const legF = smoothstep01(180, 310, ax) * (1 - smoothstep01(480, 640, y));
          const footF = smoothstep01(280, 160, y);
          result = writeWeights(vi, [
            [MAXUS_BONE.ROOT, 1 - legF],
            [bLeg, legF * (1 - footF)],
            [bFoot, legF * footF],
          ]);
        } else {
          const wChest = smoothstep01(900, 1140, y);
          const wRoot = 1 - smoothstep01(520, 740, y);
          const wSpine = Math.max(0.001, 1 - wChest - wRoot);
          result = writeWeights(vi, [
            [MAXUS_BONE.ROOT, wRoot],
            [MAXUS_BONE.SPINE, wSpine],
            [MAXUS_BONE.CHEST, wChest],
          ]);
        }

        cachedWeights.set(key, result);
      }
    }

    geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    mesh.userData.maxusDragonoidSkinned = true;
  });
}

function buildMaxusDragonoidSkinnedInstance(
  group: THREE.Group,
  elementColorHex: number,
): {
  bones: THREE.Bone[];
  materials: THREE.Material[];
} {
  const materials: THREE.Material[] = [];
  const bones: THREE.Bone[] = [];

  const mkBone = (name: string, x: number, y: number, z: number, parent?: THREE.Bone) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    if (parent) parent.add(b);
    bones.push(b);
    return b;
  };

  const rootBone = mkBone('Root', 0, 480, 0); // 0
  const spine = mkBone('Spine', 0, 320, 0, rootBone); // 1 (0, 800, 0)
  const chest = mkBone('Chest', 0, 340, 0, spine); // 2 (0, 1140, 0)
  mkBone('Head', 0, 320, 40, chest); // 3 (0, 1460, 40)

  const armLU = mkBone('Arm_L_Upper', -380, 120, -40, chest); // 4 (-380, 1260, -40)
  mkBone('Arm_L_Fore', -440, -280, 40, armLU); // 5 (-820, 980, 0)
  const armRU = mkBone('Arm_R_Upper', 380, 120, -40, chest); // 6 (380, 1260, -40)
  mkBone('Arm_R_Fore', 440, -280, 40, armRU); // 7 (820, 980, 0)

  mkBone('Cannon_L', -500, 320, -220, chest); // 8 (-500, 1460, -220)
  mkBone('Cannon_R', 500, 320, -220, chest); // 9 (500, 1460, -220)

  const legL = mkBone('Leg_L', -360, -80, 20, rootBone); // 10 (-360, 400, 20)
  mkBone('Foot_L', -160, -320, 60, legL); // 11 (-520, 80, 80)
  const legR = mkBone('Leg_R', 360, -80, 20, rootBone); // 12 (360, 400, 20)
  mkBone('Foot_R', 160, -320, 60, legR); // 13 (520, 80, 80)

  const tail1 = mkBone('Tail_1', 0, -140, -360, rootBone); // 14 (0, 340, -360)
  const tail2 = mkBone('Tail_2', 0, -120, -640, tail1); // 15 (0, 220, -1000)
  mkBone('Tail_3', 0, -100, -640, tail2); // 16 (0, 120, -1640)

  let targetMesh: THREE.Mesh | null = null;
  group.traverse((child) => {
    if (!targetMesh && (child as THREE.Mesh).isMesh && child.userData.maxusDragonoidSkinned) {
      targetMesh = child as THREE.Mesh;
    }
  });

  if (targetMesh) {
    const mesh = targetMesh as THREE.Mesh;
    const srcMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clonedMats = srcMats.map((m) => {
      if (!m) return m;
      const cloned = m.clone();
      const phong = cloned as THREE.MeshPhongMaterial;
      if ('emissive' in phong && phong.emissive) {
        phong.emissive.setHex(elementColorHex);
        phong.emissiveIntensity = 0.05;
      }
      return cloned;
    });
    for (const m of clonedMats) {
      if (m) materials.push(m);
    }

    const skinned = new THREE.SkinnedMesh(
      mesh.geometry,
      Array.isArray(mesh.material) ? clonedMats : clonedMats[0],
    );
    skinned.name = mesh.name || 'Maxus_Dragonoid_Skinned';
    skinned.position.copy(mesh.position);
    skinned.rotation.copy(mesh.rotation);
    skinned.scale.copy(mesh.scale);
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.frustumCulled = false;

    const parent = mesh.parent;
    if (parent) {
      parent.add(skinned);
      parent.remove(mesh);
    }

    skinned.add(rootBone);
    skinned.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);
    skinned.bind(skeleton);
  }

  return { bones, materials };
}

const PERCIVAL_BONE = {
  PELVIS: 0,
  SPINE: 1,
  CHEST: 2,
  NECK: 3,
  HEAD: 4,
  UPPER_ARM_L: 5,
  FOREARM_L: 6,
  HAND_L: 7,
  UPPER_ARM_R: 8,
  FOREARM_R: 9,
  HAND_R: 10,
  THIGH_L: 11,
  SHIN_L: 12,
  FOOT_L: 13,
  THIGH_R: 14,
  SHIN_R: 15,
  FOOT_R: 16,
  CAPE_ROOT_L: 17,
  CAPE_MID_L: 18,
  CAPE_TIP_L: 19,
  CAPE_ROOT_R: 20,
  CAPE_MID_R: 21,
  CAPE_TIP_R: 22,
} as const;

function preparePercivalSkinGeometry(obj: THREE.Group): void {
  obj.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const geom = mesh.geometry;
    const pos = geom.attributes.position;
    if (!pos) return;

    const vertCount = pos.count;
    const triCount = Math.floor(vertCount / 3);
    const parent = new Int32Array(triCount);
    for (let i = 0; i < triCount; i++) parent[i] = i;
    const find = (x: number): number => {
      let r = x;
      while (parent[r] !== r) r = parent[r];
      while (parent[x] !== r) {
        const next = parent[x];
        parent[x] = r;
        x = next;
      }
      return r;
    };
    const unite = (a: number, b: number) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    };

    const posKey = (i: number) =>
      `${Math.round(pos.getX(i) * 10)},${Math.round(pos.getY(i) * 10)},${Math.round(pos.getZ(i) * 10)}`;

    const keyToTri = new Map<string, number>();
    for (let t = 0; t < triCount; t++) {
      for (let k = 0; k < 3; k++) {
        const key = posKey(t * 3 + k);
        const existing = keyToTri.get(key);
        if (existing !== undefined) {
          unite(t, existing);
        } else {
          keyToTri.set(key, t);
        }
      }
    }

    interface CompStats {
      xSum: number;
      ySum: number;
      zSum: number;
      yMin: number;
      yMax: number;
      zMin: number;
      count: number;
      role: 'CAPE' | 'BODY_SMOOTH' | 'RIGID';
      rigidPairs: Array<[number, number]>;
    }
    const compMap = new Map<number, CompStats>();
    for (let t = 0; t < triCount; t++) {
      const r = find(t);
      let cb = compMap.get(r);
      if (!cb) {
        cb = {
          xSum: 0,
          ySum: 0,
          zSum: 0,
          yMin: 1e9,
          yMax: -1e9,
          zMin: 1e9,
          count: 0,
          role: 'RIGID',
          rigidPairs: [[PERCIVAL_BONE.PELVIS, 1]],
        };
        compMap.set(r, cb);
      }
      for (let k = 0; k < 3; k++) {
        const vi = t * 3 + k;
        const x = pos.getX(vi);
        const y = pos.getY(vi);
        const z = pos.getZ(vi);
        cb.xSum += x;
        cb.ySum += y;
        cb.zSum += z;
        cb.yMin = Math.min(cb.yMin, y);
        cb.yMax = Math.max(cb.yMax, y);
        cb.zMin = Math.min(cb.zMin, z);
        cb.count++;
      }
    }

    for (const cb of compMap.values()) {
      if (cb.zMin < -220 && cb.yMin < 400) {
        cb.role = 'CAPE';
        continue;
      }
      if (cb.count >= 400 * 3) {
        cb.role = 'BODY_SMOOTH';
        continue;
      }
      const cx = cb.xSum / Math.max(1, cb.count);
      const cy = cb.ySum / Math.max(1, cb.count);
      const cz = cb.zSum / Math.max(1, cb.count);
      const acx = Math.abs(cx);

      if (acx > 380 && cy >= 620 && cy <= 960) {
        cb.rigidPairs = [[cx < 0 ? PERCIVAL_BONE.HAND_L : PERCIVAL_BONE.HAND_R, 1]];
      } else if (acx > 315 && cy >= 830 && cy <= 1040) {
        cb.rigidPairs = [[cx < 0 ? PERCIVAL_BONE.UPPER_ARM_L : PERCIVAL_BONE.UPPER_ARM_R, 1]];
      } else if (cy > 1000 && cb.zMin < -30 && cb.yMax > 1200) {
        cb.rigidPairs = [[PERCIVAL_BONE.HEAD, 1]];
      } else if (cy > 1020 && acx >= 125 && acx <= 330) {
        cb.rigidPairs = [
          [PERCIVAL_BONE.CHEST, 0.6],
          [cx < 0 ? PERCIVAL_BONE.UPPER_ARM_L : PERCIVAL_BONE.UPPER_ARM_R, 0.4],
        ];
      } else if (cy < 690 && acx >= 60 && cz > 0) {
        cb.rigidPairs = [[cx < 0 ? PERCIVAL_BONE.THIGH_L : PERCIVAL_BONE.THIGH_R, 1]];
      } else if (cy >= 880) {
        cb.rigidPairs = [[PERCIVAL_BONE.CHEST, 1]];
      } else if (cy >= 760) {
        cb.rigidPairs = [[PERCIVAL_BONE.SPINE, 1]];
      } else {
        cb.rigidPairs = [[PERCIVAL_BONE.PELVIS, 1]];
      }
    }

    const skinIndices = new Uint16Array(vertCount * 4);
    const skinWeights = new Float32Array(vertCount * 4);
    const cachedWeights = new Map<string, [number[], number[]]>();

    const writeWeights = (vi: number, pairs: Array<[number, number]>) => {
      const sorted = pairs
        .filter(([, w]) => w > 0.0001)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4);
      let sum = 0;
      for (const [, w] of sorted) sum += w;
      if (sum <= 0) {
        sorted.push([PERCIVAL_BONE.PELVIS, 1]);
        sum = 1;
      }
      const idxs = [0, 0, 0, 0];
      const wts = [0, 0, 0, 0];
      for (let j = 0; j < sorted.length; j++) {
        idxs[j] = sorted[j][0];
        wts[j] = sorted[j][1] / sum;
      }
      for (let j = 0; j < 4; j++) {
        skinIndices[vi * 4 + j] = idxs[j];
        skinWeights[vi * 4 + j] = wts[j];
      }
      return [idxs, wts] as [number[], number[]];
    };

    for (let t = 0; t < triCount; t++) {
      const comp = compMap.get(find(t))!;
      for (let k = 0; k < 3; k++) {
        const vi = t * 3 + k;
        if (comp.role === 'RIGID') {
          writeWeights(vi, comp.rigidPairs);
          continue;
        }

        const x = pos.getX(vi);
        const y = pos.getY(vi);
        const z = pos.getZ(vi);

        if (comp.role === 'CAPE') {
          // Separate left/right panels blended across center + shoulder collar anchor
          const wx = clamp01((x + 155) / 310);
          const span = clamp01((1030 - y) / 920);
          const anchorChest = 1 - smoothstep01(1030, 935, y);
          const wRoot = Math.max(0.001, 1 - span * 2.0) * (1 - anchorChest);
          const wMid = Math.max(0, 1 - Math.abs(span - 0.5) * 2.0) * (1 - anchorChest);
          const wTip = Math.max(0, (span - 0.5) * 2.0) * (1 - anchorChest);
          writeWeights(vi, [
            [PERCIVAL_BONE.CHEST, anchorChest],
            [PERCIVAL_BONE.CAPE_ROOT_L, (1 - wx) * wRoot],
            [PERCIVAL_BONE.CAPE_ROOT_R, wx * wRoot],
            [PERCIVAL_BONE.CAPE_MID_L, (1 - wx) * wMid],
            [PERCIVAL_BONE.CAPE_MID_R, wx * wMid],
            [PERCIVAL_BONE.CAPE_TIP_L, (1 - wx) * wTip],
            [PERCIVAL_BONE.CAPE_TIP_R, wx * wTip],
          ]);
          continue;
        }

        const key = posKey(vi);
        const cached = cachedWeights.get(key);
        if (cached) {
          for (let j = 0; j < 4; j++) {
            skinIndices[vi * 4 + j] = cached[0][j];
            skinWeights[vi * 4 + j] = cached[1][j];
          }
          continue;
        }

        const ax = Math.abs(x);
        let result: [number[], number[]];

        if (y > 1130 && ax < 140) {
          const neckF = smoothstep01(1120, 1185, y);
          const headF = smoothstep01(1195, 1275, y);
          result = writeWeights(vi, [
            [PERCIVAL_BONE.CHEST, 1 - neckF],
            [PERCIVAL_BONE.NECK, neckF * (1 - headF)],
            [PERCIVAL_BONE.HEAD, neckF * headF],
          ]);
        } else if (ax > 155 && y >= 610 && y < 1100) {
          const isLeft = x < 0;
          const bUpper = isLeft ? PERCIVAL_BONE.UPPER_ARM_L : PERCIVAL_BONE.UPPER_ARM_R;
          const bFore = isLeft ? PERCIVAL_BONE.FOREARM_L : PERCIVAL_BONE.FOREARM_R;
          const bHand = isLeft ? PERCIVAL_BONE.HAND_L : PERCIVAL_BONE.HAND_R;
          const armF = smoothstep01(155, 225, ax);
          const foreF = smoothstep01(285, 365, ax);
          const handF = smoothstep01(405, 465, ax);
          result = writeWeights(vi, [
            [PERCIVAL_BONE.CHEST, 1 - armF],
            [bUpper, armF * (1 - foreF)],
            [bFore, armF * foreF * (1 - handF)],
            [bHand, armF * foreF * handF],
          ]);
        } else if (y < 640 && ax <= 170) {
          const isLeft = x < 0;
          const bThigh = isLeft ? PERCIVAL_BONE.THIGH_L : PERCIVAL_BONE.THIGH_R;
          const bShin = isLeft ? PERCIVAL_BONE.SHIN_L : PERCIVAL_BONE.SHIN_R;
          const bFoot = isLeft ? PERCIVAL_BONE.FOOT_L : PERCIVAL_BONE.FOOT_R;
          const hipLock = clamp01(
            smoothstep01(545, 640, y) +
              (1 - smoothstep01(15, 52, ax)) * smoothstep01(475, 560, y),
          );
          const legF = 1 - hipLock;
          const shinF = smoothstep01(395, 295, y);
          const footF = smoothstep01(165, 95, y);
          result = writeWeights(vi, [
            [PERCIVAL_BONE.PELVIS, hipLock],
            [bThigh, legF * (1 - shinF)],
            [bShin, legF * shinF * (1 - footF)],
            [bFoot, legF * shinF * footF],
          ]);
        } else {
          const wChest = smoothstep01(860, 1020, y);
          const wPelvis = 1 - smoothstep01(640, 790, y);
          const wSpine = Math.max(0.001, 1 - wChest - wPelvis);
          result = writeWeights(vi, [
            [PERCIVAL_BONE.PELVIS, wPelvis],
            [PERCIVAL_BONE.SPINE, wSpine],
            [PERCIVAL_BONE.CHEST, wChest],
          ]);
        }

        cachedWeights.set(key, result);
      }
    }

    geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    mesh.userData.percivalSkinned = true;
  });
}

function buildPercivalSkinnedInstance(
  group: THREE.Group,
  elementColorHex: number,
): {
  bones: THREE.Bone[];
  materials: THREE.Material[];
} {
  const materials: THREE.Material[] = [];
  const bones: THREE.Bone[] = [];

  const mkBone = (name: string, x: number, y: number, z: number, parent?: THREE.Bone) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    if (parent) parent.add(b);
    bones.push(b);
    return b;
  };

  // Matches Percival_AutoRig.py bone hierarchy & raw OBJ proportions
  const pelvis = mkBone('Pelvis', 0, 645, 70); // 0
  const spine = mkBone('Spine', 0, 135, 5, pelvis); // 1 (0, 780, 75)
  const chest = mkBone('Chest', 0, 180, 5, spine); // 2 (0, 960, 80)
  const neck = mkBone('Neck', 0, 178, -10, chest); // 3 (0, 1138, 70)
  mkBone('Head', 0, 104, -5, neck); // 4 (0, 1242, 65)

  const upperArmL = mkBone('UpperArm.L', -155, 55, -5, chest); // 5 (-155, 1015, 75)
  const forearmL = mkBone('Forearm.L', -160, -140, -5, upperArmL); // 6 (-315, 875, 70)
  mkBone('Hand.L', -120, -80, -15, forearmL); // 7 (-435, 795, 55)

  const upperArmR = mkBone('UpperArm.R', 155, 55, -5, chest); // 8 (155, 1015, 75)
  const forearmR = mkBone('Forearm.R', 160, -140, -5, upperArmR); // 9 (315, 875, 70)
  mkBone('Hand.R', 120, -80, -15, forearmR); // 10 (435, 795, 55)

  const thighL = mkBone('Thigh.L', -95, -25, 15, pelvis); // 11 (-95, 620, 85)
  const shinL = mkBone('Shin.L', -10, -260, -30, thighL); // 12 (-105, 360, 55)
  mkBone('Foot.L', 0, -230, 5, shinL); // 13 (-105, 130, 60)

  const thighR = mkBone('Thigh.R', 95, -25, 15, pelvis); // 14 (95, 620, 85)
  const shinR = mkBone('Shin.R', 10, -260, -30, thighR); // 15 (105, 360, 55)
  mkBone('Foot.R', 0, -230, 5, shinR); // 16 (105, 130, 60)

  // 6-bone Left/Right Cape Chain behind shoulders
  const capeRootL = mkBone('CapeRoot.L', -35, 65, -100, chest); // 17 (-35, 1025, -20)
  const capeMidL = mkBone('CapeMid.L', -110, -305, -125, capeRootL); // 18 (-145, 720, -145)
  mkBone('CapeTip.L', -155, -380, -125, capeMidL); // 19 (-300, 340, -270)

  const capeRootR = mkBone('CapeRoot.R', 35, 65, -100, chest); // 20 (35, 1025, -20)
  const capeMidR = mkBone('CapeMid.R', 110, -305, -125, capeRootR); // 21 (145, 720, -145)
  mkBone('CapeTip.R', 155, -380, -125, capeMidR); // 22 (300, 340, -270)

  let targetMesh: THREE.Mesh | null = null;
  group.traverse((child) => {
    if (!targetMesh && (child as THREE.Mesh).isMesh && child.userData.percivalSkinned) {
      targetMesh = child as THREE.Mesh;
    }
  });

  if (targetMesh) {
    const mesh = targetMesh as THREE.Mesh;
    const srcMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clonedMats = srcMats.map((m) => {
      if (!m) return m;
      const cloned = m.clone();
      const phong = cloned as THREE.MeshPhongMaterial;
      if ('emissive' in phong && phong.emissive) {
        phong.emissive.setHex(elementColorHex);
        phong.emissiveIntensity = 0.04;
      }
      return cloned;
    });
    for (const m of clonedMats) {
      if (m) materials.push(m);
    }

    const skinned = new THREE.SkinnedMesh(
      mesh.geometry,
      Array.isArray(mesh.material) ? clonedMats : clonedMats[0],
    );
    skinned.name = mesh.name || 'Percival_Skinned';
    skinned.position.copy(mesh.position);
    skinned.rotation.copy(mesh.rotation);
    skinned.scale.copy(mesh.scale);
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.frustumCulled = false;

    const parent = mesh.parent;
    if (parent) {
      parent.add(skinned);
      parent.remove(mesh);
    }

    skinned.add(pelvis);
    skinned.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);
    skinned.bind(skeleton);
  }

  return { bones, materials };
}

const SKYRESS_BONE = {
  ROOT: 0,
  BODY: 1,
  HEAD: 2,
  PLUME_L: 3,
  PLUME_R: 4,
  WING_L_SHOULDER: 5,
  WING_L_UPPER: 6,
  WING_L_MID: 7,
  WING_L_TIP: 8,
  WING_R_SHOULDER: 9,
  WING_R_UPPER: 10,
  WING_R_MID: 11,
  WING_R_TIP: 12,
  TAIL_1: 13,
  TAIL_2: 14,
  TAIL_3: 15,
  TAIL_4: 16,
  TAIL_5: 17,
} as const;

function prepareSkyressSkinGeometry(obj: THREE.Group): void {
  obj.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const geom = mesh.geometry;
    const pos = geom.attributes.position;
    if (!pos) return;

    const vertCount = pos.count;
    const triCount = Math.floor(vertCount / 3);
    const parent = new Int32Array(triCount);
    for (let i = 0; i < triCount; i++) parent[i] = i;
    const find = (x: number): number => {
      let r = x;
      while (parent[r] !== r) r = parent[r];
      while (parent[x] !== r) {
        const next = parent[x];
        parent[x] = r;
        x = next;
      }
      return r;
    };
    const unite = (a: number, b: number) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    };

    const posKey = (i: number) =>
      `${Math.round(pos.getX(i) * 10)},${Math.round(pos.getY(i) * 10)},${Math.round(pos.getZ(i) * 10)}`;

    const keyToTri = new Map<string, number>();
    for (let t = 0; t < triCount; t++) {
      for (let k = 0; k < 3; k++) {
        const key = posKey(t * 3 + k);
        const existing = keyToTri.get(key);
        if (existing !== undefined) {
          unite(t, existing);
        } else {
          keyToTri.set(key, t);
        }
      }
    }

    interface CompStats {
      xSum: number;
      ySum: number;
      zSum: number;
      yMin: number;
      yMax: number;
      zMin: number;
      zMax: number;
      count: number;
      role: 'MAIN' | 'PLUME' | 'TAIL_TIP' | 'RIGID';
      rigidPairs: Array<[number, number]>;
    }
    const compMap = new Map<number, CompStats>();
    for (let t = 0; t < triCount; t++) {
      const r = find(t);
      let cb = compMap.get(r);
      if (!cb) {
        cb = {
          xSum: 0,
          ySum: 0,
          zSum: 0,
          yMin: 1e9,
          yMax: -1e9,
          zMin: 1e9,
          zMax: -1e9,
          count: 0,
          role: 'MAIN',
          rigidPairs: [[SKYRESS_BONE.BODY, 1]],
        };
        compMap.set(r, cb);
      }
      for (let k = 0; k < 3; k++) {
        const vi = t * 3 + k;
        const x = pos.getX(vi);
        const y = pos.getY(vi);
        const z = pos.getZ(vi);
        cb.xSum += x;
        cb.ySum += y;
        cb.zSum += z;
        cb.yMin = Math.min(cb.yMin, y);
        cb.yMax = Math.max(cb.yMax, y);
        cb.zMin = Math.min(cb.zMin, z);
        cb.zMax = Math.max(cb.zMax, z);
        cb.count++;
      }
    }

    for (const cb of compMap.values()) {
      const cx = cb.xSum / Math.max(1, cb.count);
      const acx = Math.abs(cx);
      if (cb.yMax > 250 && cb.zMax < 15 && cb.count < 600 * 3) {
        cb.role = 'PLUME';
      } else if (cb.zMax < -350) {
        cb.role = 'TAIL_TIP';
      } else if (
        cb.count < 150 * 3 &&
        cb.yMin > 20 &&
        cb.yMax < 110 &&
        cb.zMax < 25 &&
        acx > 8 &&
        acx < 70
      ) {
        cb.role = 'RIGID';
        cb.rigidPairs = [
          [SKYRESS_BONE.BODY, 0.7],
          [cx < 0 ? SKYRESS_BONE.WING_L_SHOULDER : SKYRESS_BONE.WING_R_SHOULDER, 0.3],
        ];
      } else if (cb.count < 150 * 3 && cb.yMin > 110 && cb.zMin > 60) {
        cb.role = 'RIGID';
        cb.rigidPairs = [[SKYRESS_BONE.HEAD, 1]];
      } else {
        cb.role = 'MAIN';
      }
    }

    const skinIndices = new Uint16Array(vertCount * 4);
    const skinWeights = new Float32Array(vertCount * 4);
    const cachedWeights = new Map<string, [number[], number[]]>();

    const writeWeights = (vi: number, pairs: Array<[number, number]>) => {
      const sorted = pairs
        .filter(([, w]) => w > 0.0001)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4);
      let sum = 0;
      for (const [, w] of sorted) sum += w;
      if (sum <= 0) {
        sorted.push([SKYRESS_BONE.BODY, 1]);
        sum = 1;
      }
      const idxs = [0, 0, 0, 0];
      const wts = [0, 0, 0, 0];
      for (let j = 0; j < sorted.length; j++) {
        idxs[j] = sorted[j][0];
        wts[j] = sorted[j][1] / sum;
      }
      for (let j = 0; j < 4; j++) {
        skinIndices[vi * 4 + j] = idxs[j];
        skinWeights[vi * 4 + j] = wts[j];
      }
      return [idxs, wts] as [number[], number[]];
    };

    const computeTailPairs = (z: number): Array<[number, number]> => {
      const d = Math.max(0, -z);
      if (d <= 55) return [[SKYRESS_BONE.BODY, 1]];
      if (d < 130) {
        const f = smoothstep01(55, 115, d);
        return [
          [SKYRESS_BONE.BODY, 1 - f],
          [SKYRESS_BONE.TAIL_1, f],
        ];
      }
      if (d < 235) {
        const f = smoothstep01(130, 215, d);
        return [
          [SKYRESS_BONE.TAIL_1, 1 - f],
          [SKYRESS_BONE.TAIL_2, f],
        ];
      }
      if (d < 350) {
        const f = smoothstep01(235, 330, d);
        return [
          [SKYRESS_BONE.TAIL_2, 1 - f],
          [SKYRESS_BONE.TAIL_3, f],
        ];
      }
      if (d < 480) {
        const f = smoothstep01(350, 460, d);
        return [
          [SKYRESS_BONE.TAIL_3, 1 - f],
          [SKYRESS_BONE.TAIL_4, f],
        ];
      }
      const f = smoothstep01(480, 575, d);
      return [
        [SKYRESS_BONE.TAIL_4, 1 - f],
        [SKYRESS_BONE.TAIL_5, f],
      ];
    };

    for (let t = 0; t < triCount; t++) {
      const comp = compMap.get(find(t))!;
      for (let k = 0; k < 3; k++) {
        const vi = t * 3 + k;
        if (comp.role === 'RIGID') {
          writeWeights(vi, comp.rigidPairs);
          continue;
        }

        const x = pos.getX(vi);
        const y = pos.getY(vi);
        const z = pos.getZ(vi);

        if (comp.role === 'PLUME') {
          const plumeBone = x < 0 ? SKYRESS_BONE.PLUME_L : SKYRESS_BONE.PLUME_R;
          const pf = smoothstep01(68, 122, y);
          writeWeights(vi, [
            [SKYRESS_BONE.BODY, 1 - pf],
            [plumeBone, pf],
          ]);
          continue;
        }

        if (comp.role === 'TAIL_TIP') {
          writeWeights(vi, computeTailPairs(z));
          continue;
        }

        const key = posKey(vi);
        const cached = cachedWeights.get(key);
        if (cached) {
          for (let j = 0; j < 4; j++) {
            skinIndices[vi * 4 + j] = cached[0][j];
            skinWeights[vi * 4 + j] = cached[1][j];
          }
          continue;
        }

        const ax = Math.abs(x);
        let result: [number[], number[]];

        if (z < -52) {
          result = writeWeights(vi, computeTailPairs(z));
        } else if ((ax > 75 || (ax > 48 && y > 72)) && z >= -52) {
          const isLeft = x < 0;
          const bSh = isLeft ? SKYRESS_BONE.WING_L_SHOULDER : SKYRESS_BONE.WING_R_SHOULDER;
          const bUp = isLeft ? SKYRESS_BONE.WING_L_UPPER : SKYRESS_BONE.WING_R_UPPER;
          const bMd = isLeft ? SKYRESS_BONE.WING_L_MID : SKYRESS_BONE.WING_R_MID;
          const bTp = isLeft ? SKYRESS_BONE.WING_L_TIP : SKYRESS_BONE.WING_R_TIP;
          const shF = smoothstep01(48, 82, ax);
          const upF = smoothstep01(100, 152, ax);
          const mdF = smoothstep01(175, 228, ax);
          const tpF = smoothstep01(248, 298, ax);
          result = writeWeights(vi, [
            [SKYRESS_BONE.BODY, 1 - shF],
            [bSh, shF * (1 - upF)],
            [bUp, shF * upF * (1 - mdF)],
            [bMd, shF * upF * mdF * (1 - tpF)],
            [bTp, shF * upF * mdF * tpF],
          ]);
        } else if (y > 105 && z > 15 && ax < 48) {
          const headF = smoothstep01(105, 138, y);
          result = writeWeights(vi, [
            [SKYRESS_BONE.BODY, 1 - headF],
            [SKYRESS_BONE.HEAD, headF],
          ]);
        } else {
          const bodyF = smoothstep01(35, 72, y);
          result = writeWeights(vi, [
            [SKYRESS_BONE.ROOT, 1 - bodyF],
            [SKYRESS_BONE.BODY, bodyF],
          ]);
        }

        cachedWeights.set(key, result);
      }
    }

    geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    mesh.userData.skyressSkinned = true;
  });
}

function buildSkyressSkinnedInstance(
  group: THREE.Group,
  elementColorHex: number,
): {
  bones: THREE.Bone[];
  materials: THREE.Material[];
} {
  const materials: THREE.Material[] = [];
  const bones: THREE.Bone[] = [];

  const mkBone = (name: string, x: number, y: number, z: number, parent?: THREE.Bone) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    if (parent) parent.add(b);
    bones.push(b);
    return b;
  };

  // Storm Skyress 18-bone wing-and-tail articulated hierarchy matching exact gull-wing OBJ arch
  const rootBone = mkBone('Root', 0, 42, 0); // 0
  const body = mkBone('Body', 0, 32, 8, rootBone); // 1 (0, 74, 8)
  mkBone('Head', 0, 48, 42, body); // 2 (0, 122, 50)
  mkBone('Plume.L', -32, 22, -16, body); // 3 (-32, 96, -8)
  mkBone('Plume.R', 32, 22, -16, body); // 4 (32, 96, -8)

  const wingLSh = mkBone('Wing.L.Shoulder', -52, 12, 8, body); // 5 (-52, 86, 16)
  const wingLUp = mkBone('Wing.L.Upper', -83, 74, 32, wingLSh); // 6 (-135, 160, 48)
  const wingLMd = mkBone('Wing.L.Mid', -80, -42, 28, wingLUp); // 7 (-215, 118, 76)
  mkBone('Wing.L.Tip', -70, -86, 38, wingLMd); // 8 (-285, 32, 114)

  const wingRSh = mkBone('Wing.R.Shoulder', 52, 12, 8, body); // 9 (52, 86, 16)
  const wingRUp = mkBone('Wing.R.Upper', 83, 74, 32, wingRSh); // 10 (135, 160, 48)
  const wingRMd = mkBone('Wing.R.Mid', 80, -42, 28, wingRUp); // 11 (215, 118, 76)
  mkBone('Wing.R.Tip', 70, -86, 38, wingRMd); // 12 (285, 32, 114)

  const tail1 = mkBone('Tail.1', 0, -78, -68, body); // 13 (0, -4, -60)
  const tail2 = mkBone('Tail.2', 0, -28, -110, tail1); // 14 (0, -32, -170)
  const tail3 = mkBone('Tail.3', 0, -30, -120, tail2); // 15 (0, -62, -290)
  const tail4 = mkBone('Tail.4', 0, -28, -130, tail3); // 16 (0, -90, -420)
  mkBone('Tail.5', 0, -25, -130, tail4); // 17 (0, -115, -550)

  let targetMesh: THREE.Mesh | null = null;
  group.traverse((child) => {
    if (!targetMesh && (child as THREE.Mesh).isMesh && child.userData.skyressSkinned) {
      targetMesh = child as THREE.Mesh;
    }
  });

  if (targetMesh) {
    const mesh = targetMesh as THREE.Mesh;
    const srcMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clonedMats = srcMats.map((m) => {
      if (!m) return m;
      const cloned = m.clone();
      const phong = cloned as THREE.MeshPhongMaterial;
      if ('emissive' in phong && phong.emissive) {
        phong.emissive.setHex(elementColorHex);
        phong.emissiveIntensity = 0.05;
      }
      return cloned;
    });
    for (const m of clonedMats) {
      if (m) materials.push(m);
    }

    const skinned = new THREE.SkinnedMesh(
      mesh.geometry,
      Array.isArray(mesh.material) ? clonedMats : clonedMats[0],
    );
    skinned.name = mesh.name || 'Storm_Skyress_Skinned';
    skinned.position.copy(mesh.position);
    skinned.rotation.copy(mesh.rotation);
    skinned.scale.copy(mesh.scale);
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.frustumCulled = false;

    const parent = mesh.parent;
    if (parent) {
      parent.add(skinned);
      parent.remove(mesh);
    }

    skinned.add(rootBone);
    skinned.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);
    skinned.bind(skeleton);
  }

  return { bones, materials };
}

export interface ClosedBakuganRig {
  root: THREE.Group;
  setOpenProgress: (t: number) => void;
  updateMixer: (delta: number) => void;
}

export interface MonsterAnimInput {
  attackProgress: number; // 0 when idle; 0..1 timeline when attacking
  attackVariant?: number; // 0 or 1 alternating attack strike (e.g. Ingram kick vs fist)
  targetDistance: number; // arena distance to opponent Gate Card
  hitRecoil: number;
  powerSurge: number;
  transformFly: number;
  defending: boolean;
  flying: boolean;
}

export interface MonsterAnimOutput {
  altitude: number;
  lungeZ: number;
  defending: boolean;
}

export interface OpenedMonsterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftWingOrArm: THREE.Object3D;
  rightWingOrArm: THREE.Object3D;
  coreMesh: THREE.Mesh;
  freezeShell: THREE.Mesh;
  shieldDome: THREE.Mesh;
  mixer: THREE.AnimationMixer | null;
  canFly: boolean;
  attackStyle: SpeciesMotionProfile['attackStyle'];
  setFrozen: (frozen: boolean) => void;
  setDefending: (defending: boolean) => void;
  animate: (elapsed: number, delta: number, input: MonsterAnimInput) => MonsterAnimOutput;
}

function createMaterials(element: ElementType) {
  const palette = ELEMENT_COLORS[element];
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: palette.hex,
    metalness: 0.78,
    roughness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });

  const darkArmorMat = new THREE.MeshStandardMaterial({
    color: 0x161b26,
    metalness: 0.35,
    roughness: 0.65,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xd4d8e2,
    metalness: 0.92,
    roughness: 0.18,
  });

  const coreMat = new THREE.MeshStandardMaterial({
    color: palette.accentHex,
    emissive: palette.hex,
    emissiveIntensity: 2.2,
    roughness: 0.15,
    metalness: 0.1,
  });

  return { shellMat, darkArmorMat, trimMat, coreMat };
}

export function buildClosedBakuganRig(
  speciesId: string,
  element: ElementType,
): ClosedBakuganRig {
  const custom = modelVault.getCustomModel(speciesId, 'closed');
  if (custom) {
    const root = new THREE.Group();
    const box = new THREE.Box3().setFromObject(custom.group);
    const center = new THREE.Vector3();
    box.getCenter(center);
    custom.group.position.sub(center);
    root.add(custom.group);

    let mixer: THREE.AnimationMixer | null = null;
    if (custom.animations.length > 0) {
      mixer = new THREE.AnimationMixer(custom.group);
      const action = mixer.clipAction(custom.animations[0]);
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }

    return {
      root,
      setOpenProgress: (t: number) => {
        const s = 1 + t * 0.25;
        root.scale.setScalar(s);
        if (mixer && t > 0.05) {
          mixer.setTime(t * (custom.animations[0]?.duration ?? 1));
        }
      },
      updateMixer: (delta: number) => {
        mixer?.update(delta);
      },
    };
  }

  const root = new THREE.Group();
  const { shellMat, darkArmorMat, trimMat, coreMat } = createMaterials(element);
  const r = 0.36;

  // 1. Central Glowing Energy Core
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.48, 1), coreMat);
  core.castShadow = true;
  root.add(core);

  // 2. Equatorial Mechanical Ring
  const eqRing = new THREE.Mesh(
    new THREE.TorusGeometry(r * 0.94, 0.032, 12, 32),
    darkArmorMat,
  );
  eqRing.rotation.x = Math.PI / 2;
  eqRing.castShadow = true;
  root.add(eqRing);

  // 3. Top Left & Right Hinged Shell Plates
  const leftShellPivot = new THREE.Group();
  leftShellPivot.position.set(-r * 0.42, 0.04, 0);
  const leftShell = new THREE.Mesh(
    new THREE.SphereGeometry(r, 24, 16, Math.PI * 0.52, Math.PI * 0.92, 0.1, Math.PI * 0.45),
    shellMat,
  );
  leftShell.position.set(r * 0.42, -0.04, 0);
  leftShell.castShadow = true;
  leftShellPivot.add(leftShell);
  root.add(leftShellPivot);

  const rightShellPivot = new THREE.Group();
  rightShellPivot.position.set(r * 0.42, 0.04, 0);
  const rightShell = new THREE.Mesh(
    new THREE.SphereGeometry(r, 24, 16, -Math.PI * 0.44, Math.PI * 0.92, 0.1, Math.PI * 0.45),
    shellMat,
  );
  rightShell.position.set(-r * 0.42, -0.04, 0);
  rightShell.castShadow = true;
  rightShellPivot.add(rightShell);
  root.add(rightShellPivot);

  // 4. Lower Chassis Hemisphere
  const lowerHull = new THREE.Mesh(
    new THREE.SphereGeometry(r * 0.97, 24, 14, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.46),
    darkArmorMat,
  );
  lowerHull.castShadow = true;
  root.add(lowerHull);

  // 5. Front Head/Horn Latch Plate
  const headPivot = new THREE.Group();
  headPivot.position.set(0, r * 0.55, r * 0.4);
  const headPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.24), trimMat);
  headPlate.position.set(0, 0.06, 0.06);
  headPlate.castShadow = true;
  headPivot.add(headPlate);
  root.add(headPivot);

  // 6. Side Wing Latches (Left & Right)
  const wingGeo = new THREE.BoxGeometry(0.08, 0.22, 0.34);
  const leftWingPivot = new THREE.Group();
  leftWingPivot.position.set(-r * 0.85, 0.06, 0);
  const leftWing = new THREE.Mesh(wingGeo, trimMat);
  leftWing.castShadow = true;
  leftWingPivot.add(leftWing);
  root.add(leftWingPivot);

  const rightWingPivot = new THREE.Group();
  rightWingPivot.position.set(r * 0.85, 0.06, 0);
  const rightWing = new THREE.Mesh(wingGeo, trimMat);
  rightWing.castShadow = true;
  rightWingPivot.add(rightWing);
  root.add(rightWingPivot);

  // 7. Rear Tail Spur Latch
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.04, -r * 0.82);
  const tailSpur = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 6), shellMat);
  tailSpur.rotation.x = -Math.PI / 2;
  tailSpur.castShadow = true;
  tailPivot.add(tailSpur);
  root.add(tailPivot);

  return {
    root,
    setOpenProgress: (t: number) => {
      const clamped = Math.max(0, Math.min(1, t));
      const ease = 1 - Math.pow(1 - clamped, 3);
      leftShellPivot.rotation.z = ease * 1.15;
      rightShellPivot.rotation.z = -ease * 1.15;
      headPivot.rotation.x = -ease * 1.25;
      headPivot.position.y = r * 0.55 + ease * 0.22;
      leftWingPivot.rotation.z = ease * 1.35;
      leftWingPivot.position.x = -r * (0.85 + ease * 0.45);
      rightWingPivot.rotation.z = -ease * 1.35;
      rightWingPivot.position.x = r * (0.85 + ease * 0.45);
      tailPivot.rotation.x = ease * 0.9;
      core.scale.setScalar(1 + ease * 0.75);
      core.rotation.y += 0.08;
    },
    updateMixer: () => {},
  };
}

export function buildOpenedMonsterRig(
  speciesId: string,
  element: ElementType,
): OpenedMonsterRig {
  const root = new THREE.Group();
  const palette = ELEMENT_COLORS[element];
  const profile = getSpeciesMotionProfile(speciesId);

  // Freeze Crystal Cage (anchored around the Bakugan on its Gate Card)
  const freezeShell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.55, 0),
    new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.42,
      flatShading: true,
      depthWrite: false,
    }),
  );
  freezeShell.position.y = 1.25;
  freezeShell.visible = false;
  root.add(freezeShell);

  // Elemental Defense Shield Dome (anchored around the Gate Card stand)
  const shieldDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.78, 24, 18),
    new THREE.MeshStandardMaterial({
      color: palette.glow,
      emissive: palette.hex,
      emissiveIntensity: 1.1,
      transparent: true,
      opacity: 0.28,
      wireframe: true,
      depthWrite: false,
    }),
  );
  shieldDome.position.y = 1.25;
  shieldDome.visible = false;
  root.add(shieldDome);

  // Check if built-in OBJ or user-uploaded custom GLB monster model exists
  const custom = modelVault.getCustomModel(speciesId, 'opened');
  if (custom) {
    const bodyGroup = new THREE.Group();
    bodyGroup.add(custom.group);
    root.add(bodyGroup);

    const isMasterIngram = speciesId === 'zephyr-falcon';
    const isCosmicIngram = speciesId === 'zephyr-falcon-sparks';
    const isStormSkyress = speciesId === 'ventus-skyress';
    const isMaxusDrago = speciesId === 'drago-maxus';
    const isPercival = speciesId === 'darkus-percival';
    const ingramRig = isMasterIngram
      ? buildMasterIngramSkinnedInstance(custom.group, palette.hex)
      : isCosmicIngram
        ? buildCosmicIngramSkinnedInstance(custom.group, palette.hex)
        : null;
    const skyressRig = isStormSkyress
      ? buildSkyressSkinnedInstance(custom.group, palette.hex)
      : null;
    const maxusRig = isMaxusDrago
      ? buildMaxusDragonoidSkinnedInstance(custom.group, palette.hex)
      : null;
    const percivalRig = isPercival
      ? buildPercivalSkinnedInstance(custom.group, palette.hex)
      : null;

    const shaderRig =
      (ingramRig && ingramRig.bones.length > 0) ||
      (skyressRig && skyressRig.bones.length > 0) ||
      (maxusRig && maxusRig.bones.length > 0) ||
      (percivalRig && percivalRig.bones.length > 0)
        ? null
        : attachWingMotionShader(custom.group, custom.bounds, profile, palette.hex);

    const uniforms = shaderRig?.uniforms;
    const materials = ingramRig
      ? ingramRig.materials
      : skyressRig
        ? skyressRig.materials
        : maxusRig
          ? maxusRig.materials
          : percivalRig
            ? percivalRig.materials
            : shaderRig?.materials ?? [];

    const dummyWingL = ingramRig
      ? ingramRig.bones[INGRAM_BONE.ARM_L_UPPER]
      : skyressRig
        ? skyressRig.bones[SKYRESS_BONE.WING_L_TIP]
        : maxusRig
          ? maxusRig.bones[MAXUS_BONE.ARM_L_UPPER]
          : percivalRig
            ? percivalRig.bones[PERCIVAL_BONE.UPPER_ARM_L]
            : new THREE.Object3D();
    const dummyWingR = ingramRig
      ? ingramRig.bones[INGRAM_BONE.ARM_R_UPPER]
      : skyressRig
        ? skyressRig.bones[SKYRESS_BONE.WING_R_TIP]
        : maxusRig
          ? maxusRig.bones[MAXUS_BONE.ARM_R_UPPER]
          : percivalRig
            ? percivalRig.bones[PERCIVAL_BONE.UPPER_ARM_R]
            : new THREE.Object3D();
    const dummyCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 12),
      new THREE.MeshStandardMaterial({
        color: palette.accentHex,
        emissive: palette.hex,
        emissiveIntensity: 2.0,
      }),
    );
    dummyCore.position.set(0, 1.2, 0.35);
    dummyCore.visible = false;
    bodyGroup.add(dummyCore);

    let mixer: THREE.AnimationMixer | null = null;
    if (custom.animations.length > 0) {
      mixer = new THREE.AnimationMixer(custom.group);
      mixer.clipAction(custom.animations[0]).play();
    }

    let shaderClock = 0;
    let smoothAlt = 0;
    let smoothFlapAmp = profile.flapAmp * 0.22;
    let smoothFlare = 0;
    let smoothSweep = 0;
    let smoothTailAmp = profile.tailAmp;
    let smoothCapeAmp = profile.capeAmp ?? 0;
    let smoothCapeTrail = 0;
    let smoothWeaponSwing = 0;
    let smoothLeftPunch = 0;
    let smoothRightPunch = 0;
    let smoothKick = 0;
    let smoothTwistY = 0;
    let smoothDodgeX = 0;
    let smoothCrouch = 0;
    let smoothGuardPose = 0;

    return {
      root,
      bodyGroup,
      leftWingOrArm: dummyWingL,
      rightWingOrArm: dummyWingR,
      coreMesh: dummyCore,
      freezeShell,
      shieldDome,
      mixer,
      canFly: profile.canFly,
      attackStyle: profile.attackStyle,
      setFrozen: (f: boolean) => {
        freezeShell.visible = f;
      },
      setDefending: (d: boolean) => {
        shieldDome.visible = d;
      },
      animate: (elapsed, delta, input) => {
        mixer?.update(delta);
        const frozenFactor = freezeShell.visible ? 0.04 : 1;

        const p = Math.max(0, Math.min(1, input.attackProgress));
        const attacking = p > 0.001 && p < 0.999;

        let atkAlt = 0;
        let atkLungeZ = 0;
        let atkDodgeX = 0;
        let atkPitchX = 0;
        let atkTwistY = 0;
        let atkSpineFlex = 0;
        let atkFlapBoost = 0;
        let atkFlareBoost = 0;
        let atkSweepBoost = 0;
        let atkTailBoost = 0;
        let atkCapeBoost = 0;
        let atkCapeTrail = 0;
        let atkWeaponSwing = 0;
        let atkLeftPunch = 0;
        let atkRightPunch = 0;
        let atkKick = 0;
        let atkCrouch = 0;
        let atkSpeedBoost = 0;
        let atkGlow = 0;

        if (attacking) {
          if (profile.attackStyle === 'maxus_titan') {
            // Maxus Dragonoid: crouch/aim 4 cannons & inhale fire -> heavy forward stomp & cannon/breath barrage
            const charge = p < 0.22 ? Math.sin((p / 0.22) * (Math.PI * 0.5)) : 0;
            const barrage =
              p >= 0.22 && p <= 0.78
                ? Math.sin(Math.min(1, (p - 0.22) / 0.56) * Math.PI)
                : 0;
            const settle = p > 0.78 ? 1 - (p - 0.78) / 0.22 : 0;
            const energy = Math.max(charge * 0.65, barrage, settle * 0.35);

            atkCrouch = charge * 0.45 + barrage * 0.14;
            atkLungeZ = -charge * 0.28 + barrage * 0.85;
            atkPitchX = -charge * 0.14 + barrage * 0.18;
            atkSpineFlex = -charge * 0.22 + barrage * 0.26;
            atkLeftPunch = barrage * 0.95;
            atkRightPunch = barrage * 0.95;
            atkTailBoost = energy * 0.65;
            atkSpeedBoost = energy * 1.55;
            atkGlow = energy * 0.95;
          } else if (profile.attackStyle === 'fire_breath') {
            // Drago & Naga: fly/rear up, flare wings, wave tail, unleash elemental breath
            const inhale = p < 0.22 ? Math.sin((p / 0.22) * (Math.PI * 0.5)) : 0;
            const breath =
              p >= 0.22 && p <= 0.8
                ? Math.sin(Math.min(1, (p - 0.22) / 0.58) * Math.PI * 0.85 + 0.15)
                : 0;
            const settle = p > 0.8 ? 1 - (p - 0.8) / 0.2 : 0;
            const energy = Math.max(inhale * 0.7, breath, settle * 0.35);

            atkAlt = inhale * 0.82 + breath * 0.55;
            atkLungeZ = -inhale * 0.22 + breath * 0.55;
            atkPitchX = -inhale * 0.2 + breath * 0.22;
            atkSpineFlex = -inhale * 0.32 + breath * 0.28;
            atkFlapBoost = energy * profile.flapAmp * 0.95;
            atkFlareBoost = inhale * 0.42 + breath * 0.25;
            atkSweepBoost = breath * 0.28;
            atkTailBoost = energy * 0.58;
            atkSpeedBoost = energy * 1.65;
            atkGlow = energy * 0.65;
          } else if (profile.attackStyle === 'boxer_melee') {
            // Percival & Preyas: strictly grounded, coil/duck into rapid dash -> left jab + heavy right cross -> weave back
            const strikeReach = Math.max(1.8, input.targetDistance - 2.35);
            if (p < 0.14) {
              // Boxer crouch/coil anticipation
              const t = p / 0.14;
              const coil = Math.sin(t * Math.PI * 0.5);
              atkCrouch = 0.55 * coil;
              atkLungeZ = -0.24 * coil;
              atkTwistY = -0.18 * coil;
              atkCapeBoost = 0.35 * coil;
            } else if (p < 0.30) {
              const t = (p - 0.14) / 0.16;
              const easeOut = 1 - Math.pow(1 - t, 2.2);
              atkCrouch = (1 - easeOut) * 0.35;
              atkLungeZ = THREE.MathUtils.lerp(-0.24, strikeReach, easeOut);
              atkDodgeX = Math.sin(t * Math.PI) * 0.34;
              atkPitchX = easeOut * 0.18;
              atkTwistY = THREE.MathUtils.lerp(-0.18, -0.28, easeOut);
              atkLeftPunch = 0.22 * easeOut;
              atkRightPunch = 0.22 * easeOut;
              atkCapeBoost = 0.85 * easeOut;
              atkCapeTrail = 0.38 * Math.sin(t * Math.PI);
              atkGlow = 0.28 * easeOut;
            } else if (p < 0.51) {
              // Punch 1: snappy Left Jab
              const t = (p - 0.30) / 0.21;
              const snap = Math.sin(t * Math.PI);
              atkCrouch = snap * 0.24;
              atkLungeZ = strikeReach + snap * 0.32;
              atkDodgeX = -snap * 0.16;
              atkPitchX = 0.18 + snap * 0.14;
              atkTwistY = THREE.MathUtils.lerp(-0.28, 0.56, snap);
              atkLeftPunch = snap * 1.24;
              atkRightPunch = -0.18;
              atkSpineFlex = snap * 0.26;
              atkCapeBoost = 1.05;
              atkCapeTrail = 0.32 * snap;
              atkGlow = 0.5 * snap;
            } else if (p < 0.74) {
              // Punch 2: heavy Right Cross / Hook
              const t = (p - 0.51) / 0.23;
              const snap = Math.sin(t * Math.PI);
              atkCrouch = snap * 0.32;
              atkLungeZ = strikeReach + snap * 0.48;
              atkDodgeX = snap * 0.2;
              atkPitchX = 0.2 + snap * 0.18;
              atkTwistY = THREE.MathUtils.lerp(0.38, -0.68, snap);
              atkRightPunch = snap * 1.38;
              atkLeftPunch = -0.2;
              atkSpineFlex = snap * 0.38;
              atkCapeBoost = 1.15;
              atkCapeTrail = 0.4 * snap;
              atkGlow = 0.82 * snap;
            } else {
              // Boxer weave step back to Gate Card
              const t = (p - 0.74) / 0.26;
              const easeInOut = t * t * (3 - 2 * t);
              atkLungeZ = (1 - easeInOut) * strikeReach;
              atkDodgeX = Math.sin(t * Math.PI) * -0.24;
              atkPitchX = (1 - easeInOut) * 0.14;
              atkTwistY = THREE.MathUtils.lerp(-0.32, 0, easeInOut);
              atkCapeBoost = (1 - easeInOut) * 0.75;
              atkCapeTrail = -0.2 * Math.sin(t * Math.PI);
              atkGlow = (1 - easeInOut) * 0.3;
            }
          } else if (profile.attackStyle === 'tiger_pounce') {
            // Tigrerra: deep feline stalk crouch -> explosive leap & X-claw slashes -> agile backspring
            const strikeReach = Math.max(2.0, input.targetDistance - 2.45);
            if (p < 0.22) {
              // Tiger crouches low, coiling legs & whipping tail
              const t = p / 0.22;
              const coil = Math.sin(t * Math.PI * 0.5);
              atkCrouch = 0.78 * coil;
              atkAlt = -0.08 * coil;
              atkLungeZ = -0.45 * coil;
              atkPitchX = -0.16 * coil;
              atkSpineFlex = -0.3 * coil;
              atkTailBoost = 0.65 * coil;
              atkSpeedBoost = 1.5;
              atkGlow = 0.32 * coil;
            } else if (p < 0.48) {
              // Explosive tiger pounce arc into Right Claw Slash
              const t = (p - 0.22) / 0.26;
              const arc = Math.sin(t * Math.PI);
              const easeOut = 1 - Math.pow(1 - t, 1.8);
              atkCrouch = (1 - arc) * 0.22;
              atkAlt = arc * 1.25;
              atkLungeZ = THREE.MathUtils.lerp(-0.45, strikeReach, easeOut);
              atkPitchX = 0.26 * arc;
              atkTwistY = -0.48 * arc;
              atkRightPunch = arc * 1.25;
              atkSpineFlex = 0.38 * arc;
              atkTailBoost = 0.72;
              atkSpeedBoost = 2.0;
              atkGlow = 0.8 * arc;
            } else if (p < 0.70) {
              // Follow-through rapid Left Claw Swipe
              const t = (p - 0.48) / 0.22;
              const swipe = Math.sin(t * Math.PI);
              atkCrouch = swipe * 0.3;
              atkAlt = swipe * 0.45;
              atkLungeZ = strikeReach + swipe * 0.36;
              atkPitchX = 0.18 * swipe;
              atkTwistY = 0.52 * swipe;
              atkLeftPunch = swipe * 1.25;
              atkSpineFlex = 0.32 * swipe;
              atkTailBoost = 0.65;
              atkSpeedBoost = 2.1;
              atkGlow = 0.85 * swipe;
            } else {
              // Agile feline spring back to Gate Card
              const t = (p - 0.70) / 0.30;
              const easeInOut = t * t * (3 - 2 * t);
              atkAlt = Math.sin(t * Math.PI) * 0.95;
              atkLungeZ = (1 - easeInOut) * strikeReach;
              atkPitchX = -0.18 * Math.sin(t * Math.PI);
              atkTailBoost = 0.48 * (1 - easeInOut);
              atkSpeedBoost = 1.45;
              atkGlow = (1 - easeInOut) * 0.35;
            }
          } else if (profile.attackStyle === 'ingram_combo') {
            // Ingram: back wings flap, flies HIGH, alternates between Foot Kick (0) and Fist Punch (1)
            const strikeReach = Math.max(2.0, input.targetDistance - 2.3);
            const isFistStrike = (input.attackVariant ?? 0) % 2 === 1;
            if (p < 0.34) {
              const t = p / 0.34;
              const easeOut = 1 - Math.pow(1 - t, 2.0);
              atkAlt = Math.sin(t * Math.PI * 0.65) * 2.95;
              atkLungeZ = easeOut * strikeReach * 0.85;
              atkPitchX = easeOut * 0.22;
              atkFlapBoost = profile.flapAmp * 1.15;
              atkSweepBoost = 0.25;
              atkSpeedBoost = 1.7;
              atkGlow = 0.4 * easeOut;
            } else if (p < 0.62) {
              const t = (p - 0.34) / 0.28;
              const snap = Math.sin(t * Math.PI);
              atkAlt = THREE.MathUtils.lerp(2.55, 0.85, snap);
              atkLungeZ = strikeReach * (0.85 + snap * 0.24);
              if (isFistStrike) {
                // Strike 2: Flying Fist Punch
                atkPitchX = 0.28 + snap * 0.14;
                atkTwistY = -snap * 0.62;
                atkRightPunch = snap * 1.3;
                atkSpineFlex = snap * 0.3;
              } else {
                // Strike 1: High Flying Foot Kick
                atkPitchX = -snap * 0.48;
                atkTwistY = snap * 0.26;
                atkKick = snap * 1.25;
                atkSpineFlex = -snap * 0.24;
              }
              atkFlapBoost = profile.flapAmp * 1.2;
              atkFlareBoost = 0.32;
              atkSpeedBoost = 2.0;
              atkGlow = 0.78;
            } else {
              const t = (p - 0.62) / 0.38;
              const easeInOut = t * t * (3 - 2 * t);
              atkAlt = Math.sin(t * Math.PI) * 2.65;
              atkLungeZ = (1 - easeInOut) * strikeReach * 0.85;
              atkPitchX = (1 - easeInOut) * -0.18;
              atkFlapBoost = profile.flapAmp * 1.05;
              atkSpeedBoost = 1.5;
              atkGlow = (1 - easeInOut) * 0.35;
            }
          } else if (profile.attackStyle === 'melee_rush') {
            // Reaper: rush close to enemy (0..0.34), cleave down with left-hand axe (0.34..0.58), dash back (0.58..1)
            const strikeReach = Math.max(1.8, input.targetDistance - 2.4);
            if (p < 0.34) {
              const t = p / 0.34;
              const easeOut = 1 - Math.pow(1 - t, 2.2);
              atkLungeZ = easeOut * strikeReach;
              atkAlt = Math.sin(t * Math.PI * 0.85) * 0.75;
              atkPitchX = easeOut * 0.24;
              atkTwistY = -easeOut * 0.32;
              atkWeaponSwing = easeOut * 1.05;
              atkFlapBoost = profile.flapAmp * 0.95;
              atkSweepBoost = -0.25 * easeOut;
              atkSpeedBoost = 1.6;
              atkGlow = 0.45 * easeOut;
            } else if (p < 0.58) {
              const t = (p - 0.34) / 0.24;
              const cleaveEase = t < 0.45 ? t / 0.45 : 1;
              atkLungeZ = strikeReach + Math.sin(t * Math.PI) * 0.38;
              atkAlt = 0.32 * (1 - t * 0.6);
              atkPitchX = 0.24 + Math.sin(t * Math.PI) * 0.28;
              atkTwistY = THREE.MathUtils.lerp(-0.32, 0.62, cleaveEase);
              atkWeaponSwing = THREE.MathUtils.lerp(1.05, -1.35, cleaveEase);
              atkSpineFlex = THREE.MathUtils.lerp(-0.18, 0.42, cleaveEase);
              atkFlapBoost = profile.flapAmp * 1.05;
              atkFlareBoost = 0.42;
              atkSpeedBoost = 2.0;
              atkGlow = 0.78;
            } else {
              const t = (p - 0.58) / 0.42;
              const easeInOut = t * t * (3 - 2 * t);
              atkLungeZ = (1 - easeInOut) * strikeReach;
              atkAlt = Math.sin(t * Math.PI) * 0.88;
              atkPitchX = (1 - easeInOut) * -0.18;
              atkTwistY = THREE.MathUtils.lerp(0.62, 0, easeInOut);
              atkWeaponSwing = THREE.MathUtils.lerp(-1.35, 0, easeInOut);
              atkFlapBoost = profile.flapAmp * 0.9;
              atkSpeedBoost = 1.5;
              atkGlow = (1 - easeInOut) * 0.4;
            }
          } else if (profile.attackStyle === 'skyress_wing_storm') {
            // Storm Skyress: soar & gather air (0..0.24) -> Beat 1 slash (0.24..0.43) -> re-cock wings (0.43..0.54) -> heavy Beat 2 blast (0.54..0.74) -> glide settle
            if (p < 0.24) {
              const t = p / 0.24;
              const coil = Math.sin(t * Math.PI * 0.5);
              atkAlt = 0.85 * coil;
              atkLungeZ = -0.35 * coil;
              atkPitchX = -0.22 * coil;
              atkSpineFlex = -0.26 * coil;
              atkSweepBoost = -0.72 * coil;
              atkFlareBoost = 0.52 * coil;
              atkFlapBoost = 0.18 * coil;
              atkTailBoost = 0.36 * coil;
              atkSpeedBoost = 0.9 * coil;
              atkGlow = 0.5 * coil;
            } else if (p < 0.43) {
              // Beat 1: sharp forward & downward wing slash
              const t = (p - 0.24) / 0.19;
              const snap = Math.sin(t * Math.PI * 0.5);
              atkAlt = 0.85 - snap * 0.28;
              atkLungeZ = -0.35 + snap * 1.15;
              atkPitchX = -0.18 + snap * 0.44;
              atkSpineFlex = snap * 0.34;
              atkSweepBoost = THREE.MathUtils.lerp(-0.72, 1.05, snap);
              atkFlareBoost = 0.42;
              atkFlapBoost = profile.flapAmp * 0.45;
              atkTailBoost = 0.65;
              atkSpeedBoost = 1.6;
              atkGlow = 0.85 * snap + 0.28;
            } else if (p < 0.54) {
              // Quick wide draw-back between the two beats
              const t = (p - 0.43) / 0.11;
              const recock = Math.sin(t * Math.PI * 0.5);
              atkAlt = 0.57 + recock * 0.36;
              atkLungeZ = THREE.MathUtils.lerp(0.8, 0.05, recock);
              atkPitchX = THREE.MathUtils.lerp(0.26, -0.22, recock);
              atkSpineFlex = THREE.MathUtils.lerp(0.34, -0.22, recock);
              atkSweepBoost = THREE.MathUtils.lerp(1.05, -0.64, recock);
              atkFlareBoost = 0.55;
              atkFlapBoost = profile.flapAmp * 0.35;
              atkTailBoost = 0.5;
              atkSpeedBoost = 1.25;
              atkGlow = 0.62;
            } else if (p < 0.74) {
              // Beat 2: heavier emerald tempest double wing strike
              const t = (p - 0.54) / 0.20;
              const slam = Math.sin(t * Math.PI * 0.65);
              atkAlt = 0.93 - slam * 0.36;
              atkLungeZ = 0.05 + slam * 1.35;
              atkPitchX = -0.16 + slam * 0.5;
              atkSpineFlex = slam * 0.4;
              atkSweepBoost = THREE.MathUtils.lerp(-0.64, 1.24, Math.min(1, t * 1.35));
              atkFlareBoost = 0.52;
              atkFlapBoost = profile.flapAmp * 0.6;
              atkTailBoost = 0.82;
              atkSpeedBoost = 1.85;
              atkGlow = 1.05 * slam + 0.35;
            } else {
              // Graceful aerial soar recovery
              const t = (p - 0.74) / 0.26;
              const easeInOut = t * t * (3 - 2 * t);
              atkAlt = (1 - easeInOut) * 0.58;
              atkLungeZ = (1 - easeInOut) * 0.75;
              atkPitchX = (1 - easeInOut) * -0.14;
              atkSweepBoost = THREE.MathUtils.lerp(0.85, 0, easeInOut);
              atkFlareBoost = (1 - easeInOut) * 0.32;
              atkTailBoost = (1 - easeInOut) * 0.42;
              atkSpeedBoost = (1 - easeInOut) * 0.95;
              atkGlow = (1 - easeInOut) * 0.45;
            }
          } else {
            // Aerial dive & return onto Gate Card
            const atkArc = Math.sin(p * Math.PI);
            atkAlt = profile.canFly ? atkArc * 1.75 : 0;
            atkLungeZ = atkArc * Math.min(4.8, Math.max(2.25, input.targetDistance * 0.45));
            atkPitchX = atkArc * 0.32;
            atkSpineFlex = atkArc * 0.42;
            atkFlapBoost = atkArc * profile.flapAmp * 0.85;
            atkSweepBoost = atkArc * 0.32;
            atkTailBoost = atkArc * 0.25;
            atkSpeedBoost = atkArc * 1.45;
            atkGlow = atkArc * 0.45;
          }
        }

        const canFlyNow = profile.canFly && !freezeShell.visible;
        const flyingActive = input.flying || isStormSkyress;
        const isAirborne =
          canFlyNow &&
          (flyingActive ||
            attacking ||
            input.transformFly > 0.06 ||
            input.powerSurge > 0.12);

        const targetAlt = !canFlyNow
          ? 0
          : (flyingActive ? profile.hoverHeight + Math.sin(elapsed * 2.7) * 0.16 : 0) +
            atkAlt +
            input.transformFly * 1.4 +
            input.powerSurge * 0.65;

        const targetRealAlt = freezeShell.visible ? 0 : targetAlt + (!canFlyNow ? atkAlt : 0);
        smoothAlt = THREE.MathUtils.damp(smoothAlt, targetRealAlt, 7.5, delta);

        const targetFlapAmp =
          (isAirborne ? profile.flapAmp : profile.flapAmp * 0.24) +
          atkFlapBoost +
          input.powerSurge * profile.flapAmp * 0.55 +
          input.transformFly * profile.flapAmp * 0.65 +
          input.hitRecoil * (profile.flapAmp > 0 ? 0.25 : 0);

        const targetFlare =
          (canFlyNow && input.flying ? 0.14 : 0) +
          atkFlareBoost +
          input.powerSurge * (profile.flapAmp > 0 ? 0.48 : 0.12) +
          input.transformFly * (profile.flapAmp > 0 ? 0.58 : 0.12) +
          input.hitRecoil * (profile.flapAmp > 0 ? 0.36 : 0.08) -
          (input.defending && profile.flapAmp > 0 ? 0.18 : 0);

        const targetSweep =
          (input.defending ? -0.36 : 0) +
          atkSweepBoost -
          input.hitRecoil * 0.25;

        const targetTailAmp =
          profile.tailAmp * (canFlyNow && input.flying ? 1.25 : 1.0) +
          atkTailBoost +
          input.powerSurge * 0.28 +
          input.transformFly * 0.22;

        const baseCape = profile.capeAmp ?? 0;
        const targetCapeAmp =
          baseCape > 0
            ? baseCape + atkCapeBoost + input.powerSurge * 0.55 + input.hitRecoil * 0.45
            : 0;
        const targetCapeTrail =
          baseCape > 0
            ? atkCapeTrail + input.hitRecoil * -0.16 + input.powerSurge * 0.18
            : 0;

        // Idle subtle boxer guard shadowboxing bounce for boxer fighters
        const boxerGuardL =
          profile.attackStyle === 'boxer_melee' && !attacking && !freezeShell.visible
            ? Math.max(0, Math.sin(elapsed * 4.4)) * 0.14
            : 0;
        const boxerGuardR =
          profile.attackStyle === 'boxer_melee' && !attacking && !freezeShell.visible
            ? Math.max(0, -Math.sin(elapsed * 4.4)) * 0.14
            : 0;

        // Stagger/recoil crouch & defensive guard stance reactions
        const guardStance = input.defending && !attacking ? 0.65 : 0;
        const recoilCrouch = input.hitRecoil * (input.defending ? 0.45 : 0.32);
        const recoilTwist = input.defending
          ? 0
          : Math.sin(elapsed * 22) * 0.12 * input.hitRecoil + input.hitRecoil * 0.34;
        const recoilKnockback = input.hitRecoil * (input.defending ? 0.2 : 0.85);

        smoothFlapAmp = THREE.MathUtils.damp(smoothFlapAmp, targetFlapAmp * frozenFactor, 9, delta);
        smoothFlare = THREE.MathUtils.damp(smoothFlare, targetFlare, 9, delta);
        smoothSweep = THREE.MathUtils.damp(smoothSweep, targetSweep, 9, delta);
        smoothTailAmp = THREE.MathUtils.damp(smoothTailAmp, targetTailAmp * frozenFactor, 8, delta);
        smoothCapeAmp = THREE.MathUtils.damp(smoothCapeAmp, targetCapeAmp * frozenFactor, 10, delta);
        smoothCapeTrail = THREE.MathUtils.damp(smoothCapeTrail, targetCapeTrail * frozenFactor, 12, delta);
        smoothWeaponSwing = THREE.MathUtils.damp(smoothWeaponSwing, atkWeaponSwing * frozenFactor, 16, delta);
        smoothLeftPunch = THREE.MathUtils.damp(smoothLeftPunch, (atkLeftPunch + boxerGuardL) * frozenFactor, 22, delta);
        smoothRightPunch = THREE.MathUtils.damp(smoothRightPunch, (atkRightPunch + boxerGuardR) * frozenFactor, 22, delta);
        smoothKick = THREE.MathUtils.damp(smoothKick, atkKick * frozenFactor, 20, delta);
        smoothTwistY = THREE.MathUtils.damp(smoothTwistY, (atkTwistY + recoilTwist) * frozenFactor, 14, delta);
        smoothDodgeX = THREE.MathUtils.damp(smoothDodgeX, atkDodgeX * frozenFactor, 14, delta);
        smoothCrouch = THREE.MathUtils.damp(smoothCrouch, (atkCrouch + recoilCrouch) * frozenFactor, 16, delta);
        smoothGuardPose = THREE.MathUtils.damp(smoothGuardPose, guardStance * frozenFactor, 12, delta);

        const speedMult =
          1 +
          atkSpeedBoost +
          input.transformFly * 0.85 +
          input.powerSurge * 0.65 +
          (canFlyNow && input.flying ? 0.25 : 0);
        shaderClock += delta * speedMult * frozenFactor;

        const spineFlex =
          (atkSpineFlex - input.hitRecoil * (input.defending ? 0.14 : 0.48) + input.powerSurge * 0.18) *
          frozenFactor;

        if (uniforms) {
          uniforms.uTime.value = shaderClock;
          uniforms.uFlapAmp.value = smoothFlapAmp;
          uniforms.uWingFlare.value = smoothFlare;
          uniforms.uWingSweep.value = smoothSweep;
          uniforms.uTailAmp.value = smoothTailAmp;
          uniforms.uTailLift.value = profile.tailLift + (attacking ? 0.08 : 0);
          uniforms.uWeaponSwing.value = smoothWeaponSwing;
          uniforms.uLeftPunch.value = smoothLeftPunch;
          uniforms.uRightPunch.value = smoothRightPunch;
          uniforms.uKick.value = smoothKick;
          uniforms.uCrouch.value = smoothCrouch;
          uniforms.uGuardPose.value = smoothGuardPose;
          uniforms.uSpineFlex.value = spineFlex;
        }

        if (ingramRig && ingramRig.bones.length > 0) {
          const b = ingramRig.bones;
          const breath = Math.sin(shaderClock * 2.6) * 0.032 * frozenFactor;
          const flyPose = canFlyNow && (input.flying || attacking || input.transformFly > 0.08) ? 1 : 0;

          if (isMasterIngram) {
            // Root hips crouch/coiling + subtle breathing bob
            b[INGRAM_BONE.HIPS].position.y = 680 - smoothCrouch * 115 + breath * 140;
            b[INGRAM_BONE.SPINE].rotation.x = spineFlex * 0.34 + smoothCrouch * 0.22;
            b[INGRAM_BONE.CHEST].rotation.x = spineFlex * 0.36 + breath;
            b[INGRAM_BONE.CHEST].rotation.y = (smoothRightPunch * 0.36 - smoothLeftPunch * 0.24) * frozenFactor;

            // Alert ninja head tracking & recoil tilt
            b[INGRAM_BONE.HEAD].rotation.y =
              (Math.sin(elapsed * 1.35) * 0.06 * (1 - (attacking ? 0.85 : 0)) - smoothTwistY * 0.35) *
              frozenFactor;
            b[INGRAM_BONE.HEAD].rotation.x =
              (-spineFlex * 0.28 + smoothGuardPose * 0.14 - smoothKick * 0.12) * frozenFactor;

            // Arms: transform out of OBJ T-pose into natural agile ninja stance, guard X-block, or Fist Punch!
            const guardBlend = smoothGuardPose;
            const surgeFlare = (input.powerSurge + input.transformFly) * 0.42 * frozenFactor;
            const punchFactor = clamp01(smoothRightPunch);
            const kickFactor = clamp01(smoothKick);

            b[INGRAM_BONE.ARM_L_UPPER].rotation.z =
              0.54 - guardBlend * 0.22 - surgeFlare * 0.45 + kickFactor * 0.24 - punchFactor * 0.18;
            b[INGRAM_BONE.ARM_L_UPPER].rotation.y =
              0.28 + guardBlend * 0.65 - surgeFlare * 0.55 - punchFactor * 0.48 - kickFactor * 0.25;
            b[INGRAM_BONE.ARM_L_UPPER].rotation.x = -0.14 - guardBlend * 0.28;
            b[INGRAM_BONE.ARM_L_FORE].rotation.y = 0.48 + guardBlend * 0.55 - surgeFlare * 0.35;

            b[INGRAM_BONE.ARM_R_UPPER].rotation.z =
              -0.54 + guardBlend * 0.22 + surgeFlare * 0.45 + punchFactor * 0.48 - kickFactor * 0.24;
            b[INGRAM_BONE.ARM_R_UPPER].rotation.y =
              -0.28 - guardBlend * 0.65 + surgeFlare * 0.55 - punchFactor * 1.05 + kickFactor * 0.25;
            b[INGRAM_BONE.ARM_R_UPPER].rotation.x = -0.14 - guardBlend * 0.28 + punchFactor * 0.12;
            b[INGRAM_BONE.ARM_R_FORE].rotation.y = -0.48 - guardBlend * 0.55 + punchFactor * 0.42;

            // Twin 3-segment Back Wings: natural spread + aerodynamic flap wave + flare + guard fold
            const flapWaveRoot = Math.sin(shaderClock * profile.flapSpeed) * smoothFlapAmp;
            const flapWaveMid = Math.sin(shaderClock * profile.flapSpeed - 0.72) * smoothFlapAmp * 1.15;
            const flapWaveTip = Math.sin(shaderClock * profile.flapSpeed - 1.38) * smoothFlapAmp * 1.35;
            const wingSpread = 0.28 + smoothFlare * 0.72 + (attacking ? 0.26 : 0) - guardBlend * 0.32;
            const wingPitch = 0.16 + smoothSweep * 0.55 + flapWaveRoot * 0.52;

            b[INGRAM_BONE.WING_L_ROOT].rotation.z = -wingSpread - Math.max(0, flapWaveRoot) * 0.45;
            b[INGRAM_BONE.WING_L_ROOT].rotation.x = wingPitch;
            b[INGRAM_BONE.WING_L_ROOT].rotation.y = 0.18 + smoothFlare * 0.35 - flapWaveRoot * 0.36;
            b[INGRAM_BONE.WING_L_MID].rotation.z = -0.08 - flapWaveMid * 0.52;
            b[INGRAM_BONE.WING_L_MID].rotation.x = flapWaveMid * 0.48;
            b[INGRAM_BONE.WING_L_TIP].rotation.z = -flapWaveTip * 0.58;
            b[INGRAM_BONE.WING_L_TIP].rotation.x = flapWaveTip * 0.56;

            b[INGRAM_BONE.WING_R_ROOT].rotation.z = wingSpread + Math.max(0, flapWaveRoot) * 0.45;
            b[INGRAM_BONE.WING_R_ROOT].rotation.x = wingPitch;
            b[INGRAM_BONE.WING_R_ROOT].rotation.y = -0.18 - smoothFlare * 0.35 + flapWaveRoot * 0.36;
            b[INGRAM_BONE.WING_R_MID].rotation.z = 0.08 + flapWaveMid * 0.52;
            b[INGRAM_BONE.WING_R_MID].rotation.x = flapWaveMid * 0.48;
            b[INGRAM_BONE.WING_R_TIP].rotation.z = flapWaveTip * 0.58;
            b[INGRAM_BONE.WING_R_TIP].rotation.x = flapWaveTip * 0.56;

            const crouchKnee = smoothCrouch * 0.58 + guardBlend * 0.28 + flyPose * 0.26;
            b[INGRAM_BONE.LEG_L].rotation.x =
              -crouchKnee * 0.55 + kickFactor * 0.32 - punchFactor * 0.22;
            b[INGRAM_BONE.KNEE_L].rotation.x = crouchKnee * 1.15 + kickFactor * 0.58 + punchFactor * 0.28;

            b[INGRAM_BONE.LEG_R].rotation.x =
              -crouchKnee * 0.55 - kickFactor * 1.22 + punchFactor * 0.24;
            b[INGRAM_BONE.KNEE_R].rotation.x =
              Math.max(0.04, crouchKnee * 1.15 * (1 - kickFactor * 0.92));

            b[INGRAM_BONE.COAT_TAIL].rotation.x =
              0.08 + smoothTailAmp * 0.85 + Math.sin(shaderClock * 4.4) * smoothTailAmp * 0.55 + (attacking ? 0.28 : 0);
            b[INGRAM_BONE.COAT_TAIL].rotation.z = Math.sin(shaderClock * 3.1) * smoothTailAmp * 0.38;
          } else if (isCosmicIngram) {
            // Cosmic Ingram (Sparks Evolution): agile winged stance, sweeping 12-feather wings, kick & punch
            b[INGRAM_BONE.HIPS].position.y = 640 - smoothCrouch * 105 + breath * 130;
            b[INGRAM_BONE.SPINE].rotation.x = spineFlex * 0.32 + smoothCrouch * 0.2;
            b[INGRAM_BONE.CHEST].rotation.x = spineFlex * 0.34 + breath;
            b[INGRAM_BONE.CHEST].rotation.y = (smoothRightPunch * 0.38 - smoothLeftPunch * 0.24) * frozenFactor;

            b[INGRAM_BONE.HEAD].rotation.y =
              (Math.sin(elapsed * 1.45) * 0.06 * (1 - (attacking ? 0.85 : 0)) - smoothTwistY * 0.34) *
              frozenFactor;
            b[INGRAM_BONE.HEAD].rotation.x =
              (-spineFlex * 0.26 + smoothGuardPose * 0.14 - smoothKick * 0.12) * frozenFactor;

            const guardBlend = smoothGuardPose;
            const surgeFlare = (input.powerSurge + input.transformFly) * 0.42 * frozenFactor;
            const punchFactor = clamp01(smoothRightPunch);
            const kickFactor = clamp01(smoothKick);

            // Arms already slant ~35 deg downward in OBJ bind pose -> compact crisp combat stance
            b[INGRAM_BONE.ARM_L_UPPER].rotation.z =
              0.24 - guardBlend * 0.2 - surgeFlare * 0.38 + kickFactor * 0.2 - punchFactor * 0.16;
            b[INGRAM_BONE.ARM_L_UPPER].rotation.y =
              0.32 + guardBlend * 0.58 - surgeFlare * 0.45 - punchFactor * 0.44 - kickFactor * 0.22;
            b[INGRAM_BONE.ARM_L_UPPER].rotation.x = -0.1 - guardBlend * 0.22;
            b[INGRAM_BONE.ARM_L_FORE].rotation.y = 0.42 + guardBlend * 0.5 - surgeFlare * 0.28;

            b[INGRAM_BONE.ARM_R_UPPER].rotation.z =
              -0.24 + guardBlend * 0.2 + surgeFlare * 0.38 + punchFactor * 0.42 - kickFactor * 0.2;
            b[INGRAM_BONE.ARM_R_UPPER].rotation.y =
              -0.32 - guardBlend * 0.58 + surgeFlare * 0.45 - punchFactor * 1.05 + kickFactor * 0.22;
            b[INGRAM_BONE.ARM_R_UPPER].rotation.x = -0.1 - guardBlend * 0.22 + punchFactor * 0.14;
            b[INGRAM_BONE.ARM_R_FORE].rotation.y = -0.42 - guardBlend * 0.5 + punchFactor * 0.38;

            // Giant 12-feather back wings extending along -Z:
            // +rotY flares Left (-X), -rotY flares Right (+X); +rotX lifts wingtips up; +rotZ/-rotZ fans blades open
            const flapRoot = Math.sin(shaderClock * profile.flapSpeed) * smoothFlapAmp;
            const flapMid = Math.sin(shaderClock * profile.flapSpeed - 0.78) * smoothFlapAmp * 1.1;
            const flapTip = Math.sin(shaderClock * profile.flapSpeed - 1.45) * smoothFlapAmp * 1.25;
            const wingFan = 0.48 + smoothFlare * 0.58 + (attacking ? 0.28 : 0) - guardBlend * 0.35;
            const wingRoll = 0.26 + smoothFlare * 0.32;

            b[INGRAM_BONE.WING_L_ROOT].rotation.y = wingFan + flapRoot * 0.48;
            b[INGRAM_BONE.WING_L_ROOT].rotation.x = 0.08 + smoothSweep * 0.45 + flapRoot * 0.36;
            b[INGRAM_BONE.WING_L_ROOT].rotation.z = wingRoll + Math.max(0, flapRoot) * 0.22;
            b[INGRAM_BONE.WING_L_MID].rotation.y = 0.14 + flapMid * 0.42;
            b[INGRAM_BONE.WING_L_MID].rotation.x = flapMid * 0.32;
            b[INGRAM_BONE.WING_L_TIP].rotation.y = 0.12 + flapTip * 0.46;
            b[INGRAM_BONE.WING_L_TIP].rotation.x = flapTip * 0.36;

            b[INGRAM_BONE.WING_R_ROOT].rotation.y = -wingFan - flapRoot * 0.48;
            b[INGRAM_BONE.WING_R_ROOT].rotation.x = 0.08 + smoothSweep * 0.45 + flapRoot * 0.36;
            b[INGRAM_BONE.WING_R_ROOT].rotation.z = -wingRoll - Math.max(0, flapRoot) * 0.22;
            b[INGRAM_BONE.WING_R_MID].rotation.y = -0.14 - flapMid * 0.42;
            b[INGRAM_BONE.WING_R_MID].rotation.x = flapMid * 0.32;
            b[INGRAM_BONE.WING_R_TIP].rotation.y = -0.12 - flapTip * 0.46;
            b[INGRAM_BONE.WING_R_TIP].rotation.x = flapTip * 0.36;

            const crouchKnee = smoothCrouch * 0.5 + guardBlend * 0.24 + flyPose * 0.22;
            b[INGRAM_BONE.LEG_L].rotation.x =
              -crouchKnee * 0.48 + kickFactor * 0.3 - punchFactor * 0.18;
            b[INGRAM_BONE.KNEE_L].rotation.x = crouchKnee * 0.96 + kickFactor * 0.52 + punchFactor * 0.24;

            b[INGRAM_BONE.LEG_R].rotation.x =
              -crouchKnee * 0.48 - kickFactor * 1.18 + punchFactor * 0.22;
            b[INGRAM_BONE.KNEE_R].rotation.x =
              Math.max(0.04, crouchKnee * 0.96 * (1 - kickFactor * 0.9));

            // Flowing feathered rear tail plume
            b[INGRAM_BONE.COAT_TAIL].rotation.x =
              0.06 + smoothTailAmp * 0.65 + Math.sin(shaderClock * 4.2) * smoothTailAmp * 0.48 + (attacking ? 0.25 : 0);
            b[INGRAM_BONE.COAT_TAIL].rotation.y = Math.sin(shaderClock * 2.9) * smoothTailAmp * 0.42;
          }
        }

        if (skyressRig && skyressRig.bones.length > 0) {
          const b = skyressRig.bones;
          const guardBlend = smoothGuardPose;
          const surge = (input.powerSurge + input.transformFly) * frozenFactor;
          const wingBeatSweep = smoothSweep;

          // Asymmetric avian wing-stroke curve: graceful upstroke, crisp aerodynamic downstroke, sequential feather lag
          const flapPhase = shaderClock * profile.flapSpeed;
          const shapeStroke = (ph: number) => Math.sin(ph) - 0.18 * Math.sin(ph * 2);
          const shStroke = shapeStroke(flapPhase) * smoothFlapAmp;
          const upStroke = shapeStroke(flapPhase - 0.48) * smoothFlapAmp;
          const mdStroke = shapeStroke(flapPhase - 0.96) * smoothFlapAmp;
          const tpStroke = shapeStroke(flapPhase - 1.44) * smoothFlapAmp;
          const featherPitch = Math.cos(flapPhase) * smoothFlapAmp;

          // Action-reaction flight lift: torso rises slightly as wings beat down
          const strokeLiftBob = (-shStroke * 22 + Math.sin(flapPhase * 0.5) * 6) * frozenFactor;
          b[SKYRESS_BONE.ROOT].position.y = 42 + strokeLiftBob;
          b[SKYRESS_BONE.BODY].rotation.x = 0.08 + spineFlex * 0.34 + surge * 0.12 - shStroke * 0.09;
          b[SKYRESS_BONE.BODY].rotation.y =
            Math.sin(shaderClock * 1.6) * 0.04 * (1 - (attacking ? 0.75 : 0)) * frozenFactor;

          b[SKYRESS_BONE.HEAD].rotation.x =
            (-spineFlex * 0.28 + shStroke * 0.06 + guardBlend * 0.16 - input.hitRecoil * 0.24) *
            frozenFactor;
          b[SKYRESS_BONE.HEAD].rotation.y =
            Math.sin(elapsed * 1.35) * 0.05 * (1 - (attacking ? 0.85 : 0)) * frozenFactor;

          // 4-joint Left (-X) & Right (+X) Swept Gull-Wings:
          // Left: -rotZ = lift UP, +rotZ = beat DOWN; +rotY = sweep FORWARD (+Z), -rotY = pull BACK (-Z); rotX = feather pitch
          // Right: +rotZ = lift UP, -rotZ = beat DOWN; -rotY = sweep FORWARD (+Z), +rotY = pull BACK (-Z)
          const beatFwd = attacking ? wingBeatSweep : wingBeatSweep * 0.45 - 0.14;
          const dihedralLift = (0.12 + smoothFlare * 0.22 - guardBlend * 0.24) * frozenFactor;
          const strikeDown = Math.max(0, beatFwd) * 0.42;
          const strikeBackLift = Math.max(0, -beatFwd) * 0.22;
          const flapMix = attacking ? 0.42 : 1.0;

          // Sympathetic secondary motion on upper secondary wing plumes so they never separate from shoulders
          b[SKYRESS_BONE.PLUME_L].rotation.z =
            -0.06 - dihedralLift * 0.28 - shStroke * 0.16 * flapMix + strikeDown * 0.14;
          b[SKYRESS_BONE.PLUME_L].rotation.y =
            beatFwd * 0.26 - shStroke * 0.08 * flapMix - guardBlend * 0.14;
          b[SKYRESS_BONE.PLUME_L].rotation.x =
            -0.06 + featherPitch * 0.08 * flapMix - Math.max(0, beatFwd) * 0.14;

          b[SKYRESS_BONE.PLUME_R].rotation.z =
            0.06 + dihedralLift * 0.28 + shStroke * 0.16 * flapMix - strikeDown * 0.14;
          b[SKYRESS_BONE.PLUME_R].rotation.y =
            -beatFwd * 0.26 + shStroke * 0.08 * flapMix + guardBlend * 0.14;
          b[SKYRESS_BONE.PLUME_R].rotation.x =
            -0.06 + featherPitch * 0.08 * flapMix - Math.max(0, beatFwd) * 0.14;

          b[SKYRESS_BONE.WING_L_SHOULDER].rotation.z =
            -dihedralLift - strikeBackLift + strikeDown - shStroke * 0.46 * flapMix;
          b[SKYRESS_BONE.WING_L_SHOULDER].rotation.y =
            beatFwd * 0.56 - shStroke * 0.14 * flapMix - guardBlend * 0.26;
          b[SKYRESS_BONE.WING_L_SHOULDER].rotation.x =
            -featherPitch * 0.22 * flapMix + Math.max(0, beatFwd) * 0.2;

          b[SKYRESS_BONE.WING_L_UPPER].rotation.z =
            strikeDown * 0.28 - upStroke * 0.34 * flapMix;
          b[SKYRESS_BONE.WING_L_UPPER].rotation.y =
            beatFwd * 0.38 - upStroke * 0.12 * flapMix;
          b[SKYRESS_BONE.WING_L_UPPER].rotation.x = -featherPitch * 0.14 * flapMix;

          b[SKYRESS_BONE.WING_L_MID].rotation.z =
            strikeDown * 0.18 - mdStroke * 0.38 * flapMix;
          b[SKYRESS_BONE.WING_L_MID].rotation.y =
            beatFwd * 0.26 - mdStroke * 0.14 * flapMix;
          b[SKYRESS_BONE.WING_L_MID].rotation.x = -featherPitch * 0.1 * flapMix;

          b[SKYRESS_BONE.WING_L_TIP].rotation.z = -tpStroke * 0.44 * flapMix;
          b[SKYRESS_BONE.WING_L_TIP].rotation.y =
            beatFwd * 0.2 - tpStroke * 0.16 * flapMix;

          b[SKYRESS_BONE.WING_R_SHOULDER].rotation.z =
            dihedralLift + strikeBackLift - strikeDown + shStroke * 0.46 * flapMix;
          b[SKYRESS_BONE.WING_R_SHOULDER].rotation.y =
            -beatFwd * 0.56 + shStroke * 0.14 * flapMix + guardBlend * 0.26;
          b[SKYRESS_BONE.WING_R_SHOULDER].rotation.x =
            -featherPitch * 0.22 * flapMix + Math.max(0, beatFwd) * 0.2;

          b[SKYRESS_BONE.WING_R_UPPER].rotation.z =
            -strikeDown * 0.28 + upStroke * 0.34 * flapMix;
          b[SKYRESS_BONE.WING_R_UPPER].rotation.y =
            -beatFwd * 0.38 + upStroke * 0.12 * flapMix;
          b[SKYRESS_BONE.WING_R_UPPER].rotation.x = -featherPitch * 0.14 * flapMix;

          b[SKYRESS_BONE.WING_R_MID].rotation.z =
            -strikeDown * 0.18 + mdStroke * 0.38 * flapMix;
          b[SKYRESS_BONE.WING_R_MID].rotation.y =
            -beatFwd * 0.26 + mdStroke * 0.14 * flapMix;
          b[SKYRESS_BONE.WING_R_MID].rotation.x = -featherPitch * 0.1 * flapMix;

          b[SKYRESS_BONE.WING_R_TIP].rotation.z = tpStroke * 0.44 * flapMix;
          b[SKYRESS_BONE.WING_R_TIP].rotation.y =
            -beatFwd * 0.2 + tpStroke * 0.16 * flapMix;

          // 5-segment Undulating Ventus Phoenix Tail
          const tailLift = profile.tailLift + (attacking ? 0.14 : 0) + surge * 0.14;
          const tailFreq = 3.8 + (attacking ? 3.0 : 0);
          b[SKYRESS_BONE.TAIL_1].rotation.x = tailLift + Math.sin(shaderClock * tailFreq) * smoothTailAmp * 0.24;
          b[SKYRESS_BONE.TAIL_1].rotation.y = Math.cos(shaderClock * 2.5) * smoothTailAmp * 0.22;

          b[SKYRESS_BONE.TAIL_2].rotation.x = Math.sin(shaderClock * tailFreq - 0.7) * smoothTailAmp * 0.28;
          b[SKYRESS_BONE.TAIL_2].rotation.y = Math.cos(shaderClock * 2.5 - 0.6) * smoothTailAmp * 0.26;

          b[SKYRESS_BONE.TAIL_3].rotation.x = Math.sin(shaderClock * tailFreq - 1.4) * smoothTailAmp * 0.32;
          b[SKYRESS_BONE.TAIL_3].rotation.y = Math.cos(shaderClock * 2.5 - 1.2) * smoothTailAmp * 0.3;

          b[SKYRESS_BONE.TAIL_4].rotation.x = Math.sin(shaderClock * tailFreq - 2.1) * smoothTailAmp * 0.38;
          b[SKYRESS_BONE.TAIL_4].rotation.y = Math.cos(shaderClock * 2.5 - 1.8) * smoothTailAmp * 0.34;

          b[SKYRESS_BONE.TAIL_5].rotation.x = Math.sin(shaderClock * tailFreq - 2.8) * smoothTailAmp * 0.44;
          b[SKYRESS_BONE.TAIL_5].rotation.y = Math.cos(shaderClock * 2.5 - 2.4) * smoothTailAmp * 0.4;
        }

        if (maxusRig && maxusRig.bones.length > 0) {
          const b = maxusRig.bones;
          const breath = Math.sin(shaderClock * 2.4) * 0.028 * frozenFactor;
          const crouchDip = smoothCrouch * 85;
          const guardBlend = smoothGuardPose;
          const barrage = clamp01((smoothLeftPunch + smoothRightPunch) * 0.5);
          const surge = (input.powerSurge + input.transformFly) * frozenFactor;

          b[MAXUS_BONE.ROOT].position.y = 480 - crouchDip + breath * 95;
          b[MAXUS_BONE.SPINE].rotation.x = spineFlex * 0.26 + smoothCrouch * 0.18;
          b[MAXUS_BONE.CHEST].rotation.x = spineFlex * 0.28 + breath;
          b[MAXUS_BONE.CHEST].rotation.y = Math.sin(elapsed * 1.2) * 0.04 * (1 - barrage) * frozenFactor;

          // Fierce Dragonoid head tracking enemy
          b[MAXUS_BONE.HEAD].rotation.x = (-spineFlex * 0.35 + barrage * 0.14 - surge * 0.18) * frozenFactor;
          b[MAXUS_BONE.HEAD].rotation.y = Math.sin(elapsed * 1.1) * 0.07 * (1 - barrage) * frozenFactor;

          // Heavy mechanical Trap Gauntlets: guard brace vs cannon/fist forward barrage
          b[MAXUS_BONE.ARM_L_UPPER].rotation.x = -0.18 - barrage * 0.42 - guardBlend * 0.32;
          b[MAXUS_BONE.ARM_L_UPPER].rotation.y = 0.22 + barrage * 0.28 + guardBlend * 0.52;
          b[MAXUS_BONE.ARM_L_UPPER].rotation.z = 0.14 - barrage * 0.12 - surge * 0.16;
          b[MAXUS_BONE.ARM_L_FORE].rotation.x = -0.22 - barrage * 0.26 - guardBlend * 0.28;

          b[MAXUS_BONE.ARM_R_UPPER].rotation.x = -0.18 - barrage * 0.42 - guardBlend * 0.32;
          b[MAXUS_BONE.ARM_R_UPPER].rotation.y = -0.22 - barrage * 0.28 - guardBlend * 0.52;
          b[MAXUS_BONE.ARM_R_UPPER].rotation.z = -0.14 + barrage * 0.12 + surge * 0.16;
          b[MAXUS_BONE.ARM_R_FORE].rotation.x = -0.22 - barrage * 0.26 - guardBlend * 0.28;

          // 4 Shoulder Cannons aim down & kick back when firing Pyrus blasts
          const cannonRecoil = barrage * Math.sin(shaderClock * 18) * 0.08;
          b[MAXUS_BONE.CANNON_L].rotation.x = 0.18 * barrage + cannonRecoil - surge * 0.15;
          b[MAXUS_BONE.CANNON_L].rotation.z = 0.06 + surge * 0.12;
          b[MAXUS_BONE.CANNON_R].rotation.x = 0.18 * barrage + cannonRecoil - surge * 0.15;
          b[MAXUS_BONE.CANNON_R].rotation.z = -0.06 - surge * 0.12;

          // Grounded braced knees
          const legFlex = smoothCrouch * 0.42 + guardBlend * 0.2;
          b[MAXUS_BONE.LEG_L].rotation.x = -legFlex * 0.45;
          b[MAXUS_BONE.FOOT_L].rotation.x = legFlex * 0.45;
          b[MAXUS_BONE.LEG_R].rotation.x = -legFlex * 0.45;
          b[MAXUS_BONE.FOOT_R].rotation.x = legFlex * 0.45;

          // Heavy 3-segment armored Dragonoid tail whip & balance sway
          const tWave1 = Math.sin(shaderClock * 3.1) * smoothTailAmp * 0.45;
          const tWave2 = Math.sin(shaderClock * 3.1 - 0.75) * smoothTailAmp * 0.55;
          const tWave3 = Math.sin(shaderClock * 3.1 - 1.5) * smoothTailAmp * 0.65;
          b[MAXUS_BONE.TAIL_1].rotation.y = tWave1;
          b[MAXUS_BONE.TAIL_1].rotation.x = 0.04 + smoothTailAmp * 0.18;
          b[MAXUS_BONE.TAIL_2].rotation.y = tWave2;
          b[MAXUS_BONE.TAIL_3].rotation.y = tWave3;
        }

        if (percivalRig && percivalRig.bones.length > 0) {
          const b = percivalRig.bones;
          const breath = Math.sin(shaderClock * 2.8) * 0.03 * frozenFactor;
          const guardBlend = smoothGuardPose;
          const surge = (input.powerSurge + input.transformFly) * frozenFactor;
          const leftJab = Math.max(0, smoothLeftPunch);
          const leftTuck = Math.max(0, -smoothLeftPunch);
          const rightCross = Math.max(0, smoothRightPunch);
          const rightTuck = Math.max(0, -smoothRightPunch);
          const crouchKnee = clamp01(smoothCrouch * 0.68 + guardBlend * 0.28);

          // Pelvis crouch/weave + torso boxer rotation
          b[PERCIVAL_BONE.PELVIS].position.y = 645 - crouchKnee * 95 + breath * 85;
          b[PERCIVAL_BONE.PELVIS].rotation.y = smoothTwistY * 0.22;
          b[PERCIVAL_BONE.SPINE].rotation.x = spineFlex * 0.32 + smoothCrouch * 0.22;
          b[PERCIVAL_BONE.SPINE].rotation.y = (leftJab * 0.34 - rightCross * 0.42) * frozenFactor;
          b[PERCIVAL_BONE.CHEST].rotation.x = spineFlex * 0.34 + breath;
          b[PERCIVAL_BONE.CHEST].rotation.y = (leftJab * 0.38 - rightCross * 0.46) * frozenFactor;
          b[PERCIVAL_BONE.CHEST].rotation.z = (leftJab - rightCross) * 0.08 * frozenFactor;

          // Knight helmet tracks opponent cleanly through twists and impacts
          b[PERCIVAL_BONE.NECK].rotation.y = -smoothTwistY * 0.16 * frozenFactor;
          b[PERCIVAL_BONE.HEAD].rotation.y =
            (Math.sin(elapsed * 1.4) * 0.05 * (1 - (attacking ? 0.85 : 0)) - smoothTwistY * 0.24) *
            frozenFactor;
          b[PERCIVAL_BONE.HEAD].rotation.x =
            (-spineFlex * 0.3 + guardBlend * 0.14 - input.hitRecoil * 0.25) * frozenFactor;

          // Left Arm & Gauntlet: natural Darkus boxer guard -> snappy Left Jab -> X-guard brace
          b[PERCIVAL_BONE.UPPER_ARM_L].rotation.z =
            0.42 - leftJab * 0.28 + leftTuck * 0.16 - guardBlend * 0.14 - surge * 0.24;
          b[PERCIVAL_BONE.UPPER_ARM_L].rotation.y =
            0.42 + leftJab * 0.82 + guardBlend * 0.46 - surge * 0.26;
          b[PERCIVAL_BONE.UPPER_ARM_L].rotation.x = -0.14 - guardBlend * 0.24 + leftJab * 0.12;
          b[PERCIVAL_BONE.FOREARM_L].rotation.y =
            Math.max(0.06, 0.56 + guardBlend * 0.44 + leftTuck * 0.22 - leftJab * 0.48);
          b[PERCIVAL_BONE.FOREARM_L].rotation.z = -0.26 + leftJab * 0.18 - guardBlend * 0.16;
          b[PERCIVAL_BONE.HAND_L].rotation.y = leftJab * 0.18 + guardBlend * 0.2;

          // Right Arm & Gauntlet: natural Darkus boxer guard -> heavy Right Cross -> X-guard brace
          b[PERCIVAL_BONE.UPPER_ARM_R].rotation.z =
            -0.42 + rightCross * 0.28 - rightTuck * 0.16 + guardBlend * 0.14 + surge * 0.24;
          b[PERCIVAL_BONE.UPPER_ARM_R].rotation.y =
            -0.42 - rightCross * 0.9 - guardBlend * 0.46 + surge * 0.26;
          b[PERCIVAL_BONE.UPPER_ARM_R].rotation.x = -0.14 - guardBlend * 0.24 + rightCross * 0.12;
          b[PERCIVAL_BONE.FOREARM_R].rotation.y =
            Math.min(-0.06, -0.56 - guardBlend * 0.44 - rightTuck * 0.22 + rightCross * 0.52);
          b[PERCIVAL_BONE.FOREARM_R].rotation.z = 0.26 - rightCross * 0.18 + guardBlend * 0.16;
          b[PERCIVAL_BONE.HAND_R].rotation.y = -rightCross * 0.18 - guardBlend * 0.2;

          // Grounded athletic boxer footwork & knee flex
          b[PERCIVAL_BONE.THIGH_L].rotation.x = -0.08 - crouchKnee * 0.46 - leftJab * 0.12;
          b[PERCIVAL_BONE.SHIN_L].rotation.x = 0.12 + crouchKnee * 0.88;
          b[PERCIVAL_BONE.FOOT_L].rotation.x = -0.04 - crouchKnee * 0.42;

          b[PERCIVAL_BONE.THIGH_R].rotation.x = 0.08 - crouchKnee * 0.42 + rightCross * 0.14;
          b[PERCIVAL_BONE.SHIN_R].rotation.x = 0.12 + crouchKnee * 0.84;
          b[PERCIVAL_BONE.FOOT_R].rotation.x = -0.2 - crouchKnee * 0.42;

          // 6-Bone Flowing Darkus Cape: continuous wind ripples, dash trail, torso whip, and guard shroud flare
          const capeWaveAmp = Math.min(0.58, smoothCapeAmp) * frozenFactor;
          const capeWaveRate = 5.4;
          const waveL1 = Math.sin(shaderClock * capeWaveRate) * capeWaveAmp;
          const waveL2 = Math.sin(shaderClock * capeWaveRate - 0.85) * capeWaveAmp * 1.25;
          const waveL3 = Math.sin(shaderClock * capeWaveRate - 1.7) * capeWaveAmp * 1.5;

          const waveR1 = Math.sin(shaderClock * capeWaveRate + 0.55) * capeWaveAmp;
          const waveR2 = Math.sin(shaderClock * capeWaveRate + 0.55 - 0.85) * capeWaveAmp * 1.25;
          const waveR3 = Math.sin(shaderClock * capeWaveRate + 0.55 - 1.7) * capeWaveAmp * 1.5;

          const baseTrail = Math.max(
            0.06,
            0.14 + smoothCapeTrail * 1.35 + surge * 0.42 + smoothCrouch * 0.25,
          );
          const twistFlare = smoothTwistY * 0.28;
          const guardWrap = guardBlend * 0.28;

          b[PERCIVAL_BONE.CAPE_ROOT_L].rotation.x = Math.max(0.02, baseTrail * 0.55 + waveL1 * 0.35);
          b[PERCIVAL_BONE.CAPE_ROOT_L].rotation.z =
            -0.05 - Math.abs(waveL1) * 0.18 - surge * 0.16 - guardWrap * 0.4;
          b[PERCIVAL_BONE.CAPE_ROOT_L].rotation.y =
            twistFlare * 0.4 + Math.cos(shaderClock * 3.6) * capeWaveAmp * 0.25;

          b[PERCIVAL_BONE.CAPE_MID_L].rotation.x = Math.max(-0.04, baseTrail * 0.42 + waveL2 * 0.52);
          b[PERCIVAL_BONE.CAPE_MID_L].rotation.z = -0.04 - waveL2 * 0.24 - guardWrap * 0.35;
          b[PERCIVAL_BONE.CAPE_MID_L].rotation.y = twistFlare * 0.5 + waveL2 * 0.22;

          b[PERCIVAL_BONE.CAPE_TIP_L].rotation.x = baseTrail * 0.32 + waveL3 * 0.68;
          b[PERCIVAL_BONE.CAPE_TIP_L].rotation.z = -waveL3 * 0.28;
          b[PERCIVAL_BONE.CAPE_TIP_L].rotation.y = waveL3 * 0.28;

          b[PERCIVAL_BONE.CAPE_ROOT_R].rotation.x = Math.max(0.02, baseTrail * 0.55 + waveR1 * 0.35);
          b[PERCIVAL_BONE.CAPE_ROOT_R].rotation.z =
            0.05 + Math.abs(waveR1) * 0.18 + surge * 0.16 + guardWrap * 0.4;
          b[PERCIVAL_BONE.CAPE_ROOT_R].rotation.y =
            twistFlare * 0.4 - Math.cos(shaderClock * 3.6 + 0.55) * capeWaveAmp * 0.25;

          b[PERCIVAL_BONE.CAPE_MID_R].rotation.x = Math.max(-0.04, baseTrail * 0.42 + waveR2 * 0.52);
          b[PERCIVAL_BONE.CAPE_MID_R].rotation.z = 0.04 + waveR2 * 0.24 + guardWrap * 0.35;
          b[PERCIVAL_BONE.CAPE_MID_R].rotation.y = twistFlare * 0.5 - waveR2 * 0.22;

          b[PERCIVAL_BONE.CAPE_TIP_R].rotation.x = baseTrail * 0.32 + waveR3 * 0.68;
          b[PERCIVAL_BONE.CAPE_TIP_R].rotation.z = waveR3 * 0.28;
          b[PERCIVAL_BONE.CAPE_TIP_R].rotation.y = -waveR3 * 0.28;
        }

        // Subtle emissive combat reaction across character armor + impact flash
        const glowPulse =
          0.03 +
          input.powerSurge * 0.52 +
          atkGlow +
          input.transformFly * 0.45 +
          input.hitRecoil * 0.35 +
          (input.defending ? 0.22 : 0);
        for (const m of materials) {
          const pm = m as THREE.MeshPhongMaterial;
          if ('emissiveIntensity' in pm) {
            pm.emissiveIntensity = glowPulse;
          }
        }

        // Lunge toward target on attack, braced/staggered knockback on hit
        const lungeZ = atkLungeZ - recoilKnockback;
        const idleBreath = Math.sin(elapsed * 2.15) * 0.026 * frozenFactor * (attacking ? 0.28 : 1);
        const idleSway = Math.sin(elapsed * 0.72 + 0.4) * 0.022 * frozenFactor * (attacking ? 0.18 : 1);
        bodyGroup.position.x = smoothDodgeX + idleSway * 0.35;
        bodyGroup.position.y = smoothAlt + idleBreath;
        bodyGroup.position.z = lungeZ;
        bodyGroup.rotation.y = smoothTwistY + idleSway;
        bodyGroup.rotation.x =
          (atkPitchX -
            input.hitRecoil * (input.defending ? 0.1 : 0.38) -
            input.powerSurge * 0.18 +
            (canFlyNow && input.flying ? Math.sin(elapsed * 2.5) * 0.06 : 0)) *
          frozenFactor;
        bodyGroup.rotation.z =
          ((canFlyNow && (input.flying || attacking)
            ? Math.sin(elapsed * 2.1) * 0.07
            : Math.sin(elapsed * 1.6) * 0.015) -
            input.hitRecoil * (input.defending ? 0 : 0.14)) *
          frozenFactor;

        if (shieldDome.visible) {
          shieldDome.position.y = 1.35 + smoothAlt * 0.45;
          shieldDome.rotation.y += delta * 1.4;
          const shieldPulse = 1 + input.hitRecoil * 0.14;
          shieldDome.scale.setScalar(shieldPulse);
          (shieldDome.material as THREE.MeshStandardMaterial).opacity =
            0.28 + input.hitRecoil * 0.42;
        }
        if (freezeShell.visible) {
          freezeShell.rotation.y += delta * 0.3;
        }

        return {
          altitude: smoothAlt,
          lungeZ,
          defending: input.defending,
        };
      },
    };
  }

  // Build 10–14 part procedural articulated monster rig (for species without OBJ/GLB e.g. Subterra)
  const { shellMat, darkArmorMat, trimMat, coreMat } = createMaterials(element);
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const footGeo = new THREE.BoxGeometry(0.36, 0.2, 0.62);
  const leftFoot = new THREE.Mesh(footGeo, darkArmorMat);
  leftFoot.position.set(-0.42, 0.1, 0.1);
  leftFoot.castShadow = true;
  leftFoot.receiveShadow = true;
  bodyGroup.add(leftFoot);

  const rightFoot = new THREE.Mesh(footGeo, darkArmorMat);
  rightFoot.position.set(0.42, 0.1, 0.1);
  rightFoot.castShadow = true;
  rightFoot.receiveShadow = true;
  bodyGroup.add(rightFoot);

  const legGeo = new THREE.CylinderGeometry(0.16, 0.22, 0.72, 8);
  const leftLeg = new THREE.Mesh(legGeo, shellMat);
  leftLeg.position.set(-0.4, 0.52, -0.02);
  leftLeg.rotation.x = -0.15;
  leftLeg.castShadow = true;
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, shellMat);
  rightLeg.position.set(0.4, 0.52, -0.02);
  rightLeg.rotation.x = -0.15;
  rightLeg.castShadow = true;
  bodyGroup.add(rightLeg);

  const torso = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 1), shellMat);
  torso.scale.set(1.0, 1.25, 0.88);
  torso.position.set(0, 1.25, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  const pauldronGeo = new THREE.ConeGeometry(0.34, 0.62, 5);
  const leftPauldron = new THREE.Mesh(pauldronGeo, trimMat);
  leftPauldron.position.set(-0.68, 1.65, 0);
  leftPauldron.rotation.z = 0.75;
  leftPauldron.castShadow = true;
  bodyGroup.add(leftPauldron);

  const rightPauldron = new THREE.Mesh(pauldronGeo, trimMat);
  rightPauldron.position.set(0.68, 1.65, 0);
  rightPauldron.rotation.z = -0.75;
  rightPauldron.castShadow = true;
  bodyGroup.add(rightPauldron);

  const coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), coreMat);
  coreMesh.position.set(0, 1.32, 0.46);
  bodyGroup.add(coreMesh);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.98, 0.22);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.38, 0.54), shellMat);
  skull.castShadow = true;
  headGroup.add(skull);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.12), coreMat);
  visor.position.set(0, 0.04, 0.25);
  headGroup.add(visor);

  const hornGeo = new THREE.ConeGeometry(0.08, 0.56, 6);
  const leftHorn = new THREE.Mesh(hornGeo, trimMat);
  leftHorn.position.set(-0.18, 0.32, -0.05);
  leftHorn.rotation.set(-0.35, 0, 0.28);
  leftHorn.castShadow = true;
  headGroup.add(leftHorn);

  const rightHorn = new THREE.Mesh(hornGeo, trimMat);
  rightHorn.position.set(0.18, 0.32, -0.05);
  rightHorn.rotation.set(-0.35, 0, -0.28);
  rightHorn.castShadow = true;
  headGroup.add(rightHorn);

  if (element === 'Pyrus' || element === 'Haos') {
    const centerFin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.45), trimMat);
    centerFin.position.set(0, 0.28, -0.05);
    centerFin.rotation.x = -0.25;
    centerFin.castShadow = true;
    headGroup.add(centerFin);
  }
  bodyGroup.add(headGroup);

  const leftWingOrArm = new THREE.Group();
  leftWingOrArm.position.set(-0.62, 1.5, -0.15);
  const rightWingOrArm = new THREE.Group();
  rightWingOrArm.position.set(0.62, 1.5, -0.15);

  if (element === 'Pyrus' || element === 'Ventus' || element === 'Haos') {
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.lineTo(1.15, 0.68);
    wingShape.lineTo(1.38, -0.12);
    wingShape.lineTo(0.65, -0.58);
    wingShape.closePath();

    const wingGeom = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });

    const rw = new THREE.Mesh(wingGeom, shellMat);
    rw.castShadow = true;
    rightWingOrArm.add(rw);

    const lw = new THREE.Mesh(wingGeom, shellMat);
    lw.scale.x = -1;
    lw.castShadow = true;
    leftWingOrArm.add(lw);
  } else if (element === 'Darkus') {
    const bladeGeo = new THREE.BoxGeometry(0.14, 1.15, 0.35);
    const lb = new THREE.Mesh(bladeGeo, trimMat);
    lb.position.set(-0.28, -0.15, 0.35);
    lb.rotation.set(0.55, 0, 0.35);
    lb.castShadow = true;
    leftWingOrArm.add(lb);

    const rb = new THREE.Mesh(bladeGeo, trimMat);
    rb.position.set(0.28, -0.15, 0.35);
    rb.rotation.set(0.55, 0, -0.35);
    rb.castShadow = true;
    rightWingOrArm.add(rb);
  } else {
    const armGeo = new THREE.BoxGeometry(0.32, 0.85, 0.36);
    const la = new THREE.Mesh(armGeo, darkArmorMat);
    la.position.set(-0.22, -0.25, 0.25);
    la.rotation.x = -0.5;
    la.castShadow = true;
    const lTip = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.34, 8), coreMat);
    lTip.position.set(-0.22, -0.58, 0.55);
    lTip.rotation.x = Math.PI / 2;
    leftWingOrArm.add(la, lTip);

    const ra = new THREE.Mesh(armGeo, darkArmorMat);
    ra.position.set(0.22, -0.25, 0.25);
    ra.rotation.x = -0.5;
    ra.castShadow = true;
    const rTip = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.34, 8), coreMat);
    rTip.position.set(0.22, -0.58, 0.55);
    rTip.rotation.x = Math.PI / 2;
    rightWingOrArm.add(ra, rTip);
  }

  bodyGroup.add(leftWingOrArm, rightWingOrArm);

  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.72, -0.45);
  const tailSeg1 = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 6), darkArmorMat);
  tailSeg1.rotation.x = -Math.PI * 0.62;
  tailSeg1.position.set(0, -0.1, -0.35);
  tailSeg1.castShadow = true;
  tailGroup.add(tailSeg1);
  bodyGroup.add(tailGroup);

  let smoothAlt = 0;

  return {
    root,
    bodyGroup,
    leftWingOrArm,
    rightWingOrArm,
    coreMesh,
    freezeShell,
    shieldDome,
    mixer: null,
    canFly: element === 'Pyrus' || element === 'Ventus' || element === 'Haos' || element === 'Darkus',
    attackStyle: 'aerial_dive',
    setFrozen: (f: boolean) => {
      freezeShell.visible = f;
    },
    setDefending: (d: boolean) => {
      shieldDome.visible = d;
    },
    animate: (elapsed, delta, input) => {
      const frozenFactor = freezeShell.visible ? 0.06 : 1;
      const p = Math.max(0, Math.min(1, input.attackProgress));
      const atkArc = p > 0.001 && p < 0.999 ? Math.sin(p * Math.PI) : 0;
      const targetAlt = freezeShell.visible
        ? 0
        : (input.flying ? 0.95 + Math.sin(elapsed * 2.8) * 0.16 : 0) +
          atkArc * 1.45 +
          input.transformFly * 1.05 +
          input.powerSurge * 0.55;
      smoothAlt = THREE.MathUtils.damp(smoothAlt, targetAlt, 6.5, delta);

      const lungeZ = atkArc * 2.15 - input.hitRecoil * 0.65;
      bodyGroup.position.y = smoothAlt + Math.sin(elapsed * 2.8) * 0.04 * frozenFactor;
      bodyGroup.position.z = lungeZ;
      bodyGroup.rotation.x =
        (atkArc * 0.3 - input.hitRecoil * 0.34 - input.powerSurge * 0.16) * frozenFactor;

      const flapSpeed =
        atkArc > 0.1 ? 11.5 : input.flying ? 6.8 : 3.6;
      const flapAmp =
        (input.flying ? 0.42 : 0.18) +
        atkArc * 0.55 +
        input.powerSurge * 0.35 +
        input.transformFly * 0.45;
      const flap = Math.sin(elapsed * flapSpeed) * flapAmp * frozenFactor;
      const defendFold = input.defending ? 0.55 : 0;

      leftWingOrArm.rotation.y = -0.25 - flap + defendFold;
      rightWingOrArm.rotation.y = 0.25 + flap - defendFold;
      tailGroup.rotation.y = Math.sin(elapsed * (2.6 + atkArc * 4.5)) * (0.28 + atkArc * 0.35) * frozenFactor;
      coreMesh.rotation.y += delta * (1.8 + input.powerSurge * 4.5) * frozenFactor;
      coreMesh.scale.setScalar(
        1 + Math.sin(elapsed * 4.5) * 0.08 + atkArc * 0.25 + input.powerSurge * 0.35,
      );

      if (shieldDome.visible) {
        shieldDome.position.y = 1.25 + smoothAlt * 0.45;
        shieldDome.rotation.y += delta * 1.2;
      }
      if (freezeShell.visible) {
        freezeShell.rotation.y += delta * 0.25;
      }

      return {
        altitude: smoothAlt,
        lungeZ,
        defending: input.defending,
      };
    },
  };
}

