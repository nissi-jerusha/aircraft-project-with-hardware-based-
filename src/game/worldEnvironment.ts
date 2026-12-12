import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { createAlienWorld } from './alienWorldBuilder';
import { createAirfieldAndShops } from './airfieldAndShopsBuilder';
import { computeCityGroundHeight, createLivingCity } from './cityBuilder';
import type { ShopNodeSpec, WalkColliderBox } from './landingAndEconomyMath';
import { createSpaceEnvironment } from './spaceEnvironment';
import { createSpaceObjects } from './spaceObjectsBuilder';
import { createTokyoCartoonRegion } from './tokyoCartoonRegion';
import { createPokemonRegion } from './pokemonRegion';
import { createDoraemonRegion } from './doraemonRegion';
import { createBen10Region } from './ben10Region';
import { createNinjaRegion } from './ninjaRegion';
import {
  computeAtmosphereTransition,
  computeTimeOfDayState,
  type TimeOfDayVisualState,
} from './timeOfDay';
import type { WorldId } from './types';

export interface WorldEnvironment {
  sunLight: THREE.DirectionalLight;
  ocean: THREE.Mesh;
  setWorld: (worldId: WorldId) => void;
  getWorld: () => WorldId;
  getShopNodes: () => ShopNodeSpec[];
  getWalkColliders: () => WalkColliderBox[];
  update: (
    dt: number,
    timeSec: number,
    playerPos: THREE.Vector3,
    timeCycle: number,
  ) => {
    tod: TimeOfDayVisualState;
    spaceFactor: number;
  };
  getTerrainHeightAt: (x: number, z: number) => number;
  dispose: () => void;
}

interface IslandSpec {
  x: number;
  z: number;
  radius: number;
  peakHeight: number;
  seed: number;
}

const ISLAND_SPECS: IslandSpec[] = [
  { x: 0, z: -1240, radius: 420, peakHeight: 210, seed: 1.1 },
  { x: -720, z: -320, radius: 290, peakHeight: 140, seed: 2.4 },
  { x: 680, z: -420, radius: 310, peakHeight: 155, seed: 3.7 },
  { x: -480, z: 620, radius: 360, peakHeight: 185, seed: 4.9 },
  { x: 640, z: 540, radius: 280, peakHeight: 130, seed: 5.3 },
  { x: -1250, z: -980, radius: 440, peakHeight: 230, seed: 6.8 },
  { x: 1180, z: -1150, radius: 420, peakHeight: 215, seed: 7.2 },
  { x: 120, z: 1280, radius: 460, peakHeight: 210, seed: 8.5 },
  { x: -1180, z: 980, radius: 390, peakHeight: 190, seed: 9.1 },
];

function computeEarthTerrainElevation(x: number, z: number): number {
  // Keep airport & western harbor airstrip flat at CITY_BASE_Y (14)
  if (x >= -255 && x <= 260 && z >= -85 && z <= 245) return 14;
  if (x >= -520 && x <= -360 && z >= 5 && z <= 235) return 14;

  let maxH = computeCityGroundHeight(x, z);
  for (const isl of ISLAND_SPECS) {
    const dx = x - isl.x;
    const dz = z - isl.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist > isl.radius * 1.15) continue;

    const norm = Math.max(0, 1 - dist / isl.radius);
    const ridge1 = Math.sin(x * 0.015 + isl.seed) * Math.cos(z * 0.015 - isl.seed);
    const ridge2 = Math.sin((x + z) * 0.032 + isl.seed * 2.1) * 0.45;
    const shape = Math.pow(norm, 1.55) * (0.72 + 0.28 * (ridge1 + ridge2));
    const h = shape * isl.peakHeight - 4;
    if (h > maxH) maxH = h;
  }
  return maxH;
}

function createOceanNormalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#144266';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 950; i++) {
      const x = (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1 * 256;
      const y = (((Math.cos(i * 78.233) * 29431.1234) % 1) + 1) % 1 * 256;
      const r = 4 + (i % 9);
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(92, 168, 214, 0.11)' : 'rgba(10, 38, 66, 0.14)';
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.6, r * 0.7, (i % 5) * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  return tex;
}

export function createWorldEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
): WorldEnvironment {
  const disposables: Array<{ dispose: () => void }> = [];
  let activeWorld: WorldId = 'earth';

  const bgColor = new THREE.Color(0x8bc2eb);
  const fogColor = new THREE.Color(0x8bc2eb);
  const spaceBgColor = new THREE.Color(0x02040b);
  const alienBgColor = new THREE.Color(0x160e2e);
  const tempColor = new THREE.Color();

  scene.background = bgColor;
  const fog = new THREE.FogExp2(0x8bc2eb, 0.00032);
  scene.fog = fog;

  const sky = new Sky();
  sky.scale.setScalar(6500);
  const skyUniforms = sky.material.uniforms;
  skyUniforms['turbidity'].value = 2.4;
  skyUniforms['rayleigh'].value = 0.85;
  skyUniforms['mieCoefficient'].value = 0.003;
  skyUniforms['mieDirectionalG'].value = 0.8;
  sky.material.transparent = true;
  sky.material.depthWrite = false;
  sky.renderOrder = -2;
  scene.add(sky);

  const hemiLight = new THREE.HemisphereLight(0xa3d5ff, 0x16324f, 0.85);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.3);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.width = 1024;
  sunLight.shadow.mapSize.height = 1024;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 850;
  const d = 160;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.02;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const moonLight = new THREE.DirectionalLight(0x93c5fd, 0.0);
  scene.add(moonLight);
  scene.add(moonLight.target);

  // WORLD 1: EARTH SURFACE (Ocean, Coastal Islands, Pine Forests, Living City, Earth Airport/Shops)
  const earthSurfaceGroup = new THREE.Group();
  scene.add(earthSurfaceGroup);

  const oceanTex = createOceanNormalTexture();
  oceanTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  disposables.push(oceanTex);

  const oceanGeo = new THREE.PlaneGeometry(9000, 9000, 32, 32);
  oceanGeo.rotateX(-Math.PI / 2);
  disposables.push(oceanGeo);

  const oceanTimeUniform = { value: 0 };
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: oceanTex,
    roughness: 0.24,
    metalness: 0.38,
    envMapIntensity: 1.15,
  });
  oceanMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = oceanTimeUniform;
    shader.vertexShader =
      'uniform float uTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        transformed.y += sin(position.x * 0.018 + uTime * 1.3) * 0.9 + cos(position.z * 0.022 + uTime * 1.1) * 0.9;
        `,
      );
  };
  disposables.push(oceanMat);

  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.y = 0;
  ocean.receiveShadow = true;
  earthSurfaceGroup.add(ocean);

  const terrainGeo = new THREE.PlaneGeometry(3600, 3600, 128, 128);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cSand = new THREE.Color(0xc2b280);
  const cGrass = new THREE.Color(0x3f6a3d);
  const cRock = new THREE.Color(0x5b646d);
  const cSnow = new THREE.Color(0xe2e8f0);

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const maxH = computeEarthTerrainElevation(x, z);
    const underDeck =
      (x >= -272 && x <= 276 && z >= -96 && z <= 262) ||
      (x >= -536 && x <= -348 && z >= -12 && z <= 252) ||
      computeCityGroundHeight(x, z) > 10.5;
    const visualH = underDeck ? Math.min(maxH, 10.8) : maxH;
    posAttr.setY(i, visualH);

    if (maxH < 5) {
      tempColor.copy(cSand);
    } else if (maxH < 55) {
      tempColor.copy(cGrass).lerp(cRock, (maxH - 5) / 85);
    } else if (maxH < 130) {
      tempColor.copy(cRock);
    } else {
      tempColor.copy(cRock).lerp(cSnow, Math.min(1, (maxH - 130) / 45));
    }
    colors[i * 3] = tempColor.r;
    colors[i * 3 + 1] = tempColor.g;
    colors[i * 3 + 2] = tempColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  disposables.push(terrainGeo);

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.05,
    flatShading: true,
  });
  disposables.push(terrainMat);

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  earthSurfaceGroup.add(terrainMesh);

  // Island Pine Forests
  const spireGeo = new THREE.ConeGeometry(12, 34, 6);
  const spireMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.04,
    flatShading: true,
  });
  disposables.push(spireGeo, spireMat);

  const treePlacements: Array<{ x: number; y: number; z: number; s: number }> = [];
  for (let i = 0; i < 400; i++) {
    const angle = (i * 2.39996) % (Math.PI * 2);
    const isl = ISLAND_SPECS[i % ISLAND_SPECS.length];
    const r = ((i * 19) % 100) / 100 * isl.radius * 0.72;
    const wx = isl.x + Math.cos(angle) * r;
    const wz = isl.z + Math.sin(angle) * r;
    const wy = computeEarthTerrainElevation(wx, wz);
    if (wy > 3 && wy < 95 && computeCityGroundHeight(wx, wz) < 0) {
      treePlacements.push({
        x: wx,
        y: wy,
        z: wz,
        s: 0.75 + ((i * 7) % 10) * 0.06,
      });
    }
  }

  const trees = new THREE.InstancedMesh(spireGeo, spireMat, treePlacements.length);
  const dummy = new THREE.Object3D();
  const treeTint = new THREE.Color();
  treePlacements.forEach((t, idx) => {
    dummy.position.set(t.x, t.y + 12 * t.s, t.z);
    dummy.rotation.set(0, idx * 0.7, 0);
    dummy.scale.set(t.s, t.s * (0.9 + (idx % 3) * 0.15), t.s);
    dummy.updateMatrix();
    trees.setMatrixAt(idx, dummy.matrix);
    treeTint.setHSL(0.32 + (idx % 5) * 0.015, 0.34, 0.25 + (idx % 4) * 0.04);
    trees.setColorAt(idx, treeTint);
  });
  trees.instanceMatrix.needsUpdate = true;
  if (trees.instanceColor) trees.instanceColor.needsUpdate = true;
  trees.computeBoundingSphere();
  earthSurfaceGroup.add(trees);

  const city = createLivingCity(renderer, isSoftwareGl);
  earthSurfaceGroup.add(city.group);

  // Airfields, landing platforms & interactive shops across all 3 worlds
  const airfields = createAirfieldAndShops(renderer);
  earthSurfaceGroup.add(airfields.earthGroup);

  const tokyoCartoon = createTokyoCartoonRegion();
  earthSurfaceGroup.add(tokyoCartoon.group);

  const pokemonRegion = createPokemonRegion();
  earthSurfaceGroup.add(pokemonRegion.group);

  const doraemonRegion = createDoraemonRegion();
  earthSurfaceGroup.add(doraemonRegion.group);

  const ben10Region = createBen10Region();
  earthSurfaceGroup.add(ben10Region.group);

  const ninjaRegion = createNinjaRegion();
  earthSurfaceGroup.add(ninjaRegion.group);

  // Clouds (used in Earth and tinted magenta-teal in Alien Planet)
  const cloudGeo = new THREE.DodecahedronGeometry(1, 1);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: 0.86,
  });
  disposables.push(cloudGeo, cloudMat);

  const cloudPuffs: Array<{
    baseX: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
  }> = [];
  for (let c = 0; c < 48; c++) {
    const cx = Math.sin(c * 1.91) * 1450;
    const cz = Math.cos(c * 2.43) * 1450;
    const cy = 225 + (c % 6) * 52;
    for (let p = 0; p < 4; p++) {
      cloudPuffs.push({
        baseX: cx + (p - 1.5) * 26,
        y: cy + ((p % 2) * 8 - 4),
        z: cz + Math.sin(p * 2.1) * 18,
        sx: 32 + ((c + p) % 3) * 14,
        sy: 14 + (p % 2) * 6,
        sz: 26 + ((c * p) % 3) * 10,
      });
    }
  }
  const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudPuffs.length);
  clouds.frustumCulled = false;
  cloudPuffs.forEach((p, idx) => {
    dummy.position.set(p.baseX, p.y, p.z);
    dummy.rotation.set(0, idx * 0.4, 0);
    dummy.scale.set(p.sx, p.sy, p.sz);
    dummy.updateMatrix();
    clouds.setMatrixAt(idx, dummy.matrix);
  });
  clouds.instanceMatrix.needsUpdate = true;
  scene.add(clouds);

  // WORLD 2: ALIEN PLANET
  const alienWorld = createAlienWorld(renderer);
  alienWorld.group.add(airfields.alienGroup);
  alienWorld.group.visible = false;
  scene.add(alienWorld.group);

  // WORLD 3: OUTER SPACE SECTOR + COSMIC BACKDROP
  const spaceEnv = createSpaceEnvironment(renderer);
  scene.add(spaceEnv.group);

  const spaceObjects = createSpaceObjects(renderer);
  spaceObjects.group.add(airfields.spaceGroup);
  spaceObjects.group.visible = false;
  scene.add(spaceObjects.group);

  const sunVec = new THREE.Vector3();
  const moonVec = new THREE.Vector3();

  const setWorld = (worldId: WorldId) => {
    activeWorld = worldId;
    alienWorld.group.visible = worldId === 'alien';
    spaceObjects.group.visible = worldId === 'space';
  };

  const getTerrainHeightAt = (x: number, z: number): number => {
    const hTokyo = tokyoCartoon.getGroundHeightAt(x, z);
    if (hTokyo > -999) return hTokyo;
    const hPoke = pokemonRegion.getGroundHeightAt(x, z);
    if (hPoke > -999) return hPoke;
    const hDora = doraemonRegion.getGroundHeightAt(x, z);
    if (hDora > -999) return hDora;
    const hBen = ben10Region.getGroundHeightAt(x, z);
    if (hBen > -999) return hBen;
    const hNinja = ninjaRegion.getGroundHeightAt(x, z);
    if (hNinja > -999) return hNinja;

    if (activeWorld === 'earth') {
      return computeEarthTerrainElevation(x, z);
    }
    if (activeWorld === 'alien') {
      return alienWorld.getGroundHeightAt(x, z);
    }
    // Outer space: deck islands provide solid support, void otherwise
    if (Math.hypot(x, z + 160) <= 65) return 150;
    if (x >= 240 && x <= 320 && z >= -512 && z <= -328) return 162;
    return -999;
  };

  const update = (
    dt: number,
    timeSec: number,
    playerPos: THREE.Vector3,
    timeCycle: number,
  ) => {
    const tod = computeTimeOfDayState(timeCycle);
    const spaceFactor =
      activeWorld === 'space'
        ? 1.0
        : activeWorld === 'alien'
          ? computeAtmosphereTransition(playerPos.y) * 0.65
          : computeAtmosphereTransition(playerPos.y);

    const sunPhi = THREE.MathUtils.degToRad(90 - tod.sunElevationDeg);
    const sunTheta = THREE.MathUtils.degToRad(tod.sunAzimuthDeg);
    sunVec.setFromSphericalCoords(1, sunPhi, sunTheta);
    const moonPhi = THREE.MathUtils.degToRad(
      90 - Math.max(12, -tod.sunElevationDeg + 28),
    );
    const moonTheta = THREE.MathUtils.degToRad(tod.sunAzimuthDeg + 150);
    moonVec.setFromSphericalCoords(1, moonPhi, moonTheta);

    if (activeWorld === 'earth') {
      oceanTimeUniform.value = timeSec;
      oceanTex.offset.set(timeSec * 0.012, timeSec * 0.008);

      skyUniforms['sunPosition'].value.copy(sunVec);
      skyUniforms['turbidity'].value = tod.turbidity;
      skyUniforms['rayleigh'].value = tod.rayleigh;
      const skyVisibility =
        Math.max(0, 1 - spaceFactor * 1.15) * (1 - tod.starOpacity * 0.85);
      sky.visible = skyVisibility > 0.05;
      sky.position.copy(playerPos);

      bgColor.setHex(tod.horizonHex).lerp(spaceBgColor, spaceFactor);
      fogColor.copy(bgColor);
      fog.density = tod.fogDensity * (1 - spaceFactor);

      sunLight.color.setHex(tod.sunColorHex);
      sunLight.intensity = tod.sunIntensity + spaceFactor * 1.25;
      moonLight.intensity = tod.moonIntensity * (1 - spaceFactor * 0.6);
      hemiLight.color.setHex(tod.hemiSkyHex);
      hemiLight.groundColor.setHex(tod.hemiGroundHex);
      hemiLight.intensity = Math.max(0.45, tod.hemiIntensity * (1 - spaceFactor * 0.35));

      cloudMat.color.setHex(tod.cloudColorHex);
      cloudMat.opacity = 0.86 * (1 - spaceFactor);
      clouds.visible = cloudMat.opacity > 0.03;

      earthSurfaceGroup.visible = spaceFactor < 0.78;
      if (earthSurfaceGroup.visible) {
        city.update(dt, timeSec, tod.cityLightFactor);
        tokyoCartoon.update(dt, timeSec);
        pokemonRegion.update(dt, timeSec);
        doraemonRegion.update(dt, timeSec);
        ben10Region.update(dt, timeSec);
        ninjaRegion.update(dt, timeSec);
      }
      airfields.update(dt, timeSec, 'earth', tod.cityLightFactor);
      spaceEnv.update(timeSec, playerPos, tod.starOpacity, spaceFactor, moonVec);
    } else if (activeWorld === 'alien') {
      earthSurfaceGroup.visible = false;
      sky.visible = false;
      bgColor.copy(alienBgColor).lerp(spaceBgColor, spaceFactor * 0.8);
      fogColor.copy(bgColor);
      fog.density = 0.00034 * (1 - spaceFactor * 0.65);

      sunLight.color.setHex(0xe879f9);
      sunLight.intensity = 1.95;
      moonLight.intensity = 0.5;
      hemiLight.color.setHex(0x2dd4bf);
      hemiLight.groundColor.setHex(0x3b0764);
      hemiLight.intensity = 1.05;

      cloudMat.color.setHex(0xc084fc);
      cloudMat.opacity = 0.48 * (1 - spaceFactor);
      clouds.visible = cloudMat.opacity > 0.03;

      alienWorld.update(dt, timeSec);
      airfields.update(dt, timeSec, 'alien', 0.85);
      spaceEnv.update(timeSec, playerPos, 0.72, spaceFactor * 0.45, moonVec);
    } else {
      // Outer Space Sector
      earthSurfaceGroup.visible = false;
      sky.visible = false;
      clouds.visible = false;
      bgColor.copy(spaceBgColor);
      fogColor.copy(spaceBgColor);
      fog.density = 0;

      sunLight.color.setHex(0xfffbeb);
      sunLight.intensity = 2.45;
      moonLight.intensity = 0.45;
      hemiLight.color.setHex(0x60a5fa);
      hemiLight.groundColor.setHex(0x1e1b4b);
      hemiLight.intensity = 0.78;

      spaceEnv.update(timeSec, playerPos, 1.0, 1.0, moonVec);
      spaceObjects.update(dt, timeSec, playerPos);
      airfields.update(dt, timeSec, 'space', 1.0);
    }

    sunLight.target.position.copy(playerPos);
    sunLight.position.copy(sunVec).multiplyScalar(320).add(sunLight.target.position);
    moonLight.target.position.copy(playerPos);
    moonLight.position.copy(moonVec).multiplyScalar(300).add(moonLight.target.position);

    return { tod, spaceFactor };
  };

  return {
    sunLight,
    ocean,
    setWorld,
    getWorld: () => activeWorld,
    getShopNodes: () => airfields.getShopNodes(activeWorld),
    getWalkColliders: () => airfields.getColliders(activeWorld),
    update,
    getTerrainHeightAt,
    dispose: () => {
      city.dispose();
      tokyoCartoon.dispose();
      pokemonRegion.dispose();
      doraemonRegion.dispose();
      ben10Region.dispose();
      ninjaRegion.dispose();
      alienWorld.dispose();
      spaceEnv.dispose();
      spaceObjects.dispose();
      airfields.dispose();
      disposables.forEach((dItem) => dItem.dispose());
    },
  };
}
