import * as THREE from 'three';
import type { FishSpecies } from '../../types/aquarium';

export interface LoftProfile {
  length: number;
  maxHalfWidth: number;
  dorsalY: (t: number) => number; // t = 0 (nose) .. 1 (tail peduncle)
  ventralY: (t: number) => number;
  widthScale: (t: number) => number;
}

/**
 * Builds a smooth 3D lofted fish body along Z:
 *  - Nose at +length/2
 *  - Caudal peduncle (tail base) at -length/2
 *  - Clean UV mapping: U = 0 (nose) .. 1 (tail), V = 0 (belly) .. 1 (back)
 */
export function createLoftedBodyGeometry(profile: LoftProfile, lengthSegs = 26): THREE.BufferGeometry {
  const radialSegs = 24;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs; // 0 = nose (+Z), 1 = tail base (-Z)
    const z = (0.5 - t) * profile.length;

    const topY = profile.dorsalY(t);
    const botY = profile.ventralY(t);
    const midY = (topY + botY) * 0.5;
    const halfH = (topY - botY) * 0.5;
    const halfW = profile.maxHalfWidth * profile.widthScale(t);

    for (let j = 0; j < radialSegs; j++) {
      const phi = (j / radialSegs) * Math.PI * 2; // 0 = top, PI/2 = right, PI = bottom, 3PI/2 = left
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);

      // Slightly fuller upper flank, sleeker belly keel
      const x = sinP * halfW;
      const y = midY + cosP * halfH;

      positions.push(x, y, z);

      // Symmetric side-projected UVs so left and right flanks show identical biological markings
      const u = t;
      const v = (cosP + 1) * 0.5;
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * radialSegs + j;
      const b = (i + 1) * radialSegs + j;
      const c = (i + 1) * radialSegs + ((j + 1) % radialSegs);
      const d = i * radialSegs + ((j + 1) % radialSegs);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Close the small mouth and caudal cross sections. The dorsal seam shares normals.
  const end = lengthSegs * radialSegs;
  for (let j = 1; j < radialSegs - 1; j++) {
    indices.push(0, j + 1, j, end, end + j, end + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// A rounded chest and a distinct, narrow tail joint. The posterior stays
// fixed during inflation so both median fins and the tail remain anchored.
export function pufferProfile(amount: number): LoftProfile {
  const bulge = (t: number) => Math.sqrt(Math.max(0, 1 - ((t - 0.41) / 0.41) ** 2));
  const chest = (t: number) => Math.sqrt(t) * (1 - t) ** 1.45 * 3.05;
  const radius = (t: number) => 0.027 + 0.155 * chest(t) + amount * 0.25 * bulge(t);
  const center = (t: number) => -0.05 * amount * bulge(t);
  return {
    length: 0.98, maxHalfWidth: 0.44,
    widthScale: t => radius(t) / 0.44,
    dorsalY: t => radius(t) + center(t),
    ventralY: t => -radius(t) + center(t),
  };
}

export function getProfileForSpecies(species: FishSpecies): LoftProfile {
  if (species.bodyShape === 'puffer') return pufferProfile(0);
  const base = silhouette(species);
  // Keep a muscular peduncle instead of tapering the fish to a single point.
  const joint = species.bodyShape === 'eel' ? 0.021 : 0.048;
  const blend = (t: number) => THREE.MathUtils.smoothstep(t, 0.79, 1);
  const width = (t: number) => Math.min(1.1, base.widthScale(t));
  return {
    ...base,
    widthScale: t => THREE.MathUtils.lerp(width(t), joint * 0.55 / base.maxHalfWidth, blend(t)),
    dorsalY: t => THREE.MathUtils.lerp(base.dorsalY(t), joint, blend(t)) + 0.012 * Math.exp(-t * 32),
    ventralY: t => THREE.MathUtils.lerp(base.ventralY(t), -joint, blend(t)) - 0.012 * Math.exp(-t * 32),
  };
}

function silhouette(species: FishSpecies): LoftProfile {
  // Helper: smooth teardrop envelope that pinches cleanly at nose (0) and peduncle (1)
  const pinch = (t: number, nosePow = 0.55, tailPow = 1.25) =>
    Math.pow(Math.max(0, t), nosePow) * Math.pow(Math.max(0, 1 - t), tailPow);

  switch (species.bodyShape) {
    case 'fantail':
      return {
        length: 0.76, maxHalfWidth: 0.17,
        dorsalY: t => 0.02 + pinch(t, 0.65, 1.12) * 0.96,
        ventralY: t => -0.02 - pinch(t, 0.54, 1.2) * 0.72,
        widthScale: t => 0.07 + pinch(t, 0.58, 1.1) * 2.8,
      };
    case 'butterfly': {
      const chest = (t: number) => THREE.MathUtils.smoothstep(t, 0.09, 0.37);
      const oval = (t: number) => Math.sin(Math.PI * t) ** 0.62 * (0.12 + 0.88 * chest(t));
      return {
        length: 0.91, maxHalfWidth: 0.092,
        dorsalY: t => 0.012 + 0.325 * oval(t),
        ventralY: t => -0.012 - 0.275 * oval(t),
        widthScale: t => 0.09 + 0.91 * oval(t),
      };
    }
    case 'angelfish':
      return {
        length: 0.72,
        maxHalfWidth: 0.086,
        dorsalY: (t) => 0.01 + Math.sin(Math.pow(t, 0.75) * Math.PI) * 0.36 * (1 - t * 0.15),
        ventralY: (t) => -0.01 - Math.sin(Math.pow(t, 0.8) * Math.PI) * 0.34 * (1 - t * 0.15),
        widthScale: (t) => Math.sin(t * Math.PI) * (1 - t * 0.35) + 0.08,
      };
    case 'disc':
      return {
        length: 0.76,
        maxHalfWidth: 0.095,
        dorsalY: (t) => Math.sin(t * Math.PI) * 0.36,
        ventralY: (t) => -Math.sin(t * Math.PI) * 0.35,
        widthScale: (t) => Math.sin(t * Math.PI) * 0.95 + 0.06,
      };
    case 'tang':
      return {
        length: 0.84,
        maxHalfWidth: 0.095,
        dorsalY: (t) => 0.02 + Math.pow(Math.sin(t * Math.PI), 0.78) * 0.27,
        ventralY: (t) => -0.02 - Math.pow(Math.sin(t * Math.PI), 0.82) * 0.24,
        widthScale: (t) => pinch(t, 0.5, 0.95) * 2.5 + 0.08,
      };
    case 'torpedo': // Neon Tetra
      return {
        length: 0.76,
        maxHalfWidth: 0.075,
        dorsalY: (t) => Math.pow(Math.sin(t * Math.PI), 0.7) * 0.115,
        ventralY: (t) => -Math.pow(Math.sin(t * Math.PI), 0.75) * 0.105,
        widthScale: (t) => pinch(t, 0.45, 0.95) * 2.4 + 0.08,
      };
    case 'betta':
      return {
        length: 0.78,
        maxHalfWidth: 0.085,
        dorsalY: (t) => 0.01 + Math.pow(Math.sin(t * Math.PI), 0.72) * 0.135,
        ventralY: (t) => -0.01 - Math.pow(Math.sin(t * Math.PI), 0.8) * 0.13,
        widthScale: (t) => pinch(t, 0.5, 1.0) * 2.45 + 0.08,
      };
    case 'corydoras':
      return {
        length: 0.76,
        maxHalfWidth: 0.125,
        dorsalY: (t) => 0.03 + Math.pow(Math.sin(Math.pow(t, 0.7) * Math.PI), 0.75) * 0.2,
        // Distinct flat bottom for benthic foraging
        ventralY: (t) => -0.065 * Math.pow(Math.sin(t * Math.PI), 0.4),
        widthScale: (t) => pinch(t, 0.42, 1.05) * 2.6 + 0.1,
      };
    case 'pleco':
      // Flattened armored body with broad head & completely flat suction belly
      return {
        length: 0.88,
        maxHalfWidth: 0.165,
        dorsalY: (t) => 0.015 + Math.pow(Math.sin(Math.pow(t, 0.65) * Math.PI), 0.72) * 0.13,
        ventralY: (t) => -0.038 * Math.pow(Math.sin(t * Math.PI), 0.3),
        widthScale: (t) => pinch(t, 0.32, 1.35) * 2.95 + 0.09,
      };
    case 'piranha':
      // Authentic Red-Bellied Piranha: blunt forehead, protruding bulldog underbite jaw,
      // steep muscular dorsal arch, deep crimson belly keel, narrow caudal peduncle
      return {
        length: 0.84,
        maxHalfWidth: 0.115,
        dorsalY: (t) => {
          if (t < 0.14) return 0.02 + Math.pow(t / 0.14, 0.55) * 0.19;
          return 0.02 + Math.pow(Math.sin(Math.pow(t, 0.72) * Math.PI), 0.78) * 0.265;
        },
        ventralY: (t) => {
          // Protruding lower bulldog jaw near nose (t < 0.12), then deep rounded crimson chest
          if (t < 0.1) return -0.045 - (t / 0.1) * 0.181;
          return -0.02 - Math.pow(Math.sin(Math.pow(t, 0.62) * Math.PI), 0.7) * 0.275;
        },
        widthScale: (t) => pinch(t, 0.38, 1.05) * 2.5 + 0.09,
      };
    case 'eel':
      // Slender, pointed-snout serpentine freshwater Fire Eel (tapers gracefully to ribbon tail)
      return {
        length: 1.28,
        maxHalfWidth: 0.054,
        dorsalY: (t) => Math.pow(Math.sin(Math.pow(t, 0.75) * Math.PI), 0.42) * 0.064 * (1 - t * 0.25),
        ventralY: (t) => -Math.pow(Math.sin(Math.pow(t, 0.75) * Math.PI), 0.42) * 0.056 * (1 - t * 0.28),
        widthScale: (t) => Math.pow(Math.sin(Math.pow(t, 0.72) * Math.PI), 0.46) * 0.94 + 0.08,
      };
    case 'shark':
      // Sleek hydrodynamic torpedo shark with pointed rostrum & tapered peduncle
      return {
        length: 1.34,
        maxHalfWidth: 0.135,
        dorsalY: (t) => 0.02 + Math.pow(Math.sin(Math.pow(t, 0.68) * Math.PI), 0.75) * 0.17,
        ventralY: (t) => -0.01 - Math.pow(Math.sin(Math.pow(t, 0.72) * Math.PI), 0.82) * 0.13,
        widthScale: (t) => pinch(t, 0.42, 1.15) * 2.7 + 0.08,
      };
    case 'lionfish':
      return {
        length: 0.84,
        maxHalfWidth: 0.115,
        dorsalY: (t) => 0.01 + Math.pow(Math.sin(t * Math.PI), 0.72) * 0.22,
        ventralY: (t) => -0.01 - Math.pow(Math.sin(t ** 0.78 * Math.PI), 0.75) * 0.19,
        widthScale: (t) => pinch(t, 0.46, 0.95) * 2.5 + 0.08,
      };
    case 'oval': // Clownfish
    default:
      return {
        length: 0.78,
        maxHalfWidth: 0.115,
        dorsalY: (t) => Math.pow(Math.sin(t ** 0.78 * Math.PI), 0.72) * (species.pattern === 'gramma' ? 0.148 : 0.21),
        ventralY: (t) => -Math.pow(Math.sin(t ** 0.78 * Math.PI), 0.75) * (species.pattern === 'gramma' ? 0.13 : 0.19),
        widthScale: (t) => pinch(t, 0.48, 0.95) * 2.55 + 0.08,
      };
  }
}

export function refreshSurface(geometry: THREE.BufferGeometry): void {
  geometry.attributes.position.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.boundingSphere ??= new THREE.Sphere();
  geometry.boundingBox!.getBoundingSphere(geometry.boundingSphere);
}
