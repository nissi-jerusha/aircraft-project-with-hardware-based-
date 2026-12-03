import * as THREE from 'three';

export interface ProjectilePoolItem {
  active: boolean;
  isPlayer: boolean;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
}

export interface MissileItem {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  mesh: THREE.Group;
  smokeTimer: number;
}

interface ParticleItem {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  color: THREE.Color;
}

interface DebrisItem {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface ShockwaveRingItem {
  active: boolean;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

const MAX_BULLETS = 96;
const MAX_PARTICLES = 260;
const MAX_DEBRIS = 96;
const MAX_RINGS = 12;
const MAX_MISSILES = 14;

export class CombatVfxPool {
  public readonly bullets: ProjectilePoolItem[] = [];
  public readonly missiles: MissileItem[] = [];
  private readonly particles: ParticleItem[] = [];
  private readonly debris: DebrisItem[] = [];
  private readonly shockwaves: ShockwaveRingItem[] = [];

  private readonly bulletInstanced: THREE.InstancedMesh;
  private readonly particleInstanced: THREE.InstancedMesh;
  private readonly debrisInstanced: THREE.InstancedMesh;
  private readonly missileGroup = new THREE.Group();
  private readonly ringGroup = new THREE.Group();

  private readonly dummy = new THREE.Object3D();
  private readonly _quat = new THREE.Quaternion();
  private readonly _up = new THREE.Vector3(0, 1, 0);
  private readonly _dir = new THREE.Vector3();
  private readonly _colorTemp = new THREE.Color();
  private readonly _trailVec = new THREE.Vector3();

  private bulletCursor = 0;
  private particleCursor = 0;
  private debrisCursor = 0;

  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(scene: THREE.Scene) {
    // 1. Tracer / plasma bullets (InstancedMesh)
    const bulletGeo = new THREE.CylinderGeometry(0.17, 0.17, 5.6, 6);
    const bulletMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.disposables.push(bulletGeo, bulletMat);

    this.bulletInstanced = new THREE.InstancedMesh(bulletGeo, bulletMat, MAX_BULLETS);
    this.bulletInstanced.frustumCulled = false;
    for (let i = 0; i < MAX_BULLETS; i++) {
      this.bullets.push({
        active: false,
        isPlayer: true,
        pos: new THREE.Vector3(),
        prevPos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
      });
      this.dummy.position.set(0, -99999, 0);
      this.dummy.scale.set(0.001, 0.001, 0.001);
      this.dummy.updateMatrix();
      this.bulletInstanced.setMatrixAt(i, this.dummy.matrix);
      this.bulletInstanced.setColorAt(i, new THREE.Color(0xfacc15));
    }
    scene.add(this.bulletInstanced);

    // 2. Explosion, smoke & engine glow particles (InstancedMesh)
    const partGeo = new THREE.DodecahedronGeometry(0.68, 0);
    const partMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.disposables.push(partGeo, partMat);

    this.particleInstanced = new THREE.InstancedMesh(partGeo, partMat, MAX_PARTICLES);
    this.particleInstanced.frustumCulled = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        startScale: 1,
        endScale: 0.1,
        color: new THREE.Color(0xf97316),
      });
      this.dummy.position.set(0, -99999, 0);
      this.dummy.scale.set(0.001, 0.001, 0.001);
      this.dummy.updateMatrix();
      this.particleInstanced.setMatrixAt(i, this.dummy.matrix);
      this.particleInstanced.setColorAt(i, new THREE.Color(0xf97316));
    }
    scene.add(this.particleInstanced);

    // 3. Tumbling debris shards on aircraft destruction (InstancedMesh)
    const debrisGeo = new THREE.TetrahedronGeometry(0.95, 0);
    debrisGeo.scale(1.4, 0.45, 0.9);
    const debrisMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.65,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.25,
    });
    this.disposables.push(debrisGeo, debrisMat);

    this.debrisInstanced = new THREE.InstancedMesh(debrisGeo, debrisMat, MAX_DEBRIS);
    this.debrisInstanced.frustumCulled = false;
    for (let i = 0; i < MAX_DEBRIS; i++) {
      this.debris.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 1.5,
        baseScale: 1,
      });
      this.dummy.position.set(0, -99999, 0);
      this.dummy.scale.set(0.001, 0.001, 0.001);
      this.dummy.updateMatrix();
      this.debrisInstanced.setMatrixAt(i, this.dummy.matrix);
      this.debrisInstanced.setColorAt(i, new THREE.Color(0x94a3b8));
    }
    scene.add(this.debrisInstanced);

    // 4. Expanding explosion shockwave rings
    const ringGeo = new THREE.TorusGeometry(1.0, 0.14, 8, 24);
    this.disposables.push(ringGeo);
    for (let i = 0; i < MAX_RINGS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.ringGroup.add(mesh);
      this.disposables.push(mat);
      this.shockwaves.push({
        active: false,
        life: 0,
        maxLife: 0.52,
        mesh,
        mat,
      });
    }
    scene.add(this.ringGroup);

    // 5. Enemy homing missiles with glowing flare plume
    const missileBodyGeo = new THREE.CylinderGeometry(0.18, 0.22, 2.6, 8);
    missileBodyGeo.rotateX(Math.PI / 2);
    const missileBodyMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.35,
      metalness: 0.7,
    });
    const noseGeo = new THREE.ConeGeometry(0.18, 0.6, 8);
    noseGeo.rotateX(-Math.PI / 2);
    const noseMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const exhaustGeo = new THREE.ConeGeometry(0.36, 1.35, 6);
    exhaustGeo.rotateX(Math.PI / 2);
    const exhaustMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    this.disposables.push(
      missileBodyGeo,
      missileBodyMat,
      noseGeo,
      noseMat,
      exhaustGeo,
      exhaustMat,
    );

    for (let i = 0; i < MAX_MISSILES; i++) {
      const mGroup = new THREE.Group();
      const body = new THREE.Mesh(missileBodyGeo, missileBodyMat);
      const nose = new THREE.Mesh(noseGeo, noseMat);
      nose.position.z = -1.55;
      const exhaust = new THREE.Mesh(exhaustGeo, exhaustMat);
      exhaust.position.z = 1.65;
      mGroup.add(body, nose, exhaust);
      mGroup.visible = false;
      this.missileGroup.add(mGroup);

      this.missiles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 6.5,
        mesh: mGroup,
        smokeTimer: 0,
      });
    }
    scene.add(this.missileGroup);
  }

  public spawnBullet(
    origin: THREE.Vector3,
    velocity: THREE.Vector3,
    isPlayer: boolean,
    colorHex?: number,
  ): void {
    const idx = this.bulletCursor;
    this.bulletCursor = (this.bulletCursor + 1) % MAX_BULLETS;
    const item = this.bullets[idx];
    item.active = true;
    item.isPlayer = isPlayer;
    item.pos.copy(origin);
    item.prevPos.copy(origin);
    item.vel.copy(velocity);
    item.life = 1.7;
    this.bulletInstanced.setColorAt(
      idx,
      this._colorTemp.setHex(colorHex ?? (isPlayer ? 0xfde047 : 0xfb7185)),
    );
    if (this.bulletInstanced.instanceColor) {
      this.bulletInstanced.instanceColor.needsUpdate = true;
    }
  }

  public spawnMissile(origin: THREE.Vector3, velocity: THREE.Vector3): void {
    const slot = this.missiles.find((m) => !m.active) ?? this.missiles[0];
    slot.active = true;
    slot.pos.copy(origin);
    slot.vel.copy(velocity);
    slot.life = 0;
    slot.maxLife = 6.5;
    slot.smokeTimer = 0;
    slot.mesh.position.copy(origin);
    slot.mesh.visible = true;
    // Missile launch flare burst
    this.spawnExplosion(origin, false);
  }

  public spawnParticle(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    maxLife: number,
    startScale: number,
    endScale: number,
    colorHex: number,
  ): void {
    const idx = this.particleCursor;
    this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
    const p = this.particles[idx];
    p.active = true;
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.life = 0;
    p.maxLife = maxLife;
    p.startScale = startScale;
    p.endScale = endScale;
    p.color.setHex(colorHex);
    this.particleInstanced.setColorAt(idx, p.color);
    if (this.particleInstanced.instanceColor) {
      this.particleInstanced.instanceColor.needsUpdate = true;
    }
  }

  public spawnDebrisBurst(center: THREE.Vector3, colorHex = 0x94a3b8, count = 14): void {
    for (let i = 0; i < count; i++) {
      const idx = this.debrisCursor;
      this.debrisCursor = (this.debrisCursor + 1) % MAX_DEBRIS;
      const d = this.debris[idx];
      d.active = true;
      d.pos.copy(center);
      d.vel
        .set(Math.random() - 0.5, Math.random() * 0.8 - 0.15, Math.random() - 0.5)
        .normalize()
        .multiplyScalar(18 + Math.random() * 34);
      d.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      d.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
      );
      d.life = 0;
      d.maxLife = 1.2 + Math.random() * 0.8;
      d.baseScale = 0.85 + Math.random() * 1.1;

      this.debrisInstanced.setColorAt(
        idx,
        this._colorTemp.setHex(i % 3 === 0 ? 0xf97316 : colorHex),
      );
      if (this.debrisInstanced.instanceColor) {
        this.debrisInstanced.instanceColor.needsUpdate = true;
      }
    }
  }

  public spawnShockwave(center: THREE.Vector3, colorHex = 0xfbbf24): void {
    const slot = this.shockwaves.find((r) => !r.active) ?? this.shockwaves[0];
    slot.active = true;
    slot.life = 0;
    slot.maxLife = 0.5;
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.88;
    slot.mesh.position.copy(center);
    slot.mesh.rotation.set(Math.random() * 1.4, Math.random() * 1.4, 0);
    slot.mesh.scale.setScalar(1.2);
    slot.mesh.visible = true;
  }

  public spawnDamageSmoke(pos: THREE.Vector3): void {
    this._dir.set(
      (Math.random() - 0.5) * 6,
      4 + Math.random() * 5,
      (Math.random() - 0.5) * 6,
    );
    this.spawnParticle(
      pos,
      this._dir,
      0.85,
      1.15,
      3.1,
      Math.random() < 0.25 ? 0xf97316 : 0x334155,
    );
  }

  public spawnMuzzleFlash(origin: THREE.Vector3, forward: THREE.Vector3): void {
    for (let i = 0; i < 4; i++) {
      this._dir
        .copy(forward)
        .multiplyScalar(45 + i * 12)
        .addScaledVector(
          this._trailVec.set(
            (Math.random() - 0.5) * 14,
            (Math.random() - 0.5) * 14,
            (Math.random() - 0.5) * 14,
          ),
          1,
        );
      this.spawnParticle(
        origin,
        this._dir,
        0.14,
        0.55,
        0.08,
        i % 2 === 0 ? 0xfef08a : 0xf97316,
      );
    }
  }

  public spawnExplosion(center: THREE.Vector3, heavy = true, debrisColor = 0x64748b): void {
    const count = heavy ? 32 : 12;
    for (let i = 0; i < count; i++) {
      const speed = (heavy ? 20 : 10) + Math.random() * (heavy ? 38 : 16);
      this._dir
        .set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
        .normalize()
        .multiplyScalar(speed);
      const isSmoke = i % 3 === 0;
      this.spawnParticle(
        center,
        this._dir,
        isSmoke ? 1.25 : 0.6 + Math.random() * 0.35,
        heavy ? (isSmoke ? 2.5 : 2.1) : 0.9,
        isSmoke ? 5.6 : 0.15,
        isSmoke ? 0x334155 : i % 2 === 0 ? 0xf97316 : 0xfacc15,
      );
    }
    if (heavy) {
      this.spawnDebrisBurst(center, debrisColor, 16);
      this.spawnShockwave(center, 0xfbbf24);
    }
  }

  public spawnBoostTrail(origin: THREE.Vector3, backwardDir: THREE.Vector3): void {
    for (let i = 0; i < 2; i++) {
      this._dir
        .copy(backwardDir)
        .multiplyScalar(28 + Math.random() * 18)
        .addScaledVector(
          this._trailVec.set(
            (Math.random() - 0.5) * 6,
            (Math.random() - 0.5) * 6,
            (Math.random() - 0.5) * 6,
          ),
          1,
        );
      this.spawnParticle(
        origin,
        this._dir,
        0.26 + Math.random() * 0.14,
        0.72,
        0.06,
        i === 0 ? 0x38bdf8 : 0xe0f2fe,
      );
    }
  }

  public update(dt: number, playerPos: THREE.Vector3): void {
    // Update bullets
    for (let i = 0; i < MAX_BULLETS; i++) {
      const b = this.bullets[i];
      if (!b.active) {
        this.dummy.position.set(0, -99999, 0);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(0.001, 0.001, 0.001);
        this.dummy.updateMatrix();
        this.bulletInstanced.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      b.prevPos.copy(b.pos);
      b.pos.addScaledVector(b.vel, dt);
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
        this.dummy.position.set(0, -99999, 0);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(0.001, 0.001, 0.001);
        this.dummy.updateMatrix();
        this.bulletInstanced.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      if (Math.random() < (b.isPlayer ? 0.5 : 0.35)) {
        this._trailVec.set(
          (Math.random() - 0.5) * 2.5,
          (Math.random() - 0.5) * 2.5,
          (Math.random() - 0.5) * 2.5,
        );
        this.spawnParticle(
          b.pos,
          this._trailVec,
          0.22,
          0.38,
          0.05,
          b.isPlayer ? 0xfef08a : 0xf43f5e,
        );
      }

      this._dir.copy(b.vel).normalize();
      this._quat.setFromUnitVectors(this._up, this._dir);
      this.dummy.position.copy(b.pos);
      this.dummy.quaternion.copy(this._quat);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.bulletInstanced.setMatrixAt(i, this.dummy.matrix);
    }
    this.bulletInstanced.instanceMatrix.needsUpdate = true;

    // Update missiles
    for (const m of this.missiles) {
      if (!m.active) continue;
      m.life += dt;
      if (m.life >= m.maxLife) {
        m.active = false;
        m.mesh.visible = false;
        continue;
      }

      this._dir.subVectors(playerPos, m.pos).normalize();
      const speed = m.vel.length();
      m.vel.normalize().lerp(this._dir, Math.min(1, dt * 1.55)).normalize().multiplyScalar(speed);
      m.pos.addScaledVector(m.vel, dt);

      m.mesh.position.copy(m.pos);
      this._dir.copy(m.vel).normalize();
      m.mesh.lookAt(m.pos.x + this._dir.x, m.pos.y + this._dir.y, m.pos.z + this._dir.z);
      m.mesh.rotateY(Math.PI);

      m.smokeTimer += dt;
      if (m.smokeTimer >= 0.04) {
        m.smokeTimer = 0;
        this._dir.set(
          (Math.random() - 0.5) * 3,
          (Math.random() - 0.5) * 3,
          (Math.random() - 0.5) * 3,
        );
        this.spawnParticle(m.pos, this._dir, 0.9, 0.78, 2.7, 0xcbd5e1);
      }
    }

    // Update particles
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) {
        this.dummy.position.set(0, -99999, 0);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(0.001, 0.001, 0.001);
        this.dummy.updateMatrix();
        this.particleInstanced.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.dummy.position.set(0, -99999, 0);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(0.001, 0.001, 0.001);
        this.dummy.updateMatrix();
        this.particleInstanced.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      p.pos.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(Math.max(0, 1 - dt * 1.4));
      const t = p.life / p.maxLife;
      const scale = p.startScale + (p.endScale - p.startScale) * t;
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.set(t * 2, t * 3, 0);
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.particleInstanced.setMatrixAt(i, this.dummy.matrix);
    }
    this.particleInstanced.instanceMatrix.needsUpdate = true;

    // Update tumbling debris chunks
    for (let i = 0; i < MAX_DEBRIS; i++) {
      const d = this.debris[i];
      if (!d.active) {
        this.dummy.position.set(0, -99999, 0);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(0.001, 0.001, 0.001);
        this.dummy.updateMatrix();
        this.debrisInstanced.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      d.life += dt;
      if (d.life >= d.maxLife) {
        d.active = false;
        this.dummy.position.set(0, -99999, 0);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(0.001, 0.001, 0.001);
        this.dummy.updateMatrix();
        this.debrisInstanced.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      d.vel.y -= 18 * dt;
      d.pos.addScaledVector(d.vel, dt);
      d.rot.addScaledVector(d.rotVel, dt);
      const t = d.life / d.maxLife;
      const fadeScale = d.baseScale * Math.max(0.05, 1 - t * t);

      this.dummy.position.copy(d.pos);
      this.dummy.rotation.set(d.rot.x, d.rot.y, d.rot.z);
      this.dummy.scale.setScalar(fadeScale);
      this.dummy.updateMatrix();
      this.debrisInstanced.setMatrixAt(i, this.dummy.matrix);
    }
    this.debrisInstanced.instanceMatrix.needsUpdate = true;

    // Update shockwave rings
    for (const r of this.shockwaves) {
      if (!r.active) continue;
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const t = r.life / r.maxLife;
      r.mesh.scale.setScalar(1.2 + t * 18);
      r.mat.opacity = Math.max(0, 0.85 * (1 - t));
    }
  }

  public clearAll(): void {
    this.dummy.position.set(0, -99999, 0);
    this.dummy.rotation.set(0, 0, 0);
    this.dummy.scale.set(0.001, 0.001, 0.001);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.bullets.length; i++) {
      this.bullets[i].active = false;
      this.bulletInstanced.setMatrixAt(i, this.dummy.matrix);
    }
    this.bulletInstanced.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
      this.particleInstanced.setMatrixAt(i, this.dummy.matrix);
    }
    this.particleInstanced.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.debris.length; i++) {
      this.debris[i].active = false;
      this.debrisInstanced.setMatrixAt(i, this.dummy.matrix);
    }
    this.debrisInstanced.instanceMatrix.needsUpdate = true;
    for (const r of this.shockwaves) {
      r.active = false;
      r.mesh.visible = false;
    }
    for (const m of this.missiles) {
      m.active = false;
      m.mesh.visible = false;
    }
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
