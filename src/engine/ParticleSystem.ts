import * as THREE from 'three';
import { getSandHeight, TANK_DIMENSIONS } from './constants';

interface BubbleParticle {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  speed: number;
  wobblePhase: number;
  wobbleAmp: number;
  emitterIndex: number;
}

export interface FoodPellet {
  id: number;
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  sinkSpeed: number;
  eaten: boolean;
}

export interface WasteParticle {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  sinkSpeed: number;
  age: number;
  settled: boolean;
  cleaned?: boolean;
}

interface FilterJetBubble {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export class ParticleSystem {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;

  private bubbles: BubbleParticle[] = [];
  private bubbleEmitters: THREE.Vector3[] = [];
  private bubbleGeo: THREE.SphereGeometry;
  private bubbleMat: THREE.MeshPhysicalMaterial;

  private planktonPoints!: THREE.Points;
  private planktonBasePositions!: Float32Array;

  private foodPellets: FoodPellet[] = [];
  private foodGeo: THREE.DodecahedronGeometry;
  private foodMat: THREE.MeshStandardMaterial;
  private nextFoodId = 1;

  // Biological fish waste (defecation) particles
  private wasteParticles: WasteParticle[] = [];
  private wasteGeo: THREE.CapsuleGeometry;
  private wasteMat: THREE.MeshStandardMaterial;

  // Filter motor outflow micro-bubble stream
  private filterJetBubbles: FilterJetBubble[] = [];
  private filterOutflowPos = new THREE.Vector3(4.1, 3.75, -1.9);
  private filterRunning = true;
  private waterLevel: number = TANK_DIMENSIONS.waterLevel;
  private elapsed = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.group.name = 'ParticleSystem';

    this.bubbleGeo = new THREE.SphereGeometry(0.045, 8, 8);
    this.bubbleMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.55,
      roughness: 0.05,
      metalness: 0.1,
      transmission: 0.5,
    });

    this.foodGeo = new THREE.DodecahedronGeometry(0.045, 0);
    this.foodMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.7,
      metalness: 0.05,
      emissive: 0x451a03,
      emissiveIntensity: 0.35,
    });

    this.wasteGeo = new THREE.CapsuleGeometry(0.014, 0.055, 4, 6);
    this.wasteMat = new THREE.MeshStandardMaterial({
      color: 0x4a3828,
      roughness: 0.94,
      metalness: 0.02,
    });

    this.initBubbles(55);
    this.initFilterJetBubbles(34);
    this.initPlankton(130);
    this.scene.add(this.group);
  }

  public setFilterConfig(outflowPos: THREE.Vector3, running: boolean): void {
    this.filterOutflowPos.copy(outflowPos);
    this.filterRunning = running;
  }

  public setWaterLevel(level: number): void {
    this.waterLevel = level;
  }

  private initFilterJetBubbles(count: number): void {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.bubbleGeo, this.bubbleMat);
      mesh.scale.setScalar(0.28 + Math.random() * 0.45);
      mesh.position.copy(this.filterOutflowPos);
      this.group.add(mesh);
      this.filterJetBubbles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: Math.random() * 2.2,
        maxLife: 1.5 + Math.random() * 1.4,
      });
    }
  }

  public spawnFishWaste(worldPos: THREE.Vector3): void {
    const maxWaste = 45;
    if (this.wasteParticles.length >= maxWaste) {
      const oldest = this.wasteParticles.shift();
      if (oldest) this.group.remove(oldest.mesh);
    }

    const mesh = new THREE.Mesh(this.wasteGeo, this.wasteMat);
    mesh.position.copy(worldPos);
    mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    mesh.castShadow = true;
    this.group.add(mesh);

    this.wasteParticles.push({
      mesh,
      position: mesh.position,
      sinkSpeed: 0.16 + Math.random() * 0.08,
      age: 0,
      settled: false,
    });
  }

  public getWasteCount(): number {
    return this.wasteParticles.length;
  }

  public getSettledWaste(): WasteParticle[] {
    return this.wasteParticles.filter((w) => w.settled && !w.cleaned);
  }

  public consumeWaste(waste: WasteParticle): boolean {
    if (waste.cleaned) return false;
    waste.cleaned = true;
    const idx = this.wasteParticles.indexOf(waste);
    if (idx !== -1) {
      this.wasteParticles.splice(idx, 1);
    }
    this.group.remove(waste.mesh);
    return true;
  }

  /**
   * Vacuums away accumulated waste from the sand during a water change.
   */
  public clearWaste(fraction = 1): void {
    const toRemove = Math.ceil(this.wasteParticles.length * fraction);
    for (let i = 0; i < toRemove; i++) {
      const w = this.wasteParticles.shift();
      if (w) this.group.remove(w.mesh);
    }
  }

  public setBubbleEmitters(positions: THREE.Vector3[]): void {
    // ZERO phantom bubbles: only emit air-column bubbles from real placed air diffusers / chests!
    this.bubbleEmitters = positions.map((p) => p.clone());
  }

  private initBubbles(count: number): void {
    this.bubbleEmitters = [];
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.bubbleGeo, this.bubbleMat);
      const scale = 0.45 + Math.random() * 1.15;
      mesh.scale.setScalar(scale);
      mesh.visible = false;

      const bubble: BubbleParticle = {
        mesh,
        x: 0,
        y: 0.5 + Math.random() * 3.5,
        z: 0,
        speed: 0.55 + Math.random() * 0.7,
        wobblePhase: Math.random() * Math.PI * 2,
        wobbleAmp: 0.04 + Math.random() * 0.07,
        emitterIndex: i,
      };
      this.group.add(mesh);
      this.bubbles.push(bubble);
    }
  }

  private initPlankton(count: number): void {
    const positions = new Float32Array(count * 3);
    const halfW = TANK_DIMENSIONS.width * 0.46;
    const halfD = TANK_DIMENSIONS.depth * 0.44;

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 2 * halfW;
      positions[i * 3 + 1] = 0.6 + Math.random() * (TANK_DIMENSIONS.waterLevel - 0.9);
      positions[i * 3 + 2] = (Math.random() - 0.5) * 2 * halfD;
    }

    this.planktonBasePositions = new Float32Array(positions);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.045,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.planktonPoints = new THREE.Points(geo, mat);
    this.group.add(this.planktonPoints);
  }

  public dropFood(count = 16): void {
    const maxFood = 40;
    const toSpawn = Math.min(count, maxFood - this.foodPellets.length);
    for (let i = 0; i < toSpawn; i++) {
      const mesh = new THREE.Mesh(this.foodGeo, this.foodMat);
      const x = (Math.random() - 0.5) * 4.6;
      const z = (Math.random() - 0.5) * 2.1;
      const y = TANK_DIMENSIONS.waterLevel - 0.08 - Math.random() * 0.25;
      mesh.position.set(x, y, z);
      mesh.scale.set(1.2, 0.65, 1.0);
      this.group.add(mesh);

      this.foodPellets.push({
        id: this.nextFoodId++,
        mesh,
        position: mesh.position,
        sinkSpeed: 0.14 + Math.random() * 0.14,
        eaten: false,
      });
    }
  }

  public getActiveFood(): FoodPellet[] {
    return this.foodPellets.filter((f) => !f.eaten);
  }

  public consumeFood(pellet: FoodPellet): void {
    if (pellet.eaten) return;
    pellet.eaten = true;
    this.group.remove(pellet.mesh);
  }

  public update(dt: number): void {
    this.elapsed += dt;

    // Update rising bubbles — ONLY visible when real bubble-emitting decor exists!
    const emitterCount = this.bubbleEmitters.length;
    for (let i = 0; i < this.bubbles.length; i++) {
      const b = this.bubbles[i];
      if (emitterCount === 0) {
        b.mesh.visible = false;
        continue;
      }
      b.mesh.visible = true;
      b.y += b.speed * dt;
      const wobbleX = Math.sin(this.elapsed * 3.4 + b.wobblePhase) * b.wobbleAmp;
      const wobbleZ = Math.cos(this.elapsed * 2.8 + b.wobblePhase) * b.wobbleAmp;

      if (b.y >= this.waterLevel - 0.05 || b.y < 0.25) {
        const emitter = this.bubbleEmitters[i % emitterCount];
        b.x = emitter.x + (Math.random() - 0.5) * 0.26;
        b.y = emitter.y + Math.random() * 0.12;
        b.z = emitter.z + (Math.random() - 0.5) * 0.26;
      }

      b.mesh.position.set(b.x + wobbleX, b.y, b.z + wobbleZ);
    }

    // Update internal filter motor outflow micro-bubble stream
    for (let i = 0; i < this.filterJetBubbles.length; i++) {
      const jb = this.filterJetBubbles[i];
      if (!this.filterRunning) {
        jb.mesh.visible = false;
        continue;
      }
      jb.mesh.visible = true;
      jb.life += dt;
      if (jb.life >= jb.maxLife || jb.mesh.position.y >= this.waterLevel - 0.05) {
        jb.life = 0;
        jb.maxLife = 1.4 + Math.random() * 1.4;
        jb.mesh.position.set(
          this.filterOutflowPos.x + (Math.random() - 0.5) * 0.06,
          this.filterOutflowPos.y + (Math.random() - 0.5) * 0.06,
          this.filterOutflowPos.z + (Math.random() - 0.5) * 0.06
        );
        jb.vel.set(
          -(2.0 + Math.random() * 1.1),
          (Math.random() - 0.3) * 0.25,
          0.35 + (Math.random() - 0.5) * 0.35
        );
      } else {
        // Horizontal drag + natural buoyancy curving stream upward
        jb.vel.x *= Math.max(0.5, 1 - dt * 1.15);
        jb.vel.y += dt * 0.72;
        jb.mesh.position.addScaledVector(jb.vel, dt);
      }
    }

    // Update biological fish waste particles (slowly sink & settle on the sand)
    for (let i = this.wasteParticles.length - 1; i >= 0; i--) {
      const w = this.wasteParticles[i];
      w.age += dt;
      const floorY = getSandHeight(w.position.x, w.position.z) + 0.02;
      if (w.position.y > floorY) {
        w.position.y = Math.max(floorY, w.position.y - w.sinkSpeed * dt);
        // Subtle drift from filter current
        if (this.filterRunning) {
          w.position.x -= 0.06 * dt;
        }
        w.mesh.rotation.z += dt * 0.7;
      } else {
        w.settled = true;
        w.mesh.rotation.x = Math.PI / 2;
      }

      // Natural slow biological breakdown when filter is running
      if (this.filterRunning && w.age > 55) {
        this.group.remove(w.mesh);
        this.wasteParticles.splice(i, 1);
      }
    }

    // Drift suspended micro-plankton
    const pAttr = this.planktonPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pAttr.count; i++) {
      const bx = this.planktonBasePositions[i * 3];
      const by = this.planktonBasePositions[i * 3 + 1];
      const bz = this.planktonBasePositions[i * 3 + 2];
      pAttr.setXYZ(
        i,
        bx + Math.sin(this.elapsed * 0.35 + i) * 0.16,
        by + Math.cos(this.elapsed * 0.28 + i * 1.3) * 0.08,
        bz + Math.sin(this.elapsed * 0.31 + i * 0.7) * 0.12
      );
    }
    pAttr.needsUpdate = true;

    // Update sinking food flakes
    for (let i = this.foodPellets.length - 1; i >= 0; i--) {
      const f = this.foodPellets[i];
      if (f.eaten) {
        this.foodPellets.splice(i, 1);
        continue;
      }
      const floorY = getSandHeight(f.position.x, f.position.z) + 0.05;
      if (f.position.y > floorY) {
        f.position.y -= f.sinkSpeed * dt;
        f.position.x += Math.sin(this.elapsed * 2 + f.id) * 0.04 * dt;
        f.mesh.rotation.y += dt * 1.4;
      }
    }
  }

  public dispose(): void {
    this.bubbleGeo.dispose();
    this.bubbleMat.dispose();
    this.foodGeo.dispose();
    this.foodMat.dispose();
    this.wasteGeo.dispose();
    this.wasteMat.dispose();
    this.planktonPoints.geometry.dispose();
    (this.planktonPoints.material as THREE.Material).dispose();
    this.scene.remove(this.group);
  }
}
