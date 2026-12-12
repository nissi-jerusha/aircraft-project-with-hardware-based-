import type {
  ControllerCalibration,
  ControllerSettings,
  ProcessedControlInput,
  RawSerialSample,
} from './types';

export const DEFAULT_CALIBRATION: ControllerCalibration = {
  pitchOffset: 0,
  rollOffset: 0,
  yawOffset: 0,
};

export const DEFAULT_CONTROLLER_SETTINGS: ControllerSettings = {
  deadbandDeg: 3.5,
  smoothing: 0.38,
  maxAngleDeg: 35,
  fireRateHz: 11,
  invertPitch: false,
};

const MAX_PLAUSIBLE_ANGLE = 180;

/**
 * Parses a single serial protocol line:
 *   PITCH:12.5,ROLL:-25.0,YAW:3.2,FIRE:0
 * Safely ignores malformed lines, NaNs, out-of-range values, or partial fragments.
 */
export function parseSerialLine(
  rawLine: string,
  timestamp = Date.now(),
): RawSerialSample | null {
  if (typeof rawLine !== 'string') return null;
  const trimmed = rawLine.trim();
  if (!trimmed) return null;

  // Check if raw CSV format without colons (e.g. 2.15,-1.40,0 or roll,pitch,btn)
  if (!trimmed.includes(':') && trimmed.includes(',')) {
    const parts = trimmed.split(',').map((p) => Number(p.trim()));
    if (parts.length >= 3 && parts.every((n) => Number.isFinite(n))) {
      const roll = parts[0];
      const pitch = parts[1];
      const yaw = parts[2] ?? 0;
      const fire = (parts[3] ?? parts[2]) >= 1;
      if (Math.abs(roll) <= MAX_PLAUSIBLE_ANGLE && Math.abs(pitch) <= MAX_PLAUSIBLE_ANGLE) {
        return { pitch, roll, yaw, fire, timestamp };
      }
    }
  }

  if (!trimmed.includes('PITCH:') && !trimmed.includes('ROLL:') && !trimmed.includes(',')) {
    return null;
  }

  let pitch: number | null = null;
  let roll: number | null = null;
  let yaw = 0;
  let fire = false;

  const pairs = trimmed.split(',');
  for (const pair of pairs) {
    const colonIdx = pair.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = pair.slice(0, colonIdx).trim().toUpperCase();
    const valStr = pair.slice(colonIdx + 1).trim();
    if (!valStr) continue;

    if (key === 'PITCH' || key === 'ROLL' || key === 'YAW') {
      const num = Number(valStr);
      if (!Number.isFinite(num) || Math.abs(num) > MAX_PLAUSIBLE_ANGLE) {
        return null;
      }
      if (key === 'PITCH') pitch = num;
      else if (key === 'ROLL') roll = num;
      else yaw = num;
    } else if (key === 'FIRE' || key === 'BTN') {
      const num = Number(valStr);
      if (Number.isFinite(num)) {
        fire = num >= 1;
      } else if (valStr.toUpperCase() === 'TRUE') {
        fire = true;
      }
    }
  }

  if (pitch === null || roll === null) {
    return null;
  }

  return { pitch, roll, yaw, fire, timestamp };
}

/**
 * Splits an incoming serial chunk buffer into complete lines plus any trailing incomplete fragment.
 */
export function extractSerialLines(
  accumulatedBuffer: string,
  incomingChunk: string,
): { lines: string[]; remainder: string } {
  const combined = accumulatedBuffer + incomingChunk;
  const parts = combined.split(/\r?\n/);
  const remainder = parts.pop() ?? '';
  const lines = parts.map((l) => l.trim()).filter((l) => l.length > 0);
  // Guard against unbounded buffer growth if stream has no newlines
  const boundedRemainder =
    remainder.length > 512 ? remainder.slice(-256) : remainder;
  return { lines, remainder: boundedRemainder };
}

/**
 * Applies calibration offset, deadband, and proportional scaling to [-1, 1].
 */
export function normalizeAxisAngle(
  rawDeg: number,
  offsetDeg: number,
  deadbandDeg: number,
  maxAngleDeg: number,
): number {
  const centered = rawDeg - offsetDeg;
  const absVal = Math.abs(centered);
  if (absVal <= deadbandDeg) return 0;

  const effectiveSpan = Math.max(5, maxAngleDeg - deadbandDeg);
  const magnitude = Math.min(1, (absVal - deadbandDeg) / effectiveSpan);
  return Math.sign(centered) * magnitude;
}

/**
 * Combines calibration, deadband, smoothing, and optional pitch inversion
 * so the aircraft responds smoothly and proportionally without snapping.
 */
export function processSerialInput(
  sample: RawSerialSample,
  previous: ProcessedControlInput,
  calibration: ControllerCalibration,
  settings: ControllerSettings,
  dt: number,
): ProcessedControlInput {
  const rawPitchAxis =
    normalizeAxisAngle(
      sample.pitch,
      calibration.pitchOffset,
      settings.deadbandDeg,
      settings.maxAngleDeg,
    ) * (settings.invertPitch ? -1 : 1);

  const rawRollAxis = normalizeAxisAngle(
    sample.roll,
    calibration.rollOffset,
    settings.deadbandDeg,
    settings.maxAngleDeg,
  );

  const rawYawAxis = normalizeAxisAngle(
    sample.yaw,
    calibration.yawOffset,
    settings.deadbandDeg,
    settings.maxAngleDeg,
  );

  // Frame-rate-independent smoothing: higher smoothing setting = heavier damping
  const clampedSmooth = Math.max(0, Math.min(0.95, settings.smoothing));
  const responseRate = 28 * (1 - clampedSmooth) + 2;
  const alpha = 1 - Math.exp(-responseRate * Math.max(0.001, dt));

  return {
    pitchAxis: previous.pitchAxis + (rawPitchAxis - previous.pitchAxis) * alpha,
    rollAxis: previous.rollAxis + (rawRollAxis - previous.rollAxis) * alpha,
    yawAxis: previous.yawAxis + (rawYawAxis - previous.yawAxis) * alpha,
    fireHeld: sample.fire,
  };
}
