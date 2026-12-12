import type {
  DifficultyLevel,
  EnemyArchetype,
  ProgressionStatus,
} from './types';

export interface DifficultyCombatTuning {
  level: 1 | 2 | 3;
  tier: DifficultyLevel;
  label: string;
  speedByArchetype: Record<EnemyArchetype, number>;
  hpByArchetype: Record<EnemyArchetype, number>;
  hitRadiusByArchetype: Record<EnemyArchetype, number>;
  turnRateScale: number;
  fireCooldownByArchetype: Record<EnemyArchetype, number>;
  missileCooldownSec: number;
  gunDamage: number;
  maxSimultaneousAttackers: number;
  frontStandoffDistance: number;
  allowMissiles: boolean;
  allowDrones: boolean;
  allowHeavy: boolean;
}

/**
 * Computes kill-based difficulty progression strictly from confirmed enemy kills:
 * - Kills 0..10  -> LEVEL 1 — BEGINNER  ("FIRST 10 TARGETS: BEGINNER")
 * - Kills 11..20 -> LEVEL 2 — MEDIUM    ("NEXT 10 TARGETS: MEDIUM")
 * - Kills 21+    -> LEVEL 3 — HARD      ("AFTER 20 TARGETS: HARD")
 */
export function computeProgressionState(
  confirmedKills: number,
  levelUpFlash = 0,
): ProgressionStatus {
  const kills = Math.max(0, Math.floor(confirmedKills));
  const overallPct = Math.min(100, Math.round((kills / 21) * 100));

  if (kills <= 10) {
    const nextThreshold = 11;
    return {
      level: 1,
      tier: 'beginner',
      tierLabel: 'LEVEL 1 — BEGINNER',
      message: 'FIRST 10 TARGETS: BEGINNER',
      kills,
      killsToNextLevel: nextThreshold - kills,
      nextLevelThreshold: nextThreshold,
      progressPct: Math.min(100, Math.round((kills / 11) * 100)),
      overallPct,
      levelUpFlash,
    };
  }

  if (kills <= 20) {
    const nextThreshold = 21;
    return {
      level: 2,
      tier: 'medium',
      tierLabel: 'LEVEL 2 — MEDIUM',
      message: 'NEXT 10 TARGETS: MEDIUM',
      kills,
      killsToNextLevel: nextThreshold - kills,
      nextLevelThreshold: nextThreshold,
      progressPct: Math.min(100, Math.round(((kills - 10) / 11) * 100)),
      overallPct,
      levelUpFlash,
    };
  }

  return {
    level: 3,
    tier: 'hard',
    tierLabel: 'LEVEL 3 — HARD',
    message: 'AFTER 20 TARGETS: HARD',
    kills,
    killsToNextLevel: 0,
    nextLevelThreshold: null,
    progressPct: 100,
    overallPct: 100,
    levelUpFlash,
  };
}

/**
 * Progressive, fair combat tuning across the 3 difficulty levels.
 * Never alters player steering sensitivity or controls.
 */
export function getDifficultyTuning(tier: DifficultyLevel): DifficultyCombatTuning {
  if (tier === 'beginner') {
    return {
      level: 1,
      tier: 'beginner',
      label: 'Beginner',
      speedByArchetype: {
        scout: 30,
        interceptor: 38,
        heavy: 28,
        drone: 36,
      },
      hpByArchetype: {
        scout: 44,
        interceptor: 62,
        heavy: 110,
        drone: 32,
      },
      hitRadiusByArchetype: {
        scout: 7.4,
        interceptor: 7.0,
        heavy: 8.6,
        drone: 6.2,
      },
      turnRateScale: 0.58,
      fireCooldownByArchetype: {
        scout: 2.3,
        interceptor: 1.9,
        heavy: 2.2,
        drone: 2.1,
      },
      missileCooldownSec: 16,
      gunDamage: 2,
      maxSimultaneousAttackers: 1,
      frontStandoffDistance: 215,
      allowMissiles: false,
      allowDrones: false,
      allowHeavy: false,
    };
  }

  if (tier === 'medium') {
    return {
      level: 2,
      tier: 'medium',
      label: 'Medium',
      speedByArchetype: {
        scout: 40,
        interceptor: 50,
        heavy: 38,
        drone: 48,
      },
      hpByArchetype: {
        scout: 58,
        interceptor: 82,
        heavy: 135,
        drone: 38,
      },
      hitRadiusByArchetype: {
        scout: 6.4,
        interceptor: 6.2,
        heavy: 8.0,
        drone: 5.5,
      },
      turnRateScale: 0.85,
      fireCooldownByArchetype: {
        scout: 1.35,
        interceptor: 0.95,
        heavy: 1.3,
        drone: 1.15,
      },
      missileCooldownSec: 12.5,
      gunDamage: 3,
      maxSimultaneousAttackers: 2,
      frontStandoffDistance: 185,
      allowMissiles: true,
      allowDrones: true,
      allowHeavy: false,
    };
  }

  return {
    level: 3,
    tier: 'hard',
    label: 'Hard',
    speedByArchetype: {
      scout: 48,
      interceptor: 60,
      heavy: 44,
      drone: 58,
    },
    hpByArchetype: {
      scout: 68,
      interceptor: 98,
      heavy: 160,
      drone: 44,
    },
    hitRadiusByArchetype: {
      scout: 5.8,
      interceptor: 5.6,
      heavy: 7.8,
      drone: 5.0,
    },
    turnRateScale: 1.12,
    fireCooldownByArchetype: {
      scout: 0.95,
      interceptor: 0.65,
      heavy: 0.85,
      drone: 0.72,
    },
    missileCooldownSec: 7.2,
    gunDamage: 4,
    maxSimultaneousAttackers: 3,
    frontStandoffDistance: 165,
    allowMissiles: true,
    allowDrones: true,
    allowHeavy: true,
  };
}

/**
 * Chooses wave composition cleanly for the current kill-based difficulty level.
 */
export function buildWaveArchetypes(
  tier: DifficultyLevel,
  waveNum: number,
): EnemyArchetype[] {
  if (tier === 'beginner') {
    const count = 8 + (waveNum % 2);
    return Array.from({ length: count }, (_, i) =>
      i % 2 === 0 ? 'scout' : 'interceptor',
    );
  }

  if (tier === 'medium') {
    return ['interceptor', 'interceptor', 'scout', 'scout', 'drone', 'drone', 'heavy'];
  }

  return ['heavy', 'heavy', 'interceptor', 'interceptor', 'drone', 'drone', 'drone', 'scout'];
}

export interface EnemySpawnOffset {
  forwardDist: number;
  lateralDist: number;
  verticalDist: number;
  role: 'front' | 'flank_left' | 'flank_right' | 'rear';
}

/**
 * Distributes enemy spawns around the player: front ambushers, left/right flankers,
 * and rear pursuers at varied distances.
 */
export function getEnemySpawnOffset(
  index: number,
  total: number,
  frontStandoff: number,
): EnemySpawnOffset {
  const sector = index % 4;
  if (sector === 0) {
    // Front corridor approach
    const spread = total <= 1 ? 0 : ((index / Math.max(1, total - 1)) - 0.5) * 90;
    return {
      forwardDist: frontStandoff + (index % 2) * 55,
      lateralDist: spread,
      verticalDist: 14 + (index % 3) * 16,
      role: 'front',
    };
  }
  if (sector === 1) {
    // Left flank intercept
    return {
      forwardDist: 55 + (index % 3) * 45,
      lateralDist: -(165 + (index % 2) * 55),
      verticalDist: 22,
      role: 'flank_left',
    };
  }
  if (sector === 2) {
    // Right flank intercept
    return {
      forwardDist: 45 + (index % 3) * 50,
      lateralDist: 165 + (index % 2) * 55,
      verticalDist: -12,
      role: 'flank_right',
    };
  }
  // Rear pursuer approaching from behind
  return {
    forwardDist: -(165 + (index % 2) * 65),
    lateralDist: (index % 2 === 0 ? -1 : 1) * 52,
    verticalDist: 26,
    role: 'rear',
  };
}

export interface EnemyAiTransitionInput {
  state: import('./types').EnemyCombatState;
  stateTimer: number;
  distance: number;
  aimDot: number;
  underPlayerFire: boolean;
  dt: number;
}

export interface EnemyAiTransitionOutput {
  state: import('./types').EnemyCombatState;
  stateTimer: number;
}

/**
 * 7-state enemy combat state machine:
 * 1. patrol -> 2. detect -> 3. pursue -> 4. position -> 5. attack -> 6. evade -> 7. return_pursuit
 */
export function stepEnemyCombatState(
  input: EnemyAiTransitionInput,
): EnemyAiTransitionOutput {
  const dt = Math.max(0, Math.min(0.05, input.dt));
  let { state } = input;
  let timer = Math.max(0, input.stateTimer - dt);

  // Incoming player fire triggers immediate evasive break maneuver
  if (
    input.underPlayerFire &&
    state !== 'evade' &&
    state !== 'patrol' &&
    input.distance < 360
  ) {
    return { state: 'evade', stateTimer: 1.35 };
  }

  switch (state) {
    case 'patrol':
      if (input.distance <= 920) {
        state = 'detect';
        timer = 0.55;
      }
      break;
    case 'detect':
      if (timer <= 0) {
        state = 'pursue';
        timer = 2.6;
      }
      break;
    case 'pursue':
      if (input.distance <= 325) {
        state = 'position';
        timer = 2.1;
      } else if (input.distance > 1100) {
        state = 'patrol';
        timer = 1.5;
      }
      break;
    case 'position':
      if (input.distance > 480) {
        state = 'pursue';
        timer = 2.0;
      } else if (input.aimDot >= 0.58 || timer <= 0) {
        state = 'attack';
        timer = 2.8;
      }
      break;
    case 'attack':
      if (input.distance > 460 || timer <= 0) {
        state = 'return_pursuit';
        timer = 1.1;
      }
      break;
    case 'evade':
      if (timer <= 0) {
        state = 'return_pursuit';
        timer = 1.0;
      }
      break;
    case 'return_pursuit':
      if (timer <= 0) {
        state = 'pursue';
        timer = 2.2;
      }
      break;
  }

  return { state, stateTimer: timer };
}
