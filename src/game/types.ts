export type GameState = 'title' | 'playing' | 'paused' | 'gameover';

export type CameraMode = 'chase' | 'cockpit' | 'rear' | 'left' | 'right' | 'freelook';

export type MissionMode = 'combat' | 'freeflight';

export type WorldId = 'earth' | 'alien' | 'space';

export type DifficultyLevel = 'beginner' | 'medium' | 'hard';

export type GameplayPhase =
  | 'flying'
  | 'landing_approach'
  | 'landed'
  | 'walking'
  | 'shop_interaction'
  | 'shopping'
  | 'returning'
  | 'takeoff';

export type ShopType = 'snack' | 'convenience' | 'fuel' | 'service';

export type LandingZoneType =
  | 'airport_runway'
  | 'landing_strip'
  | 'open_field'
  | 'flat_terrain'
  | 'futuristic_platform';

export type TimeOfDayPeriod =
  | 'Morning'
  | 'Afternoon'
  | 'Evening'
  | 'Sunset'
  | 'Night';

export type SerialConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error'
  | 'unsupported';

export interface RawSerialSample {
  pitch: number;
  roll: number;
  yaw: number;
  fire: boolean;
  timestamp: number;
}

export interface ControllerCalibration {
  pitchOffset: number;
  rollOffset: number;
  yawOffset: number;
}

export interface ControllerSettings {
  deadbandDeg: number; // Degrees around neutral ignored
  smoothing: number; // 0..0.92 exponential smoothing factor
  maxAngleDeg: number; // Degrees mapped to full 1.0 deflection
  fireRateHz: number; // Configurable rounds per second
  invertPitch: boolean;
}

export type ControlMode = 'touchpad' | 'esp32';

export interface PointerSettings {
  sensitivity: number; // 0.3..2.5
  deadband: number; // 0..0.2
  autoCenterRate: number; // 0..3.5 (0 = hold trim, >0 = gentle auto-level)
  invertVertical: boolean; // false = upward moves climb
}

export interface ProcessedControlInput {
  pitchAxis: number; // -1..1 (positive = pitch nose up, negative = pitch nose down)
  rollAxis: number; // -1..1 (positive = bank right)
  yawAxis: number; // -1..1 (positive = yaw right)
  verticalAxis?: number; // -1..1 (positive = climb +Y, negative = descend -Y)
  strafeAxis?: number; // -1..1 (positive = move right, negative = move left)
  boostHeld?: boolean; // Enter speed boost
  brakeHeld?: boolean; // S / Shift airbrake to reduce speed for landing
  fireHeld: boolean; // Space fire
}

export interface FlightTelemetry {
  speed: number; // knots
  altitude: number; // feet/altitude readout
  headingDeg: number; // 0..359
  pitchDeg: number;
  rollDeg: number;
  verticalSpeed: number;
  boostActive: boolean;
  boostEnergy: number; // 0..100
  brakeActive: boolean;
  spaceFactor: number; // 0 (surface) -> 1 (deep space)
  inSpace: boolean;
  steerX: number; // -1..1 relative pointer/stick horizontal deflection
  steerY: number; // -1..1 relative pointer/stick vertical deflection
}

export type ActiveWeaponId =
  | 'gun'
  | 'missile'
  | 'rocket'
  | 'bomb'
  | 'heavy_bomb'
  | 'emp'
  | 'flare'
  | 'shield';

export interface WeaponInventoryStatus {
  id: ActiveWeaponId;
  name: string;
  ammo: number;
  maxAmmo: number;
  cooldownRemaining: number;
  cooldownTotal: number;
  isReady: boolean;
}

export interface WeaponStatus {
  ammo: number;
  maxAmmo: number;
  isReloading: boolean;
  reloadProgress: number; // 0..1
  fireRateHz: number;
}

export type ShieldPhase = 'ready' | 'active' | 'cooldown';

export interface ShieldStatus {
  phase: ShieldPhase;
  remainingSec: number;
  maxDurationSec: number;
  cooldownRemainingSec: number;
  cooldownTotalSec: number;
  incomingThreatCount: number;
}

export type EnemyArchetype = 'scout' | 'interceptor' | 'heavy' | 'drone';

export type EnemyCombatState =
  | 'patrol'
  | 'detect'
  | 'pursue'
  | 'position'
  | 'attack'
  | 'evade'
  | 'return_pursuit';

export interface ThreatDirectionIndicator {
  id: string;
  kind: 'enemy_lock' | 'missile' | 'rear_attacker';
  label: string;
  angleRad: number; // 0 = top/ahead, +PI/2 = right, PI = behind, -PI/2 = left
  distance: number;
}

export interface ProgressionStatus {
  level: 1 | 2 | 3;
  tier: DifficultyLevel;
  tierLabel: string; // e.g. 'LEVEL 1 — BEGINNER'
  message: string; // e.g. 'FIRST 10 TARGETS: BEGINNER'
  kills: number;
  killsToNextLevel: number;
  nextLevelThreshold: number | null;
  progressPct: number; // 0..100 within active tier
  overallPct: number; // 0..100 across 0..21+ milestone graph
  levelUpFlash: number; // 0..1 banner intensity on tier upgrade
}

export interface FuelStatus {
  level: number; // 0..100
  max: number;
  lowFuel: boolean;
  criticalFuel: boolean;
  canTakeOff: boolean;
}

export interface LandingStatus {
  inZone: boolean;
  guidanceActive: boolean;
  zoneName: string | null;
  zoneType: LandingZoneType | null;
  suitableSurface: boolean;
  surfaceReason: string;
  altitudeAboveGround: number;
  speedOk: boolean;
  targetSpeedKts: number;
  distanceToZone: number;
  canTouchDown: boolean;
}

export interface ShopItem {
  id: string;
  shopType: ShopType;
  name: string;
  description: string;
  price: number;
  effect: 'heal' | 'fuel' | 'ammo' | 'repair';
  amount: number;
}

export interface InventoryEntry {
  id: string;
  name: string;
  quantity: number;
}

export interface ActiveShopInfo {
  id: string;
  name: string;
  type: ShopType;
  keeperName: string;
}

export interface TargetHudMarker {
  id: string;
  callsign: string;
  archetype: EnemyArchetype;
  combatState: EnemyCombatState;
  screenX: number; // 0..1 viewport normalized
  screenY: number; // 0..1 viewport normalized
  inFront: boolean;
  distance: number;
  hp: number;
  maxHp: number;
  isLocked: boolean;
}

export interface LockedTargetInfo {
  id: string;
  callsign: string;
  archetype: EnemyArchetype;
  distance: number;
  hp: number;
  maxHp: number;
}

export interface HudSnapshot {
  gameState: GameState;
  gameplayPhase: GameplayPhase;
  cameraMode: CameraMode;
  controlMode: ControlMode;
  missionMode: MissionMode;
  worldId: WorldId;
  difficulty: DifficultyLevel;
  progression: ProgressionStatus;
  timeOfDay: TimeOfDayPeriod;
  timeCycleNormalized: number; // 0..1
  score: number;
  bestScore: number;
  credits: number;
  inventory: InventoryEntry[];
  wave: number;
  enemiesRemaining: number;
  enemiesDestroyed: number;
  shotsFired: number;
  shotsHit: number;
  health: number;
  maxHealth: number;
  fuel: FuelStatus;
  landing: LandingStatus;
  interactionPrompt: string | null;
  activeShop: ActiveShopInfo | null;
  purchaseMessage: string | null;
  flight: FlightTelemetry;
  weapon: WeaponStatus;
  activeWeapon: ActiveWeaponId;
  weapons: WeaponInventoryStatus[];
  shield: ShieldStatus;
  lockedTarget: LockedTargetInfo | null;
  targetMarkers: TargetHudMarker[];
  missileWarning: boolean;
  enemyLockWarning: boolean;
  lockingEnemyCallsign: string | null;
  threatIndicators: ThreatDirectionIndicator[];
  hitConfirmFlash: number; // 0..1
  damageFlash: number; // 0..1
  elapsedSec: number;
}

export interface RunSummary {
  score: number;
  bestScore: number;
  wave: number;
  enemiesDestroyed: number;
  accuracyPct: number;
  elapsedSec: number;
  difficulty: DifficultyLevel;
  worldId: WorldId;
  outcome: 'defeat';
}
