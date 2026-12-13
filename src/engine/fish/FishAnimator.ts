import { refreshSurface } from './FishGeometry';
import * as THREE from 'three';
import type { FishSpecies } from '../../types/aquarium';
import type { BuiltFishRig } from '../FishMeshFactory';

/** Owns local body deformation only. The entity controls the world pose. */
export class FishAnimator {
  private swimPhase = Math.random() * Math.PI * 2;

  constructor(private readonly species: FishSpecies, private readonly rig: BuiltFishRig) {}

  public update(dt: number, thrust: number): void {
    const wiggleBoost = this.species.behavior === 'anemone-host' ? 1.38 : 1.0;
    this.swimPhase += dt * (4.0 + thrust * 5.0) * wiggleBoost;

    const { puffer, flexible, spineLength, spineAmplitude, tailPivot, leftFin, rightFin } = this.rig;
    puffer?.update(dt);
    const inflated = puffer?.inflation ?? 0;
    const eel = this.species.bodyShape === 'eel';
    const shark = this.species.bodyShape === 'shark';
    const freq = eel ? 7.6 : 4.2;
    const amplitude = spineAmplitude * (eel || shark ? 1 : 0.36 + 0.54 * thrust);
    // Bend the back, belly and every attached sail from the same resting pose.
    for (const { geometry, rest } of flexible) {
      const pos = geometry.attributes.position;
      let previousZ = NaN;
      let offset = 0;
      for (let i = 0; i < pos.count; i++) {
        const z = rest[3 * i + 2];
        if (z !== previousZ) {
          offset = this.displacement(z, spineLength, freq, amplitude, eel);
          previousZ = z;
        }
        pos.setX(i, rest[3 * i] + offset);
      }
      refreshSurface(geometry);
    }
    tailPivot.position.x = puffer ? 0 : this.displacement(tailPivot.position.z, spineLength, freq, amplitude, eel);
    tailPivot.rotation.y = Math.cos(this.swimPhase - freq) * (eel ? 0.48 : 0.32) * (1 - inflated * 0.77);
    this.rig.bodyGroup.rotation.y = eel || shark ? 0 : Math.sin(this.swimPhase) * 0.035;
    const flutter = Math.sin(this.swimPhase * (puffer ? 2.7 : 1.15));
    const spread = shark ? 0.94 + flutter * 0.048 : (puffer ? 0.88 : 0.57) + flutter * 0.233;
    leftFin.rotation.y = -spread;
    rightFin.rotation.y = spread;
  }

  private displacement(z: number, length: number, frequency: number, amplitude: number, eel: boolean): number {
    // The first 16% of the spine is the rigid head.
    const flex = THREE.MathUtils.clamp((0.34 - z / length) / 0.84, 0, 1);
    return Math.sin(this.swimPhase - flex * frequency) * Math.pow(flex, eel ? 1.25 : 1.7) * amplitude;
  }
}
