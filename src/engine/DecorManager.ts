import { disposeMeshes } from './disposeMeshes';
import * as THREE from 'three';
import { getDecorById } from '../data/decorCatalog';
import { PlacedDecorData } from '../types/aquarium';
import { getSandHeight, TANK_DIMENSIONS } from './constants';
import { BuiltDecorAsset, DecorMeshFactory } from './DecorMeshFactory';

interface PlacedDecorEntity {
  data: PlacedDecorData;
  asset: BuiltDecorAsset;
  worldBox: THREE.Box3;
}

const GLASS_CLEARANCE = 0.14;

export class DecorManager {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly factory = new DecorMeshFactory();
  private readonly items = new Map<string, PlacedDecorEntity>();
  private nextUid = 1;

  // Ghost preview for placement mode
  private ghostGroup: THREE.Group | null = null;
  private ghostCatalogId: string | null = null;
  private ghostRotationY = 0;
  private ghostScale = 1.0;
  private ghostValid = true;
  private ghostPosition = new THREE.Vector3(0, 0.35, 0);

  // Selection ring for editing an already-placed decoration
  private selectedUid: string | null = null;
  private readonly selectionRing: THREE.Mesh;
  private elapsed = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.group.name = 'DecorManager';

    const ringGeo = new THREE.RingGeometry(0.62, 0.72, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe7e5e4,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    this.scene.add(this.group);
  }

  /**
   * Computes exact world-space Box3 of obj, auto-fits scale if it exceeds small tank inner bounds,
   * and shifts x/z strictly inside all 4 glass walls with GLASS_CLEARANCE so nothing EVER clips out!
   */
  private fitAndClampTransform(obj: THREE.Object3D, data: PlacedDecorData): THREE.Box3 {
    const innerHalfW = Math.max(0.5, TANK_DIMENSIONS.width * 0.5 - GLASS_CLEARANCE);
    const innerHalfD = Math.max(0.45, TANK_DIMENSIONS.depth * 0.5 - GLASS_CLEARANCE);
    const maxWaterH = Math.max(1.0, TANK_DIMENSIONS.waterLevel - 0.32);

    // 1. Apply initial transform and measure actual rotated 3D bounding box
    const y0 = getSandHeight(data.x, data.z) - 0.04;
    obj.position.set(data.x, y0, data.z);
    obj.rotation.set(0, data.rotationY, 0);
    obj.scale.setScalar(data.scale);
    if (getDecorById(data.catalogId)?.category === 'plant') {
      for (const child of obj.children) if (child instanceof THREE.Group) child.scale.y = 1;
    }
    obj.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(obj);
    const size = new THREE.Vector3();
    box.getSize(size);

    // 2. Auto-scale down if the object is physically wider/deeper/taller than the tank allows (e.g. Nano 60cm!)
    const maxSpanX = innerHalfW * 1.72;
    const maxSpanZ = innerHalfD * 1.72;
    const maxSpanY = maxWaterH * 0.94;

    let shrink = 1.0;
    if (size.x > maxSpanX && size.x > 0.001) shrink = Math.min(shrink, maxSpanX / size.x);
    if (size.z > maxSpanZ && size.z > 0.001) shrink = Math.min(shrink, maxSpanZ / size.z);
    if (size.y > maxSpanY && size.y > 0.001) shrink = Math.min(shrink, maxSpanY / size.y);

    if (shrink < 0.999) {
      data.scale = Math.max(0.32, Number((data.scale * shrink).toFixed(3)));
      obj.scale.setScalar(data.scale);
      obj.updateMatrixWorld(true);
      box.setFromObject(obj);
    }

    // 3. Exact Box3 wall clamping so NOT A SINGLE VERTEX pokes through any glass wall!
    let dx = 0;
    let dz = 0;
    if (box.min.x < -innerHalfW) dx = -innerHalfW - box.min.x;
    else if (box.max.x > innerHalfW) dx = innerHalfW - box.max.x;

    if (box.min.z < -innerHalfD) dz = -innerHalfD - box.min.z;
    else if (box.max.z > innerHalfD) dz = innerHalfD - box.max.z;

    if (dx !== 0 || dz !== 0) {
      data.x += dx;
      data.z += dz;
      const y1 = getSandHeight(data.x, data.z) - 0.04;
      obj.position.set(data.x, y1, data.z);
      obj.updateMatrixWorld(true);
      box.setFromObject(obj);
    }

    return box;
  }

  public addDecor(input: Omit<PlacedDecorData, 'uid'>): PlacedDecorData | null {
    const catalogItem = getDecorById(input.catalogId);
    if (!catalogItem) return null;

    const uid = `decor-${this.nextUid++}`;
    const data: PlacedDecorData = {
      uid,
      catalogId: input.catalogId,
      x: input.x,
      z: input.z,
      rotationY: input.rotationY,
      scale: input.scale,
    };

    const asset = this.factory.createDecor(data.catalogId, uid);
    this.group.add(asset.group);
    const worldBox = this.fitAndClampTransform(asset.group, data);
    this.items.set(uid, { data, asset, worldBox });

    return data;
  }

  public removeDecor(uid: string): boolean {
    const entry = this.items.get(uid);
    if (!entry) return false;
    this.group.remove(entry.asset.group);
    disposeMeshes(entry.asset.group);
    this.items.delete(uid);
    if (this.selectedUid === uid) {
      this.selectedUid = null;
      this.selectionRing.visible = false;
    }
    return true;
  }

  public clearAll(): void {
    for (const uid of Array.from(this.items.keys())) {
      this.removeDecor(uid);
    }
  }

  public loadLayout(layout: Omit<PlacedDecorData, 'uid'>[]): void {
    this.clearAll();
    for (const item of layout) {
      this.addDecor(item);
    }
    this.reclampAllDecorToBounds();
  }

  /**
   * Re-fits every placed decoration inside the current tank size AND runs an iterative
   * 2D AABB collision separation solver so items never clip through glass OR overlap each other!
   */
  public reclampAllDecorToBounds(equipmentBoxes: THREE.Box3[] = []): void {
    const list = Array.from(this.items.values());

    // First pass: auto-fit scale & clamp inside glass walls
    for (const entry of list) {
      entry.worldBox = this.fitAndClampTransform(entry.asset.group, entry.data);
    }

    // Iterative collision separation between decorations + equipment
    const iterations = 12;
    for (let iter = 0; iter < iterations; iter++) {
      let movedAny = false;

      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        const catA = getDecorById(a.data.catalogId);
        // Push away from internal filter motor & heater
        for (const eq of equipmentBoxes) {
          if (this.boxesOverlapXZ(a.worldBox, eq, 0.04)) {
            const cA = new THREE.Vector3();
            const cEq = new THREE.Vector3();
            a.worldBox.getCenter(cA);
            eq.getCenter(cEq);
            const dx = cA.x - cEq.x;
            const dz = cA.z - cEq.z;
            const len = Math.max(0.01, Math.hypot(dx, dz));
            a.data.x += (dx / len) * 0.14;
            a.data.z += (dz / len) * 0.14;
            a.worldBox = this.fitAndClampTransform(a.asset.group, a.data);
            movedAny = true;
          }
        }

        // Push overlapping solid decorations apart
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j];
          const catB = getDecorById(b.data.catalogId);
          // Allow plants to nestle slightly closer to rocks
          const margin = catA?.category === 'plant' || catB?.category === 'plant' ? -0.18 : -0.06;
          if (!this.boxesOverlapXZ(a.worldBox, b.worldBox, margin)) continue;

          const overlapX =
            Math.min(a.worldBox.max.x, b.worldBox.max.x) -
            Math.max(a.worldBox.min.x, b.worldBox.min.x);
          const overlapZ =
            Math.min(a.worldBox.max.z, b.worldBox.max.z) -
            Math.max(a.worldBox.min.z, b.worldBox.min.z);

          const cAx = (a.worldBox.min.x + a.worldBox.max.x) * 0.5;
          const cBx = (b.worldBox.min.x + b.worldBox.max.x) * 0.5;
          const cAz = (a.worldBox.min.z + a.worldBox.max.z) * 0.5;
          const cBz = (b.worldBox.min.z + b.worldBox.max.z) * 0.5;

          if (overlapX < overlapZ) {
            const push = (overlapX * 0.38) * (cAx < cBx ? -1 : 1);
            a.data.x += push;
            b.data.x -= push;
          } else {
            const push = (overlapZ * 0.38) * (cAz < cBz ? -1 : 1);
            a.data.z += push;
            b.data.z -= push;
          }

          a.worldBox = this.fitAndClampTransform(a.asset.group, a.data);
          b.worldBox = this.fitAndClampTransform(b.asset.group, b.data);
          movedAny = true;
        }
      }

      if (!movedAny) break;
    }

    if (this.selectedUid) {
      const sel = this.items.get(this.selectedUid);
      if (sel) this.updateSelectionRingTransform(sel);
    }
  }

  private boxesOverlapXZ(a: THREE.Box3, b: THREE.Box3, pad = 0): boolean {
    return (
      a.min.x - pad < b.max.x &&
      a.max.x + pad > b.min.x &&
      a.min.z - pad < b.max.z &&
      a.max.z + pad > b.min.z
    );
  }

  public exportLayout(): Omit<PlacedDecorData, 'uid'>[] {
    return Array.from(this.items.values()).map(({ data }) => ({
      catalogId: data.catalogId,
      x: Number(data.x.toFixed(3)),
      z: Number(data.z.toFixed(3)),
      rotationY: Number(data.rotationY.toFixed(3)),
      scale: Number(data.scale.toFixed(3)),
    }));
  }

  /** Approximate leaf area scales with the square of the placed plant size. */
  public getPlantArea(): number {
    let area = 0;
    for (const { data } of this.items.values()) {
      if (getDecorById(data.catalogId)?.category === 'plant') area += data.scale ** 2;
    }
    return area;
  }

  public getPlacedCount(): number {
    return this.items.size;
  }

  public getDecorData(uid: string): PlacedDecorData | undefined {
    return this.items.get(uid)?.data;
  }

  public updateSelectedDecor(
    patch: Partial<Pick<PlacedDecorData, 'x' | 'z' | 'rotationY' | 'scale'>>
  ): PlacedDecorData | null {
    if (!this.selectedUid) return null;
    const entry = this.items.get(this.selectedUid);
    if (!entry) return null;

    if (patch.scale !== undefined) entry.data.scale = patch.scale;
    if (patch.rotationY !== undefined) entry.data.rotationY = patch.rotationY;
    if (patch.x !== undefined) entry.data.x = patch.x;
    if (patch.z !== undefined) entry.data.z = patch.z;

    entry.worldBox = this.fitAndClampTransform(entry.asset.group, entry.data);
    this.updateSelectionRingTransform(entry);
    return { ...entry.data };
  }

  public setSelectedDecor(uid: string | null): PlacedDecorData | null {
    this.selectedUid = uid;
    if (!uid) {
      this.selectionRing.visible = false;
      return null;
    }
    const entry = this.items.get(uid);
    if (!entry) {
      this.selectionRing.visible = false;
      return null;
    }
    this.selectionRing.visible = true;
    this.updateSelectionRingTransform(entry);
    return { ...entry.data };
  }

  public getSelectedDecorUid(): string | null {
    return this.selectedUid;
  }

  private updateSelectionRingTransform(entry: PlacedDecorEntity): void {
    const cat = getDecorById(entry.data.catalogId);
    const radiusScale = (cat?.footprintRadius ?? 0.7) * entry.data.scale * 1.15;
    const y = getSandHeight(entry.data.x, entry.data.z) + 0.03;
    this.selectionRing.position.set(entry.data.x, y, entry.data.z);
    this.selectionRing.scale.setScalar(radiusScale);
  }

  // --- Ghost Placement Preview with Real Box3 Collision Detection ---

  public startPlacement(catalogId: string): void {
    this.cancelPlacement();
    const cat = getDecorById(catalogId);
    if (!cat) return;

    this.ghostCatalogId = catalogId;
    this.ghostRotationY = 0;
    this.ghostScale = cat.defaultScale;

    const built = this.factory.createDecor(catalogId);
    this.ghostGroup = built.group;
    this.ghostValid = true;
    this.setGhostTint(true);
    this.ghostGroup.visible = false;
    this.scene.add(this.ghostGroup);
  }

  public cancelPlacement(): void {
    if (this.ghostGroup) {
      this.scene.remove(this.ghostGroup);
      disposeMeshes(this.ghostGroup);
      this.ghostGroup = null;
    }
    this.ghostCatalogId = null;
  }

  public isPlacing(): boolean {
    return this.ghostCatalogId !== null;
  }

  public rotateGhost(deltaRad = Math.PI / 6): void {
    this.ghostRotationY = (this.ghostRotationY + deltaRad) % (Math.PI * 2);
    if (this.ghostGroup) {
      this.ghostGroup.rotation.y = this.ghostRotationY;
    }
  }

  public updateGhostPosition(
    worldX: number,
    worldZ: number,
    equipmentBoxes: THREE.Box3[] = []
  ): void {
    if (!this.ghostGroup || !this.ghostCatalogId) return;

    const tempData: PlacedDecorData = {
      uid: 'ghost',
      catalogId: this.ghostCatalogId,
      x: worldX,
      z: worldZ,
      rotationY: this.ghostRotationY,
      scale: this.ghostScale,
    };

    this.ghostGroup.visible = true;
    const ghostBox = this.fitAndClampTransform(this.ghostGroup, tempData);
    this.ghostScale = tempData.scale;
    this.ghostPosition.set(tempData.x, this.ghostGroup.position.y, tempData.z);

    // Check real Box3 collision against existing decor AND filter/heater equipment
    let valid = true;
    for (const entry of this.items.values()) {
      if (this.boxesOverlapXZ(ghostBox, entry.worldBox, -0.08)) {
        valid = false;
        break;
      }
    }
    if (valid) {
      for (const eq of equipmentBoxes) {
        if (this.boxesOverlapXZ(ghostBox, eq, 0.04)) {
          valid = false;
          break;
        }
      }
    }

    if (valid !== this.ghostValid) {
      this.ghostValid = valid;
      this.setGhostTint(valid);
    }
  }

  private setGhostTint(valid: boolean): void {
    if (!this.ghostGroup) return;
    const tint = new THREE.Color(valid ? 0x34d399 : 0xfb7185);
    const previous = new Set<THREE.Material>();
    this.ghostGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) {
          previous.add(material);
        }
        const mat = new THREE.MeshStandardMaterial({
          color: tint,
          emissive: tint,
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.55,
          roughness: 0.4,
          depthWrite: false,
        });
        obj.material = mat;
        obj.castShadow = false;
      }
    });
    for (const material of previous) material.dispose();
  }

  public confirmPlacement(): PlacedDecorData | null {
    if (!this.ghostCatalogId || !this.ghostGroup || !this.ghostGroup.visible || !this.ghostValid) {
      return null;
    }
    return this.addDecor({
      catalogId: this.ghostCatalogId,
      x: this.ghostPosition.x,
      z: this.ghostPosition.z,
      rotationY: this.ghostRotationY,
      scale: this.ghostScale,
    });
  }

  public getRaycastTargets(): THREE.Object3D[] {
    return Array.from(this.items.values()).map((e) => e.asset.group);
  }

  /**
   * Returns exact 3D Box3 colliders for all solid placed decorations (for fish 3D avoidance).
   */
  public getSolidColliderBoxes(): THREE.Box3[] {
    const result: THREE.Box3[] = [];
    for (const entry of this.items.values()) {
      const cat = getDecorById(entry.data.catalogId);
      if (!cat || cat.category === 'plant') continue;
      result.push(entry.worldBox);
    }
    return result;
  }

  public getBubbleEmitters() {
    const emitters: { position: THREE.Vector3; intermittent: boolean }[] = [];
    for (const entry of this.items.values()) {
      if (entry.asset.bubbleOffset) {
        const worldPos = entry.asset.bubbleOffset
          .clone()
          .multiplyScalar(entry.data.scale)
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), entry.data.rotationY)
          .add(entry.asset.group.position);
        emitters.push({ position: worldPos, intermittent: entry.data.catalogId === 'treasure-chest' });
      }
    }
    return emitters;
  }

  public getAnemonePositions(): THREE.Vector3[] {
    const res: THREE.Vector3[] = [];
    for (const entry of this.items.values()) {
      if (entry.data.catalogId === 'sea-anemone') {
        const p = entry.asset.group.position.clone();
        p.y += 0.72 * entry.data.scale;
        res.push(p);
      }
    }
    return res;
  }

  public getRockPositions(): THREE.Vector3[] {
    const res: THREE.Vector3[] = [];
    for (const entry of this.items.values()) {
      const cat = getDecorById(entry.data.catalogId);
      if (cat && (cat.category === 'rock' || cat.category === 'coral')) {
        const p = entry.asset.group.position.clone();
        p.y += 0.65 * entry.data.scale;
        res.push(p);
      }
    }
    return res;
  }

  public update(dt: number, growth: number, flow: number): void {
    this.elapsed += dt;

    for (const entry of this.items.values()) {
      const plant = getDecorById(entry.data.catalogId)?.category === 'plant';
      for (const part of entry.asset.swayParts) {
        // Leave space for mature blades within the original fitted footprint.
        if (plant) part.scale.y = 0.74 + 0.26 * growth;
        const baseRotX = (part.userData.baseRotX as number) ?? 0;
        const phase = (part.userData.swayPhase as number) ?? 0;
        part.rotation.x = baseRotX + Math.sin(this.elapsed * 1.65 + phase) * (0.028 + 0.057 * flow);
      }
    }

    if (this.selectionRing.visible) {
      const mat = this.selectionRing.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.55 + Math.sin(this.elapsed * 4.0) * 0.2;
    }
  }

  public dispose(): void {
    this.cancelPlacement();
    this.clearAll();
    this.selectionRing.geometry.dispose();
    (this.selectionRing.material as THREE.Material).dispose();
    this.scene.remove(this.selectionRing, this.group);
  }
}
