import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { CHARACTER_MAP, normalizeCharacterId } from '../game/characters';
import {
  CharacterModelRig,
  HydranoidChamberHandle,
  createCharacterMesh,
  createCollectible3DMesh,
  createGroundTexture,
  createHydranoidContainmentChamber,
  createNpc3DMesh,
  createPortal3DMesh,
  createProp3DMesh,
  preloadDanTemplate,
} from '../game/three/models';
import {
  LobbyBattleScreenHandle,
  createLobbyBattleScreenMesh,
} from '../game/three/battleScreen';
import { QUEST_MAP, REALMS } from '../game/worlds/worldRegistry';
import {
  ArenaScreensStatePayload,
  BattleScreenDef,
  CharacterId,
  NpcDef,
  PortalDef,
  RealmDefinition,
  RemotePlayer,
  WorldCollectibleDef,
  WorldId,
} from '../types/game';

function clampToRealmBounds(
  x: number,
  z: number,
  realm: RealmDefinition,
  radialPadding = 1.2
): { x: number; z: number } {
  if (realm.roomBoundsZones && realm.roomBoundsZones.length > 0) {
    let bestX = x;
    let bestZ = z;
    let bestDistSq = Infinity;
    for (const zone of realm.roomBoundsZones) {
      if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
        return { x, z };
      }
      const cx = Math.max(zone.minX, Math.min(zone.maxX, x));
      const cz = Math.max(zone.minZ, Math.min(zone.maxZ, z));
      const dSq = (cx - x) * (cx - x) + (cz - z) * (cz - z);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestX = cx;
        bestZ = cz;
      }
    }
    return { x: bestX, z: bestZ };
  }
  const boundR = Math.max(1, realm.radius - radialPadding);
  const dist = Math.hypot(x, z);
  if (dist > boundR && dist > 0.001) {
    return { x: (x / dist) * boundR, z: (z / dist) * boundR };
  }
  return { x, z };
}

interface World3DViewportProps {
  graphicsQuality?: 'low' | 'high';
  worldId: WorldId;
  characterId: CharacterId;
  username: string;
  spawnPos: { x: number; z: number; seq: number };
  collectedItems: string[];
  remotePlayers: RemotePlayer[];
  localEmote: { text: string; expiresAt: number } | null;
  trackedQuestId: string | null;
  soloMode?: boolean;
  arenaScreensState?: ArenaScreensStatePayload;
  onEnterPortal: (portal: PortalDef) => void;
  onCollectItem: (item: WorldCollectibleDef) => void;
  onNearNpcChange: (npc: NpcDef | null) => void;
  onNearCenterChange?: (near: boolean) => void;
  onNearBattleScreenChange?: (screen: BattleScreenDef | null) => void;
  onSelectBattleScreen?: (screen: BattleScreenDef) => void;
  onMoveBroadcast: (x: number, z: number, facing: number, moving: boolean) => void;
  onPositionCommit: (x: number, z: number) => void;
}

interface FloatingLabel {
  key: string;
  x: number;
  y: number;
  text: string;
  subtext?: string;
  tone: 'portal' | 'npc' | 'player' | 'emote';
}

function detectSoftwareGl(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    const gl =
      (testCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (testCanvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    const loseExt = gl.getExtension('WEBGL_lose_context');
    if (loseExt) loseExt.loseContext();
    return /swiftshader|llvmpipe|softpipe|mesa offscreen|microsoft basic render|lavapipe/i.test(
      rendererStr
    );
  } catch {
    return false;
  }
}

// Spatial broad phase for static world collision meshes. Large meshes remain
// in the global list so their full geometry is still tested.
type ColliderGrid = { length: number; cells: Map<string, THREE.Object3D[]>; global: THREE.Object3D[] };
const colliderGrids = new WeakMap<THREE.Object3D[], ColliderGrid>();
const COLLIDER_CELL_SIZE = 16;
function nearbyColliders(meshes: THREE.Object3D[], x: number, z: number): THREE.Object3D[] {
  let grid = colliderGrids.get(meshes);
  if (!grid || grid.length !== meshes.length) {
    grid = { length: meshes.length, cells: new Map(), global: [] };
    for (const obj of meshes) {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh) {
        grid.global.push(obj);
        continue;
      }
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const local = mesh.geometry.boundingBox;
      if (!local || local.isEmpty()) { grid.global.push(obj); continue; }
      const bounds = local.clone().applyMatrix4(mesh.matrixWorld);
      const x0 = Math.floor(bounds.min.x / COLLIDER_CELL_SIZE);
      const x1 = Math.floor(bounds.max.x / COLLIDER_CELL_SIZE);
      const z0 = Math.floor(bounds.min.z / COLLIDER_CELL_SIZE);
      const z1 = Math.floor(bounds.max.z / COLLIDER_CELL_SIZE);
      if (!Number.isFinite(x0 + x1 + z0 + z1) || (x1 - x0 + 1) * (z1 - z0 + 1) > 64) {
        grid.global.push(obj);
        continue;
      }
      for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
        const key = ix + ',' + iz;
        const cell = grid.cells.get(key);
        if (cell) cell.push(obj); else grid.cells.set(key, [obj]);
      }
    }
    colliderGrids.set(meshes, grid);
  }
  const result = grid.global.slice();
  const seen = new Set(result);
  // Include neighboring cells to cover movement and floor rays.
  for (let ix = Math.floor((x - 2) / COLLIDER_CELL_SIZE); ix <= Math.floor((x + 2) / COLLIDER_CELL_SIZE); ix++)
    for (let iz = Math.floor((z - 2) / COLLIDER_CELL_SIZE); iz <= Math.floor((z + 2) / COLLIDER_CELL_SIZE); iz++)
      for (const obj of grid.cells.get(ix + ',' + iz) || []) if (!seen.has(obj)) { seen.add(obj); result.push(obj); }
  return result;
}

function disposeObject3D(root: THREE.Object3D) {
  root.userData.disposed = true;
  root.traverse((obj) => {
    obj.userData.disposed = true;
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !mesh.geometry.userData?.sharedAsset) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    const disposeMat = (m: THREE.Material) => {
      if (m.userData?.sharedAsset) return;
      const std = m as THREE.MeshStandardMaterial;
      if (std.map && !std.map.userData?.sharedAsset) std.map.dispose();
      if (std.emissiveMap && !std.emissiveMap.userData?.sharedAsset) std.emissiveMap.dispose();
      m.dispose();
    };
    if (Array.isArray(mat)) {
      mat.forEach(disposeMat);
    } else if (mat) {
      disposeMat(mat);
    }
  });
}

export const World3DViewport: React.FC<World3DViewportProps> = ({
  worldId,
  graphicsQuality = 'high',
  characterId,
  username,
  spawnPos,
  collectedItems,
  remotePlayers,
  localEmote,
  trackedQuestId,
  soloMode = false,
  arenaScreensState,
  onEnterPortal,
  onCollectItem,
  onNearNpcChange,
  onNearCenterChange,
  onNearBattleScreenChange,
  onSelectBattleScreen,
  onMoveBroadcast,
  onPositionCommit,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  // Shared by renderer setup and asynchronous world/texture loading callbacks.
  const isMobilePerformanceMode = typeof window !== 'undefined' &&
    window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  const [labels, setLabels] = useState<FloatingLabel[]>([]);
  const [modelLoading, setModelLoading] = useState(() => Boolean(REALMS[worldId]?.worldModelUrl));
  const [modelProgress, setModelProgress] = useState<number | null>(() =>
    REALMS[worldId]?.worldModelUrl ? 0 : null
  );
  const [modelError, setModelError] = useState(false);
  const [worldLoadDetail, setWorldLoadDetail] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [dragVisual, setDragVisual] = useState<{
    active: boolean;
    ox: number;
    oy: number;
    cx: number;
    cy: number;
  }>({ active: false, ox: 0, oy: 0, cx: 0, cy: 0 });
  const joystickRef = useRef({ pointerId: -1, x: 0, y: 0 });
  const [stick, setStick] = useState({ x: 0, y: 0 });
  const [guideAngleDeg, setGuideAngleDeg] = useState<number | null>(null);
  const [nightMode, setNightMode] = useState(false);
  const nightModeRef = useRef(false);
  nightModeRef.current = nightMode;

  // Latest props synced into refs for 60fps loop without re-creating renderer
  const callbacksRef = useRef({
    onEnterPortal,
    onCollectItem,
    onNearNpcChange,
    onNearCenterChange,
    onNearBattleScreenChange,
    onSelectBattleScreen,
    onMoveBroadcast,
    onPositionCommit,
  });
  callbacksRef.current = {
    onEnterPortal,
    onCollectItem,
    onNearNpcChange,
    onNearCenterChange,
    onNearBattleScreenChange,
    onSelectBattleScreen,
    onMoveBroadcast,
    onPositionCommit,
  };

  const arenaScreensRef = useRef<ArenaScreensStatePayload>(
    arenaScreensState || { activeMatches: [], recentMatches: [], onlineCount: 1 }
  );
  arenaScreensRef.current =
    arenaScreensState || { activeMatches: [], recentMatches: [], onlineCount: 1 };

  const soloModeRef = useRef(soloMode);
  soloModeRef.current = soloMode;

  const remotePlayersRef = useRef<RemotePlayer[]>(remotePlayers);
  remotePlayersRef.current = remotePlayers;

  const collectedRef = useRef<Set<string>>(new Set(collectedItems));
  collectedRef.current = new Set(collectedItems);

  const localEmoteRef = useRef(localEmote);
  localEmoteRef.current = localEmote;

  const trackedQuestRef = useRef(trackedQuestId);
  trackedQuestRef.current = trackedQuestId;

  const usernameRef = useRef(username);
  usernameRef.current = username;

  // Player kinematic state kept in ref
  const playerStateRef = useRef({
    x: spawnPos.x,
    y: 0,
    z: spawnPos.z,
    facing: Math.PI,
    moving: false,
    walkCycle: 0,
    portalCooldownUntil: Date.now() + 1400,
    tapTarget: null as { x: number; z: number } | null,
  });

  // Update position when spawnPos.seq increments (portal arrival or teleport to friend)
  const lastSpawnSeqRef = useRef(spawnPos.seq);
  useEffect(() => {
    if (spawnPos.seq !== lastSpawnSeqRef.current) {
      lastSpawnSeqRef.current = spawnPos.seq;
      const realm = REALMS[worldIdRef.current];
      const clamped = realm ? clampToRealmBounds(spawnPos.x, spawnPos.z, realm, 1.5) : { x: spawnPos.x, z: spawnPos.z };
      playerStateRef.current.x = clamped.x;
      playerStateRef.current.y = 0;
      playerStateRef.current.z = clamped.z;
      playerStateRef.current.facing = Math.PI;
      playerStateRef.current.tapTarget = null;
      playerStateRef.current.portalCooldownUntil = Date.now() + 1600;
      if (threeCtxRef.current) {
        const isIndoor = Boolean(realm?.worldModelUrl?.toLowerCase().endsWith('.obj'));
        const camD = realm?.indoorCamera?.dist ?? (isIndoor ? 1.35 : 1.35);
        const camH = realm?.indoorCamera?.height ?? (isIndoor ? 1.85 : 1.85);
        threeCtxRef.current.cameraYaw = 0;
        threeCtxRef.current.cameraPitch = 0;
        threeCtxRef.current.lastManualOrbitAt = 0;
        threeCtxRef.current.camera.position.set(clamped.x, camH, clamped.z + camD);
        threeCtxRef.current.camera.lookAt(clamped.x, 1.55, clamped.z - 1.1);
      }
    }
  }, [spawnPos]);

  const worldLoadEpochRef = useRef(0);

  // Core Three.js engine refs
  const threeCtxRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    realmGroup: THREE.Group;
    localRig: CharacterModelRig;
    remoteGroup: THREE.Group;
    remoteRigs: Map<string, { rig: CharacterModelRig; charId: CharacterId }>;
    portals: Array<{ def: PortalDef; group: THREE.Group; vortex: THREE.Mesh; ring: THREE.Mesh }>;
    npcs: Array<{ def: NpcDef; mesh: THREE.Group }>;
    props: THREE.Group[];
    collectibles: Map<string, { def: WorldCollectibleDef; mesh: THREE.Group }>;
    animatedProps: THREE.Object3D[];
    worldColliderMeshes: THREE.Object3D[];
    worldMixers: THREE.AnimationMixer[];
    particles: THREE.Points | null;
    centerZoneRing: THREE.Mesh | null;
    hydranoidChamber: HydranoidChamberHandle | null;
    battleScreens: LobbyBattleScreenHandle[];
    screenHitMeshes: THREE.Object3D[];
    screenPillars: Array<{ x: number; z: number; radius: number }>;
    tapRing: THREE.Mesh;
    isSoftwareGl: boolean;
    keyLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    sunMesh: THREE.Mesh;
    sunGlow: THREE.Sprite;
    sunHalo: THREE.Sprite;
    cameraYaw: number;
    cameraPitch: number;
    lastManualOrbitAt: number;
  } | null>(null);

  // Initialize Three.js WebGLRenderer & scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    // Mobile GPUs benefit from a lower render scale; the baked city already contains its lighting.
    const renderer = new THREE.WebGLRenderer({
      // Keep edge smoothing on modern phones; software renderers stay on the safe path.
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
    });
    // A little more internal resolution noticeably sharpens character edges and textures
    // without forcing a full 2x render on mid-range Android GPUs.
    const pixelRatioLimit = graphicsQuality === 'low' ? 1 : (isMobilePerformanceMode ? 1.5 : 1.6);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, pixelRatioLimit));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // Avoid retaining a second copy of large world assets in the WebView cache.
    THREE.Cache.enabled = false;
    THREE.Cache.clear();

    const camera = new THREE.PerspectiveCamera(
      52,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.1,
      950
    );

    const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x2a2335, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffd7a3, 1.75);
    keyLight.position.set(22, 34, 18);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      const shadowSize = graphicsQuality === 'low' ? 512 : (isMobilePerformanceMode ? 1024 : 1536);
      keyLight.shadow.mapSize.set(shadowSize, shadowSize);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 140;
      const d = isMobilePerformanceMode ? 14 : 32;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);
    scene.add(keyLight.target);

    // Warm sunrise sun with layered atmospheric glow.
    const sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(4.1, 24, 18),
      new THREE.MeshBasicMaterial({ color: 0xffd08a, fog: false })
    );
    sunMesh.position.set(0, 30, -75);
    scene.add(sunMesh);
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = glowCanvas.height = 128;
    const glowCtx = glowCanvas.getContext('2d');
    if (glowCtx) {
      const gradient = glowCtx.createRadialGradient(64, 64, 5, 64, 64, 64);
      gradient.addColorStop(0, 'rgba(255,235,190,0.92)');
      gradient.addColorStop(0.18, 'rgba(255,190,112,0.48)');
      gradient.addColorStop(0.48, 'rgba(255,151,82,0.16)');
      gradient.addColorStop(1, 'rgba(255,130,70,0)');
      glowCtx.fillStyle = gradient;
      glowCtx.fillRect(0, 0, 128, 128);
    }
    const glowTexture = new THREE.CanvasTexture(glowCanvas);
    const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0xffc078, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    sunGlow.scale.set(34, 34, 1);
    scene.add(sunGlow);
    const sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0xffa45f, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    sunHalo.scale.set(62, 62, 1);
    scene.add(sunHalo);

    const realmGroup = new THREE.Group();
    scene.add(realmGroup);

    const remoteGroup = new THREE.Group();
    scene.add(remoteGroup);

    const localRig = createCharacterMesh(characterId);
    localRig.group.position.set(playerStateRef.current.x, 0, playerStateRef.current.z);
    scene.add(localRig.group);

    // Subtle ground ring for tap-to-walk target
    const tapRingGeo = new THREE.RingGeometry(0.42, 0.58, 24);
    tapRingGeo.rotateX(-Math.PI / 2);
    const tapRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const tapRing = new THREE.Mesh(tapRingGeo, tapRingMat);
    tapRing.position.y = 0.05;
    tapRing.visible = false;
    scene.add(tapRing);

    camera.position.set(playerStateRef.current.x, 1.85, playerStateRef.current.z + 1.35);
    camera.lookAt(playerStateRef.current.x, 1.55, playerStateRef.current.z - 1.1);

    threeCtxRef.current = {
      renderer,
      scene,
      camera,
      realmGroup,
      localRig,
      remoteGroup,
      remoteRigs: new Map(),
      portals: [],
      npcs: [],
      props: [],
      collectibles: new Map(),
      animatedProps: [],
      worldColliderMeshes: [],
      worldMixers: [],
      particles: null,
      centerZoneRing: null,
      hydranoidChamber: null,
      battleScreens: [],
      screenHitMeshes: [],
      screenPillars: [],
      tapRing,
      isSoftwareGl,
      keyLight,
      hemiLight,
      sunMesh,
      sunGlow,
      sunHalo,
      cameraYaw: 0,
      cameraPitch: 0,
      lastManualOrbitAt: 0,
    };

    // Input state
    const keysPressed = new Set<string>();
    const resetMovement = () => {
      keysPressed.clear();
      joystickRef.current = { pointerId: -1, x: 0, y: 0 };
      setStick({ x: 0, y: 0 });
      playerStateRef.current.tapTarget = null;
      playerStateRef.current.moving = false;
    };
    const resetWhenHidden = () => { if (document.hidden) resetMovement(); };
    window.addEventListener('blur', resetMovement);
    document.addEventListener('visibilitychange', resetWhenHidden);
    const dragState = {
      active: false,
      pointerId: -1,
      mode: 'walk' as 'walk' | 'orbit',
      ox: 0,
      oy: 0,
      cx: 0,
      cy: 0,
      lastOrbitX: 0,
      movedPx: 0,
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      keysPressed.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressed.delete(e.key.toLowerCase());
    };

    const raycaster = new THREE.Raycaster();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const rayHit = new THREE.Vector3();
    const ndcVec = new THREE.Vector2();

    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 2) {
        dragState.active = true;
        dragState.pointerId = e.pointerId;
        dragState.mode = 'orbit';
        dragState.lastOrbitX = e.clientX;
        dragState.cy = e.clientY;
        dragState.movedPx = 0;
        return;
      }
      if (e.button !== 0) return;
      dragState.active = true;
      dragState.pointerId = e.pointerId;
      dragState.mode = 'orbit';
      dragState.lastOrbitX = e.clientX;
      dragState.ox = e.clientX;
      dragState.oy = e.clientY;
      dragState.cx = e.clientX;
      dragState.cy = e.clientY;
      dragState.movedPx = 0;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragState.active || e.pointerId !== dragState.pointerId) return;
      if (dragState.mode === 'orbit') {
        const dx = e.clientX - dragState.lastOrbitX;
        dragState.movedPx += Math.hypot(dx, e.clientY - dragState.cy);
        dragState.lastOrbitX = e.clientX;
        if (threeCtxRef.current) {
          threeCtxRef.current.cameraYaw -= dx * 0.006;
          threeCtxRef.current.cameraPitch = Math.max(-0.55, Math.min(0.65, threeCtxRef.current.cameraPitch + (e.clientY - dragState.cy) * 0.005));
          dragState.cy = e.clientY;
          threeCtxRef.current.lastManualOrbitAt = performance.now();
        }
        return;
      }
      dragState.cx = e.clientX;
      dragState.cy = e.clientY;
      const dx = e.clientX - dragState.ox;
      const dy = e.clientY - dragState.oy;
      dragState.movedPx = Math.max(dragState.movedPx, Math.hypot(dx, dy));
      if (dragState.movedPx > 10) {
        playerStateRef.current.tapTarget = null;
        setDragVisual({
          active: true,
          ox: dragState.ox,
          oy: dragState.oy,
          cx: dragState.cx,
          cy: dragState.cy,
        });
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragState.active || e.pointerId !== dragState.pointerId) return;
      const wasTap = e.type !== 'pointercancel' && dragState.movedPx <= 10 && e.button !== 2;
      dragState.active = false;
      setDragVisual((prev) => (prev.active ? { ...prev, active: false } : prev));

      if (wasTap && threeCtxRef.current) {
        const ctx = threeCtxRef.current;
        const rect = renderer.domElement.getBoundingClientRect();
        ndcVec.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        ndcVec.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(ndcVec, ctx.camera);

        if (ctx.screenHitMeshes.length > 0) {
          const screenHits = raycaster.intersectObjects(ctx.screenHitMeshes, false);
          if (screenHits.length > 0) {
            const hitObj = screenHits[0].object;
            const matched = ctx.battleScreens.find((s) => s.hitMeshes.includes(hitObj));
            if (matched) {
              playerStateRef.current.tapTarget = null;
              callbacksRef.current.onSelectBattleScreen?.(matched.def);
              return;
            }
          }
        }

        let hitFound = false;
        if (ctx.worldColliderMeshes.length > 0) {
          const hits = raycaster.intersectObjects(ctx.worldColliderMeshes, false);
          const isIndoorObj = Boolean(
            REALMS[worldIdRef.current]?.worldModelUrl?.toLowerCase().endsWith('.obj')
          );
          const maxTapY = isIndoorObj || worldIdRef.current === 'lobby' ? 2.2 : 18;
          const validHit = hits.find((h) => h.point.y <= maxTapY);
          if (validHit) {
            rayHit.copy(validHit.point);
            hitFound = true;
          }
        }
        if (!hitFound && raycaster.ray.intersectPlane(groundPlane, rayHit)) {
          hitFound = true;
        }
        if (hitFound) {
          const realm = REALMS[worldIdRef.current];
          const clampedTap = clampToRealmBounds(rayHit.x, rayHit.z, realm, 1.5);
          rayHit.x = clampedTap.x;
          rayHit.z = clampedTap.z;
          if (realm.reservedCenterZone) {
            const minR = realm.reservedCenterZone.radius + 0.65;
            const cx = threeCtxRef.current?.hydranoidChamber?.group.position.x ?? 0;
            const cz = threeCtxRef.current?.hydranoidChamber?.group.position.z ?? 0;
            const dZone = Math.hypot(rayHit.x - cx, rayHit.z - cz);
            if (dZone < minR) {
              if (dZone > 0.001) {
                rayHit.x = cx + ((rayHit.x - cx) / dZone) * minR;
                rayHit.z = cz + ((rayHit.z - cz) / dZone) * minR;
              } else {
                rayHit.x = cx;
                rayHit.z = cz + minR;
              }
            }
          }
          playerStateRef.current.tapTarget = { x: rayHit.x, z: rayHit.z };
        }
      }
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    const canvasEl = renderer.domElement;
    canvasEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    canvasEl.addEventListener('contextmenu', onContextMenu);

    const onResize = () => {
      if (!container || !threeCtxRef.current) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      threeCtxRef.current.camera.aspect = w / h;
      threeCtxRef.current.camera.updateProjectionMatrix();
      threeCtxRef.current.renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Pre-allocated math objects for render loop (zero GC churn)
    const camLookAt = new THREE.Vector3();
    const camDesiredPos = new THREE.Vector3();
    const camRayOrigin = new THREE.Vector3();
    const camRayDir = new THREE.Vector3();
    const projVec = new THREE.Vector3();
    const moveRaycaster = new THREE.Raycaster();
    const moveRayOrigin = new THREE.Vector3();
    const moveRayDir = new THREE.Vector3();
    const downRayDir = new THREE.Vector3(0, -1, 0);

    let lastTime = performance.now();
    let lastNetEmit = 0;
    let lastUiSync = 0;
    let lastCommitEmit = 0;
    let lastNearbyNpcId: string | null = null;
    let lastNearbyScreenId: string | null = null;
    let lastNearCenter = false;
    let destroyed = false;
    let rafId = 0;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        timeoutId = setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (destroyed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
        if (state === gl.UNSIGNALED) {
          timeoutId = setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timeoutId = setTimeout(cb, 80);
        }
      };
      timeoutId = setTimeout(poll, 5);
    };

    const scheduleNext = () => {
      if (destroyed) return;
      if (isSoftwareGl) {
        afterDraw(() => {
          if (!destroyed) tick();
        });
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    const tick = () => {
      if (destroyed || !threeCtxRef.current) return;
      const now = performance.now();
      const ctx = threeCtxRef.current;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const realm = REALMS[worldIdRef.current];
      const ps = playerStateRef.current;
      const charDef = CHARACTER_MAP[normalizeCharacterId(charIdRef.current)];

      // Smooth day/night lighting transition controlled by the in-game button.
      const night = nightModeRef.current;
      if (ctx.scene.background instanceof THREE.Color) {
        ctx.scene.background.set(night ? 0x081329 : 0xffc58f);
      }
      if (ctx.scene.fog instanceof THREE.FogExp2) {
        ctx.scene.fog.color.set(night ? 0x101b31 : 0xe7ad80);
      }
      ctx.keyLight.color.setHex(night ? 0x8ba8e8 : 0xffbd82);
      ctx.keyLight.intensity = night ? 0.28 : Math.max(1.9, realm.keyLightIntensity * 1.18);
      ctx.hemiLight.color.setHex(night ? 0x263b70 : 0xffd2a1);
      ctx.hemiLight.groundColor.setHex(night ? 0x101525 : 0x76513e);
      ctx.hemiLight.intensity = night ? 0.42 : Math.max(0.95, realm.hemiIntensity);
      ctx.sunMesh.visible = !night;
      ctx.sunGlow.visible = !night;
      ctx.sunHalo.visible = !night;
      const sunPosition = new THREE.Vector3(ps.x - 34, ps.y + 30, ps.z - 66);
      ctx.sunMesh.position.copy(sunPosition);
      ctx.sunGlow.position.copy(sunPosition);
      ctx.sunHalo.position.copy(sunPosition);

      // Standard browser Gamepad API: left stick moves, right stick orbits.
      const pad = Array.from(navigator.getGamepads?.() ?? []).find(p => p && p.connected);
      const deadzone = (v: number) => Math.abs(v) < 0.16 ? 0 : Math.sign(v) * (Math.abs(v) - 0.16) / 0.84;
      const padX = pad ? deadzone(pad.axes[0] ?? 0) : 0;
      const padY = pad ? deadzone(pad.axes[1] ?? 0) : 0;
      const lookX = pad ? deadzone(pad.axes[2] ?? 0) : 0;
      const lookY = pad ? deadzone(pad.axes[3] ?? 0) : 0;
      if (lookX || lookY) {
        ctx.cameraYaw -= lookX * 2.5 * dt;
        ctx.cameraPitch = Math.max(-0.55, Math.min(0.65, ctx.cameraPitch + lookY * 1.7 * dt));
        ctx.lastManualOrbitAt = now;
      }

      // Camera orbit via Q/E
      if (keysPressed.has('q')) {
        ctx.cameraYaw += 1.6 * dt;
        ctx.lastManualOrbitAt = now;
      }
      if (keysPressed.has('e')) {
        ctx.cameraYaw -= 1.6 * dt;
        ctx.lastManualOrbitAt = now;
      }

      // Compute desired movement vector in world XZ
      let moveX = 0;
      let moveZ = 0;

      // 1) Keyboard input
      let kbForward = 0;
      let kbRight = 0;
      if (keysPressed.has('w') || keysPressed.has('arrowup')) kbForward += 1;
      if (keysPressed.has('s') || keysPressed.has('arrowdown')) kbForward -= 1;
      if (keysPressed.has('d') || keysPressed.has('arrowright')) kbRight += 1;
      if (keysPressed.has('a') || keysPressed.has('arrowleft')) kbRight -= 1;

      const stickInput = joystickRef.current;
      if (stickInput.pointerId !== -1) {
        kbRight += stickInput.x;
        kbForward -= stickInput.y;
      }
      kbRight += padX;
      kbForward -= padY;
      const sinYaw = Math.sin(ctx.cameraYaw);
      const cosYaw = Math.cos(ctx.cameraYaw);

      if (kbForward !== 0 || kbRight !== 0) {
        ps.tapTarget = null;
        // Camera sits at (+sinYaw, +cosYaw) relative to player, so camera forward is (-sinYaw, -cosYaw)
        const fwdX = -sinYaw;
        const fwdZ = -cosYaw;
        const rightX = cosYaw;
        const rightZ = -sinYaw;
        moveX = fwdX * kbForward + rightX * kbRight;
        moveZ = fwdZ * kbForward + rightZ * kbRight;
      } else if (dragState.active && dragState.mode === 'walk' && dragState.movedPx > 10) {
        // 2) Transparent touch/drag anywhere on screen
        const dx = dragState.cx - dragState.ox;
        const dy = dragState.cy - dragState.oy;
        const len = Math.hypot(dx, dy);
        if (len > 10) {
          const sx = dx / len;
          const sy = -dy / len; // screen up -> forward
          const fwdX = -sinYaw;
          const fwdZ = -cosYaw;
          const rightX = cosYaw;
          const rightZ = -sinYaw;
          moveX = fwdX * sy + rightX * sx;
          moveZ = fwdZ * sy + rightZ * sx;
        }
      } else if (ps.tapTarget) {
        // 3) Tap-to-walk on ground
        const tx = ps.tapTarget.x - ps.x;
        const tz = ps.tapTarget.z - ps.z;
        const dist = Math.hypot(tx, tz);
        if (dist < 0.45) {
          ps.tapTarget = null;
        } else {
          moveX = tx / dist;
          moveZ = tz / dist;
        }
      }

      const moveLen = Math.hypot(moveX, moveZ);
      const isMoving = moveLen > 0.01;
      const running = isMoving && (keysPressed.has('shift') || Math.hypot(stickInput.x, stickInput.y) > 0.88 || Math.hypot(padX, padY) > 0.88);
      const baseSpeed = (running ? 5.8 : 3.9) * charDef.speedBonus * Math.min(1, moveLen);

      if (isMoving) {
        const nx = moveX / moveLen;
        const nz = moveZ / moveLen;
        let nextX = ps.x + nx * baseSpeed * dt;
        let nextZ = ps.z + nz * baseSpeed * dt;

        // Collide against solid props & Giant Battle Screen pillars
        for (const prop of realm.props) {
          if (!prop.solid) continue;
          const dx = nextX - prop.x;
          const dz = nextZ - prop.z;
          const dist = Math.hypot(dx, dz);
          const minDist = prop.radius + 0.45;
          if (dist < minDist && dist > 0.001) {
            nextX = prop.x + (dx / dist) * minDist;
            nextZ = prop.z + (dz / dist) * minDist;
          }
        }
        for (const pil of ctx.screenPillars) {
          const dx = nextX - pil.x;
          const dz = nextZ - pil.z;
          const dist = Math.hypot(dx, dz);
          const minDist = pil.radius + 0.45;
          if (dist < minDist && dist > 0.001) {
            nextX = pil.x + (dx / dist) * minDist;
            nextZ = pil.z + (dz / dist) * minDist;
          }
        }

        // Prevent entering reserved inaccessible center area (Place X)
        if (realm.reservedCenterZone) {
          const minR = realm.reservedCenterZone.radius + 0.45;
          const cx = ctx.hydranoidChamber?.group.position.x ?? 0;
          const cz = ctx.hydranoidChamber?.group.position.z ?? 0;
          const dZone = Math.hypot(nextX - cx, nextZ - cz);
          if (dZone < minR) {
            if (dZone > 0.001) {
              nextX = cx + ((nextX - cx) / dZone) * minR;
              nextZ = cz + ((nextZ - cz) / dZone) * minR;
            } else {
              nextX = cx;
              nextZ = cz + minR;
            }
          }
        }

        // Collide & step smoothly against loaded 3D GLB world meshes (if active)
        if (ctx.worldColliderMeshes.length > 0) {
          const localColliders = nearbyColliders(ctx.worldColliderMeshes, ps.x, ps.z);
          // Independent X and Z wall-slide tests at shoulder/chest height so gentle shore ramps are climbable
          if (Math.abs(nextX - ps.x) > 0.0005) {
            moveRayOrigin.set(ps.x, ps.y + 0.95, ps.z);
            moveRayDir.set(Math.sign(nextX - ps.x), 0, 0);
            moveRaycaster.near = 0.05;
            moveRaycaster.far = 0.75;
            moveRaycaster.set(moveRayOrigin, moveRayDir);
            const xHits = moveRaycaster.intersectObjects(localColliders, false);
            if (xHits.length > 0 && xHits[0].distance < 0.58) {
              nextX = ps.x;
            }
          }
          if (Math.abs(nextZ - ps.z) > 0.0005) {
            moveRayOrigin.set(nextX, ps.y + 0.95, ps.z);
            moveRayDir.set(0, 0, Math.sign(nextZ - ps.z));
            moveRaycaster.near = 0.05;
            moveRaycaster.far = 0.75;
            moveRaycaster.set(moveRayOrigin, moveRayDir);
            const zHits = moveRaycaster.intersectObjects(localColliders, false);
            if (zHits.length > 0 && zHits[0].distance < 0.58) {
              nextZ = ps.z;
            }
          }

          moveRayOrigin.set(nextX, ps.y + 1.3, nextZ);
          moveRaycaster.near = 0.05;
          moveRaycaster.far = 4.0;
          moveRaycaster.set(moveRayOrigin, downRayDir);
          const floorHits = moveRaycaster.intersectObjects(localColliders, false);
          let targetY = 0;
          for (const hit of floorHits) {
            if (hit.point.y <= ps.y + 1.1 && hit.point.y > targetY) {
              targetY = hit.point.y;
            }
          }
          ps.y += (targetY - ps.y) * Math.min(1, dt * 12);
        } else {
          ps.y += (0 - ps.y) * Math.min(1, dt * 12);
        }

        // Clamp strictly within realm / room bounds
        const clampedMove = clampToRealmBounds(nextX, nextZ, realm, 1.2);
        nextX = clampedMove.x;
        nextZ = clampedMove.z;

        ps.x = nextX;
        ps.z = nextZ;

        // Smooth facing angle (+Z local forward)
        const targetFacing = Math.atan2(nx, nz);
        let diff = targetFacing - ps.facing;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        ps.facing += diff * Math.min(1, dt * 12);
        ps.walkCycle += dt * (running ? 10.5 : 7.2);
      } else if (ps.y > 0.01 && ctx.worldColliderMeshes.length === 0) {
        ps.y += (0 - ps.y) * Math.min(1, dt * 10);
      }

      const stoppedNow = ps.moving && !isMoving;
      ps.moving = isMoving;

      // Update local hero 3D rig
      ctx.localRig.group.position.set(ps.x, ps.y, ps.z);
      ctx.localRig.group.rotation.y = ps.facing;
      if (ctx.localRig.updateAnimation) {
        ctx.localRig.updateAnimation(isMoving, ps.walkCycle, now, dt, running);
      } else if (isMoving) {
        const swing = Math.sin(ps.walkCycle) * 0.62;
        ctx.localRig.leftLeg.rotation.x = swing;
        ctx.localRig.rightLeg.rotation.x = -swing;
        ctx.localRig.leftArm.rotation.x = -swing * 0.7;
        ctx.localRig.rightArm.rotation.x = swing * 0.7;
        ctx.localRig.cape.rotation.x = 0.28 + Math.abs(swing) * 0.2;
        ctx.localRig.bodyPivot.position.y = Math.abs(Math.cos(ps.walkCycle)) * 0.07;
      } else {
        ctx.localRig.leftLeg.rotation.x *= 0.8;
        ctx.localRig.rightLeg.rotation.x *= 0.8;
        ctx.localRig.leftArm.rotation.x *= 0.8;
        ctx.localRig.rightArm.rotation.x *= 0.8;
        ctx.localRig.cape.rotation.x = 0.14 + Math.sin(now * 0.002) * 0.03;
        ctx.localRig.bodyPivot.position.y = Math.sin(now * 0.0025) * 0.025;
      }
      ctx.localRig.companionOrb.rotation.y += dt * 1.9;
      ctx.localRig.companionOrb.position.y = 1.72 + Math.sin(now * 0.0038) * 0.1;

      // Tap target ground indicator
      if (ps.tapTarget) {
        ctx.tapRing.visible = true;
        ctx.tapRing.position.set(ps.tapTarget.x, ps.y + 0.06, ps.tapTarget.z);
        const pulse = 0.88 + Math.sin(now * 0.008) * 0.12;
        ctx.tapRing.scale.setScalar(pulse);
      } else {
        ctx.tapRing.visible = false;
      }

      ctx.localRig.group.visible = true;
      // Camera yaw stays fixed while walking; only camera position follows the player.\n      // Smooth 3rd-person camera follow + wall occlusion prevention
      const isIndoorObj = Boolean(realm.worldModelUrl?.toLowerCase().endsWith('.obj'));
      const camDist = (realm.indoorCamera?.dist ?? 1.35) + (running ? 0.65 : 0);
      const camHeight = ps.y + (realm.indoorCamera?.height ?? 1.85) + (running ? 0.15 : 0) + Math.sin(ctx.cameraPitch) * camDist;
      camDesiredPos.set(
        ps.x + Math.sin(ctx.cameraYaw) * camDist,
        camHeight,
        ps.z + Math.cos(ctx.cameraYaw) * camDist
      );
      if (ctx.worldColliderMeshes.length > 0) {
        camRayOrigin.set(ps.x, ps.y + 1.4, ps.z);
        camRayDir.subVectors(camDesiredPos, camRayOrigin);
        const fullCamDist = camRayDir.length();
        if (fullCamDist > 0.1) {
          camRayDir.divideScalar(fullCamDist);
          moveRaycaster.near = 0.3;
          moveRaycaster.far = fullCamDist;
          moveRaycaster.set(camRayOrigin, camRayDir);
          const camHits = moveRaycaster.intersectObjects(ctx.worldColliderMeshes, false);
          if (camHits.length > 0 && camHits[0].distance > 0.35) {
            const safeDist = Math.max(0.25, camHits[0].distance - 0.2);
            camDesiredPos.copy(camRayOrigin).addScaledVector(camRayDir, safeDist);
          }
        }
      }
      ctx.camera.position.lerp(camDesiredPos, 1 - Math.exp(-8.5 * dt));
      camLookAt.set(
        ps.x - Math.sin(ctx.cameraYaw) * 0.45,
        ps.y + 1.55,
        ps.z - Math.cos(ctx.cameraYaw) * 0.45
      );
      ctx.camera.lookAt(camLookAt);

      // Keep keyLight shadow frustum centered near hero across large worlds
      // Keep the directional light aligned with the low sunrise sun so shadows fall away from it.
      ctx.keyLight.position.set(ps.x - 34, ps.y + 30, ps.z - 66);
      ctx.keyLight.target.position.set(ps.x, ps.y, ps.z);

      for (const mixer of ctx.worldMixers) {
        mixer.update(dt);
      }

      // Animate portals, collectibles, props, particles
      for (const p of ctx.portals) {
        if (typeof p.def.revealRadius === 'number') {
          const distanceToPortal = Math.hypot(ps.x - p.def.x, ps.z - p.def.z);
          p.group.visible = distanceToPortal <= p.def.revealRadius;
        }
        if (p.group.visible) {
          p.vortex.rotation.z += dt * 1.1;
          p.ring.rotation.z -= dt * 0.6;
        }
      }
      for (const [, entry] of ctx.collectibles.entries()) {
        const core = entry.mesh.userData.core as THREE.Object3D | undefined;
        const ring = entry.mesh.userData.ring as THREE.Object3D | undefined;
        if (core) {
          core.rotation.y += dt * 2.1;
          core.position.y = 0.95 + Math.sin(now * 0.004 + entry.def.x) * 0.16;
        }
        if (ring) {
          ring.rotation.z += dt * 1.4;
        }
      }
      for (const propObj of ctx.animatedProps) {
        if (propObj.userData.forestBird) {
          const phase = now * 0.0012 + Number(propObj.userData.flightPhase || 0);
          const radius = Number(propObj.userData.flightRadius || 1);
          propObj.position.x = Number(propObj.userData.homeX) + Math.cos(phase) * radius;
          propObj.position.z = Number(propObj.userData.homeZ) + Math.sin(phase) * radius;
          propObj.position.y = Number(propObj.userData.homeY) + Math.sin(phase * 2.1) * 0.22;
          propObj.rotation.y = -phase + Math.PI / 2;
          const wings = propObj.userData.wings as THREE.Object3D[] | undefined;
          if (wings) wings.forEach((wing, index) => { wing.rotation.z = Math.sin(now * 0.018 + index) * 0.42; });
          continue;
        }
        const blades = propObj.userData.blades as THREE.Object3D | undefined;
        const orb = propObj.userData.orb as THREE.Object3D | undefined;
        const orbitRing = propObj.userData.orbitRing as THREE.Object3D | undefined;
        const flame = propObj.userData.flame as THREE.Object3D | undefined;
        if (blades) blades.rotation.z += dt * 1.8;
        if (orb) {
          orb.rotation.y += dt * 1.2;
        }
        if (orbitRing) {
          orbitRing.rotation.z += dt * 1.5;
          orbitRing.rotation.y += dt * 0.7;
        }
        if (flame) {
          const s = 0.92 + Math.sin(now * 0.015 + propObj.position.x) * 0.14;
          flame.scale.set(1, s, 1);
        }
      }
      if (ctx.particles) {
        ctx.particles.rotation.y += dt * 0.04;
      }

      if (ctx.centerZoneRing) {
        const pulse = 0.52 + Math.sin(now * 0.004) * 0.22;
        (ctx.centerZoneRing.material as THREE.MeshBasicMaterial).opacity = pulse;
      }

      if (ctx.hydranoidChamber) {
        ctx.hydranoidChamber.update(now * 0.001);
      }

      if (ctx.battleScreens.length > 0) {
        for (const scr of ctx.battleScreens) {
          scr.update(now, arenaScreensRef.current);
        }
      }

      // Sync remote players in the SAME worldId (hidden during soloMode runs)
      const sameWorldRemotes = soloModeRef.current
        ? []
        : remotePlayersRef.current.filter((rp) => rp.worldId === worldIdRef.current);
      const activeRemoteIds = new Set(sameWorldRemotes.map((r) => r.uid));
      for (const [uid, entry] of ctx.remoteRigs.entries()) {
        if (!activeRemoteIds.has(uid)) {
          ctx.remoteGroup.remove(entry.rig.group);
          disposeObject3D(entry.rig.group);
          ctx.remoteRigs.delete(uid);
        }
      }
      for (const rp of sameWorldRemotes) {
        let entry = ctx.remoteRigs.get(rp.uid);
        if (!entry || entry.charId !== rp.characterId) {
          if (entry) {
            ctx.remoteGroup.remove(entry.rig.group);
            disposeObject3D(entry.rig.group);
          }
          const rig = createCharacterMesh(rp.characterId);
          rig.group.position.set(rp.x, 0, rp.z);
          ctx.remoteGroup.add(rig.group);
          entry = { rig, charId: rp.characterId };
          ctx.remoteRigs.set(rp.uid, entry);
        }
        const g = entry.rig.group;
        g.position.x += (rp.x - g.position.x) * Math.min(1, dt * 10);
        g.position.z += (rp.z - g.position.z) * Math.min(1, dt * 10);
        g.rotation.y = rp.facing;
        if (entry.rig.updateAnimation) {
          entry.rig.updateAnimation(rp.moving, now * 0.011, now, dt);
        } else if (rp.moving) {
          const sw = Math.sin(now * 0.011) * 0.55;
          entry.rig.leftLeg.rotation.x = sw;
          entry.rig.rightLeg.rotation.x = -sw;
          entry.rig.leftArm.rotation.x = -sw * 0.65;
          entry.rig.rightArm.rotation.x = sw * 0.65;
        } else {
          entry.rig.leftLeg.rotation.x *= 0.8;
          entry.rig.rightLeg.rotation.x *= 0.8;
          entry.rig.leftArm.rotation.x *= 0.8;
          entry.rig.rightArm.rotation.x *= 0.8;
        }
        entry.rig.companionOrb.rotation.y += dt * 1.9;
        entry.rig.companionOrb.position.y = 1.72 + Math.sin(now * 0.0038 + rp.x) * 0.1;
      }

      // Check Portal proximity
      if (Date.now() > ps.portalCooldownUntil) {
        for (const portal of realm.portals) {
          const dist = Math.hypot(ps.x - portal.x, ps.z - portal.z);
          if (typeof portal.revealRadius === 'number' && dist > portal.revealRadius) continue;
          const triggerDist = portal.triggerRadius ?? 2.65;
          if (dist < triggerDist) {
            ps.portalCooldownUntil = Date.now() + 1800;
            ps.tapTarget = null;
            if (portal.targetWorldId === 'hidden' && mountRef.current) {
              // Brief screen disturbance as the player falls through the rift.
              mountRef.current.animate(
                [
                  { transform: 'translate(0, 0)', filter: 'brightness(1)' },
                  { transform: 'translate(-5px, 3px)', filter: 'brightness(1.5)' },
                  { transform: 'translate(5px, -3px)', filter: 'brightness(0.8)' },
                  { transform: 'translate(-3px, -2px)', filter: 'brightness(1.3)' },
                  { transform: 'translate(0, 0)', filter: 'brightness(1)' },
                ],
                { duration: 480, easing: 'ease-out' }
              );
            }
            callbacksRef.current.onEnterPortal(portal);
            break;
          }
        }
      }

      // Check Collectible proximity
      for (const [id, entry] of Array.from(ctx.collectibles.entries())) {
        if (collectedRef.current.has(id)) {
          ctx.realmGroup.remove(entry.mesh);
          disposeObject3D(entry.mesh);
          ctx.collectibles.delete(id);
          continue;
        }
        const dist = Math.hypot(ps.x - entry.def.x, ps.z - entry.def.z);
        if (dist < 2.2) {
          ctx.realmGroup.remove(entry.mesh);
          disposeObject3D(entry.mesh);
          ctx.collectibles.delete(id);
          callbacksRef.current.onCollectItem(entry.def);
        }
      }

      // Check NPC proximity
      let nearNpc: NpcDef | null = null;
      let bestNpcDist = 4.2;
      for (const npc of realm.npcs) {
        const dist = Math.hypot(ps.x - npc.x, ps.z - npc.z);
        if (dist < bestNpcDist) {
          bestNpcDist = dist;
          nearNpc = npc;
        }
      }
      if ((nearNpc?.id || null) !== lastNearbyNpcId) {
        lastNearbyNpcId = nearNpc?.id || null;
        callbacksRef.current.onNearNpcChange(nearNpc);
      }

      // Check Center Monument / Place X proximity in Lobby (triggers Solo / Play with Friend launcher)
      const centerDist = Math.hypot(ps.x - (ctx.hydranoidChamber?.group.position.x ?? 0), ps.z - (ctx.hydranoidChamber?.group.position.z ?? 0));
      const hasCenterFeature = Boolean(realm.centerpieceModel || realm.reservedCenterZone);
      const zoneR = realm.reservedCenterZone?.radius ?? 8.2;
      const centerEnterDist = realm.centerpieceModel ? 12.2 : zoneR + 3.3;
      const centerExitDist = centerEnterDist + 0.8;
      const isNearCenter =
        worldIdRef.current === 'lobby' &&
        hasCenterFeature &&
        (lastNearCenter ? centerDist < centerExitDist : centerDist < centerEnterDist);
      if (isNearCenter !== lastNearCenter) {
        lastNearCenter = isNearCenter;
        callbacksRef.current.onNearCenterChange?.(isNearCenter);
      }

      // Check proximity to Giant Battle Screens in Lobby
      let nearScreen: BattleScreenDef | null = null;
      let bestScreenDist = 12.5;
      for (const scr of ctx.battleScreens) {
        const dist = Math.hypot(ps.x - scr.def.x, ps.z - scr.def.z);
        if (dist < bestScreenDist) {
          bestScreenDist = dist;
          nearScreen = scr.def;
        }
      }
      if ((nearScreen?.id || null) !== lastNearbyScreenId) {
        lastNearbyScreenId = nearScreen?.id || null;
        callbacksRef.current.onNearBattleScreenChange?.(nearScreen);
      }

      // Broadcast movement over WS (~12Hz while moving, once on stop)
      if ((isMoving && now - lastNetEmit > 85) || stoppedNow) {
        lastNetEmit = now;
        callbacksRef.current.onMoveBroadcast(ps.x, ps.z, ps.facing, isMoving);
      }

      // Commit position back to App profile state occasionally
      if ((isMoving && now - lastCommitEmit > 1200) || stoppedNow) {
        lastCommitEmit = now;
        callbacksRef.current.onPositionCommit(ps.x, ps.z);
      }

      renderer.render(scene, camera);

      // Project 3D world labels to 2D overlay (~18Hz to keep React DOM crisp & light)
      if (now - lastUiSync > 55) {
        lastUiSync = now;
        const w = renderer.domElement.clientWidth || window.innerWidth;
        const h = renderer.domElement.clientHeight || window.innerHeight;
        const nextLabels: FloatingLabel[] = [];

        const projectToScreen = (wx: number, wy: number, wz: number) => {
          projVec.set(wx, wy, wz).project(camera);
          if (projVec.z > 1) return null;
          const sx = (projVec.x * 0.5 + 0.5) * w;
          const sy = (-projVec.y * 0.5 + 0.5) * h;
          if (sx < -80 || sx > w + 80 || sy < -60 || sy > h + 60) return null;
          return { x: sx, y: sy };
        };

        for (const nEntry of ctx.npcs) {
          const npc = nEntry.def;
          const pt = projectToScreen(npc.x, nEntry.mesh.position.y + 2.15, npc.z);
          if (pt) {
            nextLabels.push({
              key: `npc_${npc.id}`,
              x: pt.x,
              y: pt.y,
              text: npc.nameAr,
              subtext: npc.roleAr,
              tone: 'npc',
            });
          }
        }

        const placePlayerLabel = (x: number, baseY: number) => {
          let y = baseY;
          let guard = 0;
          while (
            guard < 6 &&
            nextLabels.some(
              (lbl) =>
                lbl.tone === 'player' &&
                Math.abs(lbl.x - x) < 72 &&
                Math.abs(lbl.y - y) < 22
            )
          ) {
            y -= 24;
            guard += 1;
          }
          return y;
        };

        if (localEmoteRef.current && Date.now() < localEmoteRef.current.expiresAt) {
          const ePt = projectToScreen(ps.x, ps.y + 2.75, ps.z);
          if (ePt) {
            nextLabels.push({
              key: 'local_emote',
              x: ePt.x,
              y: ePt.y,
              text: localEmoteRef.current.text,
              tone: 'emote',
            });
          }
        } else {
          const selfPt = projectToScreen(ps.x, ps.y + 2.2, ps.z);
          if (selfPt) {
            nextLabels.push({
              key: 'local_name',
              x: selfPt.x,
              y: placePlayerLabel(selfPt.x, selfPt.y),
              text: usernameRef.current,
              tone: 'player',
            });
          }
        }

        for (const rp of sameWorldRemotes) {
          const g = ctx.remoteRigs.get(rp.uid)?.rig.group;
          const rx = g ? g.position.x : rp.x;
          const ry = g ? g.position.y : 0;
          const rz = g ? g.position.z : rp.z;
          const pt = projectToScreen(rx, ry + 2.2, rz);
          if (pt) {
            nextLabels.push({
              key: `rp_${rp.uid}`,
              x: pt.x,
              y: placePlayerLabel(pt.x, pt.y),
              text: rp.username,
              tone: 'player',
            });
          }
          if (rp.emote && rp.emoteAt && Date.now() - rp.emoteAt < 3200) {
            const ePt = projectToScreen(rx, ry + 2.75, rz);
            if (ePt) {
              nextLabels.push({
                key: `rp_em_${rp.uid}`,
                x: ePt.x,
                y: ePt.y,
                text: rp.emote,
                tone: 'emote',
              });
            }
          }
        }

        setLabels(nextLabels);

        // Tracked quest compass angle
        const tqId = trackedQuestRef.current;
        const tq = tqId ? QUEST_MAP[tqId] : null;
        if (tq && tq.worldId === worldIdRef.current) {
          const dx = tq.guideX - ps.x;
          const dz = tq.guideZ - ps.z;
          const ang = (Math.atan2(dx, -dz) * 180) / Math.PI;
          setGuideAngleDeg(ang);
        } else {
          setGuideAngleDeg(null);
        }
      }

      scheduleNext();
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      destroyed = true;
      cancelAnimationFrame(rafId);
      if (timeoutId) clearTimeout(timeoutId);
      window.removeEventListener('blur', resetMovement);
      document.removeEventListener('visibilitychange', resetWhenHidden);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      canvasEl.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('resize', onResize);

      disposeObject3D(realmGroup);
      disposeObject3D(remoteGroup);
      disposeObject3D(localRig.group);
      disposeObject3D(tapRing);
      scene.environment = null;
      envTarget.dispose();
      THREE.Cache.clear();
      renderer.renderLists.dispose();
      renderer.dispose();
      if (canvasEl.parentNode === container) {
        container.removeChild(canvasEl);
      }
      threeCtxRef.current = null;
    };
  }, [graphicsQuality]);

  // Keep refs of current worldId and characterId for the tick loop
  const worldIdRef = useRef<WorldId>(worldId);
  worldIdRef.current = worldId;

  const charIdRef = useRef<CharacterId>(characterId);
  charIdRef.current = characterId;

  // Rebuild local hero mesh if characterId changes
  useEffect(() => {
    const ctx = threeCtxRef.current;
    if (!ctx) return;
    ctx.scene.remove(ctx.localRig.group);
    disposeObject3D(ctx.localRig.group);
    const nextRig = createCharacterMesh(characterId);
    nextRig.group.position.set(playerStateRef.current.x, playerStateRef.current.y, playerStateRef.current.z);
    ctx.localRig = nextRig;
    ctx.scene.add(nextRig.group);
  }, [characterId]);

  // Respawn collectibles if collectedItems resets (e.g. replaying linked game run)
  useEffect(() => {
    const ctx = threeCtxRef.current;
    if (!ctx) return;
    const realm = REALMS[worldId];
    if (!realm) return;
    const collectedSet = new Set(collectedItems);
    for (const item of realm.collectibles) {
      if (!collectedSet.has(item.id) && !ctx.collectibles.has(item.id)) {
        const itemMesh = createCollectible3DMesh(item);
        ctx.realmGroup.add(itemMesh);
        ctx.collectibles.set(item.id, { def: item, mesh: itemMesh });
      }
    }
  }, [collectedItems, worldId]);

  // Build / swap the 3D Realm geometry whenever `worldId` changes
  useEffect(() => {
    const ctx = threeCtxRef.current;
    if (!ctx) return;

    const realm = REALMS[worldId];
    const loadEpoch = ++worldLoadEpochRef.current;
    playerStateRef.current.y = 0;
    const clampedStart = clampToRealmBounds(
      playerStateRef.current.x,
      playerStateRef.current.z,
      realm,
      1.5
    );
    playerStateRef.current.x = clampedStart.x;
    playerStateRef.current.z = clampedStart.z;
    ctx.localRig.group.position.set(clampedStart.x, 0, clampedStart.z);
    if (realm.reservedCenterZone) {
      const minR = realm.reservedCenterZone.radius + 0.65;
      const dZone = Math.hypot(playerStateRef.current.x, playerStateRef.current.z);
      if (dZone < minR) {
        if (dZone > 0.001) {
          playerStateRef.current.x = (playerStateRef.current.x / dZone) * minR;
          playerStateRef.current.z = (playerStateRef.current.z / dZone) * minR;
        } else {
          playerStateRef.current.x = 0;
          playerStateRef.current.z = minR;
        }
        ctx.localRig.group.position.set(playerStateRef.current.x, 0, playerStateRef.current.z);
      }
    }

    // Clear previous realm assets cleanly
    while (ctx.realmGroup.children.length > 0) {
      const child = ctx.realmGroup.children[0];
      ctx.realmGroup.remove(child);
      disposeObject3D(child);
    }
    ctx.portals = [];
    ctx.npcs = [];
    ctx.props = [];
    ctx.collectibles.clear();
    ctx.animatedProps = [];
    ctx.worldColliderMeshes = [];
    ctx.worldMixers.forEach((m) => m.stopAllAction());
    ctx.worldMixers = [];
    ctx.particles = null;
    ctx.centerZoneRing = null;
    ctx.hydranoidChamber = null;
    ctx.battleScreens = [];
    ctx.screenHitMeshes = [];
    ctx.screenPillars = [];
    setModelError(false);
    setModelProgress(null);

    // Atmosphere & lights
    ctx.scene.background = new THREE.Color(realm.skyColor);
    ctx.scene.fog = new THREE.FogExp2(realm.fogColor, realm.fogDensity);
    ctx.keyLight.color.setHex(0xffbd82);
    ctx.keyLight.intensity = Math.max(1.9, realm.keyLightIntensity * 1.18);
    ctx.hemiLight.color.setHex(0xffd2a1);
    ctx.hemiLight.groundColor.setHex(0x76513e);
    ctx.hemiLight.intensity = Math.max(0.95, realm.hemiIntensity);

    // Ground circular arena ONLY for procedural worlds (never shown for dedicated 3D city/palace models)
    let fallbackGround: THREE.Mesh | null = null;
    let fallbackSkirt: THREE.Mesh | null = null;
    const maxAniso = ctx.renderer.capabilities.getMaxAnisotropy();

    if (!realm.worldModelUrl) {
      const groundTex = createGroundTexture(
        realm.groundPrimary,
        realm.groundSecondary,
        realm.groundAccent,
        maxAniso
      );
      fallbackGround = new THREE.Mesh(
        new THREE.CircleGeometry(realm.radius + 4, 48),
        new THREE.MeshStandardMaterial({
          map: groundTex,
          roughness: 0.9,
          metalness: 0.05,
        })
      );
      fallbackGround.rotation.x = -Math.PI / 2;
      fallbackGround.receiveShadow = true;
      ctx.realmGroup.add(fallbackGround);

      fallbackSkirt = new THREE.Mesh(
        new THREE.RingGeometry(realm.radius + 3.8, realm.radius + 45, 48),
        new THREE.MeshStandardMaterial({
          color: realm.fogColor,
          roughness: 0.95,
        })
      );
      fallbackSkirt.rotation.x = -Math.PI / 2;
      fallbackSkirt.position.y = -0.18;
      ctx.realmGroup.add(fallbackSkirt);
    }

    // Subtle Glowing Boundary Ring (skipped for indoor architectural realms)
    if (!realm.hideBorderRing) {
      const borderRing = new THREE.Mesh(
        new THREE.TorusGeometry(realm.radius, 0.16, 8, 64),
        new THREE.MeshBasicMaterial({
          color: realm.particleColor,
          transparent: true,
          opacity: 0.45,
        })
      );
      borderRing.rotation.x = Math.PI / 2;
      borderRing.position.y = 0.08;
      ctx.realmGroup.add(borderRing);
    }

    if (realm.reservedCenterZone) {
      if (realm.reservedCenterZone.hydranoidChamber) {
        const chamber = createHydranoidContainmentChamber(ctx.isSoftwareGl);
        const chamberScale = realm.reservedCenterZone.scale ?? 1;
        if (chamberScale !== 1) {
          chamber.group.scale.setScalar(chamberScale);
        }
        ctx.hydranoidChamber = chamber;
        ctx.realmGroup.add(chamber.group);
      } else {
        const rZone = realm.reservedCenterZone.radius;
        // Subtle dark-slate empty circular pad for Place X (inaccessible interior)
        const emptyPad = new THREE.Mesh(
          new THREE.CircleGeometry(rZone, 64),
          new THREE.MeshStandardMaterial({
            color: 0x0f172a,
            roughness: 0.92,
            metalness: 0.15,
          })
        );
        emptyPad.rotation.x = -Math.PI / 2;
        emptyPad.position.y = 0.015;
        emptyPad.receiveShadow = true;
        ctx.realmGroup.add(emptyPad);

        // Solid glowing barrier ring around Place X
        const barrierGeo = new THREE.RingGeometry(rZone - 0.18, rZone + 0.2, 64);
        barrierGeo.rotateX(-Math.PI / 2);
        const barrierRing = new THREE.Mesh(
          barrierGeo,
          new THREE.MeshBasicMaterial({
            color: 0xf43f5e,
            transparent: true,
            opacity: 0.75,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        barrierRing.position.y = 0.04;
        ctx.realmGroup.add(barrierRing);
      }

      // Outer trigger zone ring where Solo / Play with Friend options appear
      const ringInner = realm.reservedCenterZone.radius + 2.4;
      const ringOuter = ringInner + 0.55;
      const centerRingGeo = new THREE.RingGeometry(ringInner, ringOuter, 64);
      centerRingGeo.rotateX(-Math.PI / 2);
      const centerRingMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const centerRing = new THREE.Mesh(centerRingGeo, centerRingMat);
      centerRing.position.y = 0.05;
      ctx.centerZoneRing = centerRing;
      ctx.realmGroup.add(centerRing);
    } else if (worldId === 'lobby' && realm.centerpieceModel) {
      const centerRingGeo = new THREE.RingGeometry(11.35, 11.9, 64);
      centerRingGeo.rotateX(-Math.PI / 2);
      const centerRingMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const centerRing = new THREE.Mesh(centerRingGeo, centerRingMat);
      centerRing.position.y = 0.05;
      ctx.centerZoneRing = centerRing;
      ctx.realmGroup.add(centerRing);
    }

    // Spawn 3D Portals
    const isIndoorObjRealm = Boolean(realm.worldModelUrl?.toLowerCase().endsWith('.obj'));
    for (const p of realm.portals) {
      const portalObj = createPortal3DMesh(p);
      portalObj.group.visible = typeof p.revealRadius !== 'number';
      if (typeof p.scale === 'number') {
        portalObj.group.scale.setScalar(p.scale);
      } else if (isIndoorObjRealm) {
        portalObj.group.scale.setScalar(0.45);
      }
      ctx.realmGroup.add(portalObj.group);
      ctx.portals.push({ def: p, group: portalObj.group, vortex: portalObj.vortex, ring: portalObj.ring });
    }

    // Spawn 3D Props
    for (const prop of realm.props) {
      const propObj = createProp3DMesh(prop);
      ctx.realmGroup.add(propObj);
      ctx.props.push(propObj);
      if (propObj.userData.blades || propObj.userData.orb || propObj.userData.flame) {
        ctx.animatedProps.push(propObj);
      }
    }

    // Spawn Giant Stadium Battle Screens (in Lobby)
    if (realm.battleScreens && realm.battleScreens.length > 0) {
      for (const scrDef of realm.battleScreens) {
        const scrHandle = createLobbyBattleScreenMesh(scrDef, ctx.isSoftwareGl, maxAniso);
        ctx.realmGroup.add(scrHandle.group);
        ctx.battleScreens.push(scrHandle);
        ctx.screenHitMeshes.push(...scrHandle.hitMeshes);
        ctx.screenPillars.push(...scrHandle.pillars);
      }
    }

    // Spawn 3D NPCs
    for (const npc of realm.npcs) {
      const npcMesh = createNpc3DMesh(npc.cloakColor, npc.accentColor);
      npcMesh.position.set(npc.x, 0, npc.z);
      ctx.realmGroup.add(npcMesh);
      ctx.npcs.push({ def: npc, mesh: npcMesh });
    }

    // Spawn uncollected Collectibles
    for (const item of realm.collectibles) {
      if (collectedRef.current.has(item.id)) continue;
      const itemMesh = createCollectible3DMesh(item);
      ctx.realmGroup.add(itemMesh);
      ctx.collectibles.set(item.id, { def: item, mesh: itemMesh });
    }

    // Helper to sample walkable surface height on a loaded GLB/OBJ terrain
    const sampleTerrainY = (x: number, z: number, colliders: THREE.Object3D[]): number => {
      if (colliders.length === 0) return 0;
      const isIndoor = Boolean(realm.worldModelUrl?.toLowerCase().endsWith('.obj'));
      const isBakedCity = realm.id === 'lobby';
      const rayStartY = isBakedCity ? 2.2 : isIndoor ? 3.0 : 36;
      const maxFloorY = isBakedCity ? 1.5 : isIndoor ? 2.2 : 14;
      const rc = new THREE.Raycaster(
        new THREE.Vector3(x, rayStartY, z),
        new THREE.Vector3(0, -1, 0),
        0.05,
        rayStartY + 4
      );
      const hits = rc.intersectObjects(colliders, false);
      let bestY = 0;
      for (const h of hits) {
        if (h.point.y <= maxFloorY && h.point.y > bestY) {
          bestY = h.point.y;
        }
      }
      return bestY;
    };

    // Load dedicated World Model when configured (OBJ+MTL for Lobby palace, GLB for Water world)
    if (realm.worldModelUrl) {
      const baseModelUrl = realm.worldModelUrl;
      const isObjModel = baseModelUrl.toLowerCase().endsWith('.obj');
      setModelLoading(true);
      setModelProgress(0);

      const finalizeLoadedWorldModel = (
        model: THREE.Object3D,
        animations?: THREE.AnimationClip[]
      ) => {
        if (loadEpoch !== worldLoadEpochRef.current || !threeCtxRef.current) {
          disposeObject3D(model);
          return;
        }

        const sc = realm.worldModelScale ?? 1;
        const off = realm.worldModelOffset ?? { x: 0, y: 0, z: 0 };
        model.scale.setScalar(sc);
        model.position.set(off.x, off.y, off.z);
        model.updateMatrixWorld(true);

        const colliders: THREE.Object3D[] = [];
        if (isObjModel) {
          const matCache = new Map<string, THREE.MeshStandardMaterial>();
          model.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh) return;
            // Roofed indoor architecture must receive shadows without self-shadowing the entire hall
            mesh.castShadow = false;
            mesh.receiveShadow = !ctx.isSoftwareGl;

            const rawMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            const converted = rawMats.map((raw) => {
              if (!raw) return raw;
              const cacheKey = raw.name || raw.uuid;
              const existing = matCache.get(cacheKey);
              if (existing) return existing;

              const phong = raw as THREE.MeshPhongMaterial;
              const map = phong.map || null;
              if (map) {
                map.colorSpace = THREE.SRGBColorSpace;
                map.anisotropy = Math.min(isMobilePerformanceMode ? 4 : 8, maxAniso);
                map.needsUpdate = true;
              }
              const col = phong.color ? phong.color.clone() : new THREE.Color(0xffffff);
              // Metasequoia MTL exports neutral albedo at Kd 0.5 — lift back to natural brightness
              col.setRGB(
                Math.min(1, col.r * 1.95),
                Math.min(1, col.g * 1.95),
                Math.min(1, col.b * 1.95)
              );
              const isAlphaCutout = /alpha/i.test(raw.name || '');
              const stdMat = new THREE.MeshStandardMaterial({
                name: raw.name,
                color: col,
                map,
                roughness: 0.78,
                metalness: 0.08,
                envMapIntensity: 0.9,
                side: THREE.DoubleSide,
                transparent: false,
                alphaTest: isAlphaCutout ? 0.3 : 0,
              });
              matCache.set(cacheKey, stdMat);
              return stdMat;
            });

            mesh.material = converted.length === 1 ? converted[0] : converted;
            colliders.push(mesh);
          });
        } else {
          const isBakedCity = realm.id === 'lobby';
          // Tile a subtle asphalt grain on untextured, flat street surfaces.
          let asphalt: THREE.DataTexture | null = null;
          const getAsphalt = () => {
            if (asphalt) return asphalt;
            const size = 128;
            const pixels = new Uint8Array(size * size * 4);
            let seed = 71;
            for (let i = 0; i < size * size; i++) {
              seed = (seed * 1664525 + 1013904223) >>> 0;
              const v = 69 + ((seed >>> 24) % 29);
              pixels[i * 4] = v;
              pixels[i * 4 + 1] = v + 3;
              pixels[i * 4 + 2] = v + 8;
              pixels[i * 4 + 3] = 255;
            }
            asphalt = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
            asphalt.colorSpace = THREE.SRGBColorSpace;
            asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping;
            asphalt.magFilter = THREE.LinearFilter;
            asphalt.minFilter = THREE.LinearMipmapLinearFilter;
            asphalt.generateMipmaps = true;
            asphalt.needsUpdate = true;
            return asphalt;
          };
          model.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh) return;
            const upperName = `${mesh.name} ${mesh.parent?.name || ''}`.toLowerCase();
            const isSky = !isBakedCity && upperName.includes('sky');
            const isStaticSea = !isBakedCity && upperName.includes('sea');
            const isSand = !isBakedCity && upperName.includes('sand');

            if (!ctx.isSoftwareGl && !isSky) {
              mesh.receiveShadow = !ctx.isSoftwareGl;
              mesh.castShadow = !isSand && (!isMobilePerformanceMode || isBakedCity);
            }

            if (isSky) {
              mesh.renderOrder = -10;
            }
            // Some exported city ground meshes have no usable albedo.
            // Only replace flat, street-level, untextured surfaces, not buildings.
            if (isBakedCity && mesh.geometry) {
              const bounds = new THREE.Box3().setFromObject(mesh);
              const extent = bounds.getSize(new THREE.Vector3());
              const raw = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              const flatGround = extent.x > 3 && extent.z > 3 && extent.y < 0.65
                && bounds.min.y > -1.5 && bounds.max.y < 1.5;
              if (flatGround && raw.every(m => m && !(m as THREE.MeshStandardMaterial).map)) {
                const geom = mesh.geometry.clone();
                const pos = geom.getAttribute('position');
                if (pos) {
                  const uv = new Float32Array(pos.count * 2);
                  const point = new THREE.Vector3();
                  for (let i = 0; i < pos.count; i++) {
                    point.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
                    uv[i * 2] = point.x / 4;
                    uv[i * 2 + 1] = point.z / 4;
                  }
                  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
                  mesh.geometry = geom;
                  const sidewalk = /sidewalk|pavement|walkway|concrete|curb/.test(upperName);
                  const surface = new THREE.MeshStandardMaterial({
                    color: sidewalk ? 0xb7b8ba : 0xffffff,
                    map: sidewalk ? null : getAsphalt(),
                    roughness: 0.94,
                    side: THREE.DoubleSide,
                  });
                  mesh.material = surface;
                }
              }
            }
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const mat of mats) {
              if (!mat) continue;
              if (isSky) {
                if ('fog' in mat) {
                  (mat as THREE.MeshStandardMaterial).fog = false;
                }
                mat.depthWrite = false;
              } else {
                // Force opaque rendering (fixes alphaMode: BLEND in baked GLBs without dark cutouts)
                // Preserve the baked city's original texture alpha and material settings.
                if (!isBakedCity) {
                  mat.transparent = false;
                  mat.opacity = 1;
                  mat.depthWrite = true;
                  mat.depthTest = true;
                  mat.alphaTest = isSand ? 0 : 0.15;
                }
                if (isBakedCity && 'envMapIntensity' in mat) {
                  const stdMat = mat as THREE.MeshStandardMaterial;
                  // Keep the baked city lighting and original material colors intact.
                  if (stdMat.emissiveMap) {
                    // Preserve the exported emissive intensity.
                    stdMat.emissiveMap.anisotropy = Math.min(isMobilePerformanceMode ? 4 : 8, maxAniso);
                  }
                  if (stdMat.map) {
                    stdMat.map.anisotropy = Math.min(isMobilePerformanceMode ? 4 : 8, maxAniso);
                  }
                }
              }
              mat.needsUpdate = true;
            }

            if (!isSky && !isStaticSea && !isSand) {
              colliders.push(mesh);
            }
          });
        }

        if (fallbackGround) {
          ctx.realmGroup.remove(fallbackGround);
          disposeObject3D(fallbackGround);
        }
        if (fallbackSkirt) {
          ctx.realmGroup.remove(fallbackSkirt);
          disposeObject3D(fallbackSkirt);
        }

        // The city model, not the old narrow hub corridors, defines the lobby extent.
        if (realm.id === 'lobby') {
          const bounds = new THREE.Box3().setFromObject(model);
          if (!bounds.isEmpty()) {
            const inset = 2;
            if (bounds.max.x - bounds.min.x > inset * 2 && bounds.max.z - bounds.min.z > inset * 2) {
              realm.roomBoundsZones = [{
                minX: bounds.min.x + inset, maxX: bounds.max.x - inset,
                minZ: bounds.min.z + inset, maxZ: bounds.max.z - inset,
              }];
            }
            // Find a nearby street-level spawn with room for the character.
            // Reject locations under roofs and inside building footprints.
            const ps = playerStateRef.current;
            const originX = ps.x, originZ = ps.z;
            const top = Math.max(10, bounds.max.y + 2);
            const ray = new THREE.Raycaster();
            const down = new THREE.Vector3(0, -1, 0);
            const offsets = [[0, 0], [0.75, 0], [-0.75, 0], [0, 0.75], [0, -0.75]];
            const isClear = (x: number, z: number) => {
              if (realm.reservedCenterZone && Math.hypot(x, z) < realm.reservedCenterZone.radius + 1) return false;
              for (const [dx, dz] of offsets) {
                ray.set(new THREE.Vector3(x + dx, top, z + dz), down);
                ray.far = top + 3;
                const hits = ray.intersectObjects(colliders, false);
                if (!hits.length || hits[0].point.y > 1.5 || hits[0].point.y < -1.5) return false;
              }
              return true;
            };
            let found = false;
            for (let radius = 0; radius <= 30 && !found; radius += 2) {
              const count = radius === 0 ? 1 : 12;
              for (let i = 0; i < count; i++) {
                const angle = i * Math.PI * 2 / count;
                const candidate = clampToRealmBounds(originX + Math.cos(angle) * radius, originZ + Math.sin(angle) * radius, realm);
                if (isClear(candidate.x, candidate.z)) {
                  ps.x = candidate.x;
                  ps.z = candidate.z;
                  ps.tapTarget = null;
                  found = true;
                  break;
                }
              }
            }
          }
        }
        // Expand the forest into a 4x4 shared-geometry tile field.
        // Geometry/materials are shared by Object3D clones to limit mobile memory use.
        const forestTiles: THREE.Object3D[] = [];
        const isForestRealm = baseModelUrl.includes('pine_forest_at_sunset');
        if (isForestRealm) {
          const forestBounds = new THREE.Box3();
          for (const collider of colliders) forestBounds.expandByObject(collider);
          const tileWidth = Math.max(40, forestBounds.max.x - forestBounds.min.x);
          const tileDepth = Math.max(40, forestBounds.max.z - forestBounds.min.z);
          const basePosition = model.position.clone();
          const tileOffsets = [-1.5, -0.5, 0.5, 1.5];
          let firstTile = true;
          for (const gx of tileOffsets) {
            for (const gz of tileOffsets) {
              const targetX = basePosition.x + gx * tileWidth * 0.985;
              const targetZ = basePosition.z + gz * tileDepth * 0.985;
              let tile: THREE.Object3D;
              if (firstTile) {
                tile = model;
                firstTile = false;
              } else {
                tile = model.clone(true);
              }
              tile.position.set(targetX, basePosition.y, targetZ);
              tile.updateMatrixWorld(true);
              if (tile !== model) {
                tile.traverse((obj) => {
                  const mesh = obj as THREE.Mesh;
                  if (mesh.isMesh && !mesh.name.toLowerCase().includes('sky') &&
                      !mesh.name.toLowerCase().includes('sea') &&
                      !mesh.name.toLowerCase().includes('sand')) {
                    colliders.push(mesh);
                  }
                });
                forestTiles.push(tile);
              }
            }
          }

          // The playable forest ends at a broad ocean perimeter.
          realm.radius = Math.max(30, Math.min(tileWidth, tileDepth) * 1.92);
          const ocean = new THREE.Mesh(
            new THREE.PlaneGeometry(tileWidth * 6.2, tileDepth * 6.2, 1, 1),
            new THREE.MeshStandardMaterial({
              color: 0x167da5,
              roughness: 0.32,
              metalness: 0.12,
              transparent: false,
            })
          );
          ocean.rotation.x = -Math.PI / 2;
          ocean.position.set(basePosition.x, forestBounds.min.y - 0.35, basePosition.z);
          ocean.receiveShadow = !ctx.isSoftwareGl;
          ctx.realmGroup.add(ocean);

          // Populate all four-by-four forest sectors with the previously uploaded orange bird.
          new GLTFLoader().load(
            '/models/birds/bird_orange.glb',
            (birdGltf) => {
              if (loadEpoch !== worldLoadEpochRef.current || !threeCtxRef.current) return;
              const birdBounds = new THREE.Box3().setFromObject(birdGltf.scene);
              const birdHeight = Math.max(0.01, birdBounds.max.y - birdBounds.min.y);
              const birdScale = 0.10 / birdHeight; // Keep the flying birds small and distant, about 10 cm tall.
              // Scatter 36 birds irregularly across the full forest area.
              for (let index = 0; index < 36; index++) {
                const bird = birdGltf.scene.clone(true);
                bird.scale.setScalar(birdScale);
                const seedA = (index * 0.61803398875) % 1;
                const seedB = (index * 0.75487766625 + 0.31) % 1;
                const spreadX = (seedA * 2 - 1) * tileWidth * 1.92;
                const spreadZ = (seedB * 2 - 1) * tileDepth * 1.92;
                const homeX = basePosition.x + spreadX;
                const homeZ = basePosition.z + spreadZ;
                bird.position.set(homeX, 3.2 + ((index * 7) % 9) * 0.38, homeZ);
                bird.userData.forestBird = true;
                bird.userData.homeX = homeX;
                bird.userData.homeY = bird.position.y;
                bird.userData.homeZ = homeZ;
                bird.userData.flightPhase = index * 2.399;
                bird.userData.flightRadius = 1.1 + (index % 4) * 0.35;
                bird.userData.wings = [];
                bird.traverse((part) => {
                  if (/wing|جناح/i.test(part.name)) bird.userData.wings.push(part);
                });
                ctx.animatedProps.push(bird);
                bird.rotation.y = (index * 2.399) % (Math.PI * 2);
                bird.traverse((obj) => {
                  const mesh = obj as THREE.Mesh;
                  if (mesh.isMesh) {
                    mesh.castShadow = !ctx.isSoftwareGl;
                    mesh.frustumCulled = true;
                  }
                });
                ctx.realmGroup.add(bird);
                if (birdGltf.animations.length) {
                  const birdMixer = new THREE.AnimationMixer(bird);
                  birdGltf.animations.forEach((clip) => birdMixer.clipAction(clip).play());
                  ctx.worldMixers.push(birdMixer);
                }
              }
            },
            undefined,
            (error) => console.warn('[FOREST] orange bird model failed to load', error)
          );
        }

        ctx.worldColliderMeshes = colliders;
        ctx.realmGroup.add(model);
        forestTiles.forEach((tile) => ctx.realmGroup.add(tile));

        // Locate a clear street-level plaza for the glass containment chamber.
        if (realm.id === 'lobby' && ctx.hydranoidChamber && realm.reservedCenterZone) {
          const chamber = ctx.hydranoidChamber.group;
          const radius = realm.reservedCenterZone.radius + 1;
          const ray = new THREE.Raycaster();
          const down = new THREE.Vector3(0, -1, 0);
          const bounds = new THREE.Box3().setFromObject(model);
          const top = Math.max(12, bounds.max.y + 2);
          let best: { x: number; y: number; z: number } | null = null;
          let bestScore = Infinity;
          // Bound the plaza search to nearby candidates instead of scanning the entire city.
          const originX = realm.spawnX ?? 0;
          const originZ = realm.spawnZ ?? 0;
          const searchRadius = 32;
          for (let x = Math.max(bounds.min.x + radius, originX - searchRadius); x <= Math.min(bounds.max.x - radius, originX + searchRadius); x += 8) {
            for (let z = Math.max(bounds.min.z + radius, originZ - searchRadius); z <= Math.min(bounds.max.z - radius, originZ + searchRadius); z += 8) {
              const score = Math.hypot(x - (realm.spawnX ?? 0), z - (realm.spawnZ ?? 0));
              if (score >= bestScore) continue;
              let floor: number | null = null;
              let clear = true;
              for (let k = 0; k < 9; k++) {
                const angle = (k - 1) * Math.PI / 4;
                const sx = x + (k ? Math.cos(angle) * radius : 0);
                const sz = z + (k ? Math.sin(angle) * radius : 0);
                ray.set(new THREE.Vector3(sx, top, sz), down);
                ray.far = top + 2;
                const hit = ray.intersectObjects(colliders, false)[0];
                if (!hit || hit.point.y < -1.5 || hit.point.y > 1.5 ||
                    (floor !== null && Math.abs(hit.point.y - floor) > 0.45)) {
                  clear = false; break;
                }
                if (floor === null) floor = hit.point.y;
              }
              if (clear && floor !== null) {
                best = { x, y: floor + 0.04, z };
                bestScore = score;
              }
            }
          }
          if (best) {
            chamber.position.set(best.x, best.y, best.z);
            ctx.centerZoneRing?.position.set(best.x, best.y + 0.05, best.z);
          }
        }

        // Ground player, portals, NPCs, props, and collectibles cleanly onto the loaded surface
        const ps = playerStateRef.current;
        ps.y = sampleTerrainY(ps.x, ps.z, colliders);
        ctx.localRig.group.position.set(ps.x, ps.y, ps.z);
        for (const pEntry of ctx.portals) {
          pEntry.group.position.y = sampleTerrainY(pEntry.def.x, pEntry.def.z, colliders);
        }
        for (const nEntry of ctx.npcs) {
          nEntry.mesh.position.y = sampleTerrainY(nEntry.def.x, nEntry.def.z, colliders);
        }
        for (const propObj of ctx.props) {
          propObj.position.y = sampleTerrainY(propObj.position.x, propObj.position.z, colliders);
        }
        for (const [, cEntry] of ctx.collectibles.entries()) {
          cEntry.mesh.position.y = sampleTerrainY(cEntry.def.x, cEntry.def.z, colliders);
        }

        if (animations && animations.length > 0) {
          const mixer = new THREE.AnimationMixer(model);
          animations.forEach((clip) => mixer.clipAction(clip).play());
          ctx.worldMixers.push(mixer);
        }

        // Do not block entry on a synchronous full-scene shader compile.
        // The renderer compiles materials on demand during the first frames.
        setModelProgress(100);
        setModelLoading(false);
        void preloadDanTemplate().catch(() => undefined);
      };

      if (isObjModel) {
        const lastSlash = baseModelUrl.lastIndexOf('/');
        const baseDir = lastSlash >= 0 ? baseModelUrl.slice(0, lastSlash + 1) : '/';
        const objFile = lastSlash >= 0 ? baseModelUrl.slice(lastSlash + 1) : baseModelUrl;
        const mtlPath = realm.worldMtlUrl || baseModelUrl.replace(/\.obj$/i, '.mtl');
        const mtlSlash = mtlPath.lastIndexOf('/');
        const mtlFile = mtlSlash >= 0 ? mtlPath.slice(mtlSlash + 1) : mtlPath;

        const mtlLoader = new MTLLoader();
        mtlLoader.setPath(baseDir);
        mtlLoader.setResourcePath(baseDir);
        mtlLoader.load(
          mtlFile,
          (materials) => {
            if (loadEpoch !== worldLoadEpochRef.current || !threeCtxRef.current) return;
            materials.preload();
            const objLoader = new OBJLoader();
            objLoader.setMaterials(materials);
            objLoader.setPath(baseDir);
            objLoader.load(
              objFile,
              (obj) => finalizeLoadedWorldModel(obj),
              (xhr) => {
                if (loadEpoch === worldLoadEpochRef.current && xhr.total > 0) {
                  setModelProgress(Math.min(99, Math.round((xhr.loaded / xhr.total) * 100)));
                }
              },
              (err) => {
                if (loadEpoch !== worldLoadEpochRef.current) return;
                console.error('Failed to load world OBJ:', baseModelUrl, err);
                setModelLoading(false);
                setModelError(true);
              }
            );
          },
          undefined,
          (err) => {
            if (loadEpoch !== worldLoadEpochRef.current) return;
            console.error('Failed to load world MTL:', mtlPath, err);
            setModelLoading(false);
            setModelError(true);
          }
        );
      } else {
        const gltfLoader = new GLTFLoader();
        const startLoad = (url: string, attempt: number) => {
          gltfLoader.load(
            url,
            (gltf) => finalizeLoadedWorldModel(gltf.scene, gltf.animations),
            (xhr) => {
              if (loadEpoch === worldLoadEpochRef.current && xhr.total > 0) {
                setModelProgress(Math.min(99, Math.round((xhr.loaded / xhr.total) * 100)));
              }
            },
            (err) => {
              if (loadEpoch !== worldLoadEpochRef.current) return;
              console.error('Failed to load world GLB:', url, err);
              const detail = err instanceof Error ? err.message : String((err as { type?: string })?.type ?? err);
              setWorldLoadDetail(detail.slice(0, 180));
              if (attempt < 1) {
                // Retry the same local asset URL without cache-busting the city model.
                startLoad(baseModelUrl, attempt + 1);
              } else {
                setModelLoading(false);
                setModelError(true);
              }
            }
          );
        };

        startLoad(baseModelUrl, 0);
      }
    } else if (realm.centerpieceModel) {
      const cfg = realm.centerpieceModel;
      const gltfLoader = new GLTFLoader();
      gltfLoader.load(
        cfg.url,
        (gltf) => {
          if (loadEpoch !== worldLoadEpochRef.current || !threeCtxRef.current) {
            disposeObject3D(gltf.scene);
            return;
          }
          const model = gltf.scene;
          model.updateMatrixWorld(true);
          const rawBox = new THREE.Box3().setFromObject(model);
          const rawSize = new THREE.Vector3();
          const rawCenter = new THREE.Vector3();
          rawBox.getSize(rawSize);
          rawBox.getCenter(rawCenter);

          const maxHoriz = Math.max(rawSize.x, rawSize.z, 0.001);
          const targetSize = cfg.targetSize ?? 16;
          const normScale = targetSize / maxHoriz;

          const holder = new THREE.Group();
          holder.position.set(cfg.x ?? 0, cfg.y ?? 0, cfg.z ?? 0);
          holder.rotation.y = cfg.rotationY ?? 0;

          model.scale.setScalar(normScale);
          model.position.set(
            -rawCenter.x * normScale,
            -rawBox.min.y * normScale,
            -rawCenter.z * normScale
          );
          holder.add(model);
          holder.updateMatrixWorld(true);

          const colliders: THREE.Object3D[] = [];
          model.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh) return;
            if (!ctx.isSoftwareGl) {
              mesh.castShadow = true;
              mesh.receiveShadow = true;
            }
            colliders.push(mesh);
          });

          ctx.worldColliderMeshes.push(...colliders);
          ctx.realmGroup.add(holder);

          const ps = playerStateRef.current;
          ps.y = sampleTerrainY(ps.x, ps.z, colliders);
          ctx.localRig.group.position.set(ps.x, ps.y, ps.z);

          if (gltf.animations && gltf.animations.length > 0) {
            const mixer = new THREE.AnimationMixer(model);
            gltf.animations.forEach((clip) => mixer.clipAction(clip).play());
            ctx.worldMixers.push(mixer);
          }

          // Compile materials on demand instead of blocking world entry.
        },
        undefined,
        (err) => {
          console.error('Failed to load centerpiece GLB:', cfg.url, err);
        }
      );
      setModelLoading(false);
    } else {
      setModelLoading(false);
    }

    // Floating Realm Particles
    const pCount = isIndoorObjRealm ? 90 : 140;
    const pPositions = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.random() * realm.radius;
      const rawPx = Math.cos(ang) * rad;
      const rawPz = Math.sin(ang) * rad;
      const pClamped = clampToRealmBounds(rawPx, rawPz, realm, 0.8);
      pPositions[i * 3] = pClamped.x;
      pPositions[i * 3 + 1] = isIndoorObjRealm
        ? 0.55 + Math.random() * 4.2
        : 0.8 + Math.random() * 10.5;
      pPositions[i * 3 + 2] = pClamped.z;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: realm.particleColor,
      size: 0.28,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const points = new THREE.Points(pGeo, pMat);
    ctx.particles = points;
    ctx.realmGroup.add(points);

    // Compile materials on demand instead of blocking world entry.
  }, [worldId, reloadNonce]);

  // Calculate drag handle offset clamped to 44px radius
  const dragDx = dragVisual.cx - dragVisual.ox;
  const dragDy = dragVisual.cy - dragVisual.oy;
  const dragDist = Math.hypot(dragDx, dragDy);
  const clampedDist = Math.min(44, dragDist);
  const thumbX = dragDist > 0 ? (dragDx / dragDist) * clampedDist : 0;
  const thumbY = dragDist > 0 ? (dragDy / dragDist) * clampedDist : 0;

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      {/* Three.js Canvas Mount */}
      <div ref={mountRef} className="h-full w-full cursor-pointer" />

      {/* 2D Projected Labels (Hidden while world model loads so nothing floats over the veil) */}
      {!modelLoading && (
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
          {labels.filter((lbl) => lbl.key !== 'local_name').map((lbl) => {
            if (lbl.tone === 'portal') {
              return (
                <div
                  key={lbl.key}
                  style={{ transform: `translate(${lbl.x}px, ${lbl.y}px) translate(-50%, -100%)` }}
                  className="absolute top-0 left-0 text-center"
                >
                  <div className="rounded-xl border border-amber-300/45 bg-slate-950/85 px-2.5 py-1 shadow-lg">
                    <div className="font-display text-xs font-bold whitespace-nowrap text-amber-300">
                      {lbl.text}
                    </div>
                    {lbl.subtext && (
                      <div className="text-[10px] whitespace-nowrap text-slate-300">
                        {lbl.subtext}
                      </div>
                    )}
                  </div>
                </div>
              );
            }

            if (lbl.tone === 'npc') {
              return (
                <div
                  key={lbl.key}
                  style={{ transform: `translate(${lbl.x}px, ${lbl.y}px) translate(-50%, -100%)` }}
                  className="absolute top-0 left-0 text-center"
                >
                  <div className="rounded-lg border border-emerald-400/40 bg-slate-950/85 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-emerald-300">
                    {lbl.text}
                  </div>
                </div>
              );
            }

            if (lbl.tone === 'emote') {
              return (
                <div
                  key={lbl.key}
                  style={{ transform: `translate(${lbl.x}px, ${lbl.y}px) translate(-50%, -100%)` }}
                  className="absolute top-0 left-0 text-2xl drop-shadow"
                >
                  {lbl.text}
                </div>
              );
            }

            return (
              <div
                key={lbl.key}
                style={{ transform: `translate(${lbl.x}px, ${lbl.y}px) translate(-50%, -100%)` }}
                className="absolute top-0 left-0 rounded-md bg-slate-950/75 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white"
              >
                {lbl.text}
              </div>
            );
          })}
        </div>
      )}

      {/* Interactive day/night cycle toggle */}
      {!modelLoading && (
        <button
          type="button"
          dir="rtl"
          onClick={() => setNightMode((value) => !value)}
          className="absolute top-4 right-4 z-30 rounded-full border border-white/30 bg-slate-950/65 px-3 py-2 text-xs font-bold text-white shadow-lg backdrop-blur"
          aria-label={nightMode ? 'تفعيل النهار' : 'تفعيل الليل'}
        >
          {nightMode ? '☀️ نهار' : '🌙 ليل'}
        </button>
      )}

      {/* Fixed movement stick; independent of camera touch gestures. */}
      {!modelLoading && (
        <div
          aria-label="Movement joystick"
          className="absolute bottom-6 left-6 z-30 flex h-28 w-28 items-center justify-center rounded-full border border-white/35 bg-slate-950/25"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => {
            if (joystickRef.current.pointerId !== -1) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            joystickRef.current.pointerId = e.pointerId;
            const r = e.currentTarget.getBoundingClientRect();
            const dx = e.clientX - (r.left + r.width / 2);
            const dy = e.clientY - (r.top + r.height / 2);
            const d = Math.max(38, Math.hypot(dx, dy));
            const v = { x: dx / d, y: dy / d };
            Object.assign(joystickRef.current, v);
            setStick(v);
          }}
          onPointerMove={(e) => {
            if (joystickRef.current.pointerId !== e.pointerId) return;
            const r = e.currentTarget.getBoundingClientRect();
            const dx = e.clientX - (r.left + r.width / 2);
            const dy = e.clientY - (r.top + r.height / 2);
            const d = Math.max(38, Math.hypot(dx, dy));
            const v = { x: dx / d, y: dy / d };
            Object.assign(joystickRef.current, v);
            setStick(v);
          }}
          onPointerUp={(e) => {
            if (joystickRef.current.pointerId === e.pointerId) {
              joystickRef.current = { pointerId: -1, x: 0, y: 0 };
              setStick({ x: 0, y: 0 });
              if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
            }
          }}
          onPointerCancel={() => { joystickRef.current = { pointerId: -1, x: 0, y: 0 }; setStick({ x: 0, y: 0 }); }}
          onLostPointerCapture={(e) => {
            if (joystickRef.current.pointerId === e.pointerId) {
              joystickRef.current = { pointerId: -1, x: 0, y: 0 };
              setStick({ x: 0, y: 0 });
            }
          }}
        >
          <div className="pointer-events-none h-11 w-11 rounded-full border border-white/60 bg-white/25"
            style={{ transform: `translate(${stick.x * 38}px, ${stick.y * 38}px)` }} />
        </div>
      )}
      {/* Faint Transparent Touch/Drag Ring (only visible while dragging on screen) */}
      {dragVisual.active && (
        <div
          style={{
            left: dragVisual.ox,
            top: dragVisual.oy,
            transform: 'translate(-50%, -50%)',
          }}
          className="pointer-events-none fixed z-20 flex h-24 w-24 items-center justify-center rounded-full border border-white/25 bg-white/5 opacity-45"
        >
          <div
            style={{
              transform: `translate(${thumbX}px, ${thumbY}px)`,
            }}
            className="h-9 w-9 rounded-full bg-amber-300/35 ring-1 ring-white/40"
          />
        </div>
      )}

      {/* Subtle Quest Compass Direction Indicator when tracking a quest */}
      {false && !modelLoading && guideAngleDeg !== null && (
        <div
          dir="rtl"
          className="pointer-events-none fixed bottom-6 right-5 z-20 flex items-center gap-2 rounded-xl border border-amber-400/35 bg-slate-950/80 px-3 py-1.5 text-xs text-amber-200"
        >
          <span>اتجاه المهمة</span>
          <span
            style={{ transform: `rotate(${guideAngleDeg}deg)` }}
            className="inline-block text-sm font-bold text-amber-400"
          >
            ▲
          </span>
        </div>
      )}

      {/* Fullscreen Opaque Loading Veil while 3D City + Dan Model load (prevents flashing empty/old visuals) */}
      {modelLoading && (
        <div dir="rtl" className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/90 text-white">
          <div className="relative flex h-20 w-20 items-center justify-center">
            <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full" aria-hidden="true">
              <circle cx="60" cy="60" r="54" fill="none" stroke="white" strokeOpacity=".16" strokeWidth="3" />
              <circle cx="60" cy="60" r="54" fill="none" stroke="white" strokeOpacity=".85" strokeWidth="3" strokeDasharray={`${(modelProgress ?? 12) * 3.393} 339.3`} transform="rotate(-90 60 60)" />
              <g fill="white" fillOpacity=".42" stroke="white" strokeOpacity=".65" strokeWidth="1.5">
                <path d="M60 13 L79 32 68 42 60 34 52 42 41 32 Z M17 45 L40 35 49 48 37 56 42 69 25 65 Z M103 45 L80 35 71 48 83 56 78 69 95 65 Z M30 78 L44 70 54 80 60 75 66 80 76 70 90 78 74 96 46 96 Z" />
              </g>
            </svg>
            <span className="relative font-mono text-xs font-bold text-white">{modelProgress !== null ? `${Math.round(modelProgress)}%` : '…'}</span>
          </div>
          <div className="mt-4 text-sm text-white/80">جاري تحميل العالم</div>
        </div>
      )}

      {/* Retry banner if GLB fails to download */}
      {modelError && !modelLoading && (
        <div
          dir="rtl"
          className="fixed bottom-6 left-5 z-30 flex items-center gap-2.5 rounded-xl border border-rose-400/50 bg-slate-950/95 px-3.5 py-2 text-xs font-semibold text-rose-200 shadow-xl"
        >
          <span>تعذر تحميل مجسم العالم{worldLoadDetail ? ` — ${worldLoadDetail}` : ''}</span>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="rounded-lg bg-sky-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-sky-400"
          >
            إعادة المحاولة
          </button>
        </div>
      )}
    </div>
  );
};
