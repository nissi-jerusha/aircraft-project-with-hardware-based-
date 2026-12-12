import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CALIBRATION,
  DEFAULT_CONTROLLER_SETTINGS,
  extractSerialLines,
  normalizeAxisAngle,
  parseSerialLine,
  processSerialInput,
} from './serialProtocol';
import {
  combineControlAxes,
  createInitialMotionState,
  DEFAULT_FLIGHT_CONFIG,
  stepAircraftRates,
  stepArrowKeyAxes,
} from './flightPhysics';
import {
  createShieldState,
  createWeaponState,
  segmentIntersectsSphere,
  stepAutomaticShield,
  stepWeaponState,
} from './combatMath';
import {
  computeAtmosphereTransition,
  computeTimeOfDayState,
} from './timeOfDay';
import { getDifficultyConfig } from './enemySystem';
import {
  buildWaveArchetypes,
  computeProgressionState,
  getDifficultyTuning,
  getEnemySpawnOffset,
  stepEnemyCombatState,
} from './progressionMath';
import {
  evaluateLandingZone,
  LANDING_SPEED_THRESHOLD,
  MIN_TAKEOFF_FUEL,
  purchaseShopItem,
  stepCharacterWalk,
  stepFuelState,
  WORLD_LANDING_ZONES,
} from './landingAndEconomyMath';
import {
  applyPointerDelta,
  createInitialPointerState,
  DEFAULT_POINTER_SETTINGS,
  stepPointerSteerDecay,
} from './pointerController';

test('parseSerialLine parses valid ESP32-C3 telemetry and rejects malformed lines', () => {
  const valid = parseSerialLine('PITCH:12.5,ROLL:-25.0,YAW:3.2,FIRE:1', 1000);
  assert.deepEqual(valid, {
    pitch: 12.5,
    roll: -25.0,
    yaw: 3.2,
    fire: true,
    timestamp: 1000,
  });

  const fireZero = parseSerialLine('PITCH:0,ROLL:0,YAW:0,FIRE:0', 1001);
  assert.equal(fireZero?.fire, false);

  assert.equal(parseSerialLine('CORRUPTED_GARBAGE'), null);
  assert.equal(parseSerialLine('PITCH:NaN,ROLL:10,YAW:0,FIRE:0'), null);
  assert.equal(parseSerialLine('PITCH:999,ROLL:10,YAW:0,FIRE:0'), null);
  assert.equal(parseSerialLine('PITCH:5.0'), null);
});

test('extractSerialLines handles split serial chunks safely', () => {
  const first = extractSerialLines('', 'PITCH:10.0,ROLL:-5.');
  assert.deepEqual(first.lines, []);
  assert.equal(first.remainder, 'PITCH:10.0,ROLL:-5.');

  const second = extractSerialLines(
    first.remainder,
    '0,YAW:1.2,FIRE:0\r\nPITCH:12.0,ROLL:-4.0,YAW:1.0,FIRE:1\nPARTIAL',
  );
  assert.deepEqual(second.lines, [
    'PITCH:10.0,ROLL:-5.0,YAW:1.2,FIRE:0',
    'PITCH:12.0,ROLL:-4.0,YAW:1.0,FIRE:1',
  ]);
  assert.equal(second.remainder, 'PARTIAL');
});

test('normalizeAxisAngle applies calibration, deadband, and proportional scaling', () => {
  assert.equal(normalizeAxisAngle(12, 10, 3.5, 35), 0);
  const half = normalizeAxisAngle(20, 0, 5, 35);
  assert.ok(Math.abs(half - 0.5) < 1e-6);
  assert.equal(normalizeAxisAngle(-50, 0, 5, 35), -1);
});

test('processSerialInput smooths sudden angle jumps instead of snapping', () => {
  const prev = { pitchAxis: 0, rollAxis: 0, yawAxis: 0, fireHeld: false };
  const sample = { pitch: 35, roll: -35, yaw: 0, fire: true, timestamp: 10 };
  const stepped = processSerialInput(
    sample,
    prev,
    DEFAULT_CALIBRATION,
    DEFAULT_CONTROLLER_SETTINGS,
    0.016,
  );
  assert.ok(stepped.pitchAxis > 0 && stepped.pitchAxis < 0.7);
  assert.ok(stepped.rollAxis < 0 && stepped.rollAxis > -0.7);
  assert.equal(stepped.fireHeld, true);
});

test('stepAircraftRates coordinates lateral movement, banking, and turning left vs right', () => {
  let rightTurn = createInitialMotionState();
  let leftTurn = createInitialMotionState();
  for (let i = 0; i < 60; i++) {
    // ArrowRight (+1): moves right (+lateralVel), banks right (+rollVel), turns right (-yawVel)
    rightTurn = stepAircraftRates(
      rightTurn,
      {
        pitchAxis: 0,
        rollAxis: 1,
        yawAxis: 0.72,
        verticalAxis: 0,
        strafeAxis: 1,
        boostHeld: false,
        fireHeld: false,
      },
      0,
      -0.25,
      200,
      0.016,
    );
    // ArrowLeft (-1): moves left (-lateralVel), banks left (-rollVel), turns left (+yawVel)
    leftTurn = stepAircraftRates(
      leftTurn,
      {
        pitchAxis: 0,
        rollAxis: -1,
        yawAxis: -0.72,
        verticalAxis: 0,
        strafeAxis: -1,
        boostHeld: false,
        fireHeld: false,
      },
      0,
      0.25,
      200,
      0.016,
    );
  }
  assert.ok(rightTurn.speed <= DEFAULT_FLIGHT_CONFIG.boostMaxSpeed);
  assert.ok(rightTurn.speed >= DEFAULT_FLIGHT_CONFIG.minSpeed);
  assert.ok(rightTurn.lateralVel > 40 && rightTurn.rollVel > 0 && rightTurn.yawVel < 0);
  assert.ok(leftTurn.lateralVel < -40 && leftTurn.rollVel < 0 && leftTurn.yawVel > 0);
});

test('ArrowUp climbs directly (+Y) and ArrowDown descends directly (-Y) without reversing direction', () => {
  let climbMotion = createInitialMotionState();
  let descendMotion = createInitialMotionState();

  for (let i = 0; i < 50; i++) {
    climbMotion = stepAircraftRates(
      climbMotion,
      {
        pitchAxis: 1,
        rollAxis: 0,
        yawAxis: 0,
        verticalAxis: 1,
        strafeAxis: 0,
        boostHeld: false,
        fireHeld: false,
      },
      0.1,
      0,
      220,
      0.016,
    );
    descendMotion = stepAircraftRates(
      descendMotion,
      {
        pitchAxis: -1,
        rollAxis: 0,
        yawAxis: 0,
        verticalAxis: -1,
        strafeAxis: 0,
        boostHeld: false,
        fireHeld: false,
      },
      -0.1,
      0,
      220,
      0.016,
    );
  }

  assert.ok(climbMotion.verticalVel > 55);
  assert.ok(descendMotion.verticalVel < -55);
  assert.ok(climbMotion.speed > 0 && descendMotion.speed > 0);
});

test('Space bar activates temporary speed boost and drains/recharges boost energy smoothly', () => {
  let motion = createInitialMotionState();
  const baseSpeed = motion.speed;

  for (let i = 0; i < 40; i++) {
    motion = stepAircraftRates(
      motion,
      {
        pitchAxis: 0,
        rollAxis: 0,
        yawAxis: 0,
        verticalAxis: 0,
        strafeAxis: 0,
        boostHeld: true,
        fireHeld: false,
      },
      0,
      0,
      220,
      0.016,
    );
  }

  assert.equal(motion.boostActive, true);
  assert.ok(motion.speed > baseSpeed + 50);
  assert.ok(motion.boostEnergy < 1.0);

  // Release Space -> speed settles toward cruise and energy regenerates
  for (let i = 0; i < 60; i++) {
    motion = stepAircraftRates(
      motion,
      {
        pitchAxis: 0,
        rollAxis: 0,
        yawAxis: 0,
        verticalAxis: 0,
        strafeAxis: 0,
        boostHeld: false,
        fireHeld: false,
      },
      0,
      0,
      220,
      0.016,
    );
  }
  assert.equal(motion.boostActive, false);
  assert.ok(motion.speed < DEFAULT_FLIGHT_CONFIG.cruiseSpeed + 25);
});

test('Relative touchpad/mouse steering moves left/right and climbs/descends proportionally without re-entry jumps', () => {
  let ptr = createInitialPointerState();

  // Move right and upward on touchpad -> steerX > 0 (right), steerY > 0 (climb)
  ptr = applyPointerDelta(ptr, 85, -85, DEFAULT_POINTER_SETTINGS);
  assert.ok(ptr.steerX > 0.35 && ptr.steerX < 0.7);
  assert.ok(ptr.steerY > 0.35 && ptr.steerY < 0.7);

  // Move left and downward -> reverses smoothly
  ptr = applyPointerDelta(ptr, -170, 170, DEFAULT_POINTER_SETTINGS);
  assert.ok(ptr.steerX < -0.35);
  assert.ok(ptr.steerY < -0.35);

  // Higher sensitivity scales deflection more strongly
  const highSens = applyPointerDelta(
    createInitialPointerState(),
    60,
    -60,
    { ...DEFAULT_POINTER_SETTINGS, sensitivity: 2.0 },
  );
  const lowSens = applyPointerDelta(
    createInitialPointerState(),
    60,
    -60,
    { ...DEFAULT_POINTER_SETTINGS, sensitivity: 0.5 },
  );
  assert.ok(highSens.steerX > lowSens.steerX * 2);

  // Sudden giant window re-entry jump (> 220px) is ignored cleanly
  const beforeJump = createInitialPointerState();
  const afterJump = applyPointerDelta(
    beforeJump,
    600,
    -500,
    DEFAULT_POINTER_SETTINGS,
  );
  assert.equal(afterJump.steerX, 0);
  assert.equal(afterJump.steerY, 0);

  // Auto-centering gently returns deflection toward neutral when idle
  let decaying = highSens;
  for (let i = 0; i < 60; i++) {
    decaying = stepPointerSteerDecay(decaying, 0.03, DEFAULT_POINTER_SETTINGS);
  }
  assert.ok(Math.abs(decaying.steerX) < 0.12);
  assert.ok(Math.abs(decaying.steerY) < 0.12);
});

test('Simultaneous multi-key flight inputs remain bounded and stabilize when released', () => {
  let motion = createInitialMotionState();
  for (let i = 0; i < 40; i++) {
    motion = stepAircraftRates(
      motion,
      {
        pitchAxis: 1,
        rollAxis: 1,
        yawAxis: 0.72,
        verticalAxis: 1,
        strafeAxis: 1,
        boostHeld: true,
        fireHeld: true,
      },
      0.2,
      -0.3,
      240,
      0.016,
    );
  }
  assert.ok(Number.isFinite(motion.verticalVel) && motion.verticalVel > 50);
  assert.ok(Number.isFinite(motion.lateralVel) && motion.lateralVel > 40);
  assert.ok(motion.boostActive);

  // Release keys near level attitude -> rates decay smoothly toward 0
  for (let i = 0; i < 60; i++) {
    motion = stepAircraftRates(
      motion,
      {
        pitchAxis: 0,
        rollAxis: 0,
        yawAxis: 0,
        verticalAxis: 0,
        strafeAxis: 0,
        boostHeld: false,
        fireHeld: false,
      },
      0,
      0,
      240,
      0.016,
    );
  }
  assert.ok(Math.abs(motion.verticalVel) < 1.0);
  assert.ok(Math.abs(motion.lateralVel) < 1.0);
  assert.ok(Math.abs(motion.pitchVel) < 0.05);
  assert.ok(Math.abs(motion.rollVel) < 0.05);
});

test('Time-of-day cycle and Earth-to-space transitions progress smoothly across all phases', () => {
  const morning = computeTimeOfDayState(0.02);
  const afternoon = computeTimeOfDayState(0.28);
  const evening = computeTimeOfDayState(0.5);
  const sunset = computeTimeOfDayState(0.64);
  const night = computeTimeOfDayState(0.78);

  assert.equal(morning.period, 'Morning');
  assert.equal(afternoon.period, 'Afternoon');
  assert.equal(evening.period, 'Evening');
  assert.equal(sunset.period, 'Sunset');
  assert.equal(night.period, 'Night');
  assert.ok(night.cityLightFactor > 0.9 && night.starOpacity > 0.9);
  assert.ok(afternoon.cityLightFactor < 0.1 && afternoon.sunIntensity > night.sunIntensity);

  assert.equal(computeAtmosphereTransition(200), 0);
  const mid = computeAtmosphereTransition(835);
  assert.ok(mid > 0.2 && mid < 0.8);
  assert.equal(computeAtmosphereTransition(1300), 1);
});

test('Difficulty levels scale enemy speed, hit radius, and attack pressure cleanly', () => {
  const beginner = getDifficultyConfig('beginner');
  const medium = getDifficultyTuning('medium');
  const hard = getDifficultyConfig('hard');

  assert.ok(beginner.speedByArchetype.interceptor < medium.speedByArchetype.interceptor);
  assert.ok(medium.speedByArchetype.interceptor < hard.speedByArchetype.interceptor);
  assert.ok(beginner.hitRadiusByArchetype.interceptor > medium.hitRadiusByArchetype.interceptor);
  assert.ok(
    beginner.fireCooldownByArchetype.interceptor >
      hard.fireCooldownByArchetype.interceptor,
  );
  assert.equal(beginner.allowMissiles, false);
  assert.equal(medium.allowDrones, true);
  assert.equal(hard.allowMissiles, true);
  assert.equal(hard.allowHeavy, true);
});

test('Kill-based progressive difficulty transitions cleanly from Beginner -> Medium -> Hard', () => {
  const lvl1Start = computeProgressionState(0);
  const lvl1End = computeProgressionState(10);
  const lvl2Start = computeProgressionState(11);
  const lvl2End = computeProgressionState(20);
  const lvl3Start = computeProgressionState(21);

  assert.equal(lvl1Start.level, 1);
  assert.equal(lvl1Start.tier, 'beginner');
  assert.equal(lvl1Start.message, 'FIRST 10 TARGETS: BEGINNER');
  assert.equal(lvl1End.level, 1);
  assert.equal(lvl1End.killsToNextLevel, 1);

  assert.equal(lvl2Start.level, 2);
  assert.equal(lvl2Start.tier, 'medium');
  assert.equal(lvl2Start.message, 'NEXT 10 TARGETS: MEDIUM');
  assert.equal(lvl2End.level, 2);
  assert.equal(lvl2End.killsToNextLevel, 1);

  assert.equal(lvl3Start.level, 3);
  assert.equal(lvl3Start.tier, 'hard');
  assert.equal(lvl3Start.message, 'AFTER 20 TARGETS: HARD');
  assert.equal(lvl3Start.killsToNextLevel, 0);

  const beginnerWave = buildWaveArchetypes('beginner', 1);
  assert.ok(beginnerWave.length >= 6);
  assert.ok(buildWaveArchetypes('medium', 2).includes('interceptor'));
  assert.ok(buildWaveArchetypes('hard', 3).includes('heavy'));
  assert.ok(buildWaveArchetypes('hard', 3).includes('drone'));
});

test('stepWeaponState enforces configurable fire rate, stops on release, and auto-reloads on empty', () => {
  let weapon = createWeaponState(10); // 10 Hz => 0.1s cooldown
  const first = stepWeaponState(weapon, true, 0.016);
  assert.equal(first.firedRound, true);
  weapon = first.next;

  const second = stepWeaponState(weapon, true, 0.016);
  assert.equal(second.firedRound, false);

  const third = stepWeaponState(second.next, true, 0.12);
  assert.equal(third.firedRound, true);

  const released = stepWeaponState(third.next, false, 0.25);
  assert.equal(released.firedRound, false);

  const nearEmpty = { ...released.next, ammo: 1, fireCooldownSec: 0 };
  const lastShot = stepWeaponState(nearEmpty, true, 0.016);
  assert.equal(lastShot.firedRound, true);
  assert.equal(lastShot.next.isReloading, true);

  const reloaded = stepWeaponState(lastShot.next, false, 2.0);
  assert.equal(reloaded.next.isReloading, false);
  assert.equal(reloaded.next.ammo, reloaded.next.maxAmmo);
});

test('stepAutomaticShield activates on credible missile threat and respects cooldown', () => {
  const shield = createShieldState();

  const calm = stepAutomaticShield(shield, [{ distance: 120, closingSpeed: 40 }], 0.016);
  assert.equal(calm.justActivated, false);
  assert.equal(calm.status.phase, 'ready');

  const triggered = stepAutomaticShield(
    calm.next,
    [{ distance: 45, closingSpeed: 55 }],
    0.016,
  );
  assert.equal(triggered.justActivated, true);
  assert.equal(triggered.status.phase, 'active');

  const expired = stepAutomaticShield(triggered.next, [], 3.0);
  assert.equal(expired.status.phase, 'cooldown');
  const blocked = stepAutomaticShield(
    expired.next,
    [{ distance: 25, closingSpeed: 60 }],
    0.1,
  );
  assert.equal(blocked.justActivated, false);
  assert.equal(blocked.status.phase, 'cooldown');

  const readyAgain = stepAutomaticShield(blocked.next, [], 8.0);
  assert.equal(readyAgain.status.phase, 'ready');
});

test('segmentIntersectsSphere detects swept projectile collisions accurately', () => {
  assert.equal(segmentIntersectsSphere(0, 0, -10, 0, 0, 10, 0, 0, 0, 2.5), true);
  assert.equal(segmentIntersectsSphere(0, 5, -10, 0, 5, 10, 0, 0, 0, 2.5), false);
});

test('stepFuelState drains fuel faster while boosting, stays zero when landed, and gates takeoff at 5%', () => {
  const grounded = stepFuelState(40, true, false, 10);
  assert.equal(grounded.level, 40);

  const cruising = stepFuelState(50, false, true, 10);
  const boosting = stepFuelState(50, true, true, 10);
  assert.ok(cruising.level < 50);
  assert.ok(boosting.level < cruising.level);

  const low = stepFuelState(24, false, true, 0.1);
  assert.equal(low.lowFuel, true);
  assert.equal(low.criticalFuel, false);
  assert.equal(low.canTakeOff, true);

  const emptyTakeoffBlocked = stepFuelState(MIN_TAKEOFF_FUEL - 1, false, true, 0.1);
  assert.equal(emptyTakeoffBlocked.criticalFuel, true);
  assert.equal(emptyTakeoffBlocked.canTakeOff, false);
});

test('evaluateLandingZone accepts runways/fields at low speed and rejects buildings, mountains, ocean, and overspeed', () => {
  const skybay = WORLD_LANDING_ZONES.find((z) => z.id === 'earth-airport')!;
  const openField = WORLD_LANDING_ZONES.find((z) => z.id === 'earth-open-field')!;

  const flatTerrain = () => 14.4;
  const goodRunway = evaluateLandingZone(
    'earth',
    { x: skybay.x, y: skybay.y + 4, z: skybay.z },
    LANDING_SPEED_THRESHOLD - 12,
    0,
    0,
    flatTerrain,
  );
  assert.equal(goodRunway.inZone, true);
  assert.equal(goodRunway.suitableSurface, true);
  assert.equal(goodRunway.speedOk, true);
  assert.equal(goodRunway.canTouchDown, true);

  const tooFast = evaluateLandingZone(
    'earth',
    { x: openField.x, y: openField.y + 4, z: openField.z },
    LANDING_SPEED_THRESHOLD + 25,
    0,
    0,
    flatTerrain,
  );
  assert.equal(tooFast.inZone, true);
  assert.equal(tooFast.speedOk, false);
  assert.equal(tooFast.canTouchDown, false);

  const cityBuildings = evaluateLandingZone(
    'earth',
    { x: 0, y: 20, z: -300 },
    40,
    0,
    0,
    () => 14,
  );
  assert.equal(cityBuildings.suitableSurface, false);
  assert.equal(cityBuildings.canTouchDown, false);

  const ocean = evaluateLandingZone(
    'earth',
    { x: 700, y: 8, z: 700 },
    40,
    0,
    0,
    () => 0,
  );
  assert.equal(ocean.suitableSurface, false);

  const mountain = evaluateLandingZone(
    'earth',
    { x: 650, y: 124, z: -650 },
    40,
    0,
    0,
    (x, z) => (x === 650 && z === -650 ? 120 : 108),
  );
  assert.equal(mountain.suitableSurface, false);
});

test('purchaseShopItem updates credits, fuel, health, ammo, and inventory and rejects insufficient funds', () => {
  const start = {
    credits: 320,
    health: 55,
    maxHealth: 100,
    fuel: 30,
    ammo: 40,
    maxAmmo: 120,
    inventory: [],
  };

  const snackBuy = purchaseShopItem(start, 'sandwich');
  assert.equal(snackBuy.success, true);
  assert.equal(snackBuy.credits, 295);
  assert.equal(snackBuy.health, 70);
  assert.equal(snackBuy.inventory[0]?.id, 'sandwich');

  const fuelBuy = purchaseShopItem(
    { ...start, credits: snackBuy.credits, health: snackBuy.health, inventory: snackBuy.inventory },
    'fuel_partial',
  );
  assert.equal(fuelBuy.success, true);
  assert.equal(fuelBuy.fuel, 65);

  const ammoBuy = purchaseShopItem(
    { ...start, credits: fuelBuy.credits, fuel: fuelBuy.fuel, inventory: fuelBuy.inventory },
    'ammo_refill',
  );
  assert.equal(ammoBuy.success, true);
  assert.equal(ammoBuy.ammo, 120);

  const broke = purchaseShopItem({ ...start, credits: 5 }, 'burger');
  assert.equal(broke.success, false);
  assert.equal(broke.credits, 5);
});

test('stepCharacterWalk moves smoothly and stops at shop/building AABB colliders', () => {
  const flat = () => 14;
  const wall = [
    { minX: 4, maxX: 12, minZ: -4, maxZ: 4, yMin: 13, yMax: 22 },
  ];

  // Walk right toward wall at x >= 4: push-out keeps x <= 4 - playerRadius (~3.15)
  let pos = { x: 2.5, y: 14, z: 0 };
  for (let i = 0; i < 20; i++) {
    const stepped = stepCharacterWalk(pos, 0, 1, 0, 'earth', wall, null, flat, 0.03);
    pos = { x: stepped.x, y: stepped.y, z: stepped.z };
  }
  assert.ok(pos.x <= 3.3, `Expected collider push-out before wall x=4, got ${pos.x}`);

  // Walk unobstructed forward (-Z)
  const openStep = stepCharacterWalk(
    { x: -10, y: 14, z: 10 },
    1,
    0,
    0,
    'earth',
    wall,
    null,
    flat,
    0.04,
  );
  assert.ok(openStep.z < 10);
  assert.ok(openStep.moveSpeed > 0);
});

test('Dual control combineControlAxes merges mouse and arrow inputs safely within [-1, 1]', () => {
  let ax = 0;
  let ay = 0;
  for (let i = 0; i < 30; i++) {
    const stepped = stepArrowKeyAxes(ax, ay, false, true, true, false, 0.03);
    ax = stepped.arrowX;
    ay = stepped.arrowY;
  }
  assert.ok(ax > 0.85 && ax <= 1);
  assert.ok(ay > 0.85 && ay <= 1);

  const clampedMax = combineControlAxes(0.7, 0.8, ax, ay);
  assert.equal(clampedMax.steerX, 1);
  assert.equal(clampedMax.steerY, 1);

  const opposed = combineControlAxes(-0.6, 0.3, 0.6, -0.3);
  assert.ok(Math.abs(opposed.steerX) < 1e-6);
  assert.ok(Math.abs(opposed.steerY) < 1e-6);

  // Release arrow keys -> decays smoothly back to 0
  for (let i = 0; i < 60; i++) {
    const released = stepArrowKeyAxes(ax, ay, false, false, false, false, 0.03);
    ax = released.arrowX;
    ay = released.arrowY;
  }
  assert.equal(ax, 0);
  assert.equal(ay, 0);
});

test('Enemy 7-state combat AI and multi-directional spawns distribute around player and evade fire', () => {
  const roles = new Set<string>();
  for (let i = 0; i < 4; i++) {
    roles.add(getEnemySpawnOffset(i, 4, 200).role);
  }
  assert.deepEqual([...roles].sort(), ['flank_left', 'flank_right', 'front', 'rear']);

  // patrol -> detect -> pursue -> position -> attack -> evade -> return_pursuit -> pursue
  const s1 = stepEnemyCombatState({
    state: 'patrol',
    stateTimer: 1,
    distance: 700,
    aimDot: 0.2,
    underPlayerFire: false,
    dt: 0.02,
  });
  assert.equal(s1.state, 'detect');

  const s2 = stepEnemyCombatState({
    state: 'detect',
    stateTimer: 0.01,
    distance: 600,
    aimDot: 0.3,
    underPlayerFire: false,
    dt: 0.02,
  });
  assert.equal(s2.state, 'pursue');

  const s3 = stepEnemyCombatState({
    state: 'pursue',
    stateTimer: 1,
    distance: 280,
    aimDot: 0.4,
    underPlayerFire: false,
    dt: 0.02,
  });
  assert.equal(s3.state, 'position');

  const s4 = stepEnemyCombatState({
    state: 'position',
    stateTimer: 1,
    distance: 240,
    aimDot: 0.72,
    underPlayerFire: false,
    dt: 0.02,
  });
  assert.equal(s4.state, 'attack');

  const s5 = stepEnemyCombatState({
    state: 'attack',
    stateTimer: 1.5,
    distance: 210,
    aimDot: 0.85,
    underPlayerFire: true,
    dt: 0.02,
  });
  assert.equal(s5.state, 'evade');

  const s6 = stepEnemyCombatState({
    state: 'evade',
    stateTimer: 0.01,
    distance: 250,
    aimDot: 0.1,
    underPlayerFire: false,
    dt: 0.02,
  });
  assert.equal(s6.state, 'return_pursuit');

  const s7 = stepEnemyCombatState({
    state: 'return_pursuit',
    stateTimer: 0.01,
    distance: 340,
    aimDot: 0.3,
    underPlayerFire: false,
    dt: 0.02,
  });
  assert.equal(s7.state, 'pursue');
});


