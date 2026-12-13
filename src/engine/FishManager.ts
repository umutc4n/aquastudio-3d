import * as THREE from 'three';
import { FISH_SPECIES, getEffectiveMaxSizeCm, getSpeciesById } from '../data/fishSpecies';
import { WaterType } from '../types/aquarium';
import { getSandHeight, TANK_DIMENSIONS } from './constants';
import { FishEntity, TankBehaviorContext } from './FishEntity';
import { FishMeshFactory } from './FishMeshFactory';

export class FishManager {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly factory = new FishMeshFactory();
  private readonly entities: FishEntity[] = [];
  private readonly speciesSizesCm: Record<string, number> = {};
  private nextUid = 1;

  private selectedUid: string | null = null;
  private hoveredUid: string | null = null;
  private readonly highlightRing: THREE.Mesh;
  private readonly hoverRing: THREE.Mesh;
  private elapsed = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.group.name = 'FishManager';

    // Refined hairline focus reticle around selected fish
    const ringGeo = new THREE.RingGeometry(0.47, 0.495, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf5f5f4,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    this.highlightRing = new THREE.Mesh(ringGeo, ringMat);
    this.highlightRing.visible = false;
    this.scene.add(this.highlightRing);

    const hoverGeo = new THREE.RingGeometry(0.43, 0.45, 36);
    const hoverMat = new THREE.MeshBasicMaterial({
      color: 0xd6d3d1,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    this.hoverRing = new THREE.Mesh(hoverGeo, hoverMat);
    this.hoverRing.visible = false;
    this.scene.add(this.hoverRing);

    this.scene.add(this.group);
    // Initialize default per-species size to biological minimum/mid-juvenile; start tank EMPTY!
    for (const sp of FISH_SPECIES) {
      this.speciesSizesCm[sp.id] = Number(
        (sp.minSizeCm + (sp.maxSizeCm - sp.minSizeCm) * 0.35).toFixed(1)
      );
    }
  }

  public getSpeciesSizesCm(): Record<string, number> {
    return { ...this.speciesSizesCm };
  }

  public setSpeciesSizeCm(speciesId: string, desiredCm: number, volumeLiters: number): number {
    const sp = getSpeciesById(speciesId);
    if (!sp) return desiredCm;
    const maxAllowed = getEffectiveMaxSizeCm(sp, volumeLiters);
    const clamped = Number(Math.max(sp.minSizeCm, Math.min(maxAllowed, desiredCm)).toFixed(1));
    this.speciesSizesCm[speciesId] = clamped;
    for (const fish of this.entities) {
      if (fish.species.id === speciesId) {
        fish.setSizeCm(clamped);
      }
    }
    return clamped;
  }

  public enforceTankSizeStunting(volumeLiters: number): void {
    for (const sp of FISH_SPECIES) {
      const maxAllowed = getEffectiveMaxSizeCm(sp, volumeLiters);
      if ((this.speciesSizesCm[sp.id] ?? sp.minSizeCm) > maxAllowed) {
        this.speciesSizesCm[sp.id] = maxAllowed;
      }
    }
    for (const fish of this.entities) {
      const maxAllowed = getEffectiveMaxSizeCm(fish.species, volumeLiters);
      if (fish.sizeCm > maxAllowed) {
        fish.setSizeCm(maxAllowed);
      }
    }
  }

  public killFish(uid: string): FishEntity | null {
    const idx = this.entities.findIndex((e) => e.uid === uid);
    if (idx === -1) return null;
    const [removed] = this.entities.splice(idx, 1);
    removed.alive = false;
    if (this.selectedUid === removed.uid) {
      this.selectedUid = null;
      this.highlightRing.visible = false;
    }
    if (this.hoveredUid === removed.uid) {
      this.hoveredUid = null;
      this.hoverRing.visible = false;
    }
    this.group.remove(removed.rig.root);
    return removed;
  }

  public clearAllFish(): void {
    for (const fish of this.entities) {
      this.group.remove(fish.rig.root);
    }
    this.entities.length = 0;
    this.selectedUid = null;
    this.hoveredUid = null;
    this.highlightRing.visible = false;
    this.hoverRing.visible = false;
  }

  public spawnPopulationForWaterType(waterType: WaterType): void {
    this.clearAllFish();
    for (const species of FISH_SPECIES) {
      if (species.waterType !== waterType) continue;
      for (let i = 0; i < species.defaultCount; i++) {
        this.addFish(species.id);
      }
    }
  }

  public clampAllFishToBounds(): void {
    const hardW = Math.max(0.4, TANK_DIMENSIONS.width * 0.5 - 0.55);
    const hardD = Math.max(0.4, TANK_DIMENSIONS.depth * 0.5 - 0.5);
    const hardMaxY = TANK_DIMENSIONS.waterLevel - 0.28;
    for (const fish of this.entities) {
      fish.position.x = Math.max(-hardW, Math.min(hardW, fish.position.x));
      fish.position.z = Math.max(-hardD, Math.min(hardD, fish.position.z));
      const minY = getSandHeight(fish.position.x, fish.position.z) + 0.24;
      fish.position.y = Math.max(minY, Math.min(hardMaxY, fish.position.y));
      fish.rig.root.position.copy(fish.position);
    }
  }

  public addFish(speciesId: string, volumeLiters = 225): FishEntity | null {
    const species = getSpeciesById(speciesId);
    if (!species) return null;

    const uid = `fish-${this.nextUid++}`;
    const maxAllowed = getEffectiveMaxSizeCm(species, volumeLiters);
    const chosenCm = Math.max(
      species.minSizeCm,
      Math.min(maxAllowed, this.speciesSizesCm[speciesId] ?? species.minSizeCm)
    );
    this.speciesSizesCm[speciesId] = Number(chosenCm.toFixed(1));

    const rig = this.factory.createFish(species, uid, chosenCm);

    const x = (Math.random() - 0.5) * Math.max(0.8, TANK_DIMENSIONS.width - 2.2);
    const z = (Math.random() - 0.5) * Math.max(0.6, TANK_DIMENSIONS.depth - 1.6);
    const sandY = getSandHeight(x, z);
    let y = Math.min(2.2, TANK_DIMENSIONS.waterLevel - 0.5);
    if (species.swimZone === 'top') y = Math.max(sandY + 0.6, TANK_DIMENSIONS.waterLevel - 0.8);
    else if (species.swimZone === 'bottom') y = sandY + 0.35;
    else y = sandY + (TANK_DIMENSIONS.waterLevel - sandY) * 0.5;

    const entity = new FishEntity(uid, species, rig, new THREE.Vector3(x, y, z), chosenCm);
    this.entities.push(entity);
    this.group.add(rig.root);
    return entity;
  }

  public removeOneFishOfSpecies(speciesId: string): boolean {
    const index = this.entities.findIndex((e) => e.species.id === speciesId);
    if (index === -1) return false;
    const [removed] = this.entities.splice(index, 1);
    if (this.selectedUid === removed.uid) {
      this.selectedUid = null;
    }
    if (this.hoveredUid === removed.uid) {
      this.hoveredUid = null;
    }
    this.group.remove(removed.rig.root);
    return true;
  }

  public getSpeciesCounts(): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const s of FISH_SPECIES) counts[s.id] = 0;
    for (const e of this.entities) {
      counts[e.species.id] = (counts[e.species.id] ?? 0) + 1;
    }
    return counts;
  }

  public getTotalFishCount(): number {
    return this.entities.length;
  }

  public getRaycastTargets(): THREE.Object3D[] {
    return this.entities.map((e) => e.rig.hitMesh);
  }

  public getEntityByUid(uid: string): FishEntity | undefined {
    return this.entities.find((e) => e.uid === uid);
  }

  public findFirstFishOfSpecies(speciesId: string): FishEntity | undefined {
    return this.entities.find((e) => e.species.id === speciesId);
  }

  public setSelectedFish(uid: string | null): void {
    this.selectedUid = uid;
  }

  public getSelectedFish(): FishEntity | undefined {
    return this.selectedUid ? this.getEntityByUid(this.selectedUid) : undefined;
  }

  public setHoveredFish(uid: string | null): void {
    this.hoveredUid = uid;
  }

  public update(dt: number, camera: THREE.Camera, ctx: TankBehaviorContext): void {
    this.elapsed += dt;

    for (const fish of this.entities) {
      fish.update(dt, this.entities, ctx);
    }

    // HARD 3D solid fish-to-fish collision resolution so fish NEVER clip through each other
    this.resolveFishCollisions(ctx.waterLevel);

    // Update billboarded selection & hover rings
    const selected = this.selectedUid ? this.getEntityByUid(this.selectedUid) : undefined;
    if (selected) {
      this.highlightRing.visible = true;
      this.highlightRing.position.copy(selected.position);
      this.highlightRing.quaternion.copy(camera.quaternion);
      const pulse = selected.species.scale * (0.95 + Math.sin(this.elapsed * 4.5) * 0.08);
      this.highlightRing.scale.setScalar(pulse);
    } else {
      this.highlightRing.visible = false;
    }

    const hovered =
      this.hoveredUid && this.hoveredUid !== this.selectedUid
        ? this.getEntityByUid(this.hoveredUid)
        : undefined;
    if (hovered) {
      this.hoverRing.visible = true;
      this.hoverRing.position.copy(hovered.position);
      this.hoverRing.quaternion.copy(camera.quaternion);
      this.hoverRing.scale.setScalar(hovered.species.scale * 0.92);
    } else {
      this.hoverRing.visible = false;
    }
  }

  private resolveFishCollisions(waterLevel: number): void {
    const n = this.entities.length;
    if (n < 2) return;

    const diff = new THREE.Vector3();
    const hardW = Math.max(0.35, TANK_DIMENSIONS.width * 0.5 - 0.48);
    const hardD = Math.max(0.35, TANK_DIMENSIONS.depth * 0.5 - 0.42);
    const hardMaxY = waterLevel - 0.22;

    for (let i = 0; i < n; i++) {
      const a = this.entities[i];
      if (!a.alive) continue;
      const rA = Math.max(0.14, a.rig.root.scale.x * 0.34);

      for (let j = i + 1; j < n; j++) {
        const b = this.entities[j];
        if (!b.alive) continue;
        // Allow active predator-prey catch contact!
        if (a.canHunt(b) || b.canHunt(a)) continue;

        const rB = Math.max(0.14, b.rig.root.scale.x * 0.34);
        const minDist = rA + rB;
        diff.subVectors(a.position, b.position);
        const distSq = diff.lengthSq();

        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            diff.divideScalar(dist);
          } else {
            diff.set(1, 0, 0);
          }
          const push = (minDist - dist) * 0.52;
          a.position.addScaledVector(diff, push);
          b.position.addScaledVector(diff, -push);

          // Deflect inward velocity gently so they glide cleanly past one another
          const relVel = a.velocity.clone().sub(b.velocity).dot(diff);
          if (relVel < 0) {
            a.velocity.addScaledVector(diff, -relVel * 0.45);
            b.velocity.addScaledVector(diff, relVel * 0.45);
          }

          // Re-clamp inside tank bounds
          for (const f of [a, b]) {
            f.position.x = Math.max(-hardW, Math.min(hardW, f.position.x));
            f.position.z = Math.max(-hardD, Math.min(hardD, f.position.z));
            const minY = getSandHeight(f.position.x, f.position.z) + 0.2;
            f.position.y = Math.max(minY, Math.min(hardMaxY, f.position.y));
            f.rig.root.position.copy(f.position);
          }
        }
      }
    }
  }

  public dispose(): void {
    this.factory.dispose();
    this.highlightRing.geometry.dispose();
    (this.highlightRing.material as THREE.Material).dispose();
    this.hoverRing.geometry.dispose();
    (this.hoverRing.material as THREE.Material).dispose();
    this.scene.remove(this.highlightRing, this.hoverRing, this.group);
  }
}
