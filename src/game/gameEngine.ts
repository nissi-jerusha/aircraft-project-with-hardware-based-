import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createPlayerFighter, type PlayerAircraftRig } from './aircraftModels';
import {
  createShieldState,
  createWeaponState,
  stepAutomaticShield,
  stepWeaponState,
  toWeaponStatus,
  type MissileThreatSample,
  type ShieldSimulationState,
  type WeaponSimulationState,
} from './combatMath';
import { EnemySquadronManager } from './enemySystem';
import {
  combineControlAxes,
  createInitialMotionState,
  DEFAULT_FLIGHT_CONFIG,
  stepAircraftRates,
  stepArrowKeyAxes,
  type AircraftMotionState,
} from './flightPhysics';
import {
  evaluateLandingZone,
  MIN_TAKEOFF_FUEL,
  purchaseShopItem,
  stepCharacterWalk,
  stepFuelState,
  WORLD_LANDING_ZONES,
  type ShopNodeSpec,
} from './landingAndEconomyMath';
import { createPilotCharacter, type PilotRig } from './pilotModel';
import { pointerController } from './pointerController';
import { computeProgressionState } from './progressionMath';
import { esp32Controller } from './serialController';
import { soundEngine } from './soundEffects';
import { classifyTimeOfDayPeriod } from './timeOfDay';
import type {
  ActiveShopInfo,
  ActiveWeaponId,
  CameraMode,
  DifficultyLevel,
  FuelStatus,
  GameplayPhase,
  GameState,
  HudSnapshot,
  InventoryEntry,
  LandingStatus,
  LockedTargetInfo,
  MissionMode,
  ProcessedControlInput,
  RunSummary,
  TimeOfDayPeriod,
  WeaponInventoryStatus,
  WorldId,
} from './types';
import { CombatVfxPool } from './vfxPool';
import { createWorldEnvironment, type WorldEnvironment } from './worldEnvironment';

const BEST_SCORE_KEY = 'motion_strike_best_score_v1';

function detectSoftwareGl(): boolean {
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

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onGameStateChange: (state: GameState, summary?: RunSummary) => void;
}

export class MotionStrikeEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly world: WorldEnvironment;
  private readonly playerRig: PlayerAircraftRig;
  private readonly pilotRig: PilotRig;
  private readonly vfx: CombatVfxPool;
  private readonly squadron: EnemySquadronManager;

  private frameId = 0;
  private disposed = false;
  private lastTickMs = 0;
  private totalTime = 0;
  private lastHudEmit = 0;

  private gameState: GameState = 'title';
  private gameplayPhase: GameplayPhase = 'flying';
  private cameraMode: CameraMode = 'chase';
  private missionMode: MissionMode = 'combat';
  private worldId: WorldId = 'earth';
  private difficulty: DifficultyLevel = 'beginner';

  private timeCycle = 0.06;
  private currentPeriod: TimeOfDayPeriod = classifyTimeOfDayPeriod(0.06);
  private currentSpaceFactor = 0;

  private playerPos = new THREE.Vector3(0, 155, 130);
  private playerQuat = new THREE.Quaternion();
  private motionState: AircraftMotionState = createInitialMotionState();
  private weaponState: WeaponSimulationState = createWeaponState(11);
  private shieldState: ShieldSimulationState = createShieldState();

  // Pilot walking, fuel, economy & shop states
  private pilotPos = new THREE.Vector3(0, 14, 100);
  private pilotFacingRad = 0;
  private walkCameraYaw = 0;
  private pilotMoveSpeed = 0;
  private fuelStatus: FuelStatus = {
    level: 100,
    max: 100,
    lowFuel: false,
    criticalFuel: false,
    canTakeOff: true,
  };
  private credits = 320;
  private inventory: InventoryEntry[] = [];
  private activeShop: ActiveShopInfo | null = null;
  private nearbyShop: ShopNodeSpec | null = null;
  private purchaseMessage: string | null = null;
  private purchaseMessageTimer = 0;
  private landingAnimTimer = 0;
  private takeoffTimer = 0;
  private lastLandingStatus: LandingStatus = {
    inZone: false,
    guidanceActive: false,
    zoneName: null,
    zoneType: null,
    suitableSurface: false,
    surfaceReason: 'AIRBORNE',
    altitudeAboveGround: 140,
    speedOk: false,
    targetSpeedKts: 244,
    distanceToZone: 120,
    canTouchDown: false,
  };

  private health = 100;
  private readonly maxHealth = 100;
  private score = 0;
  private bestScore = 0;
  private enemiesDestroyed = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private elapsedSec = 0;
  private hitstopTimer = 0;
  private cameraShakeTrauma = 0;
  private hitConfirmFlash = 0;
  private damageFlash = 0;
  private levelUpFlash = 0;
  private shieldScale = 0.2;
  private muzzleSide = 0;
  private muzzleFlashTimer = 0;
  private boostTrailTimer = 0;

  private activeWeapon: ActiveWeaponId = 'gun';
  private missileAmmo = 8;
  private rocketAmmo = 16;
  private bombAmmo = 6;
  private heavyBombAmmo = 2;
  private empCooldown = 0;
  private flareAmmo = 12;
  private activeBombs: Array<{
    active: boolean;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    isHeavy: boolean;
    mesh: THREE.Mesh;
    life: number;
  }> = [];
  private activeRockets: Array<{
    active: boolean;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    mesh: THREE.Mesh;
    life: number;
  }> = [];

  public setActiveWeapon(id: ActiveWeaponId): void {
    this.activeWeapon = id;
    this.emitHud(true);
  }

  public dropBomb(isHeavy = false): void {
    if (this.gameplayPhase !== 'flying' && this.gameplayPhase !== 'landing_approach') return;
    const ammo = isHeavy ? this.heavyBombAmmo : this.bombAmmo;
    if (ammo <= 0) return;
    if (isHeavy) this.heavyBombAmmo--;
    else this.bombAmmo--;

    const bombGeo = isHeavy
      ? new THREE.SphereGeometry(1.4, 12, 12)
      : new THREE.CylinderGeometry(0.35, 0.45, 2.2, 8);
    bombGeo.rotateX(Math.PI / 2);
    const bombMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.8,
      roughness: 0.3,
    });
    const mesh = new THREE.Mesh(bombGeo, bombMat);
    mesh.position.copy(this.playerPos);
    this.scene.add(mesh);

    const vel = this._forward.clone().multiplyScalar(this.motionState.speed * 0.95);
    vel.y -= 4;

    this.activeBombs.push({
      active: true,
      pos: this.playerPos.clone(),
      vel,
      isHeavy,
      mesh,
      life: 0,
    });
    soundEngine.playGunshot();
    this.emitHud(true);
  }

  private fireMissile(): void {
    if (this.missileAmmo <= 0) return;
    this.missileAmmo--;
    const missileVel = this._forward.clone().multiplyScalar(220);
    const launchOrigin = this.playerPos.clone().addScaledVector(this._forward, 6.0);
    this.vfx.spawnMissile(launchOrigin, missileVel);
    this.vfx.spawnMuzzleFlash(launchOrigin, this._forward);
    soundEngine.playMissileAlert();
    this.emitHud(true);
  }

  private fireRockets(): void {
    if (this.rocketAmmo < 2) return;
    this.rocketAmmo -= 2;
    for (let i = 0; i < 2; i++) {
      const rocketGeo = new THREE.CylinderGeometry(0.12, 0.15, 2.0, 6);
      rocketGeo.rotateX(Math.PI / 2);
      const rocketMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
      const mesh = new THREE.Mesh(rocketGeo, rocketMat);
      const sideOffset = i === 0 ? -2.2 : 2.2;
      const origin = this.playerPos.clone().addScaledVector(this._right, sideOffset);
      mesh.position.copy(origin);
      this.scene.add(mesh);

      const vel = this._forward.clone().multiplyScalar(310 + this.motionState.speed);
      this.activeRockets.push({
        active: true,
        pos: origin,
        vel,
        mesh,
        life: 0,
      });
      this.vfx.spawnMuzzleFlash(origin, this._forward);
    }
    soundEngine.playGunshot();
    this.emitHud(true);
  }

  private triggerEmp(): void {
    if (this.empCooldown > 0) return;
    this.empCooldown = 15.0;
    this.cameraShakeTrauma = Math.min(1, this.cameraShakeTrauma + 0.35);
    soundEngine.playShieldActivate();

    for (const e of this.squadron.enemies) {
      if (e.isDying) continue;
      if (e.pos.distanceTo(this.playerPos) <= 350) {
        e.combatState = 'evade';
        e.stateTimer = 4.0;
      }
    }
    this.emitHud(true);
  }

  private deployFlares(): void {
    if (this.flareAmmo <= 0) return;
    this.flareAmmo--;
    for (let i = 0; i < 4; i++) {
      const fwd = this._forward.clone().negate();
      const vel = fwd.multiplyScalar(25).add(new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12));
      this.vfx.spawnParticle(this.playerPos, vel, 1.8, 1.2, 0.2, 0xfbbf24);
    }
    soundEngine.playHitMarker();
    this.emitHud(true);
  }

  private fireActiveWeapon(): void {
    if (this.activeWeapon === 'missile') {
      this.fireMissile();
    } else if (this.activeWeapon === 'rocket') {
      this.fireRockets();
    } else if (this.activeWeapon === 'bomb') {
      this.dropBomb(false);
    } else if (this.activeWeapon === 'heavy_bomb') {
      this.dropBomb(true);
    } else if (this.activeWeapon === 'emp') {
      this.triggerEmp();
    } else if (this.activeWeapon === 'flare') {
      this.deployFlares();
    } else if (this.activeWeapon === 'shield') {
      this.shieldState = { ...this.shieldState, phase: 'active', timerSec: 0 };
    }
  }

  private getWeaponInventory(): WeaponInventoryStatus[] {
    return [
      { id: 'gun', name: 'Vulcan Cannon', ammo: this.weaponState.ammo, maxAmmo: this.weaponState.maxAmmo, cooldownRemaining: 0, cooldownTotal: 0, isReady: true },
      { id: 'missile', name: 'Guided Missile', ammo: this.missileAmmo, maxAmmo: 8, cooldownRemaining: 0, cooldownTotal: 0, isReady: this.missileAmmo > 0 },
      { id: 'rocket', name: 'Rocket Salvo', ammo: this.rocketAmmo, maxAmmo: 16, cooldownRemaining: 0, cooldownTotal: 0, isReady: this.rocketAmmo >= 2 },
      { id: 'bomb', name: 'Aerial Bomb', ammo: this.bombAmmo, maxAmmo: 6, cooldownRemaining: 0, cooldownTotal: 0, isReady: this.bombAmmo > 0 },
      { id: 'heavy_bomb', name: 'Heavy Bomb', ammo: this.heavyBombAmmo, maxAmmo: 2, cooldownRemaining: 0, cooldownTotal: 0, isReady: this.heavyBombAmmo > 0 },
      { id: 'emp', name: 'EMP Pulse', ammo: 3, maxAmmo: 3, cooldownRemaining: Math.max(0, this.empCooldown), cooldownTotal: 15, isReady: this.empCooldown <= 0 },
      { id: 'flare', name: 'Flares', ammo: this.flareAmmo, maxAmmo: 12, cooldownRemaining: 0, cooldownTotal: 0, isReady: this.flareAmmo > 0 },
      { id: 'shield', name: 'Energy Shield', ammo: 1, maxAmmo: 1, cooldownRemaining: 0, cooldownTotal: 0, isReady: this.shieldState.phase === 'ready' },
    ];
  }

  private readonly keysPressed = new Set<string>();
  private arrowSteerX = 0;
  private arrowSteerY = 0;

  private camPosCurrent = new THREE.Vector3(0, 162, 152);
  private camLookCurrent = new THREE.Vector3(0, 155, 70);

  private readonly _euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly _forward = new THREE.Vector3();
  private readonly _horizForward = new THREE.Vector3();
  private readonly _horizRight = new THREE.Vector3();
  private readonly _up = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();
  private readonly _camDesiredPos = new THREE.Vector3();
  private readonly _camDesiredLook = new THREE.Vector3();
  private readonly _muzzleWorld = new THREE.Vector3();
  private readonly _bulletVel = new THREE.Vector3();
  private readonly _deltaQuat = new THREE.Quaternion();
  private readonly _axisX = new THREE.Vector3(1, 0, 0);
  private readonly _axisY = new THREE.Vector3(0, 1, 0);
  private readonly _axisZ = new THREE.Vector3(0, 0, 1);
  private readonly _threatVec = new THREE.Vector3();
  private readonly _backwardDir = new THREE.Vector3();

  private readonly resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    try {
      const saved = localStorage.getItem(BEST_SCORE_KEY);
      if (saved) this.bestScore = Math.max(0, parseInt(saved, 10) || 0);
    } catch {
      this.bestScore = 0;
    }

    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const rect = container.getBoundingClientRect();
    const width = Math.max(1, rect.width || window.innerWidth);
    const height = Math.max(1, rect.height || window.innerHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'flight-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(64, width / height, 0.42, 12000);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.world = createWorldEnvironment(this.scene, this.renderer, this.isSoftwareGl);
    this.playerRig = createPlayerFighter(this.isSoftwareGl);
    this.playerRig.group.position.copy(this.playerPos);
    this.scene.add(this.playerRig.group);

    this.pilotRig = createPilotCharacter();
    this.pilotRig.group.visible = false;
    this.scene.add(this.pilotRig.group);

    this.vfx = new CombatVfxPool(this.scene);
    this.squadron = new EnemySquadronManager(this.scene);
    this.squadron.reset(this.playerPos, 'beginner', this.missionMode);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    window.addEventListener('keydown', this.onKeyDown, { capture: true });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerenter', this.onPointerBoundary);
    window.addEventListener('pointerleave', this.onPointerBoundary);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.syncBodyState('title');
    this.emitHud(true);
    this.lastTickMs = performance.now();
    this.stepTitleTour(0.016);
    this.renderer.render(this.scene, this.camera);
    this.tick();
  }

  private syncBodyState(state: GameState): void {
    this.gameState = state;
    document.body.dataset.state = state;
  }

  public getGameState(): GameState {
    return this.gameState;
  }

  public setMissionMode(mode: MissionMode): void {
    this.missionMode = mode;
    if (this.gameState === 'playing') {
      const prog = computeProgressionState(this.enemiesDestroyed);
      this._forward.set(0, 0, -1).applyQuaternion(this.playerQuat).normalize();
      this.squadron.reset(this.playerPos, prog.tier, this.missionMode, this._forward);
    }
    this.emitHud(true);
  }

  public setWorldId(worldId: WorldId): void {
    this.worldId = worldId;
    this.world.setWorld(worldId);
    if (this.gameState === 'playing') {
      this.startMission(this.missionMode, worldId);
    } else {
      const spawnY = worldId === 'space' ? 210 : 155;
      this.playerPos.set(0, spawnY, 130);
      this.world.update(0, this.totalTime, this.playerPos, this.timeCycle);
      this.emitHud(true);
    }
  }

  public setDifficulty(difficulty: DifficultyLevel): void {
    this.difficulty = difficulty;
    this.emitHud(true);
  }

  public setTimeCycle(cycle: number): void {
    this.timeCycle = ((cycle % 1) + 1) % 1;
    const env = this.world.update(0, this.totalTime, this.playerPos, this.timeCycle);
    this.currentPeriod = env.tod.period;
    this.currentSpaceFactor = env.spaceFactor;
    this.emitHud(true);
  }

  public startMission(
    mode?: MissionMode,
    worldId?: WorldId,
    options?: {
      initialAltitudeY?: number;
      initialKills?: number;
      nearStrip?: boolean;
      startLanded?: boolean;
    },
  ): void {
    if (mode) this.missionMode = mode;
    if (worldId) {
      this.worldId = worldId;
      this.world.setWorld(worldId);
    }

    soundEngine.unlock();
    this.blurActiveControl();
    this.keysPressed.clear();
    this.arrowSteerX = 0;
    this.arrowSteerY = 0;
    pointerController.recenter();

    const kills = Math.max(0, options?.initialKills ?? 0);
    this.enemiesDestroyed = kills;
    const prog = computeProgressionState(kills);
    this.difficulty = prog.tier;

    const defaultAlt = this.worldId === 'space' ? 225 : 150;
    const spawnY =
      typeof options?.initialAltitudeY === 'number' &&
      Number.isFinite(options.initialAltitudeY)
        ? THREE.MathUtils.clamp(
            options.initialAltitudeY,
            DEFAULT_FLIGHT_CONFIG.minAltitude,
            DEFAULT_FLIGHT_CONFIG.maxAltitude,
          )
        : defaultAlt;

    this.motionState = createInitialMotionState();
    this.playerQuat.identity();

    if (options?.startLanded) {
      const primaryZone =
        WORLD_LANDING_ZONES.find((z) => z.worldId === this.worldId) ??
        WORLD_LANDING_ZONES[0];
      this.playerPos.set(primaryZone.x + 12, primaryZone.y + 1.55, primaryZone.z + 30);
      this.motionState.speed = 0;
      this.gameplayPhase = 'landed';
    } else if (options?.nearStrip) {
      const primaryZone =
        WORLD_LANDING_ZONES.find((z) => z.worldId === this.worldId) ??
        WORLD_LANDING_ZONES[0];
      this.playerPos.set(primaryZone.x, primaryZone.y + 9.5, primaryZone.z + 95);
      this.motionState.speed = 42;
      this.gameplayPhase = 'landing_approach';
    } else {
      this.playerPos.set(0, spawnY, 110);
      this.gameplayPhase = 'flying';
    }

    this.pilotRig.group.visible = false;
    this.weaponState = createWeaponState(
      esp32Controller.getSnapshot().settings.fireRateHz,
    );
    this.shieldState = createShieldState();
    this.fuelStatus = {
      level: 100,
      max: 100,
      lowFuel: false,
      criticalFuel: false,
      canTakeOff: true,
    };
    this.credits = 320;
    this.inventory = [];
    this.activeShop = null;
    this.nearbyShop = null;
    this.purchaseMessage = null;
    this.purchaseMessageTimer = 0;
    this.health = this.maxHealth;
    this.score = kills * 120;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.elapsedSec = 0;
    this.hitstopTimer = 0;
    this.cameraShakeTrauma = 0;
    this.hitConfirmFlash = 0;
    this.damageFlash = 0;
    this.levelUpFlash = 0;
    this.shieldScale = 0.2;
    this.muzzleFlashTimer = 0;
    this.boostTrailTimer = 0;
    this.playerRig.muzzleFlashLeft.visible = false;
    this.playerRig.muzzleFlashRight.visible = false;
    for (const core of this.playerRig.boostCores) core.visible = false;

    this.vfx.clearAll();
    this._forward.set(0, 0, -1);
    this.squadron.reset(
      this.playerPos,
      prog.tier,
      this.missionMode,
      this._forward,
    );

    this.playerRig.group.position.copy(this.playerPos);
    this.playerRig.group.quaternion.copy(this.playerQuat);
    this.camPosCurrent.set(
      this.playerPos.x,
      this.playerPos.y + 6,
      this.playerPos.z + 22,
    );
    this.camLookCurrent.set(this.playerPos.x, this.playerPos.y, this.playerPos.z - 60);

    const env = this.world.update(0, this.totalTime, this.playerPos, this.timeCycle);
    this.currentPeriod = env.tod.period;
    this.currentSpaceFactor = env.spaceFactor;

    this.setCameraMode('chase');
    this.syncBodyState('playing');
    this.callbacks.onGameStateChange('playing');
    this.emitHud(true);
  }

  public pauseMission(): void {
    if (this.gameState !== 'playing') return;
    this.keysPressed.clear();
    this.arrowSteerX = 0;
    this.arrowSteerY = 0;
    pointerController.resetAnchor();
    this.muzzleFlashTimer = 0;
    this.playerRig.muzzleFlashLeft.visible = false;
    this.playerRig.muzzleFlashRight.visible = false;
    this.syncBodyState('paused');
    this.callbacks.onGameStateChange('paused');
    this.emitHud(true);
  }

  public resumeMission(): void {
    if (this.gameState !== 'paused') return;
    soundEngine.unlock();
    this.blurActiveControl();
    this.keysPressed.clear();
    this.arrowSteerX = 0;
    this.arrowSteerY = 0;
    pointerController.resetAnchor();
    this.lastTickMs = performance.now();
    this.syncBodyState('playing');
    this.callbacks.onGameStateChange('playing');
    this.emitHud(true);
  }

  public returnToTitle(): void {
    this.keysPressed.clear();
    this.arrowSteerX = 0;
    this.arrowSteerY = 0;
    this.muzzleFlashTimer = 0;
    this.playerRig.muzzleFlashLeft.visible = false;
    this.playerRig.muzzleFlashRight.visible = false;
    this.pilotRig.group.visible = false;
    this.gameplayPhase = 'flying';
    this.activeShop = null;
    this.vfx.clearAll();
    const spawnY = this.worldId === 'space' ? 210 : 155;
    this.playerPos.set(0, spawnY, 130);
    this.playerQuat.identity();
    this.squadron.reset(this.playerPos, 'beginner', this.missionMode);
    this.syncBodyState('title');
    this.callbacks.onGameStateChange('title');
    this.emitHud(true);
  }

  public buyShopItem(itemId: string): void {
    if (this.gameplayPhase !== 'shopping') return;
    const result = purchaseShopItem(
      {
        credits: this.credits,
        health: this.health,
        maxHealth: this.maxHealth,
        fuel: this.fuelStatus.level,
        ammo: this.weaponState.ammo,
        maxAmmo: this.weaponState.maxAmmo,
        inventory: this.inventory,
      },
      itemId,
    );

    this.credits = result.credits;
    this.health = result.health;
    this.fuelStatus = {
      ...this.fuelStatus,
      level: result.fuel,
      lowFuel: result.fuel <= 25,
      criticalFuel: result.fuel <= 10,
      canTakeOff: result.fuel >= MIN_TAKEOFF_FUEL,
    };
    this.weaponState = {
      ...this.weaponState,
      ammo: result.ammo,
      isReloading: false,
      reloadTimerSec: 0,
    };
    this.inventory = result.inventory;
    this.purchaseMessage = result.message;
    this.purchaseMessageTimer = 3.2;
    if (result.success) {
      soundEngine.playPurchase();
    }
    this.emitHud(true);
  }

  public closeShop(): void {
    if (this.gameplayPhase === 'shopping') {
      this.keysPressed.clear();
      this.activeShop = null;
      this.gameplayPhase = 'walking';
      this.blurActiveControl();
      this.emitHud(true);
    }
  }

  public triggerTakeoff(): void {
    if (this.gameplayPhase !== 'landed') return;
    if (!this.fuelStatus.canTakeOff) {
      this.purchaseMessage =
        'INSUFFICIENT FUEL — PRESS E TO EXIT & REFUEL AT FUEL STATION';
      this.purchaseMessageTimer = 3.4;
      soundEngine.playMissileAlert();
      this.emitHud(true);
      return;
    }
    this.gameplayPhase = 'takeoff';
    this.takeoffTimer = 1.05;
    this.motionState.speed = 68;
    soundEngine.playTakeoff();
    this.emitHud(true);
  }

  public handleInteractE(): void {
    if (this.gameState !== 'playing') return;

    if (this.gameplayPhase === 'landed') {
      // Exit aircraft -> spawn pilot beside right wing facing forward toward runway/apron
      this._horizRight
        .set(1, 0, 0)
        .applyQuaternion(this.playerQuat)
        .setY(0)
        .normalize();
      const px = this.playerPos.x + this._horizRight.x * 6.5;
      const pz = this.playerPos.z + this._horizRight.z * 6.5;
      const py = Math.max(
        this.playerPos.y - 1.55,
        this.world.getTerrainHeightAt(px, pz),
      );
      this.pilotPos.set(px, py, pz);
      this._euler.setFromQuaternion(this.playerQuat, 'YXZ');
      this.pilotFacingRad = this._euler.y;
      this.walkCameraYaw = this._euler.y;
      this.pilotRig.group.position.copy(this.pilotPos);
      this.pilotRig.group.rotation.y = this.pilotFacingRad;
      this.pilotRig.group.visible = true;
      this.setCameraMode('chase');
      this.gameplayPhase = 'walking';
      this.keysPressed.clear();
      this.emitHud(true);
      return;
    }

    if (
      this.gameplayPhase === 'walking' ||
      this.gameplayPhase === 'shop_interaction' ||
      this.gameplayPhase === 'returning'
    ) {
      if (this.nearbyShop) {
        this.activeShop = {
          id: this.nearbyShop.id,
          name: this.nearbyShop.name,
          type: this.nearbyShop.type,
          keeperName: this.nearbyShop.keeperName,
        };
        this.keysPressed.clear();
        this.gameplayPhase = 'shopping';
        this.emitHud(true);
        return;
      }

      const distToPlane = Math.hypot(
        this.pilotPos.x - this.playerPos.x,
        this.pilotPos.z - this.playerPos.z,
      );
      if (distToPlane <= 11.5) {
        this.pilotRig.group.visible = false;
        this.gameplayPhase = 'landed';
        this.keysPressed.clear();
        this.emitHud(true);
      }
      return;
    }

    if (this.gameplayPhase === 'shopping') {
      this.closeShop();
    }
  }

  private blurActiveControl(): void {
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      active.tagName !== 'INPUT' &&
      active.tagName !== 'TEXTAREA'
    ) {
      active.blur();
    }
  }

  public toggleCameraMode(): void {
    if (
      this.gameplayPhase === 'walking' ||
      this.gameplayPhase === 'shop_interaction' ||
      this.gameplayPhase === 'shopping' ||
      this.gameplayPhase === 'returning'
    ) {
      return;
    }
    this.setCameraMode(this.cameraMode === 'chase' ? 'cockpit' : 'chase');
    this.emitHud(true);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    const isCockpit = mode === 'cockpit';
    this.playerRig.exteriorGroup.visible = !isCockpit;
    this.playerRig.cockpitFrame.visible = isCockpit;
  }

  private handleResize(): void {
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.render(this.scene, this.camera);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;

    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }

    const controllerModalOpen =
      document.querySelector('[data-modal="controller"]') !== null;

    if (
      this.gameState === 'title' &&
      !controllerModalOpen &&
      (code === 'Enter' || code === 'NumpadEnter')
    ) {
      e.preventDefault();
      this.startMission();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (controllerModalOpen) return;
      if (this.gameState === 'playing' && this.gameplayPhase === 'shopping') {
        e.preventDefault();
        this.closeShop();
        return;
      }
      if (this.gameState === 'playing') {
        e.preventDefault();
        this.pauseMission();
      } else if (this.gameState === 'paused') {
        e.preventDefault();
        this.resumeMission();
      }
      return;
    }

    if (controllerModalOpen) return;

    if (code === 'KeyE' && this.gameState === 'playing' && !e.repeat) {
      e.preventDefault();
      this.handleInteractE();
      return;
    }

    if (
      this.gameState === 'playing' &&
      this.gameplayPhase === 'landed' &&
      (code === 'KeyW' || code === 'Enter' || code === 'NumpadEnter') &&
      !e.repeat
    ) {
      e.preventDefault();
      this.triggerTakeoff();
      return;
    }

    if (code === 'KeyC' && this.gameState === 'playing' && !e.repeat) {
      e.preventDefault();
      this.toggleCameraMode();
      return;
    }

    if (code === 'KeyR' && this.gameState === 'playing' && !e.repeat) {
      e.preventDefault();
      pointerController.recenter();
      return;
    }

    if (code === 'F1') {
      e.preventDefault();
      this.setCameraMode('chase');
      return;
    }
    if (code === 'F2') {
      e.preventDefault();
      this.setCameraMode('cockpit');
      return;
    }
    if (code === 'F3') {
      e.preventDefault();
      this.setCameraMode('rear');
      return;
    }
    if (code === 'F4') {
      e.preventDefault();
      this.setCameraMode('left');
      return;
    }
    if (code === 'F5') {
      e.preventDefault();
      this.setCameraMode('right');
      return;
    }
    if (code === 'F6') {
      e.preventDefault();
      this.setCameraMode('freelook');
      return;
    }

    if (code === 'Digit1' || code === 'Numpad1') {
      this.setActiveWeapon('gun');
      return;
    }
    if (code === 'Digit2' || code === 'Numpad2') {
      this.setActiveWeapon('missile');
      return;
    }
    if (code === 'Digit3' || code === 'Numpad3') {
      this.setActiveWeapon('rocket');
      return;
    }
    if (code === 'Digit4' || code === 'Numpad4') {
      this.setActiveWeapon('bomb');
      return;
    }
    if (code === 'Digit5' || code === 'Numpad5') {
      this.setActiveWeapon('heavy_bomb');
      return;
    }
    if (code === 'Digit6' || code === 'Numpad6') {
      this.setActiveWeapon('emp');
      return;
    }
    if (code === 'Digit7' || code === 'Numpad7') {
      this.setActiveWeapon('flare');
      return;
    }
    if (code === 'Digit8' || code === 'Numpad8') {
      this.setActiveWeapon('shield');
      return;
    }
    if (code === 'KeyB' && !e.repeat) {
      this.dropBomb(false);
      return;
    }

    const isFlightOrActionKey =
      code === 'Space' ||
      code === 'Enter' ||
      code === 'NumpadEnter' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight';

    if (isFlightOrActionKey) {
      e.preventDefault();
      if (this.gameState === 'playing') {
        this.blurActiveControl();
      }
    }

    this.keysPressed.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysPressed.delete(e.code);
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.gameState !== 'playing') return;
    if (
      this.gameplayPhase !== 'flying' &&
      this.gameplayPhase !== 'landing_approach' &&
      this.gameplayPhase !== 'takeoff'
    ) {
      return;
    }
    if (document.querySelector('[role="dialog"]') !== null) return;
    if (esp32Controller.isEsp32Active()) return;
    const isLocked = document.pointerLockElement !== null;
    pointerController.handlePointerMove(
      e.clientX,
      e.clientY,
      e.movementX,
      e.movementY,
      isLocked,
    );
  };

  private onPointerBoundary = () => {
    pointerController.resetAnchor();
  };

  private onWindowBlur = () => {
    this.keysPressed.clear();
    this.arrowSteerX = 0;
    this.arrowSteerY = 0;
    pointerController.resetAnchor();
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.keysPressed.clear();
      this.arrowSteerX = 0;
      this.arrowSteerY = 0;
      pointerController.resetAnchor();
    }
  };

  private gatherControlInput(dt: number): ProcessedControlInput {
    const brakeHeld =
      this.keysPressed.has('KeyS') ||
      this.keysPressed.has('ShiftLeft') ||
      this.keysPressed.has('ShiftRight');

    const arrows = stepArrowKeyAxes(
      this.arrowSteerX,
      this.arrowSteerY,
      this.keysPressed.has('ArrowLeft'),
      this.keysPressed.has('ArrowRight'),
      this.keysPressed.has('ArrowUp'),
      this.keysPressed.has('ArrowDown'),
      dt,
    );
    this.arrowSteerX = arrows.arrowX;
    this.arrowSteerY = arrows.arrowY;

    if (esp32Controller.isEsp32Active()) {
      const serial = esp32Controller.stepSmoothing(dt);
      const combinedSerial = combineControlAxes(
        serial.rollAxis,
        serial.pitchAxis,
        this.arrowSteerX,
        this.arrowSteerY,
      );
      return {
        ...serial,
        pitchAxis: combinedSerial.steerY,
        rollAxis: combinedSerial.steerX,
        yawAxis: THREE.MathUtils.clamp(combinedSerial.steerX * 0.8 + serial.yawAxis * 0.2, -1, 1),
        verticalAxis: combinedSerial.steerY,
        strafeAxis: combinedSerial.steerX * 0.85,
        boostHeld:
          this.keysPressed.has('Enter') || this.keysPressed.has('NumpadEnter'),
        brakeHeld,
      };
    }

    const steer = pointerController.step(dt);
    const combined = combineControlAxes(
      steer.steerX,
      steer.steerY,
      this.arrowSteerX,
      this.arrowSteerY,
    );
    const fireHeld = this.keysPressed.has('Space');
    const boostHeld =
      this.keysPressed.has('Enter') || this.keysPressed.has('NumpadEnter');

    return {
      pitchAxis: combined.steerY,
      rollAxis: combined.steerX,
      yawAxis: THREE.MathUtils.clamp(combined.steerX * 0.8, -1, 1),
      verticalAxis: combined.steerY,
      strafeAxis: combined.steerX,
      boostHeld,
      brakeHeld,
      fireHeld,
    };
  }

  private applyPlayerDamage(amount: number): void {
    if (this.gameState !== 'playing' || this.missionMode === 'freeflight') return;
    if (this.shieldState.phase === 'active') {
      this.cameraShakeTrauma = Math.min(1, this.cameraShakeTrauma + 0.15);
      return;
    }

    this.health = Math.max(0, this.health - amount);
    this.damageFlash = 1.0;
    this.cameraShakeTrauma = Math.min(1, this.cameraShakeTrauma + 0.45);
    soundEngine.playExplosion(false);

    if (this.health <= 0) {
      this.triggerGameOver();
    }
  }

  private triggerGameOver(): void {
    this.keysPressed.clear();
    this.muzzleFlashTimer = 0;
    this.playerRig.muzzleFlashLeft.visible = false;
    this.playerRig.muzzleFlashRight.visible = false;
    this.vfx.spawnExplosion(this.playerPos, true);
    soundEngine.playExplosion(true);

    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      try {
        localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
      } catch {
        // Ignore storage quota errors
      }
    }

    const prog = computeProgressionState(this.enemiesDestroyed);
    const summary: RunSummary = {
      score: this.score,
      bestScore: this.bestScore,
      wave: this.squadron.getWave(),
      enemiesDestroyed: this.enemiesDestroyed,
      accuracyPct:
        this.shotsFired > 0
          ? Math.round((this.shotsHit / this.shotsFired) * 100)
          : 0,
      elapsedSec: Math.round(this.elapsedSec),
      difficulty: prog.tier,
      worldId: this.worldId,
      outcome: 'defeat',
    };

    this.syncBodyState('gameover');
    this.callbacks.onGameStateChange('gameover', summary);
    this.emitHud(true);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 100);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const nowMs = performance.now();
    const rawDt = (nowMs - this.lastTickMs) / 1000;
    this.lastTickMs = nowMs;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.totalTime += dt;

    if (this.gameState === 'title') {
      this.stepTitleTour(dt);
    } else if (this.gameState === 'playing') {
      this.stepGameplay(dt);
    } else {
      const env = this.world.update(0, this.totalTime * 0.25, this.playerPos, this.timeCycle);
      this.currentPeriod = env.tod.period;
      this.currentSpaceFactor = env.spaceFactor;
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private stepTitleTour(dt: number): void {
    this.timeCycle = (this.timeCycle + dt / 150) % 1;

    const tourSpeed = 32;
    this.playerPos.z -= tourSpeed * dt;
    if (this.playerPos.z < -260) this.playerPos.z = 110;
    this.playerPos.y = (this.worldId === 'space' ? 215 : 148) + Math.sin(this.totalTime * 0.65) * 6;
    this.playerPos.x = Math.sin(this.totalTime * 0.32) * 38;

    this._euler.set(
      Math.cos(this.totalTime * 0.65) * 0.04,
      Math.sin(this.totalTime * 0.32) * 0.08,
      -0.16 - Math.cos(this.totalTime * 0.32) * 0.12,
    );
    this.playerQuat.setFromEuler(this._euler);
    this.playerRig.group.position.copy(this.playerPos);
    this.playerRig.group.quaternion.copy(this.playerQuat);
    this.playerRig.exteriorGroup.visible = true;
    this.playerRig.cockpitFrame.visible = false;

    const sway = Math.sin(this.totalTime * 0.3) * 1.8;
    this.camera.position.set(
      this.playerPos.x - 11.5 + sway,
      this.playerPos.y + 4.8,
      this.playerPos.z + 15.5,
    );
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(
      this.playerPos.x + 1.5,
      this.playerPos.y - 2.5,
      this.playerPos.z - 28,
    );
    const env = this.world.update(dt, this.totalTime, this.playerPos, this.timeCycle);
    this.currentPeriod = env.tod.period;
    this.currentSpaceFactor = env.spaceFactor;
  }

  private stepGameplay(dt: number): void {
    this.hitConfirmFlash = Math.max(0, this.hitConfirmFlash - dt * 4.5);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);
    this.levelUpFlash = Math.max(0, this.levelUpFlash - dt * 0.32);
    this.cameraShakeTrauma = Math.max(0, this.cameraShakeTrauma - dt * 2.2);
    if (this.purchaseMessageTimer > 0) {
      this.purchaseMessageTimer = Math.max(0, this.purchaseMessageTimer - dt);
      if (this.purchaseMessageTimer <= 0) this.purchaseMessage = null;
    }

    this.timeCycle = (this.timeCycle + dt / 105) % 1;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateCameraRig(dt);
      this.emitHud(false);
      return;
    }

    this.elapsedSec += dt;

    const onGround =
      this.gameplayPhase === 'landed' ||
      this.gameplayPhase === 'walking' ||
      this.gameplayPhase === 'shop_interaction' ||
      this.gameplayPhase === 'shopping' ||
      this.gameplayPhase === 'returning';

    if (this.gameplayPhase === 'landed') {
      // Smoothly settle parked aircraft level on deck
      if (this.landingAnimTimer > 0) {
        this.landingAnimTimer = Math.max(0, this.landingAnimTimer - dt);
      }
      this._euler.setFromQuaternion(this.playerQuat, 'YXZ');
      this._euler.x *= 1 - Math.min(1, dt * 8);
      this._euler.z *= 1 - Math.min(1, dt * 8);
      this.playerQuat.setFromEuler(this._euler);
      this.playerRig.group.position.copy(this.playerPos);
      this.playerRig.group.quaternion.copy(this.playerQuat);
      for (const flame of this.playerRig.afterburners) flame.scale.set(0.5, 0.2, 0.5);
      for (const core of this.playerRig.boostCores) core.visible = false;
    } else if (
      this.gameplayPhase === 'walking' ||
      this.gameplayPhase === 'shop_interaction' ||
      this.gameplayPhase === 'returning' ||
      this.gameplayPhase === 'shopping'
    ) {
      this.stepWalkingPhase(dt);
    } else {
      this.stepFlyingPhase(dt);
    }

    // Update VFX & Enemies (hold fire when player is safely landed/shopping so shopping feels playable!)
    this.vfx.update(dt, this.playerPos);

    if (this.missionMode === 'combat') {
      if (!onGround) {
        this.squadron.checkPlayerBullets(this.vfx, (_enemy, killed) => {
          this.shotsHit += 1;
          this.hitConfirmFlash = 1.0;
          soundEngine.playHitMarker();
          if (killed) {
            this.hitstopTimer = 0.045;
            this.cameraShakeTrauma = Math.min(1, this.cameraShakeTrauma + 0.3);
          } else {
            this.score += 15;
          }
        });
      }

      this.squadron.update(
        dt,
        this.playerPos,
        this._horizForward.set(0, 0, -1).applyQuaternion(this.playerQuat).setY(0).normalize(),
        this.vfx,
        (enemy) => {
          const prevLevel = computeProgressionState(this.enemiesDestroyed).level;
          this.enemiesDestroyed += 1;
          const nextProg = computeProgressionState(this.enemiesDestroyed);
          this.difficulty = nextProg.tier;
          if (nextProg.level > prevLevel) {
            this.levelUpFlash = 1.0;
            soundEngine.playLevelUp();
          }

          const pts =
            enemy.archetype === 'heavy'
              ? 350
              : enemy.archetype === 'interceptor'
                ? 220
                : enemy.archetype === 'drone'
                  ? 160
                  : 120;
          const creditReward =
            enemy.archetype === 'heavy'
              ? 85
              : enemy.archetype === 'interceptor'
                ? 50
                : enemy.archetype === 'drone'
                  ? 40
                  : 25;
          this.score += pts;
          this.credits += creditReward;

          if (this.score > this.bestScore) {
            this.bestScore = this.score;
            try {
              localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
            } catch {
              // Ignore
            }
          }
        },
        (dmg) => {
          this.applyPlayerDamage(dmg);
        },
        this.enemiesDestroyed,
        this.missionMode,
        onGround,
      );
    }

    this.updateCameraRig(dt);
    const focusPos = onGround && this.pilotRig.group.visible ? this.pilotPos : this.playerPos;
    const env = this.world.update(dt, this.totalTime, focusPos, this.timeCycle);
    this.currentPeriod = env.tod.period;
    this.currentSpaceFactor = env.spaceFactor;
    this.emitHud(false);
  }

  private stepWalkingPhase(dt: number): void {
    for (const flame of this.playerRig.afterburners) flame.scale.set(0.4, 0.15, 0.4);
    for (const core of this.playerRig.boostCores) core.visible = false;

    if (this.gameplayPhase === 'shopping') {
      this.pilotMoveSpeed = 0;
      this.pilotRig.updateAnimation(dt, this.totalTime, 0);
      return;
    }

    const moveForward =
      (this.keysPressed.has('KeyW') ? 1 : 0) -
      (this.keysPressed.has('KeyS') ? 1 : 0);
    const moveRight =
      (this.keysPressed.has('KeyD') ? 1 : 0) -
      (this.keysPressed.has('KeyA') ? 1 : 0);

    const camPan =
      (this.keysPressed.has('ArrowLeft') ? 1 : 0) -
      (this.keysPressed.has('ArrowRight') ? 1 : 0);
    if (camPan !== 0) {
      this.walkCameraYaw += camPan * 1.8 * dt;
    }

    const walked = stepCharacterWalk(
      this.pilotPos,
      moveForward,
      moveRight,
      this.walkCameraYaw,
      this.worldId,
      this.world.getWalkColliders(),
      { x: this.playerPos.x, z: this.playerPos.z, radius: 5.0 },
      (x, z) => this.world.getTerrainHeightAt(x, z),
      dt,
    );

    const dx = walked.x - this.pilotPos.x;
    const dz = walked.z - this.pilotPos.z;
    this.pilotPos.set(walked.x, walked.y, walked.z);
    this.pilotMoveSpeed = walked.moveSpeed;

    if (dx * dx + dz * dz > 0.0002) {
      const targetYaw = Math.atan2(-dx, -dz);
      let diff = targetYaw - this.pilotFacingRad;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.pilotFacingRad += diff * Math.min(1, dt * 12);
    }

    this.pilotRig.group.position.copy(this.pilotPos);
    this.pilotRig.group.rotation.y = this.pilotFacingRad;
    this.pilotRig.updateAnimation(dt, this.totalTime, this.pilotMoveSpeed);

    // Detect nearby interactive Shop or Parked Aircraft
    const shops = this.world.getShopNodes();
    let foundShop: ShopNodeSpec | null = null;
    let bestDist = Infinity;
    for (const s of shops) {
      const d = Math.hypot(this.pilotPos.x - s.x, this.pilotPos.z - s.z);
      if (d <= s.interactRadius && d < bestDist) {
        bestDist = d;
        foundShop = s;
      }
    }
    this.nearbyShop = foundShop;

    const distPlane = Math.hypot(
      this.pilotPos.x - this.playerPos.x,
      this.pilotPos.z - this.playerPos.z,
    );

    if (this.nearbyShop) {
      this.gameplayPhase = 'shop_interaction';
    } else if (distPlane <= 11.5) {
      this.gameplayPhase = 'returning';
    } else {
      this.gameplayPhase = 'walking';
    }
  }

  private stepFlyingPhase(dt: number): void {
    const input = this.gatherControlInput(dt);

    if (this.gameplayPhase === 'takeoff') {
      this.takeoffTimer -= dt;
      input.boostHeld = false;
      input.brakeHeld = false;
      input.verticalAxis = 0.62;
      input.pitchAxis = 0.45;
      if (this.takeoffTimer <= 0) {
        this.gameplayPhase = 'flying';
      }
    }

    // Consume aircraft fuel smoothly during flight
    this.fuelStatus = stepFuelState(
      this.fuelStatus.level,
      Boolean(input.boostHeld),
      true,
      dt,
    );
    if (this.fuelStatus.level <= 0.1) {
      // Out of fuel forces no-boost gentle glide down
      input.boostHeld = false;
      this.motionState.speed = Math.min(this.motionState.speed, 46);
    }

    this._euler.setFromQuaternion(this.playerQuat, 'YXZ');
    this.motionState = stepAircraftRates(
      this.motionState,
      input,
      this._euler.x,
      this._euler.z,
      this.playerPos.y,
      dt,
      DEFAULT_FLIGHT_CONFIG,
    );

    this._deltaQuat.setFromAxisAngle(this._axisX, this.motionState.pitchVel * dt);
    this.playerQuat.multiply(this._deltaQuat);
    this._deltaQuat.setFromAxisAngle(this._axisZ, -this.motionState.rollVel * dt);
    this.playerQuat.multiply(this._deltaQuat);
    this._deltaQuat.setFromAxisAngle(this._axisY, this.motionState.yawVel * dt);
    this.playerQuat.premultiply(this._deltaQuat);
    this.playerQuat.normalize();

    this._euler.setFromQuaternion(this.playerQuat, 'YXZ');
    this._euler.x = THREE.MathUtils.clamp(this._euler.x, -0.32, 0.32);
    this._euler.z = THREE.MathUtils.clamp(this._euler.z, -0.52, 0.52);
    this.playerQuat.setFromEuler(this._euler);

    this._forward.set(0, 0, -1).applyQuaternion(this.playerQuat).normalize();
    this._horizForward.set(this._forward.x, 0, this._forward.z);
    if (this._horizForward.lengthSq() > 0.0001) {
      this._horizForward.normalize();
    } else {
      this._horizForward.set(0, 0, -1);
    }
    this._horizRight.set(-this._horizForward.z, 0, this._horizForward.x).normalize();

    this.playerPos.addScaledVector(this._horizForward, this.motionState.speed * dt);
    this.playerPos.addScaledVector(this._horizRight, this.motionState.lateralVel * dt);
    this.playerPos.y += this.motionState.verticalVel * dt;

    // Building collision check (Earth world city blocks)
    if (this.worldId === 'earth') {
      const px = this.playerPos.x;
      const py = this.playerPos.y;
      const pz = this.playerPos.z;
      if (px >= -390 && px <= 390 && pz >= -760 && pz <= -100 && py < 105) {
        const inAvenue =
          Math.abs((px + 31) % 124) < 16 || Math.abs((pz + 30) % 124) < 16;
        if (!inAvenue && py < 90) {
          this.triggerGameOver();
          return;
        }
      }
    }

    const radialDistSq =
      this.playerPos.x * this.playerPos.x + this.playerPos.z * this.playerPos.z;
    if (radialDistSq > 2400 * 2400) {
      const pull = 0.08 * dt * this.motionState.speed;
      const len = Math.sqrt(radialDistSq);
      this.playerPos.x -= (this.playerPos.x / len) * pull;
      this.playerPos.z -= (this.playerPos.z / len) * pull;
    }

    // Evaluate landing approach & suitable terrain/runways/platforms
    this.lastLandingStatus = evaluateLandingZone(
      this.worldId,
      this.playerPos,
      this.motionState.speed,
      this._euler.x,
      this._euler.z,
      (x, z) => this.world.getTerrainHeightAt(x, z),
    );

    if (this.gameplayPhase !== 'takeoff') {
      if (this.lastLandingStatus.canTouchDown && this.motionState.verticalVel <= 8) {
        // Touchdown! Park cleanly on runway/platform/field
        const surfaceY =
          this.playerPos.y - this.lastLandingStatus.altitudeAboveGround;
        this.playerPos.y = surfaceY + 1.55;
        this.motionState.speed = 0;
        this.motionState.verticalVel = 0;
        this.motionState.lateralVel = 0;
        this.gameplayPhase = 'landed';
        this.landingAnimTimer = 0.65;
        pointerController.recenter();
        soundEngine.playTouchdown();
        this.emitHud(true);
      } else if (this.lastLandingStatus.guidanceActive) {
        this.gameplayPhase = 'landing_approach';
      } else {
        this.gameplayPhase = 'flying';
      }
    }

    if (this.gameplayPhase !== 'landed') {
      const terrainY = this.world.getTerrainHeightAt(this.playerPos.x, this.playerPos.z);
      const minSurface =
        this.worldId === 'space' ? 35 : Math.max(0, terrainY);
      const clearance = this.lastLandingStatus.suitableSurface ? 4.5 : 16;
      const minSafeY = minSurface + clearance;
      if (this.playerPos.y < minSafeY) {
        this.playerPos.y = minSafeY;
      } else if (this.playerPos.y > DEFAULT_FLIGHT_CONFIG.maxAltitude) {
        this.playerPos.y = DEFAULT_FLIGHT_CONFIG.maxAltitude;
      }
    }

    this.playerRig.group.position.copy(this.playerPos);
    this.playerRig.group.quaternion.copy(this.playerQuat);

    // Engine afterburners (smooth gentle pulse without high-frequency strobing)
    const boostScale = this.motionState.boostActive ? 1.75 : 1.0;
    const speedSpan =
      DEFAULT_FLIGHT_CONFIG.boostMaxSpeed - DEFAULT_FLIGHT_CONFIG.minSpeed;
    const burnerScale =
      (0.74 +
        ((this.motionState.speed - DEFAULT_FLIGHT_CONFIG.minSpeed) / speedSpan) *
          1.12 +
        Math.sin(this.totalTime * 11) * 0.035) *
      boostScale;
    for (const flame of this.playerRig.afterburners) {
      flame.scale.set(
        this.motionState.boostActive ? 1.25 : 1,
        burnerScale,
        this.motionState.boostActive ? 1.25 : 1,
      );
    }
    for (const core of this.playerRig.boostCores) {
      core.visible = this.motionState.boostActive;
      if (core.visible) {
        const pulse = 1.0 + Math.sin(this.totalTime * 13) * 0.06;
        core.scale.set(pulse, 1.15 * pulse, pulse);
      }
    }

    if (this.motionState.boostActive) {
      this.boostTrailTimer += dt;
      if (this.boostTrailTimer >= 0.03) {
        this.boostTrailTimer = 0;
        this._backwardDir.copy(this._forward).negate();
        this._muzzleWorld
          .copy(this.playerPos)
          .addScaledVector(this._backwardDir, 5.2);
        this.vfx.spawnBoostTrail(this._muzzleWorld, this._backwardDir);
      }
    }

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      if (this.muzzleFlashTimer <= 0) {
        this.playerRig.muzzleFlashLeft.visible = false;
        this.playerRig.muzzleFlashRight.visible = false;
      }
    }

    if (this.empCooldown > 0) {
      this.empCooldown = Math.max(0, this.empCooldown - dt);
    }

    // Update active bombs
    for (let i = this.activeBombs.length - 1; i >= 0; i--) {
      const b = this.activeBombs[i];
      if (!b.active) continue;
      b.life += dt;
      b.vel.y -= 22 * dt;
      b.pos.addScaledVector(b.vel, dt);
      b.mesh.position.copy(b.pos);
      b.mesh.rotation.x += dt * 3;

      const terrainY = this.world.getTerrainHeightAt(b.pos.x, b.pos.z);
      const hitGround = b.pos.y <= Math.max(2.0, terrainY) || b.life > 12;
      if (hitGround) {
        b.active = false;
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
        this.activeBombs.splice(i, 1);

        const blastRadius = b.isHeavy ? 140 : 75;
        const blastDamage = b.isHeavy ? 180 : 95;
        this.vfx.spawnExplosion(b.pos, true, 0x334155);
        this.vfx.spawnShockwave(b.pos, b.isHeavy ? 0xef4444 : 0xfbbf24);
        soundEngine.playExplosion(true);
        this.cameraShakeTrauma = Math.min(1, this.cameraShakeTrauma + (b.isHeavy ? 0.7 : 0.4));

        for (const e of this.squadron.enemies) {
          if (e.isDying) continue;
          const d = e.pos.distanceTo(b.pos);
          if (d <= blastRadius) {
            const dmgFactor = Math.max(0.2, 1 - d / blastRadius);
            e.hp -= blastDamage * dmgFactor;
            e.hitFlashTimer = 0.2;
            if (e.hp <= 0) {
              e.hp = 0;
              e.isDying = true;
              e.koTimer = 0.44;
              this.enemiesDestroyed += 1;
              this.score += 250;
            }
          }
        }
      }
    }

    // Update active rockets
    for (let i = this.activeRockets.length - 1; i >= 0; i--) {
      const r = this.activeRockets[i];
      if (!r.active) continue;
      r.life += dt;
      r.pos.addScaledVector(r.vel, dt);
      r.mesh.position.copy(r.pos);

      let hit = r.life > 6.5 || r.pos.y <= this.world.getTerrainHeightAt(r.pos.x, r.pos.z);
      if (!hit) {
        for (const e of this.squadron.enemies) {
          if (e.isDying) continue;
          if (e.pos.distanceTo(r.pos) <= e.hitRadius + 3) {
            hit = true;
            e.hp -= 45;
            e.hitFlashTimer = 0.15;
            if (e.hp <= 0) {
              e.hp = 0;
              e.isDying = true;
              e.koTimer = 0.44;
              this.enemiesDestroyed += 1;
              this.score += 180;
            }
            break;
          }
        }
      }

      if (hit) {
        r.active = false;
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.activeRockets.splice(i, 1);
        this.vfx.spawnExplosion(r.pos, false);
        soundEngine.playExplosion(false);
      }
    }

    const fireRate = esp32Controller.getSnapshot().settings.fireRateHz;
    if (input.fireHeld && this.activeWeapon !== 'gun' && !this.keysPressed.has('_activeWeaponFired')) {
      this.keysPressed.add('_activeWeaponFired');
      this.fireActiveWeapon();
    } else if (!input.fireHeld) {
      this.keysPressed.delete('_activeWeaponFired');
    }

    if (this.activeWeapon === 'gun') {
      const weaponStep = stepWeaponState(
        this.weaponState,
        input.fireHeld,
        dt,
        fireRate,
      );
      this.weaponState = weaponStep.next;

      if (weaponStep.firedRound) {
        this.shotsFired += 1;
        const firingLeft = this.muzzleSide === 0;
        const muzzle = firingLeft
          ? this.playerRig.muzzleLeft
          : this.playerRig.muzzleRight;
        this.muzzleSide = 1 - this.muzzleSide;
        muzzle.getWorldPosition(this._muzzleWorld);
        this._bulletVel
          .copy(this._forward)
          .multiplyScalar(380 + this.motionState.speed);
        this.vfx.spawnBullet(this._muzzleWorld, this._bulletVel, true);
        this.vfx.spawnMuzzleFlash(this._muzzleWorld, this._forward);
        this.muzzleFlashTimer = 0.055;
        this.playerRig.muzzleFlashLeft.visible = firingLeft;
        this.playerRig.muzzleFlashRight.visible = !firingLeft;
        soundEngine.playGunshot();
      }
    }

    // Automatic shield threat handling
    const threats: MissileThreatSample[] = [];
    if (this.missionMode === 'combat') {
      for (const m of this.vfx.missiles) {
        if (!m.active) continue;
        this._threatVec.subVectors(this.playerPos, m.pos);
        const distance = this._threatVec.length();
        const closingSpeed =
          distance > 0.01 ? m.vel.dot(this._threatVec) / distance : 0;
        threats.push({ distance, closingSpeed });

        if (distance < 6.5) {
          m.active = false;
          m.mesh.visible = false;
          this.vfx.spawnExplosion(m.pos, this.shieldState.phase !== 'active');
          if (this.shieldState.phase === 'active') {
            soundEngine.playHitMarker();
            this.cameraShakeTrauma = Math.min(1, this.cameraShakeTrauma + 0.18);
          } else {
            this.applyPlayerDamage(22);
          }
        }
      }
    }

    const shieldStep = stepAutomaticShield(this.shieldState, threats, dt);
    this.shieldState = shieldStep.next;
    if (shieldStep.justActivated) {
      soundEngine.playShieldActivate();
    }

    const shieldMat = this.playerRig.shieldMesh.material as THREE.MeshBasicMaterial;
    const shieldTargetScale = this.shieldState.phase === 'active' ? 1.0 : 0.2;
    this.shieldScale += (shieldTargetScale - this.shieldScale) * Math.min(1, dt * 12);
    if (this.shieldState.phase === 'active' || this.shieldScale > 0.28) {
      this.playerRig.shieldMesh.visible = true;
      this.playerRig.shieldMesh.scale.setScalar(this.shieldScale);
      this.playerRig.shieldMesh.rotation.y += dt * 1.4;
      this.playerRig.shieldMesh.rotation.x += dt * 0.7;
      shieldMat.opacity =
        this.shieldState.phase === 'active'
          ? 0.34 + Math.sin(this.totalTime * 16) * 0.08
          : (this.shieldScale - 0.2) * 0.4;
    } else {
      this.playerRig.shieldMesh.visible = false;
      shieldMat.opacity = 0;
    }
  }

  private updateCameraRig(dt: number): void {
    const isWalkingView =
      this.gameplayPhase === 'walking' ||
      this.gameplayPhase === 'shop_interaction' ||
      this.gameplayPhase === 'shopping' ||
      this.gameplayPhase === 'returning';

    if (isWalkingView) {
      const targetFov = 62;
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();

      const lookAhead = 12;
      const camBack = 11.5;
      const sinY = Math.sin(this.walkCameraYaw);
      const cosY = Math.cos(this.walkCameraYaw);
      this._camDesiredPos.set(
        this.pilotPos.x + sinY * camBack,
        this.pilotPos.y + 5.8,
        this.pilotPos.z + cosY * camBack,
      );
      this._camDesiredLook.set(
        this.pilotPos.x - sinY * lookAhead,
        this.pilotPos.y + 2.2,
        this.pilotPos.z - cosY * lookAhead,
      );

      const posAlpha = 1 - Math.exp(-8.5 * dt);
      const lookAlpha = 1 - Math.exp(-10 * dt);
      this.camPosCurrent.lerp(this._camDesiredPos, posAlpha);
      this.camLookCurrent.lerp(this._camDesiredLook, lookAlpha);

      this.camera.position.copy(this.camPosCurrent);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.camLookCurrent);
      return;
    }

    this._forward.set(0, 0, -1).applyQuaternion(this.playerQuat).normalize();
    this._up.set(0, 1, 0).applyQuaternion(this.playerQuat).normalize();
    this._right.set(1, 0, 0).applyQuaternion(this.playerQuat).normalize();

    const speedRatio =
      (this.motionState.speed - DEFAULT_FLIGHT_CONFIG.minSpeed) /
      (DEFAULT_FLIGHT_CONFIG.boostMaxSpeed - DEFAULT_FLIGHT_CONFIG.minSpeed);
    const boostBonus = this.motionState.boostActive ? 5.5 : 0;
    const targetFov =
      this.cameraMode === 'cockpit'
        ? 72 + boostBonus * 0.6
        : 60 + Math.max(0, speedRatio) * 14 + boostBonus;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
    this.camera.updateProjectionMatrix();

    if (this.cameraMode === 'cockpit') {
      this._camDesiredPos
        .copy(this.playerPos)
        .addScaledVector(this._up, 0.72)
        .addScaledVector(this._forward, 1.35);
      this.camera.position.copy(this._camDesiredPos);
      this.camera.quaternion.copy(this.playerQuat);
    } else if (this.cameraMode === 'rear') {
      // F3: Rear-view camera looking directly behind the aircraft to see enemies chasing
      this._camDesiredPos
        .copy(this.playerPos)
        .addScaledVector(this._forward, 16.0)
        .addScaledVector(this._up, 4.2);
      this._camDesiredLook
        .copy(this.playerPos)
        .addScaledVector(this._forward, -45);
      const posAlpha = 1 - Math.exp(-9.5 * dt);
      const lookAlpha = 1 - Math.exp(-12 * dt);
      this.camPosCurrent.lerp(this._camDesiredPos, posAlpha);
      this.camLookCurrent.lerp(this._camDesiredLook, lookAlpha);
      this.camera.position.copy(this.camPosCurrent);
      this.camera.up.copy(this._up);
      this.camera.lookAt(this.camLookCurrent);
      return;
    } else if (this.cameraMode === 'left') {
      this._camDesiredPos
        .copy(this.playerPos)
        .addScaledVector(this._right, -16)
        .addScaledVector(this._up, 3.5);
      this._camDesiredLook.copy(this.playerPos).addScaledVector(this._forward, 12);
      this.camPosCurrent.lerp(this._camDesiredPos, 1 - Math.exp(-9.5 * dt));
      this.camLookCurrent.lerp(this._camDesiredLook, 1 - Math.exp(-12 * dt));
      this.camera.position.copy(this.camPosCurrent);
      this.camera.up.copy(this._up);
      this.camera.lookAt(this.camLookCurrent);
      return;
    } else if (this.cameraMode === 'right') {
      this._camDesiredPos
        .copy(this.playerPos)
        .addScaledVector(this._right, 16)
        .addScaledVector(this._up, 3.5);
      this._camDesiredLook.copy(this.playerPos).addScaledVector(this._forward, 12);
      this.camPosCurrent.lerp(this._camDesiredPos, 1 - Math.exp(-9.5 * dt));
      this.camLookCurrent.lerp(this._camDesiredLook, 1 - Math.exp(-12 * dt));
      this.camera.position.copy(this.camPosCurrent);
      this.camera.up.copy(this._up);
      this.camera.lookAt(this.camLookCurrent);
      return;
    } else if (this.cameraMode === 'freelook') {
      const orb = this.totalTime * 0.45;
      this._camDesiredPos.set(
        this.playerPos.x + Math.cos(orb) * 35,
        this.playerPos.y + 16,
        this.playerPos.z + Math.sin(orb) * 35,
      );
      this._camDesiredLook.copy(this.playerPos);
      this.camPosCurrent.lerp(this._camDesiredPos, 1 - Math.exp(-9.5 * dt));
      this.camLookCurrent.lerp(this._camDesiredLook, 1 - Math.exp(-12 * dt));
      this.camera.position.copy(this.camPosCurrent);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.camLookCurrent);
      return;
    } else {
      this._camDesiredPos
        .copy(this.playerPos)
        .addScaledVector(this._forward, -20.5)
        .addScaledVector(this._up, 5.4);

      const terrainMin =
        this.worldId === 'space'
          ? 20
          : Math.max(
              0,
              this.world.getTerrainHeightAt(
                this._camDesiredPos.x,
                this._camDesiredPos.z,
              ),
            );
      const minCamY = terrainMin + 4.5;
      if (this._camDesiredPos.y < minCamY) this._camDesiredPos.y = minCamY;

      this._camDesiredLook
        .copy(this.playerPos)
        .addScaledVector(this._forward, 32)
        .addScaledVector(this._up, 1.2);

      const posAlpha = 1 - Math.exp(-9.5 * dt);
      const lookAlpha = 1 - Math.exp(-12 * dt);
      this.camPosCurrent.lerp(this._camDesiredPos, posAlpha);
      this.camLookCurrent.lerp(this._camDesiredLook, lookAlpha);

      this.camera.position.copy(this.camPosCurrent);
      this.camera.up.copy(this._up).lerp(this._axisY, 0.6).normalize();
      this.camera.lookAt(this.camLookCurrent);
    }

    if (this.cameraShakeTrauma > 0.001) {
      const shake = this.cameraShakeTrauma * this.cameraShakeTrauma * 0.028;
      this.camera.rotation.z += Math.sin(this.totalTime * 24) * shake * 0.7;
      this.camera.rotation.x += Math.cos(this.totalTime * 29) * shake * 0.5;
    }
  }

  private emitHud(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < 70) return;
    this.lastHudEmit = now;

    this._forward.set(0, 0, -1).applyQuaternion(this.playerQuat).normalize();
    this._euler.setFromQuaternion(this.playerQuat, 'YXZ');
    const headingDeg =
      ((THREE.MathUtils.radToDeg(-this._euler.y) % 360) + 360) % 360;

    const onGround =
      this.gameplayPhase === 'landed' ||
      this.gameplayPhase === 'walking' ||
      this.gameplayPhase === 'shop_interaction' ||
      this.gameplayPhase === 'shopping' ||
      this.gameplayPhase === 'returning';

    const {
      markers,
      lockedId,
      enemyLockWarning,
      lockingEnemyCallsign,
      threatIndicators,
    } =
      this.missionMode === 'combat' && !onGround
        ? this.squadron.computeHudMarkers(
            this.camera,
            this.playerPos,
            this._forward,
            this.vfx.missiles,
          )
        : {
            markers: [],
            lockedId: null,
            enemyLockWarning: false,
            lockingEnemyCallsign: null,
            threatIndicators: [],
          };

    let lockedTarget: LockedTargetInfo | null = null;
    if (lockedId) {
      const found = markers.find((m) => m.id === lockedId);
      if (found) {
        lockedTarget = {
          id: found.id,
          callsign: found.callsign,
          archetype: found.archetype,
          distance: Math.round(found.distance),
          hp: found.hp,
          maxHp: found.maxHp,
        };
      }
    }

    const activeThreats: MissileThreatSample[] = [];
    if (this.missionMode === 'combat' && !onGround) {
      for (const m of this.vfx.missiles) {
        if (!m.active) continue;
        this._threatVec.subVectors(this.playerPos, m.pos);
        const dist = this._threatVec.length();
        const closing = dist > 0.01 ? m.vel.dot(this._threatVec) / dist : 0;
        activeThreats.push({ distance: dist, closingSpeed: closing });
      }
    }

    const shieldStep = stepAutomaticShield(this.shieldState, activeThreats, 0);
    const pointerSteer = pointerController.getSteer();
    const combinedSteer = combineControlAxes(
      pointerSteer.steerX,
      pointerSteer.steerY,
      this.arrowSteerX,
      this.arrowSteerY,
    );
    const progression = computeProgressionState(
      this.enemiesDestroyed,
      this.levelUpFlash,
    );

    let interactionPrompt: string | null = null;
    if (this.gameplayPhase === 'landed') {
      interactionPrompt = 'PRESS E TO EXIT AIRCRAFT';
    } else if (this.gameplayPhase === 'shop_interaction' && this.nearbyShop) {
      interactionPrompt = `PRESS E TO ENTER SHOP (${this.nearbyShop.name.toUpperCase()})`;
    } else if (this.gameplayPhase === 'returning') {
      interactionPrompt = 'PRESS E TO BOARD AIRCRAFT';
    }

    this.callbacks.onHudUpdate({
      gameState: this.gameState,
      gameplayPhase: this.gameplayPhase,
      cameraMode: this.cameraMode,
      controlMode: esp32Controller.getSnapshot().controlMode,
      missionMode: this.missionMode,
      worldId: this.worldId,
      difficulty: progression.tier,
      progression,
      timeOfDay: this.currentPeriod,
      timeCycleNormalized: this.timeCycle,
      score: this.score,
      bestScore: this.bestScore,
      credits: this.credits,
      inventory: this.inventory,
      wave: this.squadron.getWave(),
      enemiesRemaining: this.squadron.getActiveCount(),
      enemiesDestroyed: this.enemiesDestroyed,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      fuel: {
        ...this.fuelStatus,
        level: Math.round(this.fuelStatus.level),
      },
      landing: this.lastLandingStatus,
      interactionPrompt,
      activeShop: this.activeShop,
      purchaseMessage: this.purchaseMessage,
      flight: {
        speed: Math.round(this.motionState.speed * 4.2),
        altitude: Math.round(this.playerPos.y * 4.5),
        headingDeg: Math.round(headingDeg),
        pitchDeg: Math.round(THREE.MathUtils.radToDeg(this._euler.x)),
        rollDeg: Math.round(THREE.MathUtils.radToDeg(-this._euler.z)),
        verticalSpeed: Math.round(this.motionState.verticalVel),
        boostActive: this.motionState.boostActive,
        boostEnergy: Math.round(this.motionState.boostEnergy * 100),
        brakeActive: this.motionState.brakeActive,
        spaceFactor: Number(this.currentSpaceFactor.toFixed(2)),
        inSpace: this.worldId === 'space' || this.currentSpaceFactor > 0.45,
        steerX: Number(combinedSteer.steerX.toFixed(2)),
        steerY: Number(combinedSteer.steerY.toFixed(2)),
      },
      weapon: toWeaponStatus(this.weaponState),
      activeWeapon: this.activeWeapon,
      weapons: this.getWeaponInventory(),
      shield: shieldStep.status,
      lockedTarget,
      targetMarkers: this.gameState === 'playing' ? markers : [],
      missileWarning: activeThreats.some(
        (t) => t.distance < 190 && t.closingSpeed > 15,
      ),
      enemyLockWarning: this.gameState === 'playing' && enemyLockWarning,
      lockingEnemyCallsign,
      threatIndicators: this.gameState === 'playing' ? threatIndicators : [],
      hitConfirmFlash: this.hitConfirmFlash,
      damageFlash: this.damageFlash,
      elapsedSec: Math.round(this.elapsedSec),
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown, { capture: true });
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerenter', this.onPointerBoundary);
    window.removeEventListener('pointerleave', this.onPointerBoundary);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    this.pilotRig.dispose();
    this.vfx.dispose();
    this.world.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
