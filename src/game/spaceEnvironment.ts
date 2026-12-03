import * as THREE from 'three';

export interface SpaceEnvironment {
  group: THREE.Group;
  moonMesh: THREE.Mesh;
  update: (
    timeSec: number,
    playerPos: THREE.Vector3,
    starOpacity: number,
    spaceFactor: number,
    moonDir: THREE.Vector3,
  ) => void;
  dispose: () => void;
}

function createEarthTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Deep ocean gradient
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#dbeafe'); // polar ice cap
    grad.addColorStop(0.14, '#0c4a6e');
    grad.addColorStop(0.5, '#0369a1');
    grad.addColorStop(0.86, '#0c4a6e');
    grad.addColorStop(1, '#e2e8f0'); // south polar cap
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Continental landmasses
    for (let i = 0; i < 64; i++) {
      const cx = ((Math.sin(i * 19.1) * 43758.5) % 1 + 1) % 1 * 512;
      const cy = 40 + (((Math.cos(i * 31.7) * 29431.2) % 1 + 1) % 1) * 176;
      const rx = 18 + (i % 5) * 11;
      const ry = 10 + (i % 4) * 7;
      ctx.fillStyle = i % 3 === 0 ? '#5c7c47' : i % 3 === 1 ? '#3f6a3d' : '#a89364';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, (i % 6) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Atmospheric cloud swirls
    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    for (let i = 0; i < 85; i++) {
      const cx = ((Math.sin(i * 73.1) * 19283.1) % 1 + 1) % 1 * 512;
      const cy = 22 + (((Math.cos(i * 41.3) * 17492.7) % 1 + 1) % 1) * 212;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 28 + (i % 4) * 12, 5 + (i % 3) * 2, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export function createSpaceEnvironment(
  renderer: THREE.WebGLRenderer,
): SpaceEnvironment {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Multi-color Starfield (visible at night and in outer space)
  const starCount = 1800;
  const starPos = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  const sColor = new THREE.Color();

  for (let i = 0; i < starCount; i++) {
    const u = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
    const v = ((Math.cos(i * 78.233) * 29431.1234) % 1 + 1) % 1;
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const radius = 5600 + (i % 7) * 180;

    starPos[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = radius * Math.cos(phi);
    starPos[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

    const tint = i % 5;
    if (tint === 0) sColor.setHex(0xbae6fd);
    else if (tint === 1) sColor.setHex(0xfef08a);
    else if (tint === 2) sColor.setHex(0xfdba74);
    else sColor.setHex(0xf8fafc);

    starColors[i * 3] = sColor.r;
    starColors[i * 3 + 1] = sColor.g;
    starColors[i * 3 + 2] = sColor.b;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const starMat = new THREE.PointsMaterial({
    size: 26,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  group.add(stars);
  disposables.push(starGeo, starMat);

  // 2. Milky Way Galaxy Nebula Band (visible in night & space)
  const galaxyCount = 850;
  const galPos = new Float32Array(galaxyCount * 3);
  const galColors = new Float32Array(galaxyCount * 3);
  for (let i = 0; i < galaxyCount; i++) {
    const t = (i / galaxyCount) * Math.PI * 2;
    const spread = (Math.sin(i * 47.3) * 0.5 + Math.cos(i * 19.7) * 0.5) * 0.24;
    const r = 5400;
    const x = r * Math.cos(t);
    const y = r * Math.sin(spread) + Math.sin(t) * r * 0.42;
    const z = r * Math.sin(t) * 0.9;
    galPos[i * 3] = x;
    galPos[i * 3 + 1] = y;
    galPos[i * 3 + 2] = z;

    if (i % 3 === 0) sColor.setHex(0x818cf8);
    else if (i % 3 === 1) sColor.setHex(0x38bdf8);
    else sColor.setHex(0xf472b6);
    galColors[i * 3] = sColor.r;
    galColors[i * 3 + 1] = sColor.g;
    galColors[i * 3 + 2] = sColor.b;
  }
  const galGeo = new THREE.BufferGeometry();
  galGeo.setAttribute('position', new THREE.BufferAttribute(galPos, 3));
  galGeo.setAttribute('color', new THREE.BufferAttribute(galColors, 3));
  const galMat = new THREE.PointsMaterial({
    size: 62,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const galaxy = new THREE.Points(galGeo, galMat);
  galaxy.frustumCulled = false;
  group.add(galaxy);
  disposables.push(galGeo, galMat);

  // 3. Moon (glowing disc in night & orbital sky)
  const moonGeo = new THREE.SphereGeometry(140, 20, 16);
  const moonMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0,
    fog: false,
  });
  const moonMesh = new THREE.Mesh(moonGeo, moonMat);
  moonMesh.frustumCulled = false;
  group.add(moonMesh);
  disposables.push(moonGeo, moonMat);

  // 4. Distant Ringed Planet & Red Planet (visible when ascending toward space)
  const planetGroup = new THREE.Group();
  const ringedMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.65,
    metalness: 0.1,
    emissive: 0x451a03,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0,
    fog: false,
  });
  const ringedGeo = new THREE.SphereGeometry(220, 24, 18);
  const ringedPlanet = new THREE.Mesh(ringedGeo, ringedMat);
  ringedPlanet.position.set(1900, 2900, -3400);

  const ringGeo = new THREE.RingGeometry(290, 440, 36);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    fog: false,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.rotation.set(Math.PI * 0.38, 0.25, 0.1);
  ringedPlanet.add(ringMesh);
  planetGroup.add(ringedPlanet);

  const crimsonGeo = new THREE.SphereGeometry(130, 20, 16);
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    roughness: 0.72,
    emissive: 0x4c0519,
    emissiveIntensity: 0.4,
    transparent: true,
    opacity: 0,
    fog: false,
  });
  const crimsonPlanet = new THREE.Mesh(crimsonGeo, crimsonMat);
  crimsonPlanet.position.set(-2300, 2600, -2900);
  planetGroup.add(crimsonPlanet);
  group.add(planetGroup);
  disposables.push(ringedGeo, ringedMat, ringGeo, ringMat, crimsonGeo, crimsonMat);

  // 5. Curved Earth Below + Fresnel Atmospheric Rim Halo (visible during Space flight)
  const earthTex = createEarthTexture();
  earthTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const earthGeo = new THREE.SphereGeometry(3200, 48, 36);
  const earthMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: earthTex,
    roughness: 0.65,
    metalness: 0.1,
    emissive: new THREE.Color(0x0a2540),
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0,
    fog: false,
  });
  const earthMesh = new THREE.Mesh(earthGeo, earthMat);
  earthMesh.visible = false;
  group.add(earthMesh);

  // Atmospheric Fresnel Halo Shader around Earth
  const atmoGeo = new THREE.SphereGeometry(3330, 48, 36);
  const atmoUniforms = {
    uOpacity: { value: 0 },
  };
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: atmoUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        float rim = 1.0 - max(0.0, dot(normalize(vViewPos), normalize(-vNormal)));
        float glow = pow(rim, 2.2) * uOpacity;
        gl_FragColor = vec4(0.32, 0.72, 1.0, glow * 0.9);
      }
    `,
  });
  const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
  atmoMesh.visible = false;
  group.add(atmoMesh);
  disposables.push(earthTex, earthGeo, earthMat, atmoGeo, atmoMat);

  const update = (
    timeSec: number,
    playerPos: THREE.Vector3,
    starOpacity: number,
    spaceFactor: number,
    moonDir: THREE.Vector3,
  ) => {
    // Center cosmic dome around player so stars & galaxy never clip or drift out of range
    stars.position.copy(playerPos);
    galaxy.position.copy(playerPos);

    const combinedStars = Math.min(1, Math.max(starOpacity, spaceFactor * 1.15));
    starMat.opacity = combinedStars;
    stars.visible = combinedStars > 0.02;

    const galaxyVis = Math.max(starOpacity * 0.45, spaceFactor * 0.78);
    galMat.opacity = galaxyVis;
    galaxy.visible = galaxyVis > 0.02;

    const moonVis = Math.min(1, Math.max(starOpacity, spaceFactor));
    moonMesh.visible = moonVis > 0.02;
    moonMat.opacity = moonVis;
    moonMesh.position
      .copy(moonDir)
      .multiplyScalar(4200)
      .add(playerPos);

    // Distant planets emerge cleanly above mid-atmosphere
    const planetOpacity = Math.max(0, Math.min(1, (spaceFactor - 0.1) / 0.55));
    planetGroup.visible = planetOpacity > 0.02;
    planetGroup.position.set(playerPos.x * 0.35, 0, playerPos.z * 0.35);
    ringedMat.opacity = planetOpacity;
    ringMat.opacity = planetOpacity * 0.75;
    crimsonMat.opacity = planetOpacity;
    ringedPlanet.rotation.y = timeSec * 0.03;

    // Curved Earth below + atmospheric blue halo framed visibly beneath orbital flight path
    const earthVisible = spaceFactor > 0.08;
    earthMesh.visible = earthVisible;
    atmoMesh.visible = earthVisible;
    if (earthVisible) {
      const earthAlpha = Math.min(1, (spaceFactor - 0.08) / 0.45);
      earthMat.opacity = earthAlpha;
      atmoUniforms.uOpacity.value = earthAlpha;
      const earthCenterY = playerPos.y - 3650;
      earthMesh.position.set(playerPos.x * 0.9, earthCenterY, playerPos.z - 1950);
      earthMesh.rotation.y = timeSec * 0.008;
      atmoMesh.position.copy(earthMesh.position);
    }
  };

  return {
    group,
    moonMesh,
    update,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
