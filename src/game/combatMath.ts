import type { ShieldStatus, WeaponStatus } from './types';

export interface WeaponSimulationState {
  ammo: number;
  maxAmmo: number;
  isReloading: boolean;
  reloadTimerSec: number;
  reloadDurationSec: number;
  fireCooldownSec: number;
  fireRateHz: number;
}

export function createWeaponState(fireRateHz = 11): WeaponSimulationState {
  return {
    ammo: 120,
    maxAmmo: 120,
    isReloading: false,
    reloadTimerSec: 0,
    reloadDurationSec: 1.65,
    fireCooldownSec: 0,
    fireRateHz: Math.max(2, Math.min(24, fireRateHz)),
  };
}

/**
 * Advances weapon cooldowns and reload timers; guarantees held fire buttons
 * only fire at the configured fireRateHz and trigger clean reload when empty.
 */
export function stepWeaponState(
  weapon: WeaponSimulationState,
  fireRequested: boolean,
  dt: number,
  fireRateHzOverride?: number,
): { next: WeaponSimulationState; firedRound: boolean } {
  const rate =
    fireRateHzOverride !== undefined
      ? Math.max(2, Math.min(24, fireRateHzOverride))
      : weapon.fireRateHz;

  let { ammo, isReloading, reloadTimerSec, fireCooldownSec } = weapon;
  const { maxAmmo, reloadDurationSec } = weapon;

  fireCooldownSec = Math.max(0, fireCooldownSec - dt);

  if (isReloading) {
    reloadTimerSec += dt;
    if (reloadTimerSec >= reloadDurationSec) {
      isReloading = false;
      reloadTimerSec = 0;
      ammo = maxAmmo;
    }
    return {
      next: {
        ...weapon,
        ammo,
        isReloading,
        reloadTimerSec,
        fireCooldownSec,
        fireRateHz: rate,
      },
      firedRound: false,
    };
  }

  let firedRound = false;
  if (fireRequested && fireCooldownSec <= 0 && ammo > 0) {
    firedRound = true;
    ammo -= 1;
    fireCooldownSec = 1 / rate;
    if (ammo <= 0) {
      ammo = 0;
      isReloading = true;
      reloadTimerSec = 0;
    }
  }

  return {
    next: {
      ...weapon,
      ammo,
      isReloading,
      reloadTimerSec,
      fireCooldownSec,
      fireRateHz: rate,
    },
    firedRound,
  };
}

export function toWeaponStatus(weapon: WeaponSimulationState): WeaponStatus {
  return {
    ammo: weapon.ammo,
    maxAmmo: weapon.maxAmmo,
    isReloading: weapon.isReloading,
    reloadProgress: weapon.isReloading
      ? Math.min(1, weapon.reloadTimerSec / weapon.reloadDurationSec)
      : 1,
    fireRateHz: weapon.fireRateHz,
  };
}

export interface MissileThreatSample {
  distance: number;
  closingSpeed: number; // positive when approaching player
}

export interface ShieldSimulationState {
  phase: 'ready' | 'active' | 'cooldown';
  timerSec: number;
  activeDurationSec: number;
  cooldownDurationSec: number;
  triggerRadius: number;
}

export function createShieldState(): ShieldSimulationState {
  return {
    phase: 'ready',
    timerSec: 0,
    activeDurationSec: 2.6,
    cooldownDurationSec: 7.5,
    triggerRadius: 68,
  };
}

/**
 * Evaluates incoming enemy missiles and automatically triggers a defensive
 * energy shield when a credible threat approaches within triggerRadius.
 */
export function stepAutomaticShield(
  shield: ShieldSimulationState,
  threats: MissileThreatSample[],
  dt: number,
): { next: ShieldSimulationState; status: ShieldStatus; justActivated: boolean } {
  let { phase, timerSec } = shield;
  const { activeDurationSec, cooldownDurationSec, triggerRadius } = shield;

  const credibleThreats = threats.filter(
    (t) => t.distance <= triggerRadius && t.closingSpeed > 10,
  );
  let justActivated = false;

  if (phase === 'active') {
    timerSec -= dt;
    if (timerSec <= 0) {
      phase = 'cooldown';
      timerSec = cooldownDurationSec;
    }
  } else if (phase === 'cooldown') {
    timerSec -= dt;
    if (timerSec <= 0) {
      phase = 'ready';
      timerSec = 0;
    }
  }

  if (phase === 'ready' && credibleThreats.length > 0) {
    phase = 'active';
    timerSec = activeDurationSec;
    justActivated = true;
  }

  return {
    next: { ...shield, phase, timerSec },
    status: {
      phase,
      remainingSec: phase === 'active' ? Math.max(0, timerSec) : 0,
      maxDurationSec: activeDurationSec,
      cooldownRemainingSec: phase === 'cooldown' ? Math.max(0, timerSec) : 0,
      cooldownTotalSec: cooldownDurationSec,
      incomingThreatCount: credibleThreats.length,
    },
    justActivated,
  };
}

/**
 * Continuous swept-segment vs sphere distance check so fast bullets never tunnel through targets.
 */
export function segmentIntersectsSphere(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
): boolean {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const acx = cx - ax;
  const acy = cy - ay;
  const acz = cz - az;
  const abLenSq = abx * abx + aby * aby + abz * abz;

  let t = 0;
  if (abLenSq > 1e-8) {
    t = Math.max(0, Math.min(1, (acx * abx + acy * aby + acz * abz) / abLenSq));
  }

  const closestX = ax + abx * t - cx;
  const closestY = ay + aby * t - cy;
  const closestZ = az + abz * t - cz;
  return closestX * closestX + closestY * closestY + closestZ * closestZ <= radius * radius;
}
