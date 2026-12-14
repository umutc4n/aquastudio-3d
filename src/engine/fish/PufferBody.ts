import * as THREE from 'three';
import { refreshSurface, pufferProfile, type LoftProfile } from './FishGeometry';
import type { FishFace } from './FishFace';

const { lerp, smoothstep } = THREE.MathUtils;

// Each porcupinefish has a single mesh of six-sided spines.
// Bases follow the skin. The tips pivot from swept back to radial as it expands.
class SpineField {
  private readonly surface = new THREE.BufferGeometry();
  private readonly sockets: [number, number][] = [];

  constructor(parent: THREE.Group) {
    const indices: number[] = [];
    const colors: number[] = [];
    for (let row = 0; row < 10; row++) {
      const count = 9 + Math.round(6 * Math.sin(row * Math.PI / 9));
      for (let j = 0; j < count; j++) {
        const angle = (j + row * 0.5) * 2 * Math.PI / count;
        // Leave both pectoral sockets clear of spines.
        if (Math.abs(row - 2) <= 1 && Math.abs(Math.cos(angle) + 0.07) < 0.23) continue;
        const k = this.sockets.length * 7;
        this.sockets.push([0.205 + row * 0.06, angle]);
        for (let i = 0; i < 6; i++) {
          indices.push(k + i, k + (i + 1) % 6, k + 6);
          colors.push(0.39, 0.21, 0.068);
        }
        colors.push(1, 0.96, 0.68);
      }
    }
    this.surface.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    this.surface.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(colors.length), 3));
    this.surface.setIndex(indices);
    parent.add(new THREE.Mesh(this.surface, new THREE.MeshStandardMaterial({
      vertexColors: true, side: THREE.DoubleSide, roughness: 0.55,
    })));
  }

  public pose(profile: LoftProfile, amount: number): void {
    const positions = this.surface.attributes.position;
    let k = 0;
    for (const [t, phi] of this.sockets) {
      const s = Math.sin(phi), c = Math.cos(phi);
      const radius = profile.widthScale(t) * profile.maxHalfWidth;
      const center = profile.dorsalY(t) - radius;
      const z = (0.5 - t) * profile.length;
      // Fold along the narrowing flank, so a resting spine cannot stick
      // straight out behind the belly. Keep the root embedded as it pivots.
      const foldedT = t + 0.082;
      const foldedR = profile.widthScale(foldedT) * profile.maxHalfWidth;
      const foldedCenter = profile.dorsalY(foldedT) - foldedR;
      const pitch = (0.41 - t) * 2.6;
      const tipR = lerp(foldedR + 0.008, radius + Math.cos(pitch) * 0.113, amount);
      const tipZ = lerp((0.5 - foldedT) * profile.length, z + Math.sin(pitch) * 0.113, amount);
      const size = 0.011 + 0.009 * amount;
      for (let j = 0; j < 6; j++) {
        const a = j * Math.PI / 3;
        const side = size * Math.sin(a);
        const root = radius - 0.006 + (1 - amount) * size * Math.cos(a);
        positions.setXYZ(k++, s * root + c * side, center + c * root - s * side,
          z + size * Math.cos(a) * amount);
      }
      positions.setXYZ(k++, s * tipR, lerp(foldedCenter, center, amount) + c * tipR, tipZ);
    }
    refreshSurface(this.surface);
  }
}

/** A local pose controller. Simulation time drives expansion, hold and recovery. */
export class PufferBody {
  private readonly spines?: SpineField;
  private static readonly expandSeconds = 0.82;
  private static readonly holdUntil = 3.1;
  private static readonly relaxUntil = 5.1;
  private static readonly readyAfter = 8;
  private elapsed = PufferBody.readyAfter;
  private amount = -1;

  constructor(
    parent: THREE.Group,
    private readonly skin: THREE.BufferGeometry,
    private readonly face: FishFace,
    private readonly fins: THREE.Mesh[],
    spiny: boolean,
  ) {
    if (spiny) this.spines = new SpineField(parent);
    this.pose(0);
  }

  public get inflation(): number { return this.amount; }

  public inflate(manual = false): void {
    if (manual || this.elapsed >= PufferBody.readyAfter) {
      // Invert smoothstep so triggering during recovery cannot snap the skin.
      this.elapsed = PufferBody.expandSeconds * (0.5 - Math.sin(Math.asin(1 - 2 * this.amount) / 3));
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;
    const phase = smoothstep(this.elapsed, 0, PufferBody.expandSeconds)
      * (1 - smoothstep(this.elapsed, PufferBody.holdUntil, PufferBody.relaxUntil));
    this.pose(phase);
  }

  public pose(amount: number): void {
    if (amount === this.amount) return;
    this.amount = amount;
    const profile = pufferProfile(amount);
    const { position, uv } = this.skin.attributes;
    let previous = -1, r = 0, center = 0;
    for (let i = 0; i < position.count; i++) {
      const t = uv.getX(i);
      if (t !== previous) {
        previous = t;
        r = profile.maxHalfWidth * profile.widthScale(t);
        center = profile.dorsalY(t) - r;
      }
      const c = 2 * uv.getY(i) - 1;
      const s = Math.sign(position.getX(i)) * Math.sqrt(Math.max(0, 1 - c * c));
      position.setXY(i, s * r, center + c * r);
    }
    refreshSurface(this.skin);
    this.face.attach(profile);
    this.spines?.pose(profile, amount);
    for (const fin of this.fins) {
      const side = Math.sign(fin.position.x);
      const r = profile.maxHalfWidth * profile.widthScale(0.325);
      fin.position.set(side * r * 0.982, profile.dorsalY(0.325) - r * 1.07, profile.length * 0.175);
    }
  }
}
