import { newLife } from './fish/LifeCycle';
import { FishContacts } from './fish/FishContacts';
import { disposeMeshes } from './disposeMeshes';
import * as THREE from 'three';
import { FISH_SPECIES, getEffectiveMaxSizeCm, getSpeciesById } from '../data/fishSpecies';
import { FishSexChoice, WaterType } from '../types/aquarium';
import { getSandHeight, TANK_DIMENSIONS } from './constants';
import { FishEntity, TankBehaviorContext } from './FishEntity';
import { FishMeshFactory } from './FishMeshFactory';

export class FishManager {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly factory = new FishMeshFactory();
  private readonly entities: FishEntity[] = [];
  private readonly speciesSizesCm: Record<string, number> = {};
  private readonly contacts = new FishContacts();
  private readonly frame: FishEntity[] = [];
  private waterLevel = TANK_DIMENSIONS.waterLevel;
  private nextUid = 1;

  private selectedUid: string | null = null;
  private hoveredUid: string | null = null;
  private readonly highlightRing: THREE.Mesh;
  private readonly hoverRing: THREE.Mesh;
  private elapsed = 0;
  private exposureTime = 0;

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
      if (fish.species.id === speciesId && fish.life.mature) {
        fish.setSizeCm(clamped, this.waterLevel);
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
    // Existing individuals keep their biological length. Bounds handle clearance.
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
    disposeMeshes(removed.rig.root);
    return removed;
  }

  public clearAllFish(): void {
    for (const fish of this.entities) {
      fish.alive = false;
      this.group.remove(fish.rig.root);
      disposeMeshes(fish.rig.root);
    }
    this.entities.length = 0;
    this.exposureTime = 0;
    this.selectedUid = null;
    this.hoveredUid = null;
    this.highlightRing.visible = false;
    this.hoverRing.visible = false;
  }

  public spawnPopulationForWaterType(waterType: WaterType, volumeLiters: number): void {
    this.clearAllFish();
    this.enforceTankSizeStunting(volumeLiters);
    for (const species of FISH_SPECIES) {
      if (species.waterType !== waterType) continue;
      for (let i = 0; i < species.defaultCount; i++) {
        this.addFish(species.id, volumeLiters);
      }
    }
  }

  public setWaterLevel(level: number): void {
    this.waterLevel = level;
  }

  public clampAllFishToBounds(solids: readonly THREE.Box3[]): void {
    for (const fish of this.entities) {
      fish.bounds.measure();
      fish.bounds.constrain(this.waterLevel, solids);
    }
  }

  public snapshot() {
    return {
      fish: this.entities.map(f => f.snapshot()), sizes: this.getSpeciesSizesCm(),
      nextUid: this.nextUid, exposure: this.exposureTime,
    };
  }

  public restore(state: ReturnType<FishManager['snapshot']>, volume: number): void {
    this.clearAllFish();
    this.nextUid = state.nextUid;
    this.exposureTime = state.exposure ?? 0;
    for (const sp of FISH_SPECIES) this.speciesSizesCm[sp.id] = state.sizes[sp.id];
    for (const saved of state.fish) {
      const fish = this.addFish(saved.species, volume, { uid: saved.uid });
      fish?.restore(saved, this.waterLevel);
    }
  }

  public addFish(speciesId: string, volumeLiters = 225,
    { uid: savedUid, sex = 'random', juvenile = false }: { uid?: string; sex?: FishSexChoice; juvenile?: boolean } = {}
  ): FishEntity | null {
    const species = getSpeciesById(speciesId);
    if (!species) return null;

    const uid = savedUid ?? `fish-${this.nextUid++}`;
    const maxAllowed = getEffectiveMaxSizeCm(species, volumeLiters);
    const chosenCm = Math.max(
      species.minSizeCm,
      Math.min(maxAllowed, this.speciesSizesCm[speciesId] ?? species.minSizeCm)
    );
    if (!savedUid && !juvenile) this.speciesSizesCm[speciesId] = Number(chosenCm.toFixed(1));

    const rig = this.factory.createFish(species, uid, chosenCm);

    const x = (Math.random() - 0.5) * Math.max(0.8, TANK_DIMENSIONS.width - 2.2);
    const z = (Math.random() - 0.5) * Math.max(0.6, TANK_DIMENSIONS.depth - 1.6);
    const sandY = getSandHeight(x, z);
    let y = Math.min(2.2, this.waterLevel - 0.5);
    if (species.swimZone === 'top') y = Math.max(sandY + 0.6, this.waterLevel - 0.8);
    else if (species.swimZone === 'bottom') y = sandY + 0.35;
    else y = sandY + (this.waterLevel - sandY) * 0.5;

    const entity = new FishEntity(uid, species, rig, new THREE.Vector3(x, y, z),
      chosenCm, this.waterLevel, newLife(species, juvenile, sex));
    this.entities.push(entity);
    this.group.add(rig.root);
    return entity;
  }

  public removeOneFishOfSpecies(speciesId: string): boolean {
    const selected = this.getSelectedFish();
    const fish = selected?.species.id === speciesId ? selected : this.findFirstFishOfSpecies(speciesId);
    return !!fish && !!this.killFish(fish.uid);
  }

  /** Relative basal excretion of living fish, scaled to a 10 cm individual. */
  public getMetabolicLoad(): number {
    let load = 0;
    for (const fish of this.entities) {
      if (fish.alive) load += (fish.sizeCm / 10) ** 1.8 * fish.physiology.metabolicRate;
    }
    return load;
  }

  public getIndividuals() {
    return this.entities.map(fish => ({
      uid: fish.uid, name: fish.name, speciesId: fish.species.id, size: fish.sizeCm,
      selected: fish.uid === this.selectedUid,
      stage: fish.life.stage, age: fish.life.state.age, female: fish.life.state.female,
      brood: fish.life.state.brood, sick: fish.life.ill,
      health: Math.round(fish.physiology.health), stress: Math.round(fish.physiology.stress),
      hunger: Math.round(fish.hunger), cause: fish.physiology.cause,
    }));
  }

  private updatePhysiology(dt: number, ctx: TankBehaviorContext): void {
    this.exposureTime += dt;
    if (this.exposureTime + 1e-8 < 0.5) return;
    const counts = this.getSpeciesCounts();
    const pressure = this.getMetabolicLoad() * 9 / ctx.water.liters;
    const elapsed = 0.5;
    this.exposureTime = Math.max(0, this.exposureTime - elapsed);
    const frame = this.entities.slice();
    for (const fish of frame) {
      const threatened = this.entities.some(other => other.canHunt(fish)
        && other.position.distanceToSquared(fish.position) < 5.2);
      fish.physiology.step(elapsed, ctx.water, ctx.lighting, fish.hunger,
        counts[fish.species.id], pressure, threatened);
      const maxSize = getEffectiveMaxSizeCm(fish.species, ctx.water.liters);
      const life = fish.life;
      const result = life.step(elapsed, fish.physiology, fish.hunger, fish.sizeCm, maxSize);
      const name = fish.name + ' (' + fish.species.name + ')';
      if (result.cause) {
        this.killFish(fish.uid);
        ctx.onProduceWaste(fish.position, Math.max(0.25, (fish.sizeCm / 6) ** 1.8));
        ctx.onLifeEvent(name + ' öldü · ' + result.cause);
        continue;
      }
      if (result.growth > 0) fish.setSizeCm(fish.sizeCm + result.growth, this.waterLevel);
      if (result.illnessChanged) ctx.onLifeEvent(name + (life.ill ? ' hastalandı.' : ' iyileşti.'));
      if (result.hatch) {
        if (life.ill || fish.physiology.stress > 45 || pressure > 1.2) {
          ctx.onLifeEvent(name + ' için yavru gelişimi durdu.');
          continue;
        }
        const child = this.addFish(fish.species.id, ctx.water.liters, { juvenile: true });
        if (child) {
          child.position.copy(fish.position);
          child.setSizeCm(fish.species.minSizeCm * 0.3, this.waterLevel);
          child.bounds.constrain(this.waterLevel, ctx.obstacleBoxes);
          ctx.onLifeEvent(name + ' adlı balığın yavrusu ' + child.name + ' dünyaya geldi.');
        }
      }
    }
    for (const fish of frame) {
      if (!fish.alive || !fish.life.state.female || !fish.life.canPair
        || pressure > 0.85 || ctx.water.liters < fish.species.minTankLiters) continue;
      const mate = frame.find(other => other.alive && other.species === fish.species
        && !other.life.state.female && other.life.canPair);
      if (mate) {
        fish.life.pair(mate.life);
        ctx.onLifeEvent(fish.name + ' ve ' + mate.name + ' üreme dönemine girdi.');
      }
    }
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

  public update(dt: number, ctx: TankBehaviorContext): void {
    this.elapsed += dt;

    this.waterLevel = ctx.waterLevel;
    this.updatePhysiology(dt, ctx);
    // Predation can remove an earlier element mid-step. Keep the iteration stable.
    this.frame.push(...this.entities);
    for (const fish of this.frame) fish.update(dt, this.frame, ctx);
    this.frame.length = 0;
    this.contacts.resolve(this.entities, ctx);
  }

  /** Camera and selection remain interactive even while simulation time is paused. */
  public updateHighlights(camera: THREE.PerspectiveCamera): void {
    const selected = this.selectedUid ? this.getEntityByUid(this.selectedUid) : undefined;
    if (selected && camera.zoom <= 1) {
      this.highlightRing.visible = true;
      this.highlightRing.position.copy(selected.position);
      this.highlightRing.quaternion.copy(camera.quaternion);
      const pulse = selected.rig.root.scale.x * selected.rig.turnDiameter * (1.19 + Math.sin(this.elapsed * 4.5) * 0.035);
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
      this.hoverRing.scale.setScalar(hovered.rig.root.scale.x * hovered.rig.turnDiameter * 1.2);
    } else {
      this.hoverRing.visible = false;
    }
  }

  public dispose(): void {
    this.clearAllFish();
    this.factory.dispose();
    this.highlightRing.geometry.dispose();
    (this.highlightRing.material as THREE.Material).dispose();
    this.hoverRing.geometry.dispose();
    (this.hoverRing.material as THREE.Material).dispose();
    this.scene.remove(this.highlightRing, this.hoverRing, this.group);
  }
}
