import * as THREE from 'three';
import { cmToFishScale } from '../data/fishSpecies';
import { FishSpecies } from '../types/aquarium';
import { ProceduralTextures } from './ProceduralTextures';

export interface BuiltFishRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  bodyMesh: THREE.Mesh;
  baseBodyPositions?: Float32Array;
  spineLength: number;
  rearPivot: THREE.Group;
  tailPivot: THREE.Group;
  leftFin: THREE.Mesh;
  rightFin: THREE.Mesh;
  hitMesh: THREE.Mesh;
}

interface LoftProfile {
  length: number;
  maxHalfWidth: number;
  dorsalY: (t: number) => number; // t = 0 (nose) .. 1 (tail peduncle)
  ventralY: (t: number) => number;
  widthScale: (t: number) => number;
}

export class FishMeshFactory {
  private readonly skinCache = new Map<string, THREE.CanvasTexture>();
  private readonly finCache = new Map<string, THREE.CanvasTexture>();

  /**
   * Builds a smooth 3D lofted fish body along Z:
   *  - Nose at +length/2
   *  - Caudal peduncle (tail base) at -length/2
   *  - Clean UV mapping: U = 0 (nose) .. 1 (tail), V = 0 (belly) .. 1 (back)
   */
  private createLoftedBodyGeometry(profile: LoftProfile, lengthSegs = 26): THREE.BufferGeometry {
    const radialSegs = 18;

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= lengthSegs; i++) {
      const t = i / lengthSegs; // 0 = nose (+Z), 1 = tail base (-Z)
      const z = (0.5 - t) * profile.length;

      const topY = profile.dorsalY(t);
      const botY = profile.ventralY(t);
      const midY = (topY + botY) * 0.5;
      const halfH = Math.max(0.002, (topY - botY) * 0.5);
      const halfW = Math.max(0.002, profile.maxHalfWidth * profile.widthScale(t));

      for (let j = 0; j <= radialSegs; j++) {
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

    const row = radialSegs + 1;
    for (let i = 0; i < lengthSegs; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = i * row + j;
        const b = (i + 1) * row + j;
        const c = (i + 1) * row + (j + 1);
        const d = i * row + (j + 1);
        indices.push(a, d, b);
        indices.push(b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private getProfileForSpecies(species: FishSpecies): LoftProfile {
    // Helper: smooth teardrop envelope that pinches cleanly at nose (0) and peduncle (1)
    const pinch = (t: number, nosePow = 0.55, tailPow = 1.25) =>
      Math.pow(Math.max(0, t), nosePow) * Math.pow(Math.max(0, 1 - t), tailPow);

    switch (species.bodyShape) {
      case 'angelfish':
        return {
          length: 0.72,
          maxHalfWidth: 0.065,
          dorsalY: (t) => 0.01 + Math.sin(Math.pow(t, 0.75) * Math.PI) * 0.36 * (1 - t * 0.15),
          ventralY: (t) => -0.01 - Math.sin(Math.pow(t, 0.8) * Math.PI) * 0.34 * (1 - t * 0.15),
          widthScale: (t) => Math.sin(t * Math.PI) * (1 - t * 0.35) + 0.08,
        };
      case 'disc':
        return {
          length: 0.76,
          maxHalfWidth: 0.075,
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
            if (t < 0.14) return 0.01 + Math.pow(t / 0.14, 0.55) * 0.15;
            return 0.02 + Math.pow(Math.sin(Math.pow(t, 0.72) * Math.PI), 0.78) * 0.265;
          },
          ventralY: (t) => {
            // Protruding lower bulldog jaw near nose (t < 0.12), then deep rounded crimson chest
            if (t < 0.1) return -0.045 - (t / 0.1) * 0.075;
            return -0.02 - Math.pow(Math.sin(Math.pow(t, 0.62) * Math.PI), 0.7) * 0.275;
          },
          widthScale: (t) => pinch(t, 0.38, 1.05) * 2.5 + 0.09,
        };
      case 'eel':
        // Slender, pointed-snout serpentine freshwater Fire Eel (tapers gracefully to ribbon tail)
        return {
          length: 1.62,
          maxHalfWidth: 0.056,
          dorsalY: (t) => Math.pow(Math.sin(Math.pow(t, 0.75) * Math.PI), 0.42) * 0.068 * (1 - t * 0.25),
          ventralY: (t) => -Math.pow(Math.sin(Math.pow(t, 0.75) * Math.PI), 0.42) * 0.06 * (1 - t * 0.28),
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
          ventralY: (t) => -0.01 - Math.pow(Math.sin(t * Math.PI), 0.75) * 0.19,
          widthScale: (t) => pinch(t, 0.46, 0.95) * 2.5 + 0.08,
        };
      case 'oval': // Clownfish
      default:
        return {
          length: 0.78,
          maxHalfWidth: 0.115,
          dorsalY: (t) => Math.pow(Math.sin(t * Math.PI), 0.72) * 0.21,
          ventralY: (t) => -Math.pow(Math.sin(t * Math.PI), 0.75) * 0.19,
          widthScale: (t) => pinch(t, 0.48, 0.95) * 2.55 + 0.08,
        };
    }
  }

  /**
   * High-resolution biological skin texture with subtle countershading,
   * delicate scale mesh, and gill plate shading.
   * U = 0 (nose) .. 1 (tail), V = 0 (belly) .. 1 (dorsal back)
   */
  private getOrCreateSkinTexture(species: FishSpecies): THREE.CanvasTexture {
    const cached = this.skinCache.get(species.id);
    if (cached) return cached;

    const w = 512;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    // Note: canvas Y=0 is top (V=1 dorsal back), Y=h is bottom (V=0 belly)
    switch (species.pattern) {
      case 'clown': {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#c2410c');
        g.addColorStop(0.45, '#ea580c');
        g.addColorStop(0.85, '#f97316');
        g.addColorStop(1, '#fed7aa');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // Organic curved white bands with dark ink-black rims
        const drawBand = (cx: number, bw: number, curve: number) => {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(cx - bw / 2, 0);
          ctx.quadraticCurveTo(cx - bw / 2 + curve, h / 2, cx - bw / 2, h);
          ctx.lineTo(cx + bw / 2, h);
          ctx.quadraticCurveTo(cx + bw / 2 + curve, h / 2, cx + bw / 2, 0);
          ctx.closePath();
          ctx.fillStyle = '#fafaf9';
          ctx.fill();
          ctx.lineWidth = 7;
          ctx.strokeStyle = '#18181b';
          ctx.stroke();
          ctx.restore();
        };
        drawBand(118, 34, -18);
        drawBand(268, 46, 20);
        drawBand(430, 26, -10);
        break;
      }
      case 'tang-blue': {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#172554');
        g.addColorStop(0.45, '#1d4ed8');
        g.addColorStop(0.9, '#2563eb');
        g.addColorStop(1, '#60a5fa');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // Classic black palette marking on upper flank
        ctx.fillStyle = '#090d16';
        ctx.beginPath();
        ctx.ellipse(275, 86, 155, 52, -0.05, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#1d4ed8';
        ctx.beginPath();
        ctx.ellipse(245, 96, 68, 26, 0, 0, Math.PI * 2);
        ctx.fill();

        // Warm golden-yellow caudal wedge near tail
        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.moveTo(415, h * 0.5);
        ctx.lineTo(w, 34);
        ctx.lineTo(w, h - 34);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'neon': {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#1e293b');
        g.addColorStop(0.28, '#334155');
        g.addColorStop(0.55, '#d6dce3');
        g.addColorStop(1, '#f1f5f9');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // Iridescent turquoise-blue lateral line from nose to dorsal rear
        const blueGrad = ctx.createLinearGradient(30, 0, 410, 0);
        blueGrad.addColorStop(0, '#38bdf8');
        blueGrad.addColorStop(0.5, '#06b6d4');
        blueGrad.addColorStop(1, '#0284c7');
        ctx.fillStyle = blueGrad;
        ctx.fillRect(36, 72, 370, 44);

        // Natural crimson-red lower posterior stripe
        const redGrad = ctx.createLinearGradient(220, 0, w, 0);
        redGrad.addColorStop(0, 'rgba(220, 38, 38, 0)');
        redGrad.addColorStop(0.25, '#dc2626');
        redGrad.addColorStop(1, '#b91c1c');
        ctx.fillStyle = redGrad;
        ctx.fillRect(210, 122, w - 210, 68);
        break;
      }
      case 'angel-stripes': {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#a8a29e');
        g.addColorStop(0.25, '#e7e5e4');
        g.addColorStop(0.75, '#d6d3d1');
        g.addColorStop(1, '#fafaf9');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // Warm ochre crown tint
        ctx.fillStyle = 'rgba(217, 119, 6, 0.25)';
        ctx.fillRect(40, 0, 210, 72);

        // Soft-edged natural vertical camouflage bars
        const bars = [
          { x: 96, w: 22, a: 0.78 },
          { x: 214, w: 30, a: 0.85 },
          { x: 330, w: 28, a: 0.82 },
          { x: 432, w: 20, a: 0.65 },
        ];
        for (const bar of bars) {
          const bg = ctx.createLinearGradient(bar.x - bar.w, 0, bar.x + bar.w, 0);
          bg.addColorStop(0, 'rgba(24, 24, 27, 0)');
          bg.addColorStop(0.35, `rgba(24, 24, 27, ${bar.a})`);
          bg.addColorStop(0.65, `rgba(24, 24, 27, ${bar.a})`);
          bg.addColorStop(1, 'rgba(24, 24, 27, 0)');
          ctx.fillStyle = bg;
          ctx.fillRect(bar.x - bar.w, 0, bar.w * 2, h);
        }
        break;
      }
      case 'betta-veil': {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#312e81');
        g.addColorStop(0.45, '#881337');
        g.addColorStop(0.85, '#9f1239');
        g.addColorStop(1, '#4c1d95');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        break;
      }
      case 'tang-yellow': {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#ca8a04');
        g.addColorStop(0.35, '#eab308');
        g.addColorStop(0.8, '#facc15');
        g.addColorStop(1, '#fef08a');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // Pale lateral midline + white scalpel spine mark
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.fillRect(140, 120, 260, 14);
        ctx.fillStyle = '#fafaf9';
        ctx.fillRect(425, 118, 42, 16);
        break;
      }
      case 'discus': {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#7c2d12');
        g.addColorStop(0.5, '#b45309');
        g.addColorStop(1, '#9a3412');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // Subtle stress/mood vertical shadows
        ctx.fillStyle = 'rgba(28, 25, 23, 0.22)';
        for (let x = 90; x < 440; x += 65) {
          ctx.fillRect(x, 0, 18, h);
        }

        // Flowing turquoise horizontal striations
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 7;
        ctx.globalAlpha = 0.72;
        for (let y = 26; y < h - 20; y += 26) {
          ctx.beginPath();
          for (let x = 20; x <= w - 20; x += 18) {
            const wy = y + Math.sin(x * 0.045 + y * 0.3) * 7;
            if (x === 20) ctx.moveTo(x, wy);
            else ctx.lineTo(x, wy);
          }
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        break;
      }
      case 'cory': {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#443527');
        g.addColorStop(0.45, '#8c6d4c');
        g.addColorStop(0.75, '#bfa382');
        g.addColorStop(1, '#e6d7c3');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // Subtle olive-bronze dorsal armor sheen
        ctx.fillStyle = 'rgba(71, 99, 72, 0.35)';
        ctx.beginPath();
        ctx.ellipse(250, 96, 145, 42, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'gramma': {
        // Royal Gramma: velvety violet anterior seamlessly fading to golden-yellow posterior
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, '#581c87');
        g.addColorStop(0.42, '#7e22ce');
        g.addColorStop(0.56, '#ca8a04');
        g.addColorStop(1, '#facc15');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        break;
      }
      case 'firefish': {
        // Firefish Goby: pearly cream-white head transitioning to vibrant vermilion-orange tail
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, '#f8fafc');
        g.addColorStop(0.38, '#f1f5f9');
        g.addColorStop(0.62, '#fb923c');
        g.addColorStop(0.82, '#ef4444');
        g.addColorStop(1, '#b91c1c');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        break;
      }
      case 'pleco': {
        // Bristlenose Pleco (Cüce Vatoz): dark armored chocolate brown with pale golden-tan spots & paler belly
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#2a211a');
        g.addColorStop(0.58, '#46372b');
        g.addColorStop(0.85, '#6e5c4a');
        g.addColorStop(1, '#b5a28c');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // Signature Ancistrus golden-cream speckles across armored plates
        let s = 3109;
        const r = () => {
          s = (s * 16807) % 2147483647;
          return (s - 1) / 2147483646;
        };
        ctx.fillStyle = 'rgba(218, 190, 142, 0.52)';
        for (let i = 0; i < 160; i++) {
          const sx = r() * w;
          const sy = r() * (h * 0.76);
          const rad = 2.2 + r() * 3.8;
          ctx.beginPath();
          ctx.arc(sx, sy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'blenny': {
        // Lawnmower Blenny: reef-camouflaged olive-stone with vertical mottled algae bars
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#4f5246');
        g.addColorStop(0.55, '#7c7b6a');
        g.addColorStop(1, '#c2bfb0');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        ctx.fillStyle = 'rgba(54, 62, 42, 0.45)';
        for (let x = 50; x < w - 30; x += 58) {
          ctx.fillRect(x, 0, 22, h * 0.8);
        }
        ctx.fillStyle = 'rgba(132, 169, 85, 0.35)';
        for (let i = 0; i < 95; i++) {
          ctx.beginPath();
          ctx.arc((i * 37) % w, (i * 23) % (h * 0.75), 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'piranha': {
        // Photorealistic Red-Bellied Piranha: dark olive-slate back, metallic silver-gold flanks,
        // intense orange-crimson throat/belly, dark humeral blotch, and sharp jaw cleft!
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#1e2629');
        g.addColorStop(0.24, '#3d4a4d');
        g.addColorStop(0.5, '#7c8580');
        g.addColorStop(0.68, '#b84321');
        g.addColorStop(0.84, '#b91c1c');
        g.addColorStop(1, '#7f1d1d');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // Dark charcoal humeral spot behind gill plate (signature Pygocentrus nattereri mark)
        const blotch = ctx.createRadialGradient(142, 108, 6, 142, 108, 36);
        blotch.addColorStop(0, 'rgba(15, 20, 24, 0.78)');
        blotch.addColorStop(1, 'rgba(15, 20, 24, 0)');
        ctx.fillStyle = blotch;
        ctx.fillRect(96, 65, 92, 92);

        // Shimmering metallic silver-gold glitter scales on upper-mid flanks
        let s = 7717;
        const r = () => {
          s = (s * 16807) % 2147483647;
          return (s - 1) / 2147483646;
        };
        for (let i = 0; i < 240; i++) {
          const sx = 80 + r() * (w - 110);
          const sy = 36 + r() * (h * 0.56);
          ctx.fillStyle =
            r() < 0.55 ? 'rgba(228, 224, 202, 0.42)' : 'rgba(251, 191, 36, 0.25)';
          ctx.beginPath();
          ctx.arc(sx, sy, 1.8 + r() * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Upturned bulldog jaw line & subtle serrated tooth glint near nose (u ~ 0.0..0.11)
        ctx.strokeStyle = 'rgba(10, 12, 15, 0.88)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(4, h * 0.52);
        ctx.quadraticCurveTo(36, h * 0.62, 62, h * 0.56);
        ctx.stroke();

        ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
        for (let tx = 14; tx <= 46; tx += 9) {
          ctx.beginPath();
          ctx.moveTo(tx, h * 0.57);
          ctx.lineTo(tx + 3, h * 0.53);
          ctx.lineTo(tx + 6, h * 0.58);
          ctx.fill();
        }
        break;
      }
      case 'eel': {
        // Deep charcoal-black serpentine skin with bold fire-red horizontal stripes & spots
        ctx.fillStyle = '#1c1917';
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 10;
        for (const sy of [68, 128, 184]) {
          ctx.beginPath();
          ctx.moveTo(28, sy);
          for (let x = 28; x <= w - 16; x += 24) {
            ctx.lineTo(x, sy + Math.sin(x * 0.06 + sy) * 8);
          }
          ctx.stroke();
        }
        ctx.fillStyle = '#f97316';
        for (let x = 44; x < w - 30; x += 48) {
          ctx.beginPath();
          ctx.arc(x, 128, 6, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'shark': {
        // Classic Blacktip Reef Shark countershading: slate-grey dorsal, bright white ventral belly
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#334155');
        g.addColorStop(0.46, '#64748b');
        g.addColorStop(0.58, '#cbd5e1');
        g.addColorStop(1, '#f8fafc');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // 5 dark gill slits behind head
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
        ctx.lineWidth = 3;
        for (let s = 0; s < 5; s++) {
          const gx = 102 + s * 10;
          ctx.beginPath();
          ctx.moveTo(gx, h * 0.4);
          ctx.lineTo(gx - 2, h * 0.64);
          ctx.stroke();
        }
        break;
      }
      case 'lionfish': {
        // Dramatic cream-white & deep maroon-crimson zebra bands
        ctx.fillStyle = '#f5f5f4';
        ctx.fillRect(0, 0, w, h);
        const stripes = [38, 96, 154, 218, 282, 344, 408, 464];
        for (let i = 0; i < stripes.length; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#7f1d1d' : '#1c1917';
          ctx.fillRect(stripes[i], 0, 26, h);
        }
        break;
      }
    }

    // Subtle biological scale pattern overlay
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 90; x < w - 40; x += 16) {
      for (let y = 24; y < h - 24; y += 16) {
        const offsetY = (x / 16) % 2 === 0 ? 0 : 8;
        ctx.beginPath();
        ctx.arc(x, y + offsetY, 7, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
      }
    }

    // Subtle gill operculum shadow arc behind head (around u ~ 0.24)
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.34)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(105, h * 0.52, 54, -Math.PI * 0.38, Math.PI * 0.38);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.skinCache.set(species.id, tex);
    return tex;
  }

  /**
   * Translucent fin texture with delicate radial fin rays and feathered edge.
   */
  private getOrCreateFinTexture(species: FishSpecies): THREE.CanvasTexture {
    const cached = this.finCache.get(species.id);
    if (cached) return cached;

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    const baseHex =
      species.pattern === 'tang-blue' || species.pattern === 'gramma'
        ? '#eab308'
        : species.pattern === 'betta-veil' || species.pattern === 'lionfish'
          ? '#9f1239'
          : species.pattern === 'firefish' || species.pattern === 'piranha' || species.pattern === 'eel'
            ? '#b91c1c'
            : species.pattern === 'shark'
              ? '#475569'
              : species.pattern === 'neon'
                ? '#cbd5e1'
                : species.primaryColor;

    const grad = ctx.createLinearGradient(256, 128, 0, 128);
    grad.addColorStop(0, baseHex);
    grad.addColorStop(0.65, baseHex);
    grad.addColorStop(1, 'rgba(255,255,255,0.12)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle dark trim for clownfish & iconic black terminal band on Piranha tail
    if (species.pattern === 'clown') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(0, 0, 32, 256);
    } else if (species.pattern === 'piranha') {
      // Translucent smoky charcoal-grey fin center with dark terminal rim & dark base
      ctx.clearRect(0, 0, 256, 256);
      const pg = ctx.createLinearGradient(256, 128, 0, 128);
      pg.addColorStop(0, '#18181b');
      pg.addColorStop(0.28, '#52525b');
      pg.addColorStop(0.75, 'rgba(113, 113, 122, 0.55)');
      pg.addColorStop(0.88, '#18181b');
      pg.addColorStop(1, '#09090b');
      ctx.fillStyle = pg;
      ctx.fillRect(0, 0, 256, 256);
    }

    // Delicate fin rays radiating from attachment edge
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 14; i++) {
      const y = (i / 14) * 256;
      ctx.beginPath();
      ctx.moveTo(256, 128);
      ctx.lineTo(0, y);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.finCache.set(species.id, tex);
    return tex;
  }

  /**
   * Helper: creates a fin mesh oriented properly in the Y-Z plane where
   * Shape +X maps to +Z (forward/head) and Shape -X maps to -Z (backward/tail),
   * with UVs normalized to [0..1] across the fin bounding box so gradients & rays render accurately.
   */
  private createOrientedFinGeo(shape: THREE.Shape): THREE.ShapeGeometry {
    const geo = new THREE.ShapeGeometry(shape, 14);
    geo.computeBoundingBox();
    const bb = geo.boundingBox!;
    const spanX = Math.max(0.001, bb.max.x - bb.min.x);
    const spanY = Math.max(0.001, bb.max.y - bb.min.y);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      // u = 0 at trailing outer edge (min.x), u = 1 at body root (max.x)
      const u = (pos.getX(i) - bb.min.x) / spanX;
      const v = (pos.getY(i) - bb.min.y) / spanY;
      uv.setXY(i, u, v);
    }
    uv.needsUpdate = true;

    // CRITICAL: rotateY(-PI/2) maps (x, y, 0) -> (0, y, x) so -X points BACKWARD (-Z)!
    geo.rotateY(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }

  public createFish(species: FishSpecies, uid: string, sizeCm?: number): BuiltFishRig {
    const root = new THREE.Group();
    root.name = `Fish_${species.id}_${uid}`;
    root.userData = { fishUid: uid, speciesId: species.id };

    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const profile = this.getProfileForSpecies(species);
    const lengthSegs = species.bodyShape === 'eel' ? 40 : species.bodyShape === 'shark' ? 32 : 26;
    const bodyGeo = this.createLoftedBodyGeometry(profile, lengthSegs);
    const baseBodyPositions =
      species.bodyShape === 'eel' || species.bodyShape === 'shark'
        ? new Float32Array((bodyGeo.attributes.position as THREE.BufferAttribute).array)
        : undefined;
    const skinTex = this.getOrCreateSkinTexture(species);
    const pbr = ProceduralTextures.get();

    const bodyMat = new THREE.MeshPhysicalMaterial({
      map: skinTex,
      bumpMap: pbr.fishScaleBump,
      bumpScale: 0.014,
      roughness: 0.28,
      metalness: 0.14,
      clearcoat: 0.88,
      clearcoatRoughness: 0.14,
      iridescence: species.pattern === 'neon' || species.pattern === 'betta-veil' || species.pattern === 'discus' ? 0.55 : 0.26,
      iridescenceIOR: 1.35,
      envMapIntensity: 1.2,
    });

    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    bodyMesh.userData = { fishUid: uid, speciesId: species.id };
    bodyGroup.add(bodyMesh);

    const finTex = this.getOrCreateFinTexture(species);
    const finMat = new THREE.MeshPhysicalMaterial({
      map: finTex,
      transparent: true,
      opacity: species.bodyShape === 'torpedo' ? 0.52 : 0.84,
      roughness: 0.32,
      metalness: 0.04,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Rear pivot + Tail pivot attached cleanly at caudal peduncle (-length/2)
    const rearPivot = new THREE.Group();
    rearPivot.position.set(0, 0, -profile.length * 0.44);
    bodyGroup.add(rearPivot);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, -profile.length * 0.04);
    rearPivot.add(tailPivot);

    // Caudal (Tail) Fin: starts at x = 0 and extends to -X => -Z (BEHIND the fish!)
    const tailShape = new THREE.Shape();
    if (species.bodyShape === 'shark') {
      // Iconic asymmetrical heterocercal shark tail (tall upper lobe, shorter lower lobe)
      tailShape.moveTo(0, 0.05);
      tailShape.lineTo(-0.42, 0.34);
      tailShape.quadraticCurveTo(-0.26, 0.04, -0.18, -0.02);
      tailShape.lineTo(-0.28, -0.18);
      tailShape.lineTo(0, -0.04);
    } else if (species.bodyShape === 'eel') {
      // Continuous rounded ribbon eel tail
      tailShape.moveTo(0, 0.055);
      tailShape.quadraticCurveTo(-0.24, 0.06, -0.34, 0);
      tailShape.quadraticCurveTo(-0.24, -0.06, 0, -0.055);
    } else if (species.bodyShape === 'betta') {
      // Flowing halfmoon / veil tail fanning behind
      tailShape.moveTo(0, 0.045);
      tailShape.bezierCurveTo(-0.14, 0.24, -0.38, 0.32, -0.46, 0.14);
      tailShape.quadraticCurveTo(-0.52, 0, -0.46, -0.14);
      tailShape.bezierCurveTo(-0.38, -0.32, -0.14, -0.24, 0, -0.045);
    } else if (species.bodyShape === 'angelfish') {
      tailShape.moveTo(0, 0.05);
      tailShape.quadraticCurveTo(-0.18, 0.16, -0.36, 0.24);
      tailShape.quadraticCurveTo(-0.22, 0, -0.36, -0.24);
      tailShape.quadraticCurveTo(-0.18, -0.16, 0, -0.05);
    } else if (species.bodyShape === 'oval') {
      // Rounded paddle tail for Clownfish
      tailShape.moveTo(0, 0.05);
      tailShape.quadraticCurveTo(-0.14, 0.15, -0.24, 0.12);
      tailShape.quadraticCurveTo(-0.3, 0, -0.24, -0.12);
      tailShape.quadraticCurveTo(-0.14, -0.15, 0, -0.05);
    } else {
      // Forked crescent tail for Tangs, Tetras, Corydoras, Discus
      tailShape.moveTo(0, 0.045);
      tailShape.quadraticCurveTo(-0.14, 0.14, -0.3, 0.21);
      tailShape.quadraticCurveTo(-0.17, 0, -0.3, -0.21);
      tailShape.quadraticCurveTo(-0.14, -0.14, 0, -0.045);
    }
    tailShape.closePath();

    const tailMesh = new THREE.Mesh(this.createOrientedFinGeo(tailShape), finMat);
    tailMesh.userData = { fishUid: uid, speciesId: species.id };
    tailPivot.add(tailMesh);

    // Dorsal Fin (top ridge, sweeping BACKWARD toward -Z)
    const dorsalShape = new THREE.Shape();
    const topYMid = profile.dorsalY(0.5);
    if (species.bodyShape === 'shark') {
      // Iconic tall swept triangular shark dorsal fin
      dorsalShape.moveTo(0.18, -0.02);
      dorsalShape.quadraticCurveTo(0.02, 0.32, -0.14, 0.38);
      dorsalShape.quadraticCurveTo(-0.1, 0.14, -0.22, -0.02);
    } else if (species.bodyShape === 'eel') {
      // Long low continuous ribbon dorsal fin along serpentine back
      dorsalShape.moveTo(0.45, -0.01);
      dorsalShape.lineTo(-0.62, 0.06);
      dorsalShape.lineTo(-0.62, -0.01);
    } else if (species.bodyShape === 'lionfish') {
      // Dramatic radiating venomous dorsal plume
      dorsalShape.moveTo(0.24, 0);
      dorsalShape.lineTo(0.18, 0.42);
      dorsalShape.lineTo(0.06, 0.16);
      dorsalShape.lineTo(-0.04, 0.44);
      dorsalShape.lineTo(-0.14, 0.16);
      dorsalShape.lineTo(-0.26, 0.36);
      dorsalShape.lineTo(-0.28, -0.02);
    } else if (species.bodyShape === 'angelfish') {
      dorsalShape.moveTo(0.14, 0);
      dorsalShape.quadraticCurveTo(-0.08, 0.42, -0.36, 0.56);
      dorsalShape.quadraticCurveTo(-0.2, 0.24, -0.26, -0.02);
    } else if (species.bodyShape === 'betta') {
      dorsalShape.moveTo(0.12, 0);
      dorsalShape.bezierCurveTo(0.02, 0.22, -0.26, 0.34, -0.38, 0.18);
      dorsalShape.lineTo(-0.24, -0.02);
    } else if (species.bodyShape === 'disc') {
      dorsalShape.moveTo(0.2, -0.04);
      dorsalShape.quadraticCurveTo(0.0, 0.16, -0.28, 0.1);
      dorsalShape.lineTo(-0.26, -0.08);
    } else {
      dorsalShape.moveTo(0.14, -0.01);
      dorsalShape.quadraticCurveTo(-0.02, 0.15, -0.24, 0.11);
      dorsalShape.lineTo(-0.22, -0.02);
    }
    dorsalShape.closePath();

    const dorsalMesh = new THREE.Mesh(this.createOrientedFinGeo(dorsalShape), finMat);
    dorsalMesh.position.set(0, topYMid * 0.88, -0.02);
    dorsalMesh.userData = { fishUid: uid, speciesId: species.id };
    bodyGroup.add(dorsalMesh);

    // Signature small fleshy adipose fin behind dorsal fin on Piranha
    if (species.bodyShape === 'piranha') {
      const adipShape = new THREE.Shape();
      adipShape.moveTo(0.03, 0);
      adipShape.quadraticCurveTo(-0.02, 0.055, -0.06, 0.03);
      adipShape.lineTo(-0.04, 0);
      adipShape.closePath();
      const adipMesh = new THREE.Mesh(this.createOrientedFinGeo(adipShape), finMat);
      adipMesh.position.set(0, profile.dorsalY(0.78) * 0.92, -profile.length * 0.28);
      bodyGroup.add(adipMesh);
    }

    // Anal / Ventral Fin (bottom ridge, sweeping BACKWARD toward -Z)
    const analShape = new THREE.Shape();
    const botYMid = profile.ventralY(0.55);
    if (species.bodyShape === 'angelfish') {
      analShape.moveTo(0.12, 0);
      analShape.quadraticCurveTo(-0.08, -0.44, -0.34, -0.56);
      analShape.quadraticCurveTo(-0.18, -0.24, -0.24, 0.02);
    } else if (species.bodyShape === 'betta') {
      analShape.moveTo(0.16, 0.01);
      analShape.bezierCurveTo(0.02, -0.26, -0.26, -0.32, -0.36, -0.18);
      analShape.lineTo(-0.24, 0.02);
    } else {
      analShape.moveTo(0.06, 0.01);
      analShape.quadraticCurveTo(-0.08, -0.12, -0.24, -0.09);
      analShape.lineTo(-0.22, 0.02);
    }
    analShape.closePath();

    const analMesh = new THREE.Mesh(this.createOrientedFinGeo(analShape), finMat);
    analMesh.position.set(0, botYMid * 0.88, -0.04);
    analMesh.userData = { fishUid: uid, speciesId: species.id };
    bodyGroup.add(analMesh);

    // Pectoral Side Fins (extending backward and slightly outward from behind gill plate)
    const pecShape = new THREE.Shape();
    pecShape.moveTo(0, 0.01);
    pecShape.quadraticCurveTo(-0.11, 0.05, -0.17, -0.02);
    pecShape.quadraticCurveTo(-0.1, -0.08, 0, -0.02);
    pecShape.closePath();
    const pecGeo = this.createOrientedFinGeo(pecShape);

    const gillZ = profile.length * 0.16;
    const gillX = profile.maxHalfWidth * profile.widthScale(0.32) * 0.92;
    const gillY = (profile.dorsalY(0.32) + profile.ventralY(0.32)) * 0.5 - 0.03;

    const leftFin = new THREE.Mesh(pecGeo, finMat);
    leftFin.position.set(gillX, gillY, gillZ);
    leftFin.rotation.y = 0.42; // Angles backward-outward on +X side
    bodyGroup.add(leftFin);

    const rightFin = new THREE.Mesh(pecGeo, finMat);
    rightFin.position.set(-gillX, gillY, gillZ);
    rightFin.rotation.y = -0.42; // Angles backward-outward on -X side
    bodyGroup.add(rightFin);

    // Realistic 3-layer eyes (metallic iris + deep black pupil + glossy clearcoat cornea dome)
    // Place eel eyes closer to pointed snout (t = 0.09) inside the rigid head segment
    const eyeT = species.bodyShape === 'eel' ? 0.09 : 0.18;
    const eyeZ = (0.5 - eyeT) * profile.length;
    const eyeX = profile.maxHalfWidth * profile.widthScale(eyeT) * (species.bodyShape === 'eel' ? 0.88 : 0.78);
    const eyeY = profile.dorsalY(eyeT) * 0.34;

    const irisMat = new THREE.MeshPhysicalMaterial({
      color:
        species.pattern === 'clown'
          ? 0xd97706
          : species.pattern === 'piranha'
            ? 0xdc2626
            : 0xcbd5e1,
      roughness: 0.18,
      metalness: 0.55,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const pupilMat = new THREE.MeshPhysicalMaterial({
      color: 0x040608,
      roughness: 0.05,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
    });
    const irisGeo = new THREE.SphereGeometry(0.036, 14, 12);
    const pupilGeo = new THREE.SphereGeometry(0.023, 12, 10);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(irisGeo, irisMat);
      eye.scale.set(0.62, 1, 1);
      eye.position.set(side * eyeX, eyeY, eyeZ);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.set(side * 0.024, 0, 0.008);
      eye.add(pupil);

      bodyGroup.add(eye);
    }

    // Corydoras whiskers (barbels) at snout for benthic realism
    if (species.bodyShape === 'corydoras') {
      const barbelMat = new THREE.MeshStandardMaterial({ color: 0xd6c3a5, roughness: 0.8 });
      const barbelGeo = new THREE.CylinderGeometry(0.004, 0.008, 0.11, 5);
      for (const side of [-1, 1]) {
        const b = new THREE.Mesh(barbelGeo, barbelMat);
        b.position.set(side * 0.032, -0.055, profile.length * 0.46);
        b.rotation.set(0.55, 0, side * 0.45);
        bodyGroup.add(b);
      }
    }

    // Ventral sucker mouth disc on Pleco/Vatoz & Blenny (visible when clinging to front glass!)
    if (species.bodyShape === 'pleco') {
      const suckerMat = new THREE.MeshStandardMaterial({
        color: 0xd6bfa6,
        roughness: 0.65,
      });
      const sucker = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.014, 14), suckerMat);
      sucker.position.set(0, -0.04, profile.length * 0.34);
      bodyGroup.add(sucker);

      // Wider flat fan pectoral fins for resting on glass/rocks
      leftFin.scale.set(1.5, 1.35, 1.35);
      rightFin.scale.set(1.5, 1.35, 1.35);
    }

    // Invisible generous hit-sphere for easy clicking on moving fish
    const hitGeo = new THREE.SphereGeometry(Math.max(profile.length * 0.62, 0.36), 8, 8);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.userData = { fishUid: uid, speciesId: species.id };
    root.add(hitMesh);

    // Wide swept wing pectoral fins for Shark & dramatic feathered plumes for Lionfish
    if (species.bodyShape === 'shark') {
      leftFin.scale.set(2.2, 1.5, 2.2);
      rightFin.scale.set(2.2, 1.5, 2.2);
      leftFin.rotation.z = -0.32;
      rightFin.rotation.z = 0.32;
    } else if (species.bodyShape === 'lionfish') {
      leftFin.scale.set(2.6, 2.4, 2.2);
      rightFin.scale.set(2.6, 2.4, 2.2);
    }

    // Biological size in cm -> consistent proportional 3D scale
    const effectiveCm =
      sizeCm ?? (species.minSizeCm + species.maxSizeCm) * 0.5;
    root.scale.setScalar(cmToFishScale(effectiveCm));

    return {
      root,
      bodyGroup,
      bodyMesh,
      baseBodyPositions,
      spineLength: profile.length,
      rearPivot,
      tailPivot,
      leftFin,
      rightFin,
      hitMesh,
    };
  }

  public dispose(): void {
    this.skinCache.forEach((tex) => tex.dispose());
    this.finCache.forEach((tex) => tex.dispose());
    this.skinCache.clear();
    this.finCache.clear();
  }
}
