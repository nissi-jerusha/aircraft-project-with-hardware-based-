import type { ProcessedControlInput } from './types';

export interface AircraftPhysicsConfig {
  minSpeed: number;
  brakeSpeedMin: number;
  cruiseSpeed: number;
  boostMaxSpeed: number;
  verticalSpeedMax: number;
  lateralSpeedMax: number;
  maxBankRad: number;
  maxPitchTrimRad: number;
  turnYawRateRad: number;
  inertiaDamping: number;
  minAltitude: number;
  maxAltitude: number;
  boostDrainPerSec: number;
  boostRegenPerSec: number;
}

export const DEFAULT_FLIGHT_CONFIG: AircraftPhysicsConfig = {
  minSpeed: 32,
  brakeSpeedMin: 34,
  cruiseSpeed: 96,
  boostMaxSpeed: 195,
  verticalSpeedMax: 78,
  lateralSpeedMax: 68,
  maxBankRad: 0.42,
  maxPitchTrimRad: 0.24,
  turnYawRateRad: 0.68,
  inertiaDamping: 8.5,
  minAltitude: 10,
  maxAltitude: 2250,
  boostDrainPerSec: 0.28,
  boostRegenPerSec: 0.2,
};

export interface AircraftMotionState {
  pitchVel: number;
  rollVel: number;
  yawVel: number;
  verticalVel: number;
  lateralVel: number;
  speed: number;
  boostEnergy: number; // 0..1
  boostActive: boolean;
  brakeActive: boolean;
}

export function createInitialMotionState(
  config: AircraftPhysicsConfig = DEFAULT_FLIGHT_CONFIG,
): AircraftMotionState {
  return {
    pitchVel: 0,
    rollVel: 0,
    yawVel: 0,
    verticalVel: 0,
    lateralVel: 0,
    speed: config.cruiseSpeed,
    boostEnergy: 1.0,
    boostActive: false,
    brakeActive: false,
  };
}

export function stepArrowKeyAxes(
  prevX: number,
  prevY: number,
  leftHeld: boolean,
  rightHeld: boolean,
  upHeld: boolean,
  downHeld: boolean,
  dt: number,
): { arrowX: number; arrowY: number } {
  const clampedDt = Math.min(Math.max(dt, 0.0001), 0.05);
  const targetX = (rightHeld ? 1 : 0) - (leftHeld ? 1 : 0);
  const targetY = (upHeld ? 1 : 0) - (downHeld ? 1 : 0);
  const rate = targetX !== 0 || targetY !== 0 ? 9.0 : 10.5;
  const alpha = 1 - Math.exp(-rate * clampedDt);
  const arrowX = prevX + (targetX - prevX) * alpha;
  const arrowY = prevY + (targetY - prevY) * alpha;
  return {
    arrowX: Math.abs(arrowX) < 0.002 && targetX === 0 ? 0 : arrowX,
    arrowY: Math.abs(arrowY) < 0.002 && targetY === 0 ? 0 : arrowY,
  };
}

export function combineControlAxes(
  pointerX: number,
  pointerY: number,
  arrowX: number,
  arrowY: number,
): { steerX: number; steerY: number } {
  return {
    steerX: Math.max(-1, Math.min(1, pointerX + arrowX)),
    steerY: Math.max(-1, Math.min(1, pointerY + arrowY)),
  };
}

/**
 * Direct, predictable flight kinematics:
 * - Touchpad / mouse + arrow keys vertical drives climb (+Y) / descend (-Y) directly with gentle pitch trim.
 * - Touchpad / mouse + arrow keys horizontal drives lateral movement with natural banking and smooth turning.
 * - Enter activates temporary speed boost while continuing forward flight.
 * - S / Shift deploys airbrake to reduce speed cleanly for runway or platform landings.
 */
export function stepAircraftRates(
  state: AircraftMotionState,
  input: ProcessedControlInput,
  currentPitchRad: number,
  currentRollRad: number,
  altitude: number,
  dt: number,
  config: AircraftPhysicsConfig = DEFAULT_FLIGHT_CONFIG,
): AircraftMotionState {
  const clampedDt = Math.min(Math.max(dt, 0.0001), 0.05);
  const alpha = 1 - Math.exp(-config.inertiaDamping * clampedDt);

  const rawVert =
    input.verticalAxis !== undefined ? input.verticalAxis : input.pitchAxis;
  let verticalAxis = Math.max(-1, Math.min(1, rawVert));

  if (altitude < config.minAltitude + 12 && verticalAxis < 0) {
    verticalAxis *= Math.max(0.2, (altitude - config.minAltitude) / 12);
  } else if (altitude > config.maxAltitude - 80 && verticalAxis > 0) {
    verticalAxis *= Math.max(0, (config.maxAltitude - altitude) / 80);
  }

  const targetVerticalVel = verticalAxis * config.verticalSpeedMax;
  const verticalVel =
    state.verticalVel + (targetVerticalVel - state.verticalVel) * alpha;

  const strafeInput =
    input.strafeAxis !== undefined ? input.strafeAxis : input.rollAxis;
  const horizAxis = Math.max(-1, Math.min(1, strafeInput));
  const targetLateralVel = horizAxis * config.lateralSpeedMax;
  const lateralVel =
    state.lateralVel + (targetLateralVel - state.lateralVel) * alpha;

  const desiredPitchRad = verticalAxis * config.maxPitchTrimRad;
  const targetPitchVel = (desiredPitchRad - currentPitchRad) * 4.8;
  const pitchVel = state.pitchVel + (targetPitchVel - state.pitchVel) * alpha;

  const rollInput = Math.max(-1, Math.min(1, input.rollAxis));
  const desiredRollZ = -rollInput * config.maxBankRad;
  const targetRollVel = -(desiredRollZ - currentRollRad) * 6.0;
  const rollVel = state.rollVel + (targetRollVel - state.rollVel) * alpha;

  const yawInput = Math.max(-1, Math.min(1, input.yawAxis));
  const targetYawVel =
    -yawInput * config.turnYawRateRad + Math.sin(currentRollRad) * 0.42;
  const yawVel = state.yawVel + (targetYawVel - state.yawVel) * alpha;

  let boostEnergy = state.boostEnergy;
  let boostActive = false;
  const brakeActive = Boolean(input.brakeHeld) && !input.boostHeld;

  if (input.boostHeld && boostEnergy > 0.03) {
    boostActive = true;
    boostEnergy = Math.max(0, boostEnergy - config.boostDrainPerSec * clampedDt);
  } else {
    boostEnergy = Math.min(1, boostEnergy + config.boostRegenPerSec * clampedDt);
  }

  const targetSpeed = boostActive
    ? config.boostMaxSpeed
    : brakeActive
      ? config.brakeSpeedMin
      : config.cruiseSpeed;
  const speedRate = boostActive ? 4.8 : brakeActive ? 4.4 : 2.6;
  const speedAlpha = 1 - Math.exp(-speedRate * clampedDt);
  const nextSpeed = Math.max(
    config.minSpeed,
    Math.min(
      config.boostMaxSpeed,
      state.speed + (targetSpeed - state.speed) * speedAlpha,
    ),
  );

  return {
    pitchVel,
    rollVel,
    yawVel,
    verticalVel,
    lateralVel,
    speed: nextSpeed,
    boostEnergy,
    boostActive,
    brakeActive,
  };
}
