import * as THREE from 'three';
import type { FishSpecies } from '../../types/aquarium';
import type { LoftProfile } from './FishGeometry';

export class FishFace {
  private readonly eyes: THREE.Group[] = [];
  private readonly station: number;

  constructor(parent: THREE.Group, species: FishSpecies, profile: LoftProfile) {
    const shape = species.bodyShape;
    const puffer = shape === 'puffer';
    this.station = shape === 'eel' ? 0.082 : shape === 'butterfly' ? 0.257
      : shape === 'shark' ? 0.114 : puffer ? 0.124 : 0.179;
    const radius = shape === 'eel' ? 0.017 : shape === 'shark' || shape === 'pleco' ? 0.023
      : puffer ? 0.061 : species.pattern === 'banggai' ? 0.059 : shape === 'torpedo' ? 0.032 : 0.039;
    const sphere = new THREE.SphereGeometry(radius, 20, 14);
    const irisColor = species.pattern === 'porcupine' || species.pattern === 'neon' ? 0x46e2dc
      : ['piranha', 'angel-stripes', 'discus'].includes(species.pattern) ? 0xff6228 : 0xffbc48;
    const iris = new THREE.MeshStandardMaterial({ color: irisColor, emissive: irisColor, emissiveIntensity: 0.28 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x080e18, roughness: 0.34 });
    const glint = new THREE.MeshBasicMaterial({ color: 0xfaffff });
    for (const side of [-1, 1]) {
      const eye = new THREE.Group();
      const rim = new THREE.Mesh(sphere, dark);
      rim.scale.x = 0.59;
      const ring = new THREE.Mesh(sphere, iris);
      ring.scale.set(0.49, 0.874, 0.874);
      ring.position.x = side * radius * 0.24;
      const pupil = new THREE.Mesh(sphere, dark);
      pupil.scale.set(0.36, 0.657, 0.657);
      pupil.position.set(side * radius * 0.476, 0, radius * 0.075);
      const light = new THREE.Mesh(sphere, glint);
      light.scale.setScalar(0.146);
      light.position.set(side * radius * 0.789, radius * 0.3, radius * 0.265);
      eye.rotation.y = -side * (puffer ? 0.625 : 0.246);
      eye.add(rim, ring, pupil, light);
      this.eyes.push(eye);
      parent.add(eye);
    }
    this.attach(profile);
    if (puffer) {
      const lip = new THREE.MeshStandardMaterial({ color: 0xf0b179, roughness: 0.6 });
      for (const sign of [-1, 1]) {
        const beak = new THREE.Mesh(sphere, lip);
        beak.position.set(0, sign * 0.016, profile.length / 2);
        beak.scale.set(0.79, 0.25, 0.36);
        parent.add(beak);
      }
    }
  }

  public attach(profile: LoftProfile): void {
    const t = this.station;
    const top = profile.dorsalY(t);
    const y = THREE.MathUtils.lerp(profile.ventralY(t), top, 0.677);
    const width = profile.maxHalfWidth * profile.widthScale(t) * 0.903;
    this.eyes[0].position.set(-width, y, (0.5 - t) * profile.length);
    this.eyes[1].position.set(width, y, (0.5 - t) * profile.length);
  }
}
