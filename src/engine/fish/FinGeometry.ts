import * as THREE from 'three';
import type { FishSpecies } from '../../types/aquarium';
import type { LoftProfile } from './FishGeometry';

type Point = [number, number, number];
type Surface = (ray: number, span: number) => Point;
const { lerp } = THREE.MathUtils;
const pi = Math.PI;

// U runs from attachment to edge, V follows the rays around the fan.
function membrane(surface: Surface, rays = 32, steps = 5): THREE.BufferGeometry {
  const positions: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= rays; i++) {
    const u = i / rays;
    for (let j = 0; j <= steps; j++) {
      const v = j / steps;
      positions.push(...surface(u, v));
      uv.push(v, u);
      if (!i || !j) continue;
      const k = positions.length / 3 - 1;
      const prev = k - steps - 1;
      indices.push(prev - 1, prev, k, prev - 1, k, k - 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  return geo;
}

export function caudalFin({ bodyShape: shape, pattern }: FishSpecies): THREE.BufferGeometry {
  const veil = shape === 'betta' || shape === 'fantail' || pattern === 'guppy';
  return membrane((u, v) => {
    const f = 2 * u - 1;
    const edge = Math.abs(f);
    const arc = Math.sqrt(1 - f * f);
    const fringe = Math.sin(pi * 16 * u);
    let h = 0.185;
    let reach = 0.136 + 0.188 * edge ** 1.5 - 0.052 * edge ** 12;
    if (veil) {
      h = pattern === 'guppy' ? 0.26 : 0.31;
      reach = 0.25 + 0.235 * arc + 0.018 * fringe;
      if (shape === 'fantail') reach = 0.292 + 0.164 * Math.sin(pi * edge * 0.915) + 0.009 * fringe;
    } else if (shape === 'shark') {
      h = f > 0 ? 0.355 : 0.19;
      reach = 0.142 + (f > 0 ? 0.33 : 0.18) * edge ** 1.45 - 0.045 * edge ** 12;
    } else if (shape === 'eel') {
      h = 0.062;
      reach = 0.19 * arc;
    } else if (pattern === 'banggai' || shape === 'angelfish') {
      h = 0.26;
      reach = 0.17 + 0.235 * edge ** 1.75 - 0.03 * edge ** 14;
    } else if ((['oval', 'puffer', 'lionfish', 'disc', 'butterfly'].includes(shape)
      && pattern !== 'barb') || pattern === 'emperor') {
      h = shape === 'puffer' ? 0.114 : 0.149;
      reach = 0.145 + 0.125 * arc - (shape === 'puffer' ? 0.05 : 0);
    }
    const fold = (veil ? 0.036 : 0.008) * fringe * v ** 1.5;
    const flare = shape === 'fantail' ? v * 0.145 : 0;
    return [fold + flare, f * lerp(shape === 'eel' ? 0.018 : 0.04, h, v), -reach * v];
  }, 48, 7);
}

export function pectoralFin(species: FishSpecies): THREE.BufferGeometry {
  const lion = species.bodyShape === 'lionfish';
  const shark = species.bodyShape === 'shark';
  const puffer = species.bodyShape === 'puffer';
  return membrane((u, v) => {
    const arc = Math.sin(u * pi);
    const ray = Math.cos(20 * pi * u);
    const reach = lion ? 0.33 + 0.12 * arc + 0.075 * ray
      : shark ? 0.44 - 0.27 * u : (puffer ? 0.105 : 0.134) + 0.068 * arc;
    const y = (u - 0.5) * (lion ? 0.52 : 0.165) - (lion ? 0.094 : 0.03);
    return [v * (0.024 * arc + 0.007 * ray), lerp((u - 0.5) * 0.044, y, v), -v * reach];
  }, lion ? 60 : 24);
}

// [start, end, height, backward sweep, crest position] along nose-to-tail axis.
type Sail = [number, number, number, number, number];
function outline(species: FishSpecies, top: boolean): Sail {
  if (species.pattern === 'banggai') return top ? [0.29, 0.85, 0.26, 0.32, 0.42] : [0.5, 0.88, 0.19, 0.27, 0.36];
  if (species.pattern === 'firefish' && top) return [0.32, 0.52, 0.32, 0.1, 0.19];
  if (species.pattern === 'guppy' && top) return [0.42, 0.78, 0.15, 0.23, 0.43];
  if (species.pattern === 'clown' && top) return [0.27, 0.91, 0.085, 0.076, 0.46];
  switch (species.bodyShape) {
    case 'eel': return [top ? 0.23 : 0.57, 1, 0.042, 0.038, 0.79];
    case 'puffer': return [0.822, 0.955, 0.102, 0.067, 0.4];
    case 'angelfish': return [top ? 0.28 : 0.43, 0.91, 0.339, 0.325, 0.3];
    case 'shark': return top ? [0.35, 0.615, 0.292, 0.16, 0.24] : [0.68, 0.82, 0.07, 0.084, 0.3];
    case 'lionfish': return top ? [0.18, 0.88, 0.35, 0.12, 0.42] : [0.52, 0.88, 0.14, 0.146, 0.56];
    case 'betta': return [top ? 0.4 : 0.29, 0.956, top ? 0.207 : 0.25, 0.236, 0.59];
    case 'disc': case 'tang': case 'butterfly': return [top ? 0.2 : 0.4, 0.907, 0.09, 0.086, 0.61];
    case 'pleco': return top ? [0.26, 0.784, 0.177, 0.126, 0.23] : [0.63, 0.8, 0.06, 0.07, 0.31];
    default: return top ? [0.32, 0.74, 0.143, 0.104, 0.37] : [0.52, 0.85, 0.09, 0.088, 0.41];
  }
}

export function medianFin(species: FishSpecies, profile: LoftProfile, top: boolean, extra?: Sail) {
  const [start, end, height, sweep, peak] = extra ?? outline(species, top);
  const spiny = species.bodyShape === 'lionfish' && top;
  const sharp = ['angelfish', 'shark', 'pleco'].includes(species.bodyShape) || species.pattern === 'banggai';
  const edge = top ? profile.dorsalY : profile.ventralY;
  return membrane((u, v) => {
    const t = lerp(start, end, u);
    const distance = u < peak ? u / peak : (1 - u) / (1 - peak);
    const fan = sharp ? distance ** (u < peak ? 0.74 : 2.1) : Math.sin(pi * distance / 2) ** 0.55;
    const ray = Math.sin(pi * 24 * u);
    const h = height * fan * (spiny ? 0.66 + 0.34 * ray : 1 + 0.034 * ray);
    const x = (species.bodyShape === 'betta' ? 0.025 : 0.006) * ray * v;
    const y = lerp(edge(t) * 0.78, edge(t) + (top ? h : -h), v);
    return [x, y, (0.5 - t) * profile.length - v * sweep * fan];
  }, spiny ? 96 : 48);
}
