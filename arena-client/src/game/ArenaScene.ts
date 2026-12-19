import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BATTLE_CARDS, ELEMENT_COLORS, GATE_CARDS } from '../shared/catalog.ts';
import type {
  BattleEventBroadcast,
  BattleRoomPublicState,
  ElementType,
  PlayerSeat,
} from '../shared/types.ts';
import { audioEngine } from './AudioEngine.ts';
import {
  buildClosedBakuganRig,
  buildOpenedMonsterRig,
  modelVault,
  type ClosedBakuganRig,
  type OpenedMonsterRig,
} from './BakuganModels.ts';
import {
  createBattleCardTexture,
  createContactShadowTexture,
} from './ProceduralTextures.ts';
import { VfxSystem } from './VfxSystem.ts';

// Pre-allocated math helpers (zero GC inside animation loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();

export type CameraPreset = 'overview' | 'throw' | 'combat' | 'cinematic';

export interface MonsterScreenOverlay {
  visible: boolean;
  x: number;
  y: number;
}

interface FlyingGateCard {
  ownerSeat: PlayerSeat;
  cardId: string;
  rotationY: number;
  mesh: THREE.Mesh;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  elapsed: number;
  duration: number;
  element: ElementType;
}

interface RollingBallAnim {
  seat: PlayerSeat;
  rig: ClosedBakuganRig;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  elapsed: number;
  duration: number;
  transforming: boolean;
  transformElapsed: number;
}

interface FlyingBattleCard {
  mesh: THREE.Mesh;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  elapsed: number;
  duration: number;
  element: ElementType | 'Neutral';
}

interface DefeatAnim {
  seat: PlayerSeat;
  stage: 'wait_impact' | 'shrink_monster' | 'close_ball' | 'vanish_ball';
  elapsed: number;
  waitDuration: number;
  pos: THREE.Vector3;
  speciesId: string;
  element: ElementType;
  ballRig: ClosedBakuganRig | null;
  vanishBurstDone: boolean;
}

interface MaxusTransformAnim {
  seat: PlayerSeat;
  stage: 'shrink_old' | 'five_bakugan_fire';
  elapsed: number;
  pos: THREE.Vector3;
  trapRigs: ClosedBakuganRig[];
  fireCooldown: number;
}

const BATS_PER_CHARGE = 5;

interface MiniBatRig {
  root: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  leftOuterWing: THREE.Group;
  rightOuterWing: THREE.Group;
  localOffset: THREE.Vector3;
  yawOffset: number;
  flapRate: number;
  phase: number;
}

interface FallingBatAnim {
  rig: MiniBatRig;
  elapsed: number;
  vel: THREE.Vector3;
  floorY: number;
  element: ElementType;
}

export class ArenaSceneController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private vfx: VfxSystem;
  private isSoftwareGl: boolean;
  private maxAnisotropy = 4;

  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();

  // Dynamic arena lights for elemental reactions
  private arenaRimLight: THREE.PointLight;
  private targetArenaColor = new THREE.Color(0x38bdf8);
  private currentArenaFlash = 0;

  // Imported GLB world & ground collision
  private worldRoot: THREE.Group | null = null;
  private worldFloorColliders: THREE.Mesh[] = [];
  private groundRaycaster = new THREE.Raycaster();
  private rayDown = new THREE.Vector3(0, -1, 0);

  // Camera transition state
  private desiredCamPos = new THREE.Vector3(0, 6.8, 17.8);
  private desiredCamTarget = new THREE.Vector3(0, 1.6, 0);
  private camTransitionActive = true;
  private shakeIntensity = 0;
  private cameraImpactZoom = 0;
  private appliedCameraShake = new THREE.Vector3();
  private readonly baseCameraFov = 58;
  private desiredCameraFov = 58;
  private mySeat: PlayerSeat = 'p1';

  // Actor meshes
  private gateCardMeshes = new Map<string, THREE.Group>();
  private closedBalls: Record<PlayerSeat, ClosedBakuganRig | null> = {
    p1: null,
    p2: null,
  };
  private openedMonsters: Record<PlayerSeat, OpenedMonsterRig | null> = {
    p1: null,
    p2: null,
  };
  private monsterShadows: Record<PlayerSeat, THREE.Mesh> = {
    p1: new THREE.Mesh(),
    p2: new THREE.Mesh(),
  };
  private ballShadows: Record<PlayerSeat, THREE.Mesh> = {
    p1: new THREE.Mesh(),
    p2: new THREE.Mesh(),
  };
  private readonly ATTACK_DURATION = 1.38;
  private attackTimer: Record<PlayerSeat, number> = { p1: 0, p2: 0 };
  private attackVariant: Record<PlayerSeat, number> = { p1: 1, p2: 1 };
  private attackTargetPos: Record<PlayerSeat, THREE.Vector3> = {
    p1: new THREE.Vector3(),
    p2: new THREE.Vector3(),
  };
  private fireBreathCooldown: Record<PlayerSeat, number> = { p1: 0, p2: 0 };
  private attackTrailCooldown: Record<PlayerSeat, number> = { p1: 0, p2: 0 };
  private pendingCombatImpacts: Array<{
    delay: number;
    attackerSeat: PlayerSeat;
    targetSeat: PlayerSeat;
    element: ElementType | 'Neutral';
    style: OpenedMonsterRig['attackStyle'];
    fromPos: THREE.Vector3;
    impactPos: THREE.Vector3;
    heavy?: boolean;
    batShieldDropped?: boolean;
  }> = [];
  private queuedFollowUpStrikes: Array<{
    delay: number;
    actorSeat: PlayerSeat;
    targetSeat: PlayerSeat;
    element: ElementType | 'Neutral';
    fromPos: THREE.Vector3;
    impactPos: THREE.Vector3;
    style: OpenedMonsterRig['attackStyle'];
    batShieldDropped?: boolean;
  }> = [];
  private recoilAnim: Record<PlayerSeat, number> = { p1: 0, p2: 0 };
  private powerAnim: Record<PlayerSeat, number> = { p1: 0, p2: 0 };
  private transformAnim: Record<PlayerSeat, number> = { p1: 0, p2: 0 };
  private defendingState: Record<PlayerSeat, boolean> = { p1: false, p2: false };
  private flyingMode: Record<PlayerSeat, boolean> = { p1: false, p2: false };
  private gateCardMeta: Record<
    PlayerSeat,
    { x: number; z: number; element: ElementType } | null
  > = { p1: null, p2: null };

  // Active projectiles & animations
  private flyingGateCards: FlyingGateCard[] = [];
  private rollingBalls: RollingBallAnim[] = [];
  private flyingBattleCards: FlyingBattleCard[] = [];
  private defeatAnims: DefeatAnim[] = [];
  private maxusTransforms: MaxusTransformAnim[] = [];
  private maxusTransformCompleted: Record<PlayerSeat, boolean> = { p1: false, p2: false };
  private batSwarms: Record<PlayerSeat, MiniBatRig[]> = { p1: [], p2: [] };
  private batShieldDesired: Record<PlayerSeat, number> = { p1: 0, p2: 0 };
  private fallingBats: FallingBatAnim[] = [];

  // Aim trajectory preview line
  private aimLine: THREE.Line;
  private aimTargetRing: THREE.Mesh;
  private contactShadowTex: THREE.CanvasTexture;
  private gateCardPhotoTex: THREE.Texture;
  private cardArtworkCache = new Map<string, THREE.Texture>();

  private lastStateSignature = '';
  private activeSpecies: Record<PlayerSeat, string> = {
    p1: 'drago-ignis',
    p2: 'shadow-reaper',
  };
  private activeElements: Record<PlayerSeat, ElementType> = {
    p1: 'Pyrus',
    p2: 'Darkus',
  };
  private lastMonsterPose: Record<PlayerSeat, { altitude: number; lungeZ: number }> = {
    p1: { altitude: 0, lungeZ: 0 },
    p2: { altitude: 0, lungeZ: 0 },
  };
  private overlayData: Record<PlayerSeat, MonsterScreenOverlay> = {
    p1: { visible: false, x: 0, y: 0 },
    p2: { visible: false, x: 0, y: 0 },
  };
  private onMonsterOverlays?: (overlays: Record<PlayerSeat, MonsterScreenOverlay>) => void;

  constructor(container: HTMLElement, onContextLost?: (lost: boolean) => void) {
    this.container = container;
    this.isSoftwareGl = this.detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    // Keep high visual clarity without letting mobile fill-rate become the bottleneck.
    const pixelRatioCap = window.innerWidth < 760 ? 1.6 : 1.9;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, pixelRatioCap),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    container.appendChild(this.renderer.domElement);

    // WebGL context loss safety
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      onContextLost?.(true);
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      onContextLost?.(false);
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1120);
    this.scene.fog = new THREE.FogExp2(0x0b1120, 0.0012);

    // Studio IBL Reflections (balanced so dark character shadows stay rich on glossy floor)
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    this.scene.environmentIntensity = 0.62;
    pmremGenerator.dispose();

    const width = container.clientWidth || 1280;
    const height = container.clientHeight || 720;
    this.camera = new THREE.PerspectiveCamera(this.baseCameraFov, width / height, 0.2, 1200);
    this.camera.position.copy(this.desiredCamPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.085;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minPolarAngle = 0.25;
    this.controls.minDistance = 5.0;
    this.controls.maxDistance = 26.0;
    this.controls.target.copy(this.desiredCamTarget);
    this.controls.addEventListener('start', () => {
      this.camTransitionActive = false;
    });

    // High-Contrast Indoor Garage Lighting Rig for bold dark character shadows
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 0.95);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.85);
    keyLight.position.set(8, 15, 9);
    keyLight.castShadow = !this.isSoftwareGl;
    const shadowRes = this.isSoftwareGl ? 1024 : window.innerWidth < 760 ? 1536 : 2048;
    keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 52;
    const d = 16;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0003;
    keyLight.shadow.normalBias = 0.012;
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.78);
    fillLight.position.set(-12, 12, -14);
    this.scene.add(fillLight);

    this.arenaRimLight = new THREE.PointLight(0x38bdf8, 8.0, 85, 1.0);
    this.arenaRimLight.position.set(0, 11, 0);
    this.scene.add(this.arenaRimLight);

    this.contactShadowTex = createContactShadowTexture();
    const texLoader = new THREE.TextureLoader();
    this.gateCardPhotoTex = texLoader.load('/arena/assets/aistudio/13315098d401e8afc9d6608821964c81__1__03e349d9.jpg');
    this.gateCardPhotoTex.colorSpace = THREE.SRGBColorSpace;
    this.gateCardPhotoTex.anisotropy = this.maxAnisotropy;
    for (const def of Object.values(BATTLE_CARDS)) {
      if (def.artworkUrl && !this.cardArtworkCache.has(def.artworkUrl)) {
        const artTex = texLoader.load(def.artworkUrl);
        artTex.colorSpace = THREE.SRGBColorSpace;
        artTex.anisotropy = this.maxAnisotropy;
        this.cardArtworkCache.set(def.artworkUrl, artTex);
      }
    }
    this.vfx = new VfxSystem(this.scene);

    // Load the user's imported GLB battlefield exclusively and preload Drago OBJ model
    this.loadImportedWorld();
    void modelVault.preloadBuiltInSpecies(() => {
      if (!this.disposed) {
        this.refreshCustomModels();
      }
    }, this.maxAnisotropy);
    this.initContactShadows();

    // Build Trajectory Aim Preview Line + Ring
    const lineGeo = new THREE.BufferGeometry().setFromPoints(
      Array.from({ length: 24 }, () => new THREE.Vector3()),
    );
    const lineMat = new THREE.LineDashedMaterial({
      color: 0x38bdf8,
      dashSize: 0.28,
      gapSize: 0.16,
      transparent: true,
      opacity: 0.9,
    });
    this.aimLine = new THREE.Line(lineGeo, lineMat);
    this.aimLine.visible = false;
    this.scene.add(this.aimLine);

    this.aimTargetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.62, 32),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
    );
    this.aimTargetRing.rotation.x = -Math.PI / 2;
    this.aimTargetRing.position.y = 0.05;
    this.aimTargetRing.visible = false;
    this.scene.add(this.aimTargetRing);

    // Post-processing Bloom on GPU only
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.38,
        0.42,
        0.86,
      );
      this.composer.addPass(this.bloomPass);
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.tick();
  }

  private detectSoftwareWebGL(): boolean {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return false;
    }
  }

  private loadImportedWorld() {
    const worldLoader = new GLTFLoader();
    worldLoader.load(
      '/arena/models/world/asphalt_5_garage.glb',
      (gltf) => {
        if (this.disposed) return;

        const world = gltf.scene;
        // GLB root node (300_Garage.fbx) carries an internal 0.01 scale matrix, so worldScale = 1000
        // yields an effective 10x indoor garage hall (~107.6 x 71.1 x 18.3 interior, 32x32 center stage).
        const worldScale = 1000;
        world.scale.setScalar(worldScale);
        world.position.set(0, 0, 0);
        world.updateMatrixWorld(true);

        // Preserve original geometry, materials & textures; exclude tall ceiling/wall shells
        // from casting blocking shadows and select ONLY flat ground-level floor surfaces as colliders.
        this.worldFloorColliders = [];
        world.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            const box = new THREE.Box3().setFromObject(mesh);
            const heightSpan = box.max.y - box.min.y;
            const isCeilingOrExteriorShell = box.max.y > 4.0 || heightSpan > 3.0;

            mesh.castShadow = !isCeilingOrExteriorShell;
            mesh.receiveShadow = true;

            // Only flat floor planes near y = 0 (center stage at y=0, outer floor at y=-0.9)
            if (box.max.y < 1.5 && box.min.y > -2.5 && heightSpan < 1.5) {
              this.worldFloorColliders.push(mesh);
            }
          }
        });

        // Probe below the 18.3u ceiling directly onto the floor colliders to align center stage to y = 0
        const probeOrigin = new THREE.Vector3(0, 5.0, 0);
        this.groundRaycaster.set(probeOrigin, this.rayDown);
        const hits = this.groundRaycaster.intersectObjects(
          this.worldFloorColliders.length > 0 ? this.worldFloorColliders : [world],
          true,
        );
        if (hits.length > 0) {
          world.position.y = -hits[0].point.y;
          world.updateMatrixWorld(true);
        }

        this.worldRoot = world;
        this.scene.add(world);
      },
      undefined,
      (err) => {
        console.error('Failed to load /models/world/asphalt_5_garage.glb:', err);
      },
    );
  }

  private getGroundY(x: number, z: number): number {
    if (!this.worldRoot) return 0;
    const targets =
      this.worldFloorColliders.length > 0
        ? this.worldFloorColliders
        : [this.worldRoot];
    _vec3A.set(x, 4.0, z);
    this.groundRaycaster.set(_vec3A, this.rayDown);
    const hits = this.groundRaycaster.intersectObjects(targets, true);
    for (const hit of hits) {
      if (hit.point.y >= -2.0 && hit.point.y <= 1.0) {
        return hit.point.y;
      }
    }
    return 0;
  }

  private initContactShadows() {
    const monsterShadowGeo = new THREE.PlaneGeometry(3.8, 3.8);
    const ballShadowGeo = new THREE.PlaneGeometry(1.45, 1.45);
    for (const seat of ['p1', 'p2'] as const) {
      const monsterMat = new THREE.MeshBasicMaterial({
        map: this.contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.96,
      });
      const monsterShadow = new THREE.Mesh(monsterShadowGeo, monsterMat);
      monsterShadow.rotation.x = -Math.PI / 2;
      monsterShadow.position.y = 0.025;
      monsterShadow.renderOrder = 2;
      monsterShadow.visible = false;
      this.scene.add(monsterShadow);
      this.monsterShadows[seat] = monsterShadow;

      const ballMat = new THREE.MeshBasicMaterial({
        map: this.contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.92,
      });
      const ballShadow = new THREE.Mesh(ballShadowGeo, ballMat);
      ballShadow.rotation.x = -Math.PI / 2;
      ballShadow.position.y = 0.02;
      ballShadow.renderOrder = 2;
      ballShadow.visible = false;
      this.scene.add(ballShadow);
      this.ballShadows[seat] = ballShadow;
    }
  }

  public setMySeat(seat: PlayerSeat) {
    if (this.mySeat !== seat) {
      this.mySeat = seat;
      this.setCameraPreset('overview');
    }
  }

  public toggleMyFlight(): boolean {
    const rig = this.openedMonsters[this.mySeat];
    if (!rig || !rig.canFly) {
      this.flyingMode[this.mySeat] = false;
      return false;
    }
    const next = !this.flyingMode[this.mySeat];
    this.flyingMode[this.mySeat] = next;
    const pos = rig.root.position.clone();
    pos.y += next ? 0.55 : 0.1;
    const elem = this.activeElements[this.mySeat];
    this.vfx.spawnShockwave(
      new THREE.Vector3(rig.root.position.x, rig.root.position.y + 0.02, rig.root.position.z),
      elem,
      2.6,
    );
    this.vfx.spawnBurst(pos, elem, 24, 4.8);
    this.flashArena(elem, 0.55);
    return next;
  }

  public getMyFlightState(): boolean {
    return this.flyingMode[this.mySeat];
  }

  public setMonsterOverlayCallback(
    cb?: (overlays: Record<PlayerSeat, MonsterScreenOverlay>) => void,
  ) {
    this.onMonsterOverlays = cb;
  }

  public setCameraPreset(preset: CameraPreset) {
    const zDir = this.mySeat === 'p1' ? 1 : -1;
    switch (preset) {
      case 'overview':
        this.desiredCamPos.set(0, 7.4, 19.0 * zDir);
        this.desiredCamTarget.set(0, 1.85, 0);
        this.desiredCameraFov = 58;
        break;
      case 'throw':
        this.desiredCamPos.set(0, 5.1, 15.6 * zDir);
        this.desiredCamTarget.set(0, 0.85, -1.0 * zDir);
        this.desiredCameraFov = 56;
        break;
      case 'combat':
        // Three-quarter battle angle: keeps both creatures readable while adding depth.
        this.desiredCamPos.set(11.8 * zDir, 6.25, 10.6 * zDir);
        this.desiredCamTarget.set(0, 1.9, 0);
        this.desiredCameraFov = 54;
        break;
      case 'cinematic':
        this.desiredCamPos.set(-10.8 * zDir, 5.0, 12.2 * zDir);
        this.desiredCamTarget.set(0, 1.85, 0);
        this.desiredCameraFov = 51;
        break;
    }
    this.camTransitionActive = true;
  }

  public updateAimPreview(
    visible: boolean,
    mode: 'gate' | 'ball',
    aimX: number,
    aimZ: number,
    element: ElementType,
  ) {
    this.aimLine.visible = visible;
    this.aimTargetRing.visible = visible;
    if (!visible) return;

    const palette = ELEMENT_COLORS[element];
    (this.aimLine.material as THREE.LineDashedMaterial).color.setHex(palette.hex);
    (this.aimTargetRing.material as THREE.MeshBasicMaterial).color.setHex(palette.accentHex);

    const startZ = this.mySeat === 'p1' ? 9.8 : -9.8;
    const startY = mode === 'gate' ? 1.35 : 0.42;
    const positions = this.aimLine.geometry.attributes.position as THREE.BufferAttribute;
    const steps = positions.count;

    const floorY = this.getGroundY(aimX, aimZ);
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const x = THREE.MathUtils.lerp(0, aimX, t);
      const z = THREE.MathUtils.lerp(startZ, aimZ, t);
      const arcY =
        mode === 'gate'
          ? THREE.MathUtils.lerp(startY, floorY + 0.08, t) + Math.sin(t * Math.PI) * 1.85
          : this.getGroundY(x, z) + 0.36;
      positions.setXYZ(i, x, arcY, z);
    }
    positions.needsUpdate = true;
    this.aimLine.computeLineDistances();

    this.aimTargetRing.position.set(aimX, floorY + 0.04, aimZ);
  }

  public syncState(state: BattleRoomPublicState) {
    // Clear stale Gate Cards when resetting for a new round
    if (state.gateCards.length === 0) {
      this.gateCardMeshes.forEach((m) => this.scene.remove(m));
      this.gateCardMeshes.clear();
      this.gateCardMeta.p1 = null;
      this.gateCardMeta.p2 = null;
      this.flyingMode.p1 = false;
      this.flyingMode.p2 = false;
      this.attackTimer.p1 = 0;
      this.attackTimer.p2 = 0;
      this.fireBreathCooldown.p1 = 0;
      this.fireBreathCooldown.p2 = 0;
      this.pendingCombatImpacts.length = 0;
      this.queuedFollowUpStrikes.length = 0;
      for (const s of ['p1', 'p2'] as const) {
        this.batShieldDesired[s] = 0;
        for (const bat of this.batSwarms[s]) {
          this.scene.remove(bat.root);
        }
        this.batSwarms[s] = [];
      }
      for (const fb of this.fallingBats) {
        this.scene.remove(fb.rig.root);
      }
      this.fallingBats.length = 0;
      for (const d of this.defeatAnims) {
        if (d.ballRig) this.scene.remove(d.ballRig.root);
      }
      this.defeatAnims.length = 0;
      for (const m of this.maxusTransforms) {
        for (const trap of m.trapRigs) {
          this.scene.remove(trap.root);
        }
      }
      this.maxusTransforms.length = 0;
      this.maxusTransformCompleted.p1 = false;
      this.maxusTransformCompleted.p2 = false;
    } else {
      for (const gc of state.gateCards) {
        this.gateCardMeta[gc.ownerSeat] = {
          x: gc.x,
          z: gc.z,
          element: gc.element,
        };
        const isFlying = this.flyingGateCards.some(
          (f) => f.ownerSeat === gc.ownerSeat,
        );
        if (!this.gateCardMeshes.has(gc.ownerSeat) && !isFlying) {
          this.placeGateCardOnFloor(
            gc.ownerSeat,
            gc.name,
            gc.element,
            gc.bonuses[gc.element] ?? 180,
            gc.x,
            gc.z,
            gc.rotationY,
          );
        }
      }
    }

    // Rebuild models or lock opened monsters squarely onto their Gate Card pedestals
    for (const seat of ['p1', 'p2'] as const) {
      const p = state.players[seat];
      const oppSeat: PlayerSeat = seat === 'p1' ? 'p2' : 'p1';
      const opp = state.players[oppSeat];
      const desiredModelId = p.bakugan.modelSpeciesId || p.bakugan.speciesId;
      const modelChanged = this.activeSpecies[seat] !== desiredModelId;
      const hasMaxusAnim = this.maxusTransforms.some((m) => m.seat === seat);
      this.activeSpecies[seat] = desiredModelId;
      this.activeElements[seat] = p.bakugan.element;
      this.defendingState[seat] = p.bakugan.defending;
      this.batShieldDesired[seat] = p.bakugan.state === 'OPENED' ? p.bakugan.batShieldCount : 0;

      if (desiredModelId !== 'drago-maxus') {
        this.maxusTransformCompleted[seat] = false;
      }

      if (p.bakugan.state === 'OPENED') {
        const ownCard = this.gateCardMeta[seat];
        const anchorX = ownCard ? ownCard.x : p.bakugan.x;
        const anchorZ = ownCard ? ownCard.z : p.bakugan.z;
        const oppCard = this.gateCardMeta[oppSeat];
        const oppX = oppCard ? oppCard.x : opp.bakugan.x;
        const oppZ = oppCard ? oppCard.z : opp.bakugan.z;

        if (desiredModelId === 'drago-maxus' && !this.maxusTransformCompleted[seat] && !hasMaxusAnim) {
          this.startMaxusTransformSequence(seat, anchorX, anchorZ);
        } else if (!hasMaxusAnim) {
          if (this.openedMonsters[seat] && modelChanged) {
            this.scene.remove(this.openedMonsters[seat]!.root);
            this.openedMonsters[seat] = null;
            this.transformAnim[seat] = 1.0;
          }
          if (!this.openedMonsters[seat]) {
            this.spawnOpenedMonster(seat, desiredModelId, p.bakugan.element, anchorX, anchorZ);
          }
        }
        const rig = this.openedMonsters[seat];
        if (rig && !hasMaxusAnim) {
          const floorY = this.getGroundY(anchorX, anchorZ);
          const cardTopY = floorY + 0.068;
          rig.root.position.set(anchorX, cardTopY, anchorZ);
          rig.root.lookAt(oppX, cardTopY, oppZ);
          rig.setFrozen(p.bakugan.frozenTurns > 0);
          rig.setDefending(p.bakugan.defending);
          this.monsterShadows[seat].position.set(anchorX, cardTopY + 0.008, anchorZ);
          this.monsterShadows[seat].visible = true;
        }
        this.syncBatSwarmCount(seat, p.bakugan.batShieldCount);
      } else if (p.bakugan.state === 'DEFEATED') {
        this.syncBatSwarmCount(seat, 0);
        this.triggerDefeatSequence(seat, p.bakugan.speciesId, p.bakugan.element);
      } else {
        this.syncBatSwarmCount(seat, 0);
        if (this.openedMonsters[seat]) {
          this.scene.remove(this.openedMonsters[seat]!.root);
          this.openedMonsters[seat] = null;
          this.monsterShadows[seat].visible = false;
        }
      }
    }

    this.lastStateSignature = `${state.roundNumber}:${state.gateCards.length}`;

    // Camera choreography per phase
    if (state.phase === 'GATE_CARD_PHASE' || state.phase === 'BAKUGAN_THROW_PHASE') {
      const me = state.players[this.mySeat];
      if (!me.hasThrownGateCard || !me.hasThrownBakugan) {
        this.setCameraPreset('throw');
      } else {
        this.setCameraPreset('overview');
      }
    } else if (state.phase === 'COMBAT_PHASE') {
      this.setCameraPreset('combat');
    }
  }

  public refreshCustomModels() {
    for (const seat of ['p1', 'p2'] as const) {
      if (this.openedMonsters[seat]) {
        const pos = this.openedMonsters[seat]!.root.position.clone();
        const rot = this.openedMonsters[seat]!.root.rotation.clone();
        this.scene.remove(this.openedMonsters[seat]!.root);
        this.openedMonsters[seat] = null;
        this.spawnOpenedMonster(
          seat,
          this.activeSpecies[seat],
          this.activeElements[seat],
          pos.x,
          pos.z,
        );
        this.openedMonsters[seat]!.root.rotation.copy(rot);
      }
    }
  }

  public handleBattleEvent(event: BattleEventBroadcast, state: BattleRoomPublicState) {
    const actor = state.players[event.actorSeat];

    switch (event.type) {
      case 'GATE_THROWN': {
        audioEngine.playCardThrow();
        const gateDef = GATE_CARDS[event.cardId || ''] ?? GATE_CARDS['gate-pyrus-caldera'];
        const start = new THREE.Vector3(
          event.fromPos?.x ?? 0,
          event.fromPos?.y ?? 1.4,
          event.fromPos?.z ?? (event.actorSeat === 'p1' ? 10.2 : -10.2),
        );
        const endX = event.toPos?.x ?? 0;
        const endZ = event.toPos?.z ?? (event.actorSeat === 'p1' ? 5.6 : -5.6);
        const endY = this.getGroundY(endX, endZ) + 0.04;
        const end = new THREE.Vector3(endX, endY, endZ);
        const mesh = this.createGateCardMesh(2.45, 0.065, 3.25, gateDef.element);
        mesh.castShadow = true;
        mesh.position.copy(start);
        this.scene.add(mesh);

        const matchingCard = state.gateCards.find((g) => g.ownerSeat === event.actorSeat);
        this.flyingGateCards.push({
          ownerSeat: event.actorSeat,
          cardId: gateDef.id,
          rotationY: matchingCard?.rotationY ?? 0,
          mesh,
          startPos: start,
          endPos: end,
          elapsed: 0,
          duration: 0.62,
          element: gateDef.element,
        });
        break;
      }

      case 'BALL_THROWN': {
        audioEngine.playBallRoll();
        const startX = event.fromPos?.x ?? 0;
        const startZ = event.fromPos?.z ?? (event.actorSeat === 'p1' ? 9.8 : -9.8);
        const start = new THREE.Vector3(
          startX,
          this.getGroundY(startX, startZ) + 0.36,
          startZ,
        );
        const endX = event.toPos?.x ?? 0;
        const endZ = event.toPos?.z ?? (event.actorSeat === 'p1' ? 5.6 : -5.6);
        const end = new THREE.Vector3(
          endX,
          this.getGroundY(endX, endZ) + 0.36,
          endZ,
        );

        if (this.closedBalls[event.actorSeat]) {
          this.scene.remove(this.closedBalls[event.actorSeat]!.root);
        }
        const rig = buildClosedBakuganRig(
          actor.bakugan.speciesId,
          actor.bakugan.element,
        );
        rig.root.position.copy(start);
        this.scene.add(rig.root);
        this.closedBalls[event.actorSeat] = rig;
        this.ballShadows[event.actorSeat].position.set(
          start.x,
          this.getGroundY(start.x, start.z) + 0.02,
          start.z,
        );
        this.ballShadows[event.actorSeat].visible = true;

        this.rollingBalls.push({
          seat: event.actorSeat,
          rig,
          startPos: start,
          targetPos: end,
          elapsed: 0,
          duration: 0.95,
          transforming: false,
          transformElapsed: 0,
        });
        break;
      }

      case 'BAKUGAN_TRANSFORM': {
        audioEngine.playTransformOpen();
        this.transformAnim[event.actorSeat] = 1.0;
        const ballAnim = this.rollingBalls.find((b) => b.seat === event.actorSeat);
        if (ballAnim) {
          ballAnim.transforming = true;
          ballAnim.transformElapsed = 0;
        }
        const anchor = this.gateCardMeta[event.actorSeat];
        const pos = new THREE.Vector3(
          anchor?.x ?? event.toPos?.x ?? actor.bakugan.x,
          0.6,
          anchor?.z ?? event.toPos?.z ?? actor.bakugan.z,
        );
        this.flashArena(actor.bakugan.element, 1.0);
        this.vfx.spawnBurst(pos, actor.bakugan.element, 46, 6.4);
        this.vfx.spawnShockwave(new THREE.Vector3(pos.x, 0.08, pos.z), actor.bakugan.element, 4.4);
        this.triggerCameraImpact(0.22);

        // Cinematic zoom toward transformation on the Gate Card
        const camX = THREE.MathUtils.clamp(pos.x + 4.8, -20, 20);
        const camZ = THREE.MathUtils.clamp(
          pos.z + (event.actorSeat === 'p1' ? 5.8 : -5.8),
          -18,
          18,
        );
        this.desiredCamPos.set(camX, 3.6, camZ);
        this.desiredCamTarget.set(pos.x, 1.55, pos.z);
        this.camTransitionActive = true;
        break;
      }

      case 'CARD_PLAYED':
      case 'FREEZE_APPLIED':
      case 'ENERGY_DRAINED':
      case 'ZERO_ENERGY_STRIKE': {
        audioEngine.playCardThrow();
        this.powerAnim[event.actorSeat] = 1.0;
        const elem = event.element ?? 'Neutral';
        const actorAnchor = this.gateCardMeta[event.actorSeat];
        const actorX = actorAnchor?.x ?? event.fromPos?.x ?? actor.bakugan.x;
        const actorZ = actorAnchor?.z ?? event.fromPos?.z ?? actor.bakugan.z;
        const from = new THREE.Vector3(actorX, 1.75, actorZ);

        const targetSeat = event.targetSeat ?? (event.actorSeat === 'p1' ? 'p2' : 'p1');
        const targetAnchor = this.gateCardMeta[targetSeat];
        const to = new THREE.Vector3(
          targetAnchor?.x ?? event.toPos?.x ?? 0,
          1.25,
          targetAnchor?.z ?? event.toPos?.z ?? 0,
        );

        // Caster aura burst directly over its Gate Card
        this.vfx.spawnShockwave(new THREE.Vector3(actorX, 0.09, actorZ), elem, 3.6);
        this.vfx.spawnBurst(new THREE.Vector3(actorX, 1.4, actorZ), elem, 24, 4.5);

        const cardDef = event.cardId ? BATTLE_CARDS[event.cardId] : undefined;
        const cachedArt = cardDef?.artworkUrl
          ? this.cardArtworkCache.get(cardDef.artworkUrl)
          : undefined;
        const tex =
          cachedArt ??
          createBattleCardTexture(
            event.cardName ?? 'Ability Card',
            elem,
            elem,
            this.maxAnisotropy,
          );
        const cardMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.95, 0.03, 1.35),
          new THREE.MeshStandardMaterial({
            map: tex,
            emissive: ELEMENT_COLORS[elem].hex,
            emissiveIntensity: cachedArt ? 0.35 : 0.55,
          }),
        );
        cardMesh.position.copy(from);
        this.scene.add(cardMesh);

        this.flyingBattleCards.push({
          mesh: cardMesh,
          startPos: from,
          endPos: to,
          elapsed: 0,
          duration: 0.48,
          element: elem,
        });

        if (event.cycloneMode) {
          this.vfx.spawnDarkCyclone(to, from, event.cycloneMode);
          this.triggerCameraImpact(0.28);
        }

        if ((event.damageGPower && event.damageGPower > 0) || event.batShieldDropped) {
          this.pendingCombatImpacts.push({
            delay: 0.44,
            attackerSeat: event.actorSeat,
            targetSeat,
            element: elem,
            style: 'fire_breath',
            fromPos: from,
            impactPos: to,
            heavy: true,
            batShieldDropped: event.batShieldDropped,
          });
        }

        if (event.maxusTransformVfx) {
          this.startMaxusTransformSequence(event.actorSeat, actorX, actorZ);
        } else if (event.evolvedModelSpeciesId) {
          audioEngine.playTransformOpen();
          this.transformAnim[event.actorSeat] = 1.0;
          this.powerAnim[event.actorSeat] = 1.15;
          this.vfx.spawnBurst(new THREE.Vector3(actorX, 1.85, actorZ), elem, 52, 6.8);
          this.vfx.spawnShockwave(new THREE.Vector3(actorX, 0.09, actorZ), elem, 4.8);
          this.triggerCameraImpact(0.28);
        }

        if (event.type === 'FREEZE_APPLIED') {
          audioEngine.playFreeze();
        } else {
          audioEngine.playElementalAttack(elem);
        }
        this.flashArena(elem, event.evolvedModelSpeciesId || event.maxusTransformVfx ? 1.25 : 0.9);
        break;
      }

      case 'COMBAT_ATTACK': {
        const elem = event.element ?? actor.bakugan.element;
        const attackerRig = this.openedMonsters[event.actorSeat];
        const style = attackerRig?.attackStyle ?? 'aerial_dive';
        const targetSeat = event.targetSeat ?? (event.actorSeat === 'p1' ? 'p2' : 'p1');
        const actorAnchor = this.gateCardMeta[event.actorSeat];
        const targetAnchor = this.gateCardMeta[targetSeat];

        const from = new THREE.Vector3(
          actorAnchor?.x ?? event.fromPos?.x ?? 0,
          1.85,
          actorAnchor?.z ?? event.fromPos?.z ?? 0,
        );
        const to = new THREE.Vector3(
          targetAnchor?.x ?? event.toPos?.x ?? 0,
          1.35,
          targetAnchor?.z ?? event.toPos?.z ?? 0,
        );

        this.enqueueCombatStrikeVisual(
          event.actorSeat,
          targetSeat,
          elem,
          style,
          from,
          to,
          event.batShieldDropped,
        );

        const hitCount = event.hitCount ?? 1;
        if (hitCount > 1) {
          for (let h = 1; h < hitCount; h++) {
            this.queuedFollowUpStrikes.push({
              delay: 1.24 * h,
              actorSeat: event.actorSeat,
              targetSeat,
              element: elem,
              fromPos: from.clone(),
              impactPos: to.clone(),
              style,
              batShieldDropped: event.batShieldDropped,
            });
          }
        }

        this.setCameraPreset('combat');
        break;
      }

      case 'COMBAT_DEFEND': {
        const elem = event.element ?? actor.bakugan.element;
        const anchor = this.gateCardMeta[event.actorSeat];
        const pos = new THREE.Vector3(
          anchor?.x ?? actor.bakugan.x,
          0.1,
          anchor?.z ?? actor.bakugan.z,
        );
        this.powerAnim[event.actorSeat] = 0.65;
        this.vfx.spawnShockwave(pos, elem, 3.4);
        this.vfx.spawnBurst(new THREE.Vector3(pos.x, 1.2, pos.z), elem, 22, 4.2);
        this.flashArena(elem, 0.65);
        break;
      }

      case 'ROUND_ENDED': {
        const loserSeat: PlayerSeat =
          event.targetSeat ?? (event.actorSeat === 'p1' ? 'p2' : 'p1');
        const loser = state.players[loserSeat];
        this.triggerDefeatSequence(
          loserSeat,
          loser.bakugan.speciesId,
          loser.bakugan.element,
        );
        const pos = new THREE.Vector3(actor.bakugan.x, 1.2, actor.bakugan.z);
        this.vfx.spawnBurst(pos, actor.bakugan.element, 42, 6.2);
        this.flashArena(actor.bakugan.element, 0.95);
        break;
      }

      case 'MATCH_ENDED': {
        audioEngine.playVictory();
        const loserSeat: PlayerSeat =
          event.targetSeat ?? (event.actorSeat === 'p1' ? 'p2' : 'p1');
        const loser = state.players[loserSeat];
        this.triggerDefeatSequence(
          loserSeat,
          loser.bakugan.speciesId,
          loser.bakugan.element,
        );
        const pos = new THREE.Vector3(actor.bakugan.x, 1.2, actor.bakugan.z);
        this.vfx.spawnBurst(pos, actor.bakugan.element, 65, 7.5);
        this.flashArena(actor.bakugan.element, 1.2);
        this.setCameraPreset('cinematic');
        break;
      }
    }
  }

  private triggerDefeatSequence(
    seat: PlayerSeat,
    speciesId: string,
    element: ElementType,
  ) {
    if (this.defeatAnims.some((d) => d.seat === seat)) return;
    const rig = this.openedMonsters[seat];
    if (!rig) return;

    const anchor = this.gateCardMeta[seat];
    const x = anchor?.x ?? rig.root.position.x;
    const z = anchor?.z ?? rig.root.position.z;
    const floorY = this.getGroundY(x, z);

    const maxImpactDelay = this.pendingCombatImpacts
      .filter((imp) => imp.targetSeat === seat)
      .reduce((acc, imp) => Math.max(acc, imp.delay), 0);

    this.defeatAnims.push({
      seat,
      stage: 'wait_impact',
      elapsed: 0,
      waitDuration: maxImpactDelay > 0 ? maxImpactDelay + 0.28 : 0.12,
      pos: new THREE.Vector3(x, floorY, z),
      speciesId,
      element,
      ballRig: null,
      vanishBurstDone: false,
    });
  }

  private startMaxusTransformSequence(seat: PlayerSeat, x: number, z: number) {
    if (this.maxusTransformCompleted[seat] || this.maxusTransforms.some((m) => m.seat === seat)) {
      return;
    }
    const floorY = this.getGroundY(x, z);
    audioEngine.playTransformOpen();
    this.vfx.spawnBurst(new THREE.Vector3(x, floorY + 1.4, z), 'Pyrus', 36, 5.4);
    this.vfx.spawnShockwave(new THREE.Vector3(x, floorY + 0.09, z), 'Pyrus', 3.8);
    this.flashArena('Pyrus', 1.15);
    this.triggerCameraImpact(0.24);

    this.maxusTransforms.push({
      seat,
      stage: 'shrink_old',
      elapsed: 0,
      pos: new THREE.Vector3(x, floorY, z),
      trapRigs: [],
      fireCooldown: 0,
    });
  }

  private createGateCardMesh(
    width: number,
    height: number,
    depth: number,
    element: ElementType,
  ): THREE.Mesh {
    const palette = ELEMENT_COLORS[element];
    const faceMat = new THREE.MeshStandardMaterial({
      map: this.gateCardPhotoTex,
      roughness: 0.28,
      metalness: 0.35,
    });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: palette.hex,
      emissiveIntensity: 0.45,
      roughness: 0.32,
      metalness: 0.72,
    });
    return new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      [edgeMat, edgeMat, faceMat, faceMat, edgeMat, edgeMat],
    );
  }

  private placeGateCardOnFloor(
    key: string,
    _name: string,
    element: ElementType,
    _bonus: number,
    x: number,
    z: number,
    rotationY: number,
  ) {
    if (this.gateCardMeshes.has(key)) {
      this.scene.remove(this.gateCardMeshes.get(key)!);
      this.gateCardMeshes.delete(key);
    }

    const group = new THREE.Group();
    const cardMesh = this.createGateCardMesh(2.45, 0.065, 3.25, element);
    cardMesh.receiveShadow = true;
    cardMesh.castShadow = true;
    group.add(cardMesh);

    const palette = ELEMENT_COLORS[element];
    // Magnetic lock anchor ring right on top of the Gate Card surface
    const innerAnchorRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.06, 36),
      new THREE.MeshBasicMaterial({
        color: palette.accentHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      }),
    );
    innerAnchorRing.rotation.x = -Math.PI / 2;
    innerAnchorRing.position.y = 0.036;
    group.add(innerAnchorRing);

    // Subtle glowing magnetic ring framing the landed Gate Card
    const sigilRing = new THREE.Mesh(
      new THREE.RingGeometry(1.58, 1.72, 36),
      new THREE.MeshBasicMaterial({
        color: palette.glow,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.58,
      }),
    );
    sigilRing.rotation.x = -Math.PI / 2;
    sigilRing.position.y = -0.005;
    group.add(sigilRing);

    const floorY = this.getGroundY(x, z);
    group.position.set(x, floorY + 0.035, z);
    group.rotation.y = rotationY;
    this.scene.add(group);
    this.gateCardMeshes.set(key, group);
  }

  private spawnOpenedMonster(
    seat: PlayerSeat,
    speciesId: string,
    element: ElementType,
    x: number,
    z: number,
  ) {
    const rig = buildOpenedMonsterRig(speciesId, element);
    const floorY = this.getGroundY(x, z);
    rig.root.position.set(x, floorY + 0.068, z);
    rig.root.scale.setScalar(0.1);
    this.scene.add(rig.root);
    this.openedMonsters[seat] = rig;
    if (speciesId === 'ventus-skyress') {
      this.flyingMode[seat] = true;
    }
  }

  private createMiniBatRig(index: number): MiniBatRig {
    const root = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({
      color: 0x17131f,
      roughness: 0.85,
      metalness: 0.08,
    });
    const wingBoneMat = new THREE.MeshStandardMaterial({
      color: 0x221b2e,
      roughness: 0.65,
      metalness: 0.18,
    });
    const membraneMat = new THREE.MeshStandardMaterial({
      color: 0x2d1f42,
      roughness: 0.72,
      metalness: 0.12,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
    });
    const earInnerMat = new THREE.MeshStandardMaterial({
      color: 0x452c54,
      roughness: 0.75,
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xe11d48 });

    // Natural tilted furred bat body & head
    const bodyGroup = new THREE.Group();
    bodyGroup.rotation.x = 0.35;
    root.add(bodyGroup);

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), furMat);
    torso.scale.set(0.76, 0.78, 1.48);
    bodyGroup.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), furMat);
    head.position.set(0, 0.055, 0.155);
    head.scale.set(0.92, 0.86, 1.05);
    bodyGroup.add(head);

    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.065, 6), furMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.04, 0.22);
    bodyGroup.add(snout);

    const earGeo = new THREE.ConeGeometry(0.026, 0.095, 5);
    const earL = new THREE.Mesh(earGeo, earInnerMat);
    earL.position.set(-0.042, 0.13, 0.145);
    earL.rotation.set(0.15, 0, 0.28);
    const earR = new THREE.Mesh(earGeo, earInnerMat);
    earR.position.set(0.042, 0.13, 0.145);
    earR.rotation.set(0.15, 0, -0.28);
    bodyGroup.add(earL, earR);

    const eyeGeo = new THREE.SphereGeometry(0.014, 6, 6);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.034, 0.072, 0.205);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.034, 0.072, 0.205);
    bodyGroup.add(eyeL, eyeR);

    // Inner wing + scalloped patagium membrane
    const innerShape = new THREE.Shape();
    innerShape.moveTo(0, 0.02);
    innerShape.lineTo(0.24, 0.08);
    innerShape.lineTo(0.24, -0.13);
    innerShape.quadraticCurveTo(0.13, -0.08, 0.02, -0.14);
    innerShape.closePath();
    const innerGeo = new THREE.ShapeGeometry(innerShape);

    // Outer scalloped bat wing tip with finger scallops
    const outerShape = new THREE.Shape();
    outerShape.moveTo(0, 0.08);
    outerShape.lineTo(0.32, 0.14);
    outerShape.lineTo(0.28, -0.02);
    outerShape.quadraticCurveTo(0.22, 0.02, 0.17, -0.11);
    outerShape.quadraticCurveTo(0.11, -0.04, 0.06, -0.15);
    outerShape.quadraticCurveTo(0.03, -0.09, 0, -0.13);
    outerShape.closePath();
    const outerGeo = new THREE.ShapeGeometry(outerShape);

    const armBoneGeo = new THREE.CylinderGeometry(0.009, 0.012, 0.25, 5);
    const fingerBoneGeo = new THREE.CylinderGeometry(0.005, 0.008, 0.32, 4);

    const buildWingSide = (sign: -1 | 1) => {
      const innerPivot = new THREE.Group();
      innerPivot.position.set(sign * 0.065, 0.03, 0.02);

      const innerMem = new THREE.Mesh(innerGeo, membraneMat);
      innerMem.rotation.x = -Math.PI / 2;
      if (sign < 0) innerMem.scale.x = -1;
      innerPivot.add(innerMem);

      const armBone = new THREE.Mesh(armBoneGeo, wingBoneMat);
      armBone.rotation.z = sign * (-Math.PI / 2 + 0.25);
      armBone.position.set(sign * 0.12, 0, -0.05);
      innerPivot.add(armBone);

      const outerPivot = new THREE.Group();
      outerPivot.position.set(sign * 0.24, 0, -0.08);
      innerPivot.add(outerPivot);

      const outerMem = new THREE.Mesh(outerGeo, membraneMat);
      outerMem.rotation.x = -Math.PI / 2;
      if (sign < 0) outerMem.scale.x = -1;
      outerPivot.add(outerMem);

      const fingerMain = new THREE.Mesh(fingerBoneGeo, wingBoneMat);
      fingerMain.rotation.z = sign * (-Math.PI / 2 + 0.18);
      fingerMain.position.set(sign * 0.15, 0, -0.03);
      outerPivot.add(fingerMain);

      return { innerPivot, outerPivot };
    };

    const left = buildWingSide(-1);
    const right = buildWingSide(1);
    root.add(left.innerPivot, right.innerPivot);

    // Small realistic scale variation
    const batScale = 0.44 + (index % 3) * 0.05;
    root.scale.setScalar(batScale);
    this.scene.add(root);

    // Stationary crescent swarm slot around Percival's upper flanks & shoulders (never orbits)
    const maxSlots = 4 * BATS_PER_CHARGE;
    const norm = (index % maxSlots) / Math.max(1, maxSlots - 1);
    const ringRow = index % 2;
    const tier = Math.floor((index % maxSlots) / 7);
    const arcAngle = (norm - 0.5) * Math.PI * 1.48;
    const radius = 1.42 + ringRow * 0.46 + (index % 3) * 0.14;
    const localX = Math.sin(arcAngle) * radius;
    const localZ = -Math.cos(arcAngle) * radius * 0.55 + (ringRow === 0 ? 0.45 : -0.15);
    const localY = 1.18 + tier * 0.62 + ((index * 37) % 10) * 0.055;

    return {
      root,
      leftWing: left.innerPivot,
      rightWing: right.innerPivot,
      leftOuterWing: left.outerPivot,
      rightOuterWing: right.outerPivot,
      localOffset: new THREE.Vector3(localX, localY, localZ),
      yawOffset: (norm - 0.5) * 0.42,
      flapRate: 14.5 + (index % 5) * 1.6,
      phase: index * 1.37,
    };
  }

  private syncBatSwarmCount(seat: PlayerSeat, serverCount: number) {
    const pendingDrops =
      this.pendingCombatImpacts.filter(
        (imp) => imp.targetSeat === seat && imp.batShieldDropped,
      ).length +
      this.queuedFollowUpStrikes.filter(
        (q) => q.targetSeat === seat && q.batShieldDropped,
      ).length;
    const desiredVisible = Math.min(4 * BATS_PER_CHARGE, (serverCount + pendingDrops) * BATS_PER_CHARGE);

    const list = this.batSwarms[seat];
    while (list.length < desiredVisible) {
      list.push(this.createMiniBatRig(list.length));
    }
    while (list.length > desiredVisible) {
      const removed = list.pop()!;
      this.scene.remove(removed.root);
    }
  }

  private dropOneShieldBat(seat: PlayerSeat) {
    const list = this.batSwarms[seat];
    if (list.length === 0) return;
    const toDrop = Math.min(BATS_PER_CHARGE, list.length);
    for (let k = 0; k < toDrop; k++) {
      const bat = list.pop()!;
      this.fallingBats.push({
        rig: bat,
        elapsed: 0,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 3.0,
          0.9 + Math.random() * 1.3,
          (Math.random() - 0.5) * 3.0,
        ),
        floorY: this.getGroundY(bat.root.position.x, bat.root.position.z),
        element: 'Darkus',
      });
    }
  }

  private enqueueCombatStrikeVisual(
    actorSeat: PlayerSeat,
    targetSeat: PlayerSeat,
    elem: ElementType | 'Neutral',
    style: OpenedMonsterRig['attackStyle'],
    from: THREE.Vector3,
    to: THREE.Vector3,
    batShieldDropped?: boolean,
  ) {
    this.attackTimer[actorSeat] = this.ATTACK_DURATION;
    this.attackVariant[actorSeat] = (this.attackVariant[actorSeat] + 1) % 2;
    this.attackTargetPos[actorSeat].copy(to);
    this.fireBreathCooldown[actorSeat] = 0;

    this.vfx.spawnShockwave(
      new THREE.Vector3(from.x, this.getGroundY(from.x, from.z) + 0.09, from.z),
      elem,
      3.8,
    );

    if (style === 'fire_breath') {
      audioEngine.playElementalAttack(elem);
      this.flashArena(elem, 0.9);
      this.pendingCombatImpacts.push({
        delay: 0.42,
        attackerSeat: actorSeat,
        targetSeat,
        element: elem,
        style,
        fromPos: from,
        impactPos: to,
        batShieldDropped,
      });
    } else if (style === 'maxus_titan') {
      audioEngine.playElementalAttack(elem);
      this.flashArena(elem, 1.15);
      this.pendingCombatImpacts.push(
        {
          delay: 0.36,
          attackerSeat: actorSeat,
          targetSeat,
          element: elem,
          style: 'fire_breath',
          fromPos: from,
          impactPos: to,
          heavy: false,
          batShieldDropped,
        },
        {
          delay: 0.68,
          attackerSeat: actorSeat,
          targetSeat,
          element: elem,
          style: 'fire_breath',
          fromPos: from,
          impactPos: to,
          heavy: true,
        },
      );
    } else if (style === 'melee_rush') {
      this.pendingCombatImpacts.push({
        delay: 0.62,
        attackerSeat: actorSeat,
        targetSeat,
        element: elem,
        style,
        fromPos: from,
        impactPos: to,
        batShieldDropped,
      });
    } else if (style === 'boxer_melee') {
      this.pendingCombatImpacts.push(
        {
          delay: 0.52,
          attackerSeat: actorSeat,
          targetSeat,
          element: elem,
          style,
          fromPos: from,
          impactPos: to,
          heavy: false,
          batShieldDropped,
        },
        {
          delay: 0.84,
          attackerSeat: actorSeat,
          targetSeat,
          element: elem,
          style,
          fromPos: from,
          impactPos: to,
          heavy: true,
        },
      );
    } else if (style === 'tiger_pounce') {
      this.pendingCombatImpacts.push(
        {
          delay: 0.50,
          attackerSeat: actorSeat,
          targetSeat,
          element: elem,
          style,
          fromPos: from,
          impactPos: to,
          heavy: false,
          batShieldDropped,
        },
        {
          delay: 0.80,
          attackerSeat: actorSeat,
          targetSeat,
          element: elem,
          style,
          fromPos: from,
          impactPos: to,
          heavy: true,
        },
      );
    } else if (style === 'skyress_wing_storm') {
      audioEngine.playElementalAttack(elem);
      this.flashArena('Ventus', 1.15);
      this.pendingCombatImpacts.push(
        {
          delay: 0.50,
          attackerSeat: actorSeat,
          targetSeat,
          element: elem,
          style,
          fromPos: from,
          impactPos: to,
          heavy: false,
          batShieldDropped,
        },
        {
          delay: 0.90,
          attackerSeat: actorSeat,
          targetSeat,
          element: elem,
          style,
          fromPos: from,
          impactPos: to,
          heavy: true,
        },
      );
    } else if (style === 'ingram_combo') {
      this.pendingCombatImpacts.push({
        delay: 0.65,
        attackerSeat: actorSeat,
        targetSeat,
        element: elem,
        style,
        fromPos: from,
        impactPos: to,
        heavy: true,
        batShieldDropped,
      });
    } else {
      audioEngine.playElementalAttack(elem);
      this.pendingCombatImpacts.push({
        delay: 0.28,
        attackerSeat: actorSeat,
        targetSeat,
        element: elem,
        style,
        fromPos: from,
        impactPos: to,
        batShieldDropped,
      });
    }
  }

  private triggerCameraImpact(strength: number) {
    this.shakeIntensity = Math.max(this.shakeIntensity, strength);
    this.cameraImpactZoom = Math.max(this.cameraImpactZoom, Math.min(1, strength * 1.65));
  }

  private flashArena(element: ElementType | 'Neutral', intensity: number) {
    this.targetArenaColor.setHex(ELEMENT_COLORS[element].hex);
    this.currentArenaFlash = Math.min(1.5, intensity);
  }

  private tick = () => {
    if (this.disposed) return;

    const delta = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    // 1. Update Flying Gate Cards (parabolic gravity + spin)
    for (let i = this.flyingGateCards.length - 1; i >= 0; i--) {
      const f = this.flyingGateCards[i];
      f.elapsed += delta;
      const t = Math.min(1, f.elapsed / f.duration);
      f.mesh.position.lerpVectors(f.startPos, f.endPos, t);
      f.mesh.position.y += Math.sin(t * Math.PI) * 2.35;
      f.mesh.rotation.y = t * Math.PI * 4;
      f.mesh.rotation.x = Math.sin(t * Math.PI) * 0.35;

      if (t >= 1) {
        this.scene.remove(f.mesh);
        f.mesh.geometry.dispose();
        if (Array.isArray(f.mesh.material)) {
          const unique = new Set(f.mesh.material);
          unique.forEach((m) => m.dispose());
        } else {
          (f.mesh.material as THREE.Material).dispose();
        }
        audioEngine.playGateLand();
        this.vfx.spawnShockwave(f.endPos, f.element, 2.8);
        this.flashArena(f.element, 0.65);

        const gateDef =
          Object.values(GATE_CARDS).find((g) => g.element === f.element) ??
          GATE_CARDS['gate-pyrus-caldera'];
        this.gateCardMeta[f.ownerSeat] = {
          x: f.endPos.x,
          z: f.endPos.z,
          element: f.element,
        };
        this.placeGateCardOnFloor(
          f.ownerSeat,
          gateDef.name,
          gateDef.element,
          gateDef.bonuses[gateDef.element] ?? 180,
          f.endPos.x,
          f.endPos.z,
          f.rotationY,
        );
        this.flyingGateCards.splice(i, 1);
      }
    }

    // 2. Update Rolling Bakugan Balls & Mechanical Unfolding Transformation
    for (let i = this.rollingBalls.length - 1; i >= 0; i--) {
      const b = this.rollingBalls[i];
      if (!b.transforming) {
        b.elapsed += delta;
        const t = Math.min(1, b.elapsed / b.duration);
        const ease = 1 - Math.pow(1 - t, 2);
        b.rig.root.position.lerpVectors(b.startPos, b.targetPos, ease);
        b.rig.root.position.y =
          this.getGroundY(b.rig.root.position.x, b.rig.root.position.z) + 0.36;
        const dist = b.startPos.distanceTo(b.targetPos);
        const dirSign = b.targetPos.z < b.startPos.z ? -1 : 1;
        b.rig.root.rotation.x = (ease * dist / 0.36) * dirSign;
        const ballGroundY = this.getGroundY(b.rig.root.position.x, b.rig.root.position.z);
        this.ballShadows[b.seat].position.set(
          b.rig.root.position.x,
          ballGroundY + 0.02,
          b.rig.root.position.z,
        );
        this.ballShadows[b.seat].scale.setScalar(1.0);
        this.ballShadows[b.seat].visible = true;
      } else {
        b.transformElapsed += delta;
        const t = Math.min(1, b.transformElapsed / 0.52);
        const baseY = this.getGroundY(b.rig.root.position.x, b.rig.root.position.z);
        b.rig.root.position.y = baseY + 0.36 + t * 0.65;
        b.rig.root.rotation.x = THREE.MathUtils.damp(b.rig.root.rotation.x, 0, 8, delta);
        b.rig.setOpenProgress(t);
        b.rig.updateMixer(delta);
        this.ballShadows[b.seat].position.set(
          b.rig.root.position.x,
          baseY + 0.02,
          b.rig.root.position.z,
        );
        this.ballShadows[b.seat].scale.setScalar(1 + t * 0.7);

        if (t >= 1) {
          this.scene.remove(b.rig.root);
          this.closedBalls[b.seat] = null;
          this.ballShadows[b.seat].visible = false;
          this.rollingBalls.splice(i, 1);
        }
      }
    }

    // 3. Update Flying Battle Card Projectiles
    for (let i = this.flyingBattleCards.length - 1; i >= 0; i--) {
      const c = this.flyingBattleCards[i];
      c.elapsed += delta;
      const t = Math.min(1, c.elapsed / c.duration);
      c.mesh.position.lerpVectors(c.startPos, c.endPos, t);
      c.mesh.position.y += Math.sin(t * Math.PI) * 1.4;
      c.mesh.rotation.y += delta * 14;
      if (t >= 1) {
        this.scene.remove(c.mesh);
        c.mesh.geometry.dispose();
        (c.mesh.material as THREE.Material).dispose();
        this.vfx.spawnBurst(c.endPos, c.element, 34, 5.5);
        this.vfx.spawnShockwave(new THREE.Vector3(c.endPos.x, 0.09, c.endPos.z), c.element, 3.2);
        this.flyingBattleCards.splice(i, 1);
      }
    }

    // 3b. Defeated Bakugan Revert-to-Sphere & Vanish Choreography
    for (let i = this.defeatAnims.length - 1; i >= 0; i--) {
      const d = this.defeatAnims[i];
      d.elapsed += delta;

      if (d.stage === 'wait_impact') {
        if (d.elapsed >= d.waitDuration) {
          d.stage = 'shrink_monster';
          d.elapsed = 0;
          this.flyingMode[d.seat] = false;
          audioEngine.playTransformOpen();
          this.vfx.spawnBurst(
            new THREE.Vector3(d.pos.x, d.pos.y + 1.1, d.pos.z),
            d.element,
            28,
            4.8,
          );
        }
      } else if (d.stage === 'shrink_monster') {
        const t = Math.min(1, d.elapsed / 0.36);
        const rig = this.openedMonsters[d.seat];
        if (rig) {
          const s = Math.max(0.06, 1 - t * 0.94);
          rig.root.scale.setScalar(s);
          this.monsterShadows[d.seat].scale.setScalar(Math.max(0.25, 1 - t * 0.65));
        }
        if (t >= 1) {
          if (rig) {
            this.scene.remove(rig.root);
            this.openedMonsters[d.seat] = null;
          }
          this.monsterShadows[d.seat].visible = false;

          const ballRig = buildClosedBakuganRig(d.speciesId, d.element);
          ballRig.setOpenProgress(1);
          ballRig.root.position.set(d.pos.x, d.pos.y + 0.95, d.pos.z);
          this.scene.add(ballRig.root);
          d.ballRig = ballRig;

          this.ballShadows[d.seat].position.set(d.pos.x, d.pos.y + 0.02, d.pos.z);
          this.ballShadows[d.seat].scale.setScalar(1.6);
          this.ballShadows[d.seat].visible = true;

          d.stage = 'close_ball';
          d.elapsed = 0;
        }
      } else if (d.stage === 'close_ball') {
        const t = Math.min(1, d.elapsed / 0.52);
        if (d.ballRig) {
          d.ballRig.setOpenProgress(1 - t);
          d.ballRig.updateMixer(delta);
          d.ballRig.root.position.y = d.pos.y + THREE.MathUtils.lerp(0.95, 0.36, t);
          d.ballRig.root.rotation.y += delta * 6.5;
          this.ballShadows[d.seat].scale.setScalar(THREE.MathUtils.lerp(1.6, 1.0, t));
        }
        if (t >= 1) {
          d.ballRig?.setOpenProgress(0);
          d.stage = 'vanish_ball';
          d.elapsed = 0;
        }
      } else if (d.stage === 'vanish_ball') {
        if (d.elapsed >= 0.22 && d.ballRig) {
          if (!d.vanishBurstDone) {
            d.vanishBurstDone = true;
            this.vfx.spawnBurst(
              new THREE.Vector3(d.pos.x, d.pos.y + 0.45, d.pos.z),
              d.element,
              26,
              4.2,
            );
            this.vfx.spawnShockwave(
              new THREE.Vector3(d.pos.x, d.pos.y + 0.09, d.pos.z),
              d.element,
              2.6,
            );
          }
          const vt = Math.min(1, (d.elapsed - 0.22) / 0.42);
          const s = Math.max(0.001, 1 - vt);
          d.ballRig.root.scale.setScalar(s);
          d.ballRig.root.position.y = d.pos.y + 0.36 + vt * 0.28;
          d.ballRig.root.rotation.y += delta * 10;
          this.ballShadows[d.seat].scale.setScalar(s);
        }
        if (d.elapsed >= 0.64) {
          if (d.ballRig) {
            this.scene.remove(d.ballRig.root);
          }
          this.ballShadows[d.seat].visible = false;
          this.defeatAnims.splice(i, 1);
        }
      }
    }

    // 3c. Maxus Dragonoid 5-Bakugan Fire Fusion Choreography
    for (let i = this.maxusTransforms.length - 1; i >= 0; i--) {
      const m = this.maxusTransforms[i];
      m.elapsed += delta;

      if (m.stage === 'shrink_old') {
        const t = Math.min(1, m.elapsed / 0.52);
        const oldRig = this.openedMonsters[m.seat];
        if (oldRig) {
          const s = Math.max(0.05, 1 - t * 0.95);
          oldRig.root.scale.setScalar(s);
          oldRig.root.rotation.y += delta * 12;
          this.monsterShadows[m.seat].scale.setScalar(Math.max(0.2, 1 - t * 0.75));
        }
        if (t >= 1) {
          if (oldRig) {
            this.scene.remove(oldRig.root);
            this.openedMonsters[m.seat] = null;
          }
          this.monsterShadows[m.seat].visible = false;

          // 5 Bakugan Trap Spheres appear in a glowing pentagon while blazing fire erupts
          const trapElements: ElementType[] = ['Darkus', 'Aquos', 'Ventus', 'Subterra', 'Haos'];
          for (let k = 0; k < trapElements.length; k++) {
            const trapRig = buildClosedBakuganRig('drago-ignis', trapElements[k]);
            const angle = (k / 5) * Math.PI * 2;
            const r = 2.85;
            trapRig.root.position.set(
              m.pos.x + Math.cos(angle) * r,
              m.pos.y + 1.15,
              m.pos.z + Math.sin(angle) * r,
            );
            trapRig.root.scale.setScalar(1.32);
            this.scene.add(trapRig.root);
            m.trapRigs.push(trapRig);
            this.vfx.spawnBurst(trapRig.root.position.clone(), trapElements[k], 18, 4.2);
          }

          audioEngine.playElementalAttack('Pyrus');
          this.vfx.spawnFirePillar(m.pos, 1.5);
          this.vfx.spawnShockwave(new THREE.Vector3(m.pos.x, m.pos.y + 0.09, m.pos.z), 'Pyrus', 4.6);
          this.flashArena('Pyrus', 1.35);
          this.triggerCameraImpact(0.28);
          m.stage = 'five_bakugan_fire';
          m.elapsed = 0;
          m.fireCooldown = 0;
        }
      } else if (m.stage === 'five_bakugan_fire') {
        const t = Math.min(1, m.elapsed / 1.25);
        const radius = THREE.MathUtils.lerp(2.85, 0.32, Math.pow(t, 1.4));
        const baseSpin = t * Math.PI * 3.2;

        for (let k = 0; k < m.trapRigs.length; k++) {
          const trap = m.trapRigs[k];
          const angle = baseSpin + (k / 5) * Math.PI * 2;
          const height = m.pos.y + 1.15 + Math.sin(t * Math.PI) * 1.35;
          trap.root.position.set(
            m.pos.x + Math.cos(angle) * radius,
            height,
            m.pos.z + Math.sin(angle) * radius,
          );
          trap.root.rotation.y += delta * 9;
          trap.root.rotation.x += delta * 5;
          trap.setOpenProgress(Math.min(1, t * 1.25));
        }

        m.fireCooldown -= delta;
        if (m.fireCooldown <= 0) {
          m.fireCooldown = 0.055;
          this.vfx.spawnFirePillar(m.pos, 1.25 + t * 0.75);
        }

        if (t >= 1) {
          for (const trap of m.trapRigs) {
            this.scene.remove(trap.root);
          }
          m.trapRigs = [];

          // Explosive fiery emergence of Maxus Dragonoid
          audioEngine.playTransformOpen();
          audioEngine.playElementalAttack('Pyrus');
          this.vfx.spawnFirePillar(m.pos, 2.2);
          this.vfx.spawnBurst(new THREE.Vector3(m.pos.x, m.pos.y + 2.2, m.pos.z), 'Pyrus', 80, 8.2);
          this.vfx.spawnShockwave(new THREE.Vector3(m.pos.x, m.pos.y + 0.09, m.pos.z), 'Pyrus', 5.8);
          this.flashArena('Pyrus', 1.45);
          this.triggerCameraImpact(0.38);

          this.maxusTransformCompleted[m.seat] = true;
          this.spawnOpenedMonster(m.seat, 'drago-maxus', 'Pyrus', m.pos.x, m.pos.z);
          const oppSeat: PlayerSeat = m.seat === 'p1' ? 'p2' : 'p1';
          const oppCard = this.gateCardMeta[oppSeat];
          const oppRig = this.openedMonsters[oppSeat];
          const oppX = oppCard ? oppCard.x : oppRig?.root.position.x ?? 0;
          const oppZ = oppCard ? oppCard.z : oppRig?.root.position.z ?? 0;
          const spawned = this.openedMonsters[m.seat];
          if (spawned) {
            spawned.root.scale.setScalar(0.18);
            spawned.root.lookAt(oppX, m.pos.y + 0.068, oppZ);
          }
          this.monsterShadows[m.seat].position.set(m.pos.x, m.pos.y + 0.076, m.pos.z);
          this.monsterShadows[m.seat].visible = true;
          this.transformAnim[m.seat] = 1.0;
          this.powerAnim[m.seat] = 1.25;

          this.maxusTransforms.splice(i, 1);
        }
      }
    }

    // 3c. Queued Double-Attack Follow-up Strikes
    for (let i = this.queuedFollowUpStrikes.length - 1; i >= 0; i--) {
      const q = this.queuedFollowUpStrikes[i];
      q.delay -= delta;
      if (q.delay <= 0) {
        this.queuedFollowUpStrikes.splice(i, 1);
        this.enqueueCombatStrikeVisual(
          q.actorSeat,
          q.targetSeat,
          q.element,
          q.style,
          q.fromPos,
          q.impactPos,
          q.batShieldDropped,
        );
      }
    }

    // 4. Trigger Delayed Combat Strike Impacts (synced with melee punches/kicks, axe cleave, fire/nova breath, shield parries, bat drops)
    for (let i = this.pendingCombatImpacts.length - 1; i >= 0; i--) {
      const imp = this.pendingCombatImpacts[i];
      imp.delay -= delta;
      if (imp.delay <= 0) {
        this.pendingCombatImpacts.splice(i, 1);

        if (imp.batShieldDropped) {
          // A Shadow Bat intercepts the strike and falls to the floor with 0 damage to Percival
          this.dropOneShieldBat(imp.targetSeat);
          this.vfx.spawnBurst(imp.impactPos, 'Darkus', 24, 5.2);
          this.vfx.spawnShockwave(
            new THREE.Vector3(imp.impactPos.x, 0.09, imp.impactPos.z),
            'Darkus',
            3.2,
          );
          this.flashArena('Darkus', 0.95);
          this.triggerCameraImpact(0.16);
          continue;
        }

        const isDefending = this.defendingState[imp.targetSeat];
        this.recoilAnim[imp.targetSeat] = isDefending ? 0.52 : imp.heavy === false ? 0.62 : 1.0;

        _vec3A.subVectors(imp.impactPos, imp.fromPos);
        _vec3A.y = 0;
        if (_vec3A.lengthSq() < 0.001) _vec3A.set(0, 0, 1);
        _vec3A.normalize();

        if (imp.style === 'melee_rush') {
          audioEngine.playElementalAttack(imp.element);
          if (isDefending) {
            this.vfx.spawnKineticStrike(imp.impactPos, _vec3A, imp.element, true, true);
          } else {
            this.vfx.spawnAxeSlash(imp.impactPos, imp.element);
            this.vfx.spawnVerticalShockwave(imp.impactPos, _vec3A, imp.element, 4.0);
          }
          this.flashArena(imp.element, imp.heavy === false ? 0.85 : 1.25);
          this.triggerCameraImpact(isDefending ? 0.2 : 0.44);
        } else if (imp.style === 'tiger_pounce') {
          audioEngine.playElementalAttack(imp.element);
          if (isDefending) {
            this.vfx.spawnKineticStrike(imp.impactPos, _vec3A, imp.element, imp.heavy !== false, true);
          } else {
            this.vfx.spawnClawCrossSlash(imp.impactPos, imp.element, imp.heavy !== false);
            this.vfx.spawnKineticStrike(imp.impactPos, _vec3A, imp.element, imp.heavy !== false, false);
          }
          this.flashArena(imp.element, imp.heavy === false ? 0.85 : 1.25);
          this.triggerCameraImpact(isDefending ? 0.18 : imp.heavy === false ? 0.26 : 0.44);
        } else if (imp.style === 'skyress_wing_storm') {
          audioEngine.playElementalAttack(imp.element);
          if (isDefending) {
            this.vfx.spawnKineticStrike(imp.impactPos, _vec3A, 'Ventus', imp.heavy !== false, true);
          } else {
            this.vfx.spawnGreenWindImpact(imp.impactPos, _vec3A, imp.heavy !== false);
          }
          this.flashArena('Ventus', imp.heavy !== false ? 1.3 : 0.9);
          this.triggerCameraImpact(isDefending ? 0.2 : imp.heavy !== false ? 0.42 : 0.26);
        } else if (imp.style === 'boxer_melee' || imp.style === 'ingram_combo') {
          audioEngine.playElementalAttack(imp.element);
          this.vfx.spawnKineticStrike(
            imp.impactPos,
            _vec3A,
            imp.element,
            imp.heavy !== false,
            isDefending,
          );
          this.flashArena(imp.element, imp.heavy !== false ? 1.15 : 0.72);
          this.triggerCameraImpact(isDefending ? 0.18 : imp.heavy !== false ? 0.4 : 0.24);
        } else if (imp.style === 'fire_breath') {
          if (isDefending) {
            this.vfx.spawnKineticStrike(imp.impactPos, _vec3A, imp.element, true, true);
          } else {
            this.vfx.spawnShockwave(
              new THREE.Vector3(
                imp.impactPos.x,
                this.getGroundY(imp.impactPos.x, imp.impactPos.z) + 0.09,
                imp.impactPos.z,
              ),
              imp.element,
              4.4,
            );
            this.vfx.spawnBurst(imp.impactPos, imp.element, 46, 6.6);
          }
          this.flashArena(imp.element, 1.25);
          this.triggerCameraImpact(isDefending ? 0.22 : 0.4);
        } else {
          this.vfx.spawnBeam(imp.fromPos, imp.impactPos, imp.element);
          this.vfx.spawnBurst(imp.impactPos, imp.element, 54, 7.2);
          this.flashArena(imp.element, 1.2);
          this.triggerCameraImpact(0.36);
        }
      }
    }

    // 5. Animate Opened Monsters (anchored to Gate Card, tail/wing motion, boxer punches, kicks, fire breath)
    for (const seat of ['p1', 'p2'] as const) {
      const rig = this.openedMonsters[seat];
      if (!rig) continue;
      const oppSeat: PlayerSeat = seat === 'p1' ? 'p2' : 'p1';
      const oppRig = this.openedMonsters[oppSeat];

      const isShrinkingDefeat = this.defeatAnims.some(
        (d) => d.seat === seat && d.stage === 'shrink_monster',
      );
      const currentScale = rig.root.scale.x;
      const nextScale = isShrinkingDefeat
        ? currentScale
        : THREE.MathUtils.damp(currentScale, 1.0, 9, delta);
      if (!isShrinkingDefeat) {
        rig.root.scale.setScalar(nextScale);
      }

      if (this.attackTimer[seat] > 0) {
        this.attackTimer[seat] = Math.max(0, this.attackTimer[seat] - delta);
      }
      const attackProgress =
        this.attackTimer[seat] > 0 ? 1 - this.attackTimer[seat] / this.ATTACK_DURATION : 0;

      const targetDistance = oppRig
        ? Math.max(
            2.5,
            Math.hypot(
              oppRig.root.position.x - rig.root.position.x,
              oppRig.root.position.z - rig.root.position.z,
            ),
          )
        : Math.max(2.5, rig.root.position.distanceTo(this.attackTargetPos[seat]));

      this.recoilAnim[seat] = THREE.MathUtils.damp(this.recoilAnim[seat], 0, 4.8, delta);
      this.powerAnim[seat] = THREE.MathUtils.damp(this.powerAnim[seat], 0, 3.4, delta);
      this.transformAnim[seat] = THREE.MathUtils.damp(this.transformAnim[seat], 0, 2.8, delta);

      const animOut = rig.animate(elapsed, delta, {
        attackProgress,
        attackVariant: this.attackVariant[seat],
        targetDistance,
        hitRecoil: this.recoilAnim[seat],
        powerSurge: this.powerAnim[seat],
        transformFly: this.transformAnim[seat],
        defending: this.defendingState[seat],
        flying: this.flyingMode[seat],
      });
      this.lastMonsterPose[seat].altitude = animOut.altitude;
      this.lastMonsterPose[seat].lungeZ = animOut.lungeZ;

      // Inhale charge embers before fire/nova breath, then emit continuous breath stream
      if (rig.attackStyle === 'fire_breath' || rig.attackStyle === 'maxus_titan') {
        if (attackProgress > 0.03 && attackProgress < 0.2) {
          this.fireBreathCooldown[seat] -= delta;
          if (this.fireBreathCooldown[seat] <= 0) {
            this.fireBreathCooldown[seat] = 0.06;
            rig.root.updateMatrixWorld(true);
            if (this.activeSpecies[seat] === 'silent-naga') {
              _vec3B.set(0, 4.15, 0.98).applyMatrix4(rig.bodyGroup.matrixWorld);
              this.vfx.spawnInhaleCharge(_vec3B, this.activeElements[seat]);
            } else if (this.activeSpecies[seat] === 'drago-maxus') {
              _vec3B.set(0, 3.65, 1.35).applyMatrix4(rig.bodyGroup.matrixWorld);
              this.vfx.spawnInhaleCharge(_vec3B, 'Pyrus');
              _vec3B.set(-1.35, 3.55, 0.35).applyMatrix4(rig.bodyGroup.matrixWorld);
              this.vfx.spawnInhaleCharge(_vec3B, 'Pyrus');
              _vec3B.set(1.35, 3.55, 0.35).applyMatrix4(rig.bodyGroup.matrixWorld);
              this.vfx.spawnInhaleCharge(_vec3B, 'Pyrus');
            } else {
              _vec3B.set(0, 2.95, 2.38).applyMatrix4(rig.bodyGroup.matrixWorld);
              this.vfx.spawnInhaleCharge(_vec3B, this.activeElements[seat]);
            }
          }
        } else if (attackProgress >= 0.2 && attackProgress <= 0.8) {
          this.fireBreathCooldown[seat] -= delta;
          if (this.fireBreathCooldown[seat] <= 0) {
            this.fireBreathCooldown[seat] = 0.036;
            rig.root.updateMatrixWorld(true);
            if (this.activeSpecies[seat] === 'silent-naga') {
              _vec3B.set(0, 4.15, 0.98).applyMatrix4(rig.bodyGroup.matrixWorld);
              this.vfx.spawnFireBreath(_vec3B, this.attackTargetPos[seat], 1.15, this.activeElements[seat]);
            } else if (this.activeSpecies[seat] === 'drago-maxus') {
              _vec3B.set(0, 3.65, 1.35).applyMatrix4(rig.bodyGroup.matrixWorld);
              this.vfx.spawnFireBreath(_vec3B, this.attackTargetPos[seat], 1.15, 'Pyrus');
              _vec3B.set(-1.35, 3.55, 0.35).applyMatrix4(rig.bodyGroup.matrixWorld);
              this.vfx.spawnFireBreath(_vec3B, this.attackTargetPos[seat], 0.75, 'Pyrus');
              _vec3B.set(1.35, 3.55, 0.35).applyMatrix4(rig.bodyGroup.matrixWorld);
              this.vfx.spawnFireBreath(_vec3B, this.attackTargetPos[seat], 0.75, 'Pyrus');
            } else {
              _vec3B.set(0, 2.95, 2.38).applyMatrix4(rig.bodyGroup.matrixWorld);
              this.vfx.spawnFireBreath(_vec3B, this.attackTargetPos[seat], 1.15, this.activeElements[seat]);
            }
          }
        }
      } else if (rig.attackStyle === 'skyress_wing_storm') {
        const chargingWings =
          (attackProgress > 0.03 && attackProgress < 0.24) ||
          (attackProgress > 0.43 && attackProgress < 0.54);
        const beatingWings =
          (attackProgress >= 0.24 && attackProgress <= 0.43) ||
          (attackProgress >= 0.54 && attackProgress <= 0.74);

        if (chargingWings) {
          this.fireBreathCooldown[seat] -= delta;
          if (this.fireBreathCooldown[seat] <= 0) {
            this.fireBreathCooldown[seat] = 0.055;
            rig.root.updateMatrixWorld(true);
            rig.leftWingOrArm.getWorldPosition(_vec3B);
            this.vfx.spawnInhaleCharge(_vec3B, 'Ventus');
            rig.rightWingOrArm.getWorldPosition(_vec3B);
            this.vfx.spawnInhaleCharge(_vec3B, 'Ventus');
          }
        } else if (beatingWings) {
          this.fireBreathCooldown[seat] -= delta;
          if (this.fireBreathCooldown[seat] <= 0) {
            this.fireBreathCooldown[seat] = 0.036;
            rig.root.updateMatrixWorld(true);
            rig.leftWingOrArm.getWorldPosition(_vec3B);
            this.vfx.spawnGreenWindStrike(_vec3B, this.attackTargetPos[seat], -1);
            rig.rightWingOrArm.getWorldPosition(_vec3B);
            this.vfx.spawnGreenWindStrike(_vec3B, this.attackTargetPos[seat], 1);
          }
        }
      } else if (attackProgress > 0.14 && attackProgress < 0.64) {
        // Emit sprint/aerial slipstream trail behind dashing fighters
        this.attackTrailCooldown[seat] -= delta;
        if (this.attackTrailCooldown[seat] <= 0) {
          this.attackTrailCooldown[seat] = 0.05;
          _vec3A.set(0, 0, animOut.lungeZ).applyQuaternion(rig.root.quaternion);
          _vec3B.set(
            rig.root.position.x + _vec3A.x,
            rig.root.position.y + animOut.altitude + 0.35,
            rig.root.position.z + _vec3A.z,
          );
          _vec3A.set(0, 0, -1).applyQuaternion(rig.root.quaternion).normalize();
          this.vfx.spawnDashTrail(_vec3B, _vec3A, this.activeElements[seat], 4);
        }
      }

      // Keep each monster's dark ground shadow aligned beneath its Gate Card / rushing body
      _vec3A.set(0, 0, animOut.lungeZ).applyQuaternion(rig.root.quaternion);
      this.monsterShadows[seat].position.set(
        rig.root.position.x + _vec3A.x,
        rig.root.position.y + 0.008,
        rig.root.position.z + _vec3A.z,
      );
      const speciesShadowMult =
        this.activeSpecies[seat] === 'drago-maxus'
          ? 1.52
          : this.activeSpecies[seat] === 'drago-ignis'
            ? 1.35
            : this.activeSpecies[seat] === 'ventus-skyress'
              ? 1.22
              : this.activeSpecies[seat] === 'zephyr-falcon-sparks'
                ? 0.94
                : this.activeSpecies[seat] === 'zephyr-falcon'
                  ? 0.82
                  : this.activeSpecies[seat] === 'hydra-tide'
                    ? 0.85
                    : this.activeSpecies[seat] === 'shadow-reaper'
                      ? 1.08
                      : this.activeSpecies[seat] === 'darkus-percival'
                        ? 0.96
                        : this.activeSpecies[seat] === 'lumina-knight'
                          ? 1.05
                          : this.activeSpecies[seat] === 'silent-naga'
                            ? 1.24
                            : 1.0;
      const altScale = Math.max(0.55, 1 - animOut.altitude * 0.14);
      this.monsterShadows[seat].scale.setScalar(
        (0.92 + nextScale * 0.14) * speciesShadowMult * altScale,
      );
      (this.monsterShadows[seat].material as THREE.MeshBasicMaterial).opacity = Math.max(
        0.4,
        0.96 - animOut.altitude * 0.22,
      );

      // Hover stationary realistic bat swarm in place around the monster (no orbiting rotation)
      const swarm = this.batSwarms[seat];
      if (swarm.length > 0) {
        const baseX = rig.root.position.x + _vec3A.x;
        const baseY = rig.root.position.y + animOut.altitude;
        const baseZ = rig.root.position.z + _vec3A.z;
        for (let bIdx = 0; bIdx < swarm.length; bIdx++) {
          const bat = swarm[bIdx];
          _vec3B.copy(bat.localOffset).applyQuaternion(rig.root.quaternion);
          const hoverBob = Math.sin(elapsed * 4.2 + bat.phase) * 0.045;
          bat.root.position.set(baseX + _vec3B.x, baseY + _vec3B.y + hoverBob, baseZ + _vec3B.z);
          bat.root.quaternion.copy(rig.root.quaternion);
          bat.root.rotateY(bat.yawOffset);

          const beatPhase = elapsed * bat.flapRate + bat.phase;
          const innerFlap = Math.sin(beatPhase) * 0.68;
          const outerFlex = Math.sin(beatPhase - 0.75) * 0.58 - 0.18;
          bat.leftWing.rotation.z = -innerFlap;
          bat.rightWing.rotation.z = innerFlap;
          bat.leftOuterWing.rotation.z = -outerFlex;
          bat.rightOuterWing.rotation.z = outerFlex;
        }
      }
    }

    // 5a. Update falling intercepted bats until they hit the floor and vanish
    for (let i = this.fallingBats.length - 1; i >= 0; i--) {
      const fb = this.fallingBats[i];
      fb.elapsed += delta;
      fb.vel.y -= 9.8 * delta;
      fb.rig.root.position.addScaledVector(fb.vel, delta);
      fb.rig.root.rotation.x += delta * 11;
      fb.rig.root.rotation.z += delta * 8;
      if (fb.rig.root.position.y <= fb.floorY + 0.14) {
        fb.rig.root.position.y = fb.floorY + 0.14;
        this.vfx.spawnBurst(fb.rig.root.position.clone(), fb.element, 20, 4.2);
        this.scene.remove(fb.rig.root);
        this.fallingBats.splice(i, 1);
      } else if (fb.elapsed > 1.2) {
        this.scene.remove(fb.rig.root);
        this.fallingBats.splice(i, 1);
      }
    }

    // 5b. Dynamic Arena Lighting Reaction
    this.currentArenaFlash = THREE.MathUtils.damp(this.currentArenaFlash, 0, 3.2, delta);
    this.arenaRimLight.color.lerp(this.targetArenaColor, 1 - Math.exp(-6 * delta));
    this.arenaRimLight.intensity = 8.0 + this.currentArenaFlash * 18;

    // 6. Smooth Camera Transitions + Impact Shake
    // Remove last frame's offset before OrbitControls updates its stable camera pose.
    this.camera.position.sub(this.appliedCameraShake);
    this.appliedCameraShake.set(0, 0, 0);

    if (this.camTransitionActive) {
      const dampLambda = 4.2;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.desiredCamPos.x, dampLambda, delta);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.desiredCamPos.y, dampLambda, delta);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.desiredCamPos.z, dampLambda, delta);

      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.desiredCamTarget.x, dampLambda, delta);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.desiredCamTarget.y, dampLambda, delta);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.desiredCamTarget.z, dampLambda, delta);

      _vec3A.copy(this.camera.position);
      _vec3B.copy(this.desiredCamPos);
      if (_vec3A.distanceTo(_vec3B) < 0.05) {
        this.camTransitionActive = false;
      }
    }

    this.controls.update();

    // Cinematic impact response: deterministic damped impulses instead of noisy per-frame jitter.
    if (this.shakeIntensity > 0.002) {
      const shakeT = elapsed * 34;
      const envelope = this.shakeIntensity;
      this.appliedCameraShake.set(
        Math.sin(shakeT) * envelope * 0.16,
        Math.sin(shakeT * 1.37 + 0.8) * envelope * 0.095,
        Math.cos(shakeT * 0.82) * envelope * 0.045,
      );
      this.camera.position.add(this.appliedCameraShake);
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 8.5, delta);
    }
    this.cameraImpactZoom = THREE.MathUtils.damp(this.cameraImpactZoom, 0, 7.5, delta);
    const targetFov = this.desiredCameraFov - this.cameraImpactZoom * 2.1;
    const nextFov = THREE.MathUtils.damp(this.camera.fov, targetFov, 8, delta);
    if (Math.abs(nextFov - this.camera.fov) > 0.005) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    this.vfx.update(delta);

    if (this.onMonsterOverlays) {
      const vw = this.container.clientWidth || window.innerWidth;
      const vh = this.container.clientHeight || window.innerHeight;
      for (const seat of ['p1', 'p2'] as const) {
        const rig = this.openedMonsters[seat];
        if (!rig) {
          this.overlayData[seat].visible = false;
          continue;
        }
        const sp = this.activeSpecies[seat];
        const headOffset =
          sp === 'drago-maxus'
            ? 5.35
            : sp === 'drago-ignis'
              ? 6.15
              : sp === 'silent-naga'
                ? 5.15
                : sp === 'lumina-knight'
                  ? 4.95
                  : sp === 'shadow-reaper'
                    ? 4.1
                    : sp === 'zephyr-falcon-sparks'
                      ? 4.05
                      : sp === 'darkus-percival'
                        ? 3.65
                        : sp === 'hydra-tide'
                          ? 3.15
                          : sp === 'ventus-skyress'
                            ? 3.55
                            : sp === 'zephyr-falcon'
                              ? 3.55
                              : 3.1;
        _vec3A.set(0, 0, this.lastMonsterPose[seat].lungeZ).applyQuaternion(rig.root.quaternion);
        _vec3B.set(
          rig.root.position.x + _vec3A.x,
          rig.root.position.y + headOffset + this.lastMonsterPose[seat].altitude,
          rig.root.position.z + _vec3A.z,
        );
        _vec3B.project(this.camera);
        if (_vec3B.z > 1 || _vec3B.z < -1) {
          this.overlayData[seat].visible = false;
        } else {
          this.overlayData[seat].visible = true;
          this.overlayData[seat].x = (_vec3B.x * 0.5 + 0.5) * vw;
          this.overlayData[seat].y = Math.max(40, (-_vec3B.y * 0.5 + 0.5) * vh);
        }
      }
      this.onMonsterOverlays(this.overlayData);
    }

    // 7. Render (GPU composer vs software WebGL direct render + afterDraw)
    if (this.isSoftwareGl || !this.composer) {
      this.renderer.render(this.scene, this.camera);
      this.afterDraw(this.tick);
    } else {
      this.composer.render();
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(width, height);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    for (const m of this.maxusTransforms) {
      for (const trap of m.trapRigs) {
        this.scene.remove(trap.root);
      }
      m.trapRigs = [];
    }
    this.maxusTransforms = [];
    this.vfx.dispose();
    this.contactShadowTex.dispose();
    this.gateCardPhotoTex.dispose();
    this.cardArtworkCache.forEach((tex) => tex.dispose());
    this.cardArtworkCache.clear();
    this.controls.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
