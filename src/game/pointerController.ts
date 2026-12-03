import type { PointerSettings } from './types';

export interface PointerSteerState {
  rawX: number;
  rawY: number;
  steerX: number;
  steerY: number;
  idleTimeSec: number;
}

export interface PointerControllerSnapshot {
  steer: PointerSteerState;
  settings: PointerSettings;
}

export const DEFAULT_POINTER_SETTINGS: PointerSettings = {
  sensitivity: 1.0,
  deadband: 0.06,
  autoCenterRate: 1.35,
  invertVertical: false,
};

const POINTER_SETTINGS_KEY = 'motion_strike_pointer_settings_v1';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function applyDeadband(raw: number, deadband: number): number {
  const abs = Math.abs(raw);
  if (abs <= deadband) return 0;
  const span = Math.max(0.05, 1 - deadband);
  return Math.sign(raw) * ((abs - deadband) / span);
}

/**
 * Pure relative pointer delta accumulator:
 * - Leftward movement (dx < 0) steers left (-steerX).
 * - Rightward movement (dx > 0) steers right (+steerX).
 * - Upward movement (dy < 0) climbs (+steerY) unless invertVertical is true.
 * - Downward movement (dy > 0) descends (-steerY).
 * - Ignores sudden cursor teleport jumps (> 220px in a single event).
 */
export function applyPointerDelta(
  state: PointerSteerState,
  dx: number,
  dy: number,
  settings: PointerSettings,
): PointerSteerState {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return state;
  if (Math.hypot(dx, dy) > 360) return state;

  const scale = (1 / 170) * clamp(settings.sensitivity, 0.3, 2.5);
  const vertSign = settings.invertVertical ? 1 : -1;

  const rawX = clamp(state.rawX + dx * scale, -1, 1);
  const rawY = clamp(state.rawY + dy * vertSign * scale, -1, 1);

  return {
    rawX,
    rawY,
    steerX: applyDeadband(rawX, settings.deadband),
    steerY: applyDeadband(rawY, settings.deadband),
    idleTimeSec: 0,
  };
}

/**
 * Smoothly auto-levels virtual touchpad deflection after a brief idle pause,
 * keeping touchpads easy to control without getting stuck in an endless turn.
 */
export function stepPointerSteerDecay(
  state: PointerSteerState,
  dt: number,
  settings: PointerSettings,
): PointerSteerState {
  const clampedDt = clamp(dt, 0, 0.05);
  const idleTimeSec = state.idleTimeSec + clampedDt;

  if (idleTimeSec <= 0.16 || settings.autoCenterRate <= 0) {
    return {
      ...state,
      idleTimeSec,
      steerX: applyDeadband(state.rawX, settings.deadband),
      steerY: applyDeadband(state.rawY, settings.deadband),
    };
  }

  const decay = Math.exp(-settings.autoCenterRate * clampedDt);
  const rawX = Math.abs(state.rawX * decay) < 0.002 ? 0 : state.rawX * decay;
  const rawY = Math.abs(state.rawY * decay) < 0.002 ? 0 : state.rawY * decay;

  return {
    rawX,
    rawY,
    steerX: applyDeadband(rawX, settings.deadband),
    steerY: applyDeadband(rawY, settings.deadband),
    idleTimeSec,
  };
}

export function createInitialPointerState(): PointerSteerState {
  return {
    rawX: 0,
    rawY: 0,
    steerX: 0,
    steerY: 0,
    idleTimeSec: 0,
  };
}

type PointerListener = (snap: PointerControllerSnapshot) => void;

export class RelativePointerController {
  private steer: PointerSteerState = createInitialPointerState();
  private settings: PointerSettings = { ...DEFAULT_POINTER_SETTINGS };
  private hasLastPos = false;
  private lastX = 0;
  private lastY = 0;
  private listeners = new Set<PointerListener>();
  private lastNotifyMs = 0;

  constructor() {
    try {
      const saved =
        typeof localStorage !== 'undefined'
          ? localStorage.getItem(POINTER_SETTINGS_KEY)
          : null;
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<PointerSettings>;
        this.settings = {
          sensitivity: clamp(
            typeof parsed.sensitivity === 'number'
              ? parsed.sensitivity
              : DEFAULT_POINTER_SETTINGS.sensitivity,
            0.3,
            2.5,
          ),
          deadband: clamp(
            typeof parsed.deadband === 'number'
              ? parsed.deadband
              : DEFAULT_POINTER_SETTINGS.deadband,
            0,
            0.2,
          ),
          autoCenterRate: clamp(
            typeof parsed.autoCenterRate === 'number'
              ? parsed.autoCenterRate
              : DEFAULT_POINTER_SETTINGS.autoCenterRate,
            0,
            3.5,
          ),
          invertVertical: Boolean(parsed.invertVertical),
        };
      }
    } catch {
      this.settings = { ...DEFAULT_POINTER_SETTINGS };
    }
  }

  public subscribe(listener: PointerListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): PointerControllerSnapshot {
    return {
      steer: { ...this.steer },
      settings: { ...this.settings },
    };
  }

  public getSteer(): PointerSteerState {
    return this.steer;
  }

  public getSettings(): PointerSettings {
    return this.settings;
  }

  public updateSettings(partial: Partial<PointerSettings>): void {
    this.settings = {
      ...this.settings,
      ...partial,
      sensitivity: clamp(
        partial.sensitivity ?? this.settings.sensitivity,
        0.3,
        2.5,
      ),
      deadband: clamp(partial.deadband ?? this.settings.deadband, 0, 0.2),
      autoCenterRate: clamp(
        partial.autoCenterRate ?? this.settings.autoCenterRate,
        0,
        3.5,
      ),
    };
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(POINTER_SETTINGS_KEY, JSON.stringify(this.settings));
      }
    } catch {
      // Ignore storage errors
    }
    this.emit(true);
  }

  public handlePointerMove(
    clientX: number,
    clientY: number,
    movementX?: number,
    movementY?: number,
    useMovementDelta = false,
  ): void {
    let dx = 0;
    let dy = 0;

    if (
      useMovementDelta &&
      typeof movementX === 'number' &&
      typeof movementY === 'number'
    ) {
      dx = movementX;
      dy = movementY;
    } else {
      if (!this.hasLastPos) {
        this.lastX = clientX;
        this.lastY = clientY;
        this.hasLastPos = true;
        return;
      }
      dx = clientX - this.lastX;
      dy = clientY - this.lastY;
      this.lastX = clientX;
      this.lastY = clientY;
    }

    if (dx === 0 && dy === 0) return;
    this.steer = applyPointerDelta(this.steer, dx, dy, this.settings);
    this.emit(false);
  }

  public step(dt: number): PointerSteerState {
    this.steer = stepPointerSteerDecay(this.steer, dt, this.settings);
    return this.steer;
  }

  /**
   * Resets previous pointer coordinates so leaving/re-entering the window never jumps.
   */
  public resetAnchor(): void {
    this.hasLastPos = false;
  }

  /**
   * Immediately neutralizes aircraft steering trim and resets pointer anchor.
   */
  public recenter(): void {
    this.steer = createInitialPointerState();
    this.hasLastPos = false;
    this.emit(true);
  }

  private emit(force: boolean): void {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (!force && now - this.lastNotifyMs < 75) return;
    this.lastNotifyMs = now;
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }
}

export const pointerController = new RelativePointerController();
