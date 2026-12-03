import type { TimeOfDayPeriod } from './types';

export interface TimeOfDayVisualState {
  cycle: number; // 0..1
  period: TimeOfDayPeriod;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  sunColorHex: number;
  sunIntensity: number;
  moonIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  skyTopHex: number;
  horizonHex: number;
  cloudColorHex: number;
  starOpacity: number;
  cityLightFactor: number; // 0 (day) -> 1 (night)
  fogDensity: number;
  turbidity: number;
  rayleigh: number;
}

interface Keyframe {
  t: number;
  sunEl: number;
  sunAz: number;
  sunColor: [number, number, number];
  sunInt: number;
  moonInt: number;
  hemiSky: [number, number, number];
  hemiGround: [number, number, number];
  hemiInt: number;
  skyTop: [number, number, number];
  horizon: [number, number, number];
  cloud: [number, number, number];
  stars: number;
  cityLight: number;
  fog: number;
  turbidity: number;
  rayleigh: number;
}

const KEYFRAMES: Keyframe[] = [
  // 0.00 - Morning sunrise (warm amber/coral low sun)
  {
    t: 0.0,
    sunEl: 11,
    sunAz: 95,
    sunColor: [1.0, 0.72, 0.44],
    sunInt: 1.75,
    moonInt: 0.05,
    hemiSky: [0.68, 0.78, 0.96],
    hemiGround: [0.24, 0.22, 0.28],
    hemiInt: 0.78,
    skyTop: [0.26, 0.48, 0.82],
    horizon: [0.96, 0.72, 0.56],
    cloud: [1.0, 0.88, 0.78],
    stars: 0.05,
    cityLight: 0.28,
    fog: 0.00038,
    turbidity: 4.8,
    rayleigh: 1.45,
  },
  // 0.28 - Bright Afternoon (crisp azure sky & crisp shadows)
  {
    t: 0.28,
    sunEl: 48,
    sunAz: 150,
    sunColor: [1.0, 0.95, 0.86],
    sunInt: 2.35,
    moonInt: 0.0,
    hemiSky: [0.64, 0.84, 1.0],
    hemiGround: [0.12, 0.22, 0.34],
    hemiInt: 0.9,
    skyTop: [0.22, 0.55, 0.92],
    horizon: [0.56, 0.79, 0.95],
    cloud: [1.0, 1.0, 1.0],
    stars: 0.0,
    cityLight: 0.0,
    fog: 0.0003,
    turbidity: 2.2,
    rayleigh: 0.85,
  },
  // 0.50 - Golden Evening (warm golden-orange & pink sky)
  {
    t: 0.5,
    sunEl: 16,
    sunAz: 225,
    sunColor: [1.0, 0.66, 0.38],
    sunInt: 1.9,
    moonInt: 0.04,
    hemiSky: [0.76, 0.6, 0.78],
    hemiGround: [0.22, 0.16, 0.24],
    hemiInt: 0.72,
    skyTop: [0.28, 0.34, 0.66],
    horizon: [0.97, 0.58, 0.44],
    cloud: [1.0, 0.76, 0.66],
    stars: 0.1,
    cityLight: 0.42,
    fog: 0.00037,
    turbidity: 6.2,
    rayleigh: 2.1,
  },
  // 0.64 - Sunset (vivid crimson-orange & violet dusk)
  {
    t: 0.64,
    sunEl: 2.5,
    sunAz: 258,
    sunColor: [0.98, 0.42, 0.28],
    sunInt: 1.15,
    moonInt: 0.24,
    hemiSky: [0.38, 0.3, 0.55],
    hemiGround: [0.1, 0.08, 0.16],
    hemiInt: 0.56,
    skyTop: [0.11, 0.15, 0.36],
    horizon: [0.85, 0.39, 0.42],
    cloud: [0.82, 0.48, 0.52],
    stars: 0.55,
    cityLight: 0.85,
    fog: 0.0004,
    turbidity: 7.5,
    rayleigh: 2.6,
  },
  // 0.78 - Deep Night (stars, glowing moon, illuminated city)
  {
    t: 0.78,
    sunEl: -18,
    sunAz: 290,
    sunColor: [0.42, 0.54, 0.82],
    sunInt: 0.15,
    moonInt: 0.92,
    hemiSky: [0.14, 0.22, 0.42],
    hemiGround: [0.05, 0.07, 0.13],
    hemiInt: 0.58,
    skyTop: [0.02, 0.04, 0.11],
    horizon: [0.06, 0.1, 0.22],
    cloud: [0.24, 0.3, 0.44],
    stars: 1.0,
    cityLight: 1.0,
    fog: 0.00033,
    turbidity: 2.0,
    rayleigh: 0.6,
  },
  // 0.92 - Pre-dawn fading back into Morning Sunrise
  {
    t: 0.92,
    sunEl: -4,
    sunAz: 72,
    sunColor: [0.78, 0.52, 0.46],
    sunInt: 0.55,
    moonInt: 0.42,
    hemiSky: [0.28, 0.36, 0.58],
    hemiGround: [0.09, 0.1, 0.16],
    hemiInt: 0.62,
    skyTop: [0.09, 0.18, 0.42],
    horizon: [0.58, 0.45, 0.52],
    cloud: [0.64, 0.54, 0.62],
    stars: 0.45,
    cityLight: 0.72,
    fog: 0.00038,
    turbidity: 4.0,
    rayleigh: 1.3,
  },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function rgbToHex(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): number {
  const r = Math.round(lerp(a[0], b[0], t) * 255);
  const g = Math.round(lerp(a[1], b[1], t) * 255);
  const bl = Math.round(lerp(a[2], b[2], t) * 255);
  return ((r & 0xff) << 16) | ((g & 0xff) << 8) | (bl & 0xff);
}

export function classifyTimeOfDayPeriod(cycle: number): TimeOfDayPeriod {
  const c = ((cycle % 1) + 1) % 1;
  if (c < 0.16 || c >= 0.93) return 'Morning';
  if (c < 0.44) return 'Afternoon';
  if (c < 0.59) return 'Evening';
  if (c < 0.71) return 'Sunset';
  return 'Night';
}

export function computeTimeOfDayState(cycleRaw: number): TimeOfDayVisualState {
  const cycle = ((cycleRaw % 1) + 1) % 1;

  let k0 = KEYFRAMES[KEYFRAMES.length - 1];
  let k1 = KEYFRAMES[0];
  let spanStart = k0.t - 1;
  let spanEnd = k1.t;

  for (let i = 0; i < KEYFRAMES.length; i++) {
    const curr = KEYFRAMES[i];
    const next = KEYFRAMES[(i + 1) % KEYFRAMES.length];
    const nextT = i === KEYFRAMES.length - 1 ? 1.0 : next.t;
    if (cycle >= curr.t && cycle <= nextT) {
      k0 = curr;
      k1 = next;
      spanStart = curr.t;
      spanEnd = nextT;
      break;
    }
  }

  const rawT =
    spanEnd > spanStart ? (cycle - spanStart) / (spanEnd - spanStart) : 0;
  const smoothT = rawT * rawT * (3 - 2 * rawT);

  // Shortest angular blend for sun azimuth
  let azDiff = k1.sunAz - k0.sunAz;
  if (azDiff > 180) azDiff -= 360;
  if (azDiff < -180) azDiff += 360;

  return {
    cycle,
    period: classifyTimeOfDayPeriod(cycle),
    sunElevationDeg: lerp(k0.sunEl, k1.sunEl, smoothT),
    sunAzimuthDeg: k0.sunAz + azDiff * smoothT,
    sunColorHex: rgbToHex(k0.sunColor, k1.sunColor, smoothT),
    sunIntensity: lerp(k0.sunInt, k1.sunInt, smoothT),
    moonIntensity: lerp(k0.moonInt, k1.moonInt, smoothT),
    hemiSkyHex: rgbToHex(k0.hemiSky, k1.hemiSky, smoothT),
    hemiGroundHex: rgbToHex(k0.hemiGround, k1.hemiGround, smoothT),
    hemiIntensity: lerp(k0.hemiInt, k1.hemiInt, smoothT),
    skyTopHex: rgbToHex(k0.skyTop, k1.skyTop, smoothT),
    horizonHex: rgbToHex(k0.horizon, k1.horizon, smoothT),
    cloudColorHex: rgbToHex(k0.cloud, k1.cloud, smoothT),
    starOpacity: lerp(k0.stars, k1.stars, smoothT),
    cityLightFactor: lerp(k0.cityLight, k1.cityLight, smoothT),
    fogDensity: lerp(k0.fog, k1.fog, smoothT),
    turbidity: lerp(k0.turbidity, k1.turbidity, smoothT),
    rayleigh: lerp(k0.rayleigh, k1.rayleigh, smoothT),
  };
}

/**
 * Computes smooth 0..1 transition from Earth's lower atmosphere into outer space.
 * 0 = Earth surface / cloud deck (altitude <= 520)
 * 1 = Full deep outer space with Earth visible below (altitude >= 1150)
 */
export function computeAtmosphereTransition(altitudeY: number): number {
  const startAlt = 520;
  const endAlt = 1150;
  const u = Math.max(0, Math.min(1, (altitudeY - startAlt) / (endAlt - startAlt)));
  return u * u * (3 - 2 * u);
}
