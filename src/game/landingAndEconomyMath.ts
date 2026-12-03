import type {
  FuelStatus,
  InventoryEntry,
  LandingStatus,
  LandingZoneType,
  ShopItem,
  ShopType,
  WorldId,
} from './types';

export interface LandingZoneSpec {
  id: string;
  worldId: WorldId;
  name: string;
  type: LandingZoneType;
  x: number;
  z: number;
  y: number;
  halfW: number;
  halfL: number;
  shape: 'rect' | 'circle';
  radius?: number;
}

export interface ShopNodeSpec {
  id: string;
  worldId: WorldId;
  name: string;
  type: ShopType;
  keeperName: string;
  x: number;
  y: number;
  z: number;
  interactRadius: number;
}

export interface WalkColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yMin: number;
  yMax: number;
}

export interface WalkableDeckSpec {
  worldId: WorldId;
  y: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  shape: 'rect' | 'circle';
  cx?: number;
  cz?: number;
  radius?: number;
}

export const WORLD_LANDING_ZONES: LandingZoneSpec[] = [
  // World 1: Earth
  {
    id: 'earth-airport',
    worldId: 'earth',
    name: 'Skybay International Runway',
    type: 'airport_runway',
    x: 20,
    z: 85,
    y: 14.4,
    halfW: 38,
    halfL: 138,
    shape: 'rect',
  },
  {
    id: 'earth-west-strip',
    worldId: 'earth',
    name: 'Coastal Airstrip',
    type: 'landing_strip',
    x: -440,
    z: 120,
    y: 14.4,
    halfW: 26,
    halfL: 98,
    shape: 'rect',
  },
  {
    id: 'earth-open-field',
    worldId: 'earth',
    name: 'Harborview Open Field',
    type: 'open_field',
    x: -185,
    z: 95,
    y: 14.4,
    halfW: 52,
    halfL: 88,
    shape: 'rect',
  },
  {
    id: 'earth-skyport',
    worldId: 'earth',
    name: 'Apex Skyport Platform',
    type: 'futuristic_platform',
    x: 0,
    z: -875,
    y: 68.4,
    halfW: 56,
    halfL: 56,
    shape: 'circle',
    radius: 56,
  },
  // World 2: Alien Planet
  {
    id: 'alien-platform',
    worldId: 'alien',
    name: 'Xylar Horizon Platform',
    type: 'futuristic_platform',
    x: 0,
    z: -180,
    y: 22.4,
    halfW: 62,
    halfL: 62,
    shape: 'circle',
    radius: 62,
  },
  {
    id: 'alien-salt-flats',
    worldId: 'alien',
    name: 'Obsidian Flat Basin',
    type: 'flat_terrain',
    x: -360,
    z: 120,
    y: 12.2,
    halfW: 72,
    halfL: 95,
    shape: 'rect',
  },
  // World 3: Outer Space
  {
    id: 'space-dock-alpha',
    worldId: 'space',
    name: 'Orbital Dock Alpha',
    type: 'futuristic_platform',
    x: 0,
    z: -160,
    y: 150.4,
    halfW: 64,
    halfL: 64,
    shape: 'circle',
    radius: 64,
  },
  {
    id: 'space-deck-bravo',
    worldId: 'space',
    name: 'Research Landing Deck',
    type: 'landing_strip',
    x: 280,
    z: -420,
    y: 162.4,
    halfW: 36,
    halfL: 88,
    shape: 'rect',
  },
];

export const WALKABLE_DECKS: WalkableDeckSpec[] = [
  // Earth Airport + Apron + Open Field unified deck
  {
    worldId: 'earth',
    y: 14.0,
    minX: -250,
    maxX: 255,
    minZ: -80,
    maxZ: 240,
    shape: 'rect',
  },
  // Earth West Coastal Airstrip deck
  {
    worldId: 'earth',
    y: 14.0,
    minX: -515,
    maxX: -365,
    minZ: 10,
    maxZ: 230,
    shape: 'rect',
  },
  // Earth Futuristic Skyport deck
  {
    worldId: 'earth',
    y: 68.0,
    minX: -58,
    maxX: 58,
    minZ: -933,
    maxZ: -817,
    shape: 'circle',
    cx: 0,
    cz: -875,
    radius: 58,
  },
  // Alien Planet Platform
  {
    worldId: 'alien',
    y: 22.0,
    minX: -66,
    maxX: 66,
    minZ: -246,
    maxZ: -114,
    shape: 'circle',
    cx: 0,
    cz: -180,
    radius: 64,
  },
  // Alien Salt Flats
  {
    worldId: 'alien',
    y: 12.0,
    minX: -460,
    maxX: -260,
    minZ: 15,
    maxZ: 225,
    shape: 'rect',
  },
  // Outer Space Orbital Dock Alpha
  {
    worldId: 'space',
    y: 150.0,
    minX: -66,
    maxX: 66,
    minZ: -226,
    maxZ: -94,
    shape: 'circle',
    cx: 0,
    cz: -160,
    radius: 65,
  },
  // Outer Space Deck Bravo
  {
    worldId: 'space',
    y: 162.0,
    minX: 240,
    maxX: 320,
    minZ: -512,
    maxZ: -328,
    shape: 'rect',
  },
];

export const SHOP_CATALOG: ShopItem[] = [
  // Snack shop products
  {
    id: 'sandwich',
    shopType: 'snack',
    name: 'Sandwich',
    description: 'Fresh club sandwich · restores +15 pilot stamina / hull',
    price: 25,
    effect: 'heal',
    amount: 15,
  },
  {
    id: 'burger',
    shopType: 'snack',
    name: 'Burger',
    description: 'Chargrilled squadron burger · restores +22 hull / stamina',
    price: 35,
    effect: 'heal',
    amount: 22,
  },
  {
    id: 'water',
    shopType: 'snack',
    name: 'Water',
    description: 'Chilled alpine spring water · restores +8 stamina',
    price: 10,
    effect: 'heal',
    amount: 8,
  },
  {
    id: 'juice',
    shopType: 'snack',
    name: 'Juice',
    description: 'Citrus flight electrolyte juice · restores +12 stamina',
    price: 15,
    effect: 'heal',
    amount: 12,
  },
  {
    id: 'snacks',
    shopType: 'snack',
    name: 'Snacks',
    description: 'Spiced pilot ration pack · restores +10 stamina',
    price: 18,
    effect: 'heal',
    amount: 10,
  },
  // Convenience store products
  {
    id: 'energy_ration',
    shopType: 'convenience',
    name: 'Flight Ration Box',
    description: 'Compact meal & vitamin pack · restores +25 stamina',
    price: 32,
    effect: 'heal',
    amount: 25,
  },
  {
    id: 'first_aid',
    shopType: 'convenience',
    name: 'Emergency Medkit',
    description: 'Field trauma & cockpit kit · restores +40 HP',
    price: 55,
    effect: 'heal',
    amount: 40,
  },
  {
    id: 'conv_water',
    shopType: 'convenience',
    name: 'Bottled Water',
    description: 'Hydration pack · restores +10 stamina',
    price: 12,
    effect: 'heal',
    amount: 10,
  },
  {
    id: 'conv_snacks',
    shopType: 'convenience',
    name: 'Energy Snacks',
    description: 'Trail mix & protein bar · restores +14 stamina',
    price: 20,
    effect: 'heal',
    amount: 14,
  },
  // Petrol / Fuel station products
  {
    id: 'fuel_partial',
    shopType: 'fuel',
    name: 'Aircraft Fuel (+35%)',
    description: 'High-octane JP-8 jet fuel top-up (+35% tank)',
    price: 40,
    effect: 'fuel',
    amount: 35,
  },
  {
    id: 'fuel_full',
    shopType: 'fuel',
    name: 'Full Refueling Service',
    description: 'Complete tank pressurized refuel to 100%',
    price: 85,
    effect: 'fuel',
    amount: 100,
  },
  // Aircraft service station products
  {
    id: 'aircraft_repair',
    shopType: 'service',
    name: 'Aircraft Repair (+45% Hull)',
    description: 'Composite airframe & thruster repair (+45 HP)',
    price: 55,
    effect: 'repair',
    amount: 45,
  },
  {
    id: 'health_restoration',
    shopType: 'service',
    name: 'Full Health Restoration (100%)',
    description: 'Complete armor & life-support restoration to 100%',
    price: 105,
    effect: 'repair',
    amount: 100,
  },
  {
    id: 'ammo_refill',
    shopType: 'service',
    name: 'Ammunition Refill (Full)',
    description: 'Restock 20mm Vulcan cannon drums to 100%',
    price: 35,
    effect: 'ammo',
    amount: 120,
  },
];

export const LANDING_SPEED_THRESHOLD = 58; // ~244 KTS internal speed units (cruise is 96, airbrake drops to 34)
export const MIN_TAKEOFF_FUEL = 5;

export function getShopItemsForType(shopType: ShopType): ShopItem[] {
  return SHOP_CATALOG.filter((item) => item.shopType === shopType);
}

export function stepFuelState(
  currentFuel: number,
  boostActive: boolean,
  isAirborne: boolean,
  dt: number,
): FuelStatus {
  const drainRate = !isAirborne ? 0 : boostActive ? 1.05 : 0.38;
  const level = Math.max(0, Math.min(100, currentFuel - drainRate * dt));
  return {
    level,
    max: 100,
    lowFuel: level <= 25,
    criticalFuel: level <= 10,
    canTakeOff: level >= MIN_TAKEOFF_FUEL,
  };
}

export interface PurchaseResult {
  success: boolean;
  message: string;
  credits: number;
  health: number;
  fuel: number;
  ammo: number;
  inventory: InventoryEntry[];
}

export function purchaseShopItem(
  state: {
    credits: number;
    health: number;
    maxHealth: number;
    fuel: number;
    ammo: number;
    maxAmmo: number;
    inventory: InventoryEntry[];
  },
  itemId: string,
): PurchaseResult {
  const item = SHOP_CATALOG.find((i) => i.id === itemId);
  if (!item) {
    return {
      success: false,
      message: 'Item unavailable.',
      credits: state.credits,
      health: state.health,
      fuel: state.fuel,
      ammo: state.ammo,
      inventory: state.inventory,
    };
  }

  if (state.credits < item.price) {
    return {
      success: false,
      message: `Insufficient credits (${item.price} CR needed).`,
      credits: state.credits,
      health: state.health,
      fuel: state.fuel,
      ammo: state.ammo,
      inventory: state.inventory,
    };
  }

  let nextHealth = state.health;
  let nextFuel = state.fuel;
  let nextAmmo = state.ammo;

  if (item.effect === 'heal' || item.effect === 'repair') {
    if (state.health >= state.maxHealth && item.effect === 'repair') {
      return {
        success: false,
        message: 'Hull integrity already at 100%.',
        credits: state.credits,
        health: state.health,
        fuel: state.fuel,
        ammo: state.ammo,
        inventory: state.inventory,
      };
    }
    nextHealth = Math.min(state.maxHealth, state.health + item.amount);
  } else if (item.effect === 'fuel') {
    if (state.fuel >= 99.5) {
      return {
        success: false,
        message: 'Fuel tank is already full.',
        credits: state.credits,
        health: state.health,
        fuel: state.fuel,
        ammo: state.ammo,
        inventory: state.inventory,
      };
    }
    nextFuel = Math.min(100, state.fuel + item.amount);
  } else if (item.effect === 'ammo') {
    if (state.ammo >= state.maxAmmo) {
      return {
        success: false,
        message: '20mm Vulcan magazine is already full.',
        credits: state.credits,
        health: state.health,
        fuel: state.fuel,
        ammo: state.ammo,
        inventory: state.inventory,
      };
    }
    nextAmmo = state.maxAmmo;
  }

  const nextCredits = state.credits - item.price;
  const nextInventory = state.inventory.map((e) => ({ ...e }));
  const existing = nextInventory.find((e) => e.id === item.id);
  if (existing) {
    existing.quantity += 1;
  } else {
    nextInventory.push({ id: item.id, name: item.name, quantity: 1 });
  }

  return {
    success: true,
    message: `Purchased ${item.name} (-${item.price} CR)`,
    credits: nextCredits,
    health: nextHealth,
    fuel: nextFuel,
    ammo: nextAmmo,
    inventory: nextInventory,
  };
}

export function distanceToLandingZone(
  zone: LandingZoneSpec,
  x: number,
  z: number,
): number {
  if (zone.shape === 'circle') {
    const d = Math.hypot(x - zone.x, z - zone.z);
    return Math.max(0, d - (zone.radius ?? zone.halfW));
  }
  const dx = Math.max(0, Math.abs(x - zone.x) - zone.halfW);
  const dz = Math.max(0, Math.abs(z - zone.z) - zone.halfL);
  return Math.hypot(dx, dz);
}

/**
 * Evaluates whether the player's current position, surface, altitude, and speed
 * qualify for landing approach guidance and touchdown.
 */
export function evaluateLandingZone(
  worldId: WorldId,
  pos: { x: number; y: number; z: number },
  speed: number,
  pitchRad: number,
  rollRad: number,
  terrainHeightAt: (x: number, z: number) => number,
): LandingStatus {
  const zones = WORLD_LANDING_ZONES.filter((z) => z.worldId === worldId);
  let nearest: LandingZoneSpec | null = null;
  let nearestDist = Infinity;

  for (const z of zones) {
    const edgeDist = distanceToLandingZone(z, pos.x, pos.z);
    if (edgeDist < nearestDist) {
      nearestDist = edgeDist;
      nearest = z;
    }
  }

  const inZone = nearest !== null && nearestDist <= 1.5;
  const surfaceY = inZone && nearest ? nearest.y : terrainHeightAt(pos.x, pos.z);
  const agl = Math.max(0, pos.y - surfaceY);
  const speedOk = speed <= LANDING_SPEED_THRESHOLD;
  const attitudeOk = Math.abs(pitchRad) <= 0.28 && Math.abs(rollRad) <= 0.32;

  // Check flat terrain suitability outside designated strips (reject buildings, mountains, ocean)
  let suitableSurface = inZone;
  let surfaceReason = nearest
    ? `ALIGNED: ${nearest.name.toUpperCase()}`
    : 'NO LANDING ZONE';

  if (!inZone) {
    if (worldId === 'space') {
      suitableSurface = false;
      surfaceReason = 'OPEN SPACE — APPROACH ORBITAL PLATFORM';
    } else if (surfaceY <= 2.5) {
      suitableSurface = false;
      surfaceReason = 'UNSUITABLE: OPEN OCEAN / WATER';
    } else if (
      worldId === 'earth' &&
      pos.x > -395 &&
      pos.x < 395 &&
      pos.z > -745 &&
      pos.z < -85
    ) {
      suitableSurface = false;
      surfaceReason = 'UNSUITABLE: CITY BUILDINGS';
    } else {
      // Sample terrain slope in 4 cardinal directions
      const sN = terrainHeightAt(pos.x, pos.z - 14);
      const sS = terrainHeightAt(pos.x, pos.z + 14);
      const sE = terrainHeightAt(pos.x + 14, pos.z);
      const sW = terrainHeightAt(pos.x - 14, pos.z);
      const maxDelta = Math.max(
        Math.abs(sN - surfaceY),
        Math.abs(sS - surfaceY),
        Math.abs(sE - surfaceY),
        Math.abs(sW - surfaceY),
      );
      if (surfaceY > 75 || maxDelta > 2.2) {
        suitableSurface = false;
        surfaceReason = 'UNSUITABLE: MOUNTAIN / STEEP TERRAIN';
      } else {
        suitableSurface = true;
        surfaceReason = 'FLAT OPEN TERRAIN SUITABLE';
      }
    }
  }

  const guidanceActive =
    (nearestDist < 280 && agl < 130) || (suitableSurface && agl < 52);

  const canTouchDown =
    suitableSurface && agl <= 11.5 && speedOk && attitudeOk;

  return {
    inZone,
    guidanceActive,
    zoneName: nearest ? nearest.name : null,
    zoneType: nearest ? nearest.type : suitableSurface ? 'flat_terrain' : null,
    suitableSurface,
    surfaceReason,
    altitudeAboveGround: Math.round(agl),
    speedOk,
    targetSpeedKts: Math.round(LANDING_SPEED_THRESHOLD * 4.2),
    distanceToZone: Math.round(nearestDist),
    canTouchDown,
  };
}

/**
 * Resolves smooth third-person character walking movement with building/vehicle AABB
 * collision push-out and walkable deck boundary clamping.
 */
export function stepCharacterWalk(
  pos: { x: number; y: number; z: number },
  moveForward: number,
  moveRight: number,
  facingRad: number,
  worldId: WorldId,
  colliders: WalkColliderBox[],
  aircraftBox: { x: number; z: number; radius: number } | null,
  terrainHeightAt: (x: number, z: number) => number,
  dt: number,
): { x: number; y: number; z: number; moveSpeed: number } {
  const walkSpeed = 16.5;
  const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);

  const mag = Math.hypot(moveForward, moveRight);
  const normF = mag > 1 ? moveForward / mag : moveForward;
  const normR = mag > 1 ? moveRight / mag : moveRight;

  // Forward direction in XZ from facingRad (0 = -Z)
  const sinY = Math.sin(facingRad);
  const cosY = Math.cos(facingRad);
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  let nx = pos.x + (fwdX * normF + rightX * normR) * walkSpeed * clampedDt;
  let nz = pos.z + (fwdZ * normF + rightZ * normR) * walkSpeed * clampedDt;
  const playerRadius = 0.85;

  // Resolve against static building / kiosk / pump AABB colliders
  for (const c of colliders) {
    if (pos.y > c.yMax + 2 || pos.y + 2 < c.yMin) continue;
    const closestX = Math.max(c.minX, Math.min(nx, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(nz, c.maxZ));
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < playerRadius * playerRadius) {
      if (distSq > 0.0001) {
        const d = Math.sqrt(distSq);
        const push = playerRadius - d;
        nx += (dx / d) * push;
        nz += (dz / d) * push;
      } else {
        nx = pos.x;
        nz = pos.z;
      }
    }
  }

  // Push gently around parked aircraft fuselage center
  if (aircraftBox) {
    const dx = nx - aircraftBox.x;
    const dz = nz - aircraftBox.z;
    const dist = Math.hypot(dx, dz);
    if (dist < aircraftBox.radius && dist > 0.001) {
      const push = aircraftBox.radius - dist;
      nx += (dx / dist) * push;
      nz += (dz / dist) * push;
    }
  }

  // Clamp to active walkable deck if standing on a platform/airfield/space-deck
  const activeDeck = WALKABLE_DECKS.find((d) => {
    if (d.worldId !== worldId) return false;
    if (Math.abs(pos.y - d.y) > 8) return false;
    if (d.shape === 'circle' && d.cx !== undefined && d.cz !== undefined && d.radius !== undefined) {
      return Math.hypot(pos.x - d.cx, pos.z - d.cz) <= d.radius + 4;
    }
    return (
      pos.x >= d.minX - 4 &&
      pos.x <= d.maxX + 4 &&
      pos.z >= d.minZ - 4 &&
      pos.z <= d.maxZ + 4
    );
  });

  if (activeDeck) {
    if (
      activeDeck.shape === 'circle' &&
      activeDeck.cx !== undefined &&
      activeDeck.cz !== undefined &&
      activeDeck.radius !== undefined
    ) {
      const dx = nx - activeDeck.cx;
      const dz = nz - activeDeck.cz;
      const d = Math.hypot(dx, dz);
      const maxR = activeDeck.radius - 1.5;
      if (d > maxR && d > 0.001) {
        nx = activeDeck.cx + (dx / d) * maxR;
        nz = activeDeck.cz + (dz / d) * maxR;
      }
    } else {
      nx = Math.max(activeDeck.minX + 1.5, Math.min(activeDeck.maxX - 1.5, nx));
      nz = Math.max(activeDeck.minZ + 1.5, Math.min(activeDeck.maxZ - 1.5, nz));
    }
  }

  const groundY = activeDeck
    ? activeDeck.y
    : Math.max(2.5, terrainHeightAt(nx, nz));
  const moveSpeed = Math.min(1, mag) * walkSpeed;

  return { x: nx, y: groundY, z: nz, moveSpeed };
}
