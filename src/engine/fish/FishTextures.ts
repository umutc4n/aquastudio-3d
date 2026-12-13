import { finishSkin, paintFin, paintMarkings } from './FishMarkings';
import * as THREE from 'three';
import type { FishSpecies } from '../../types/aquarium';

/** Factory-scoped textures shared by all individuals of a species. */
export class FishTextures {
  private readonly skinCache = new Map<string, THREE.CanvasTexture>();
  private readonly finCache = new Map<string, THREE.CanvasTexture>();

  /**
   * High-resolution biological skin texture with subtle countershading,
   * delicate scale mesh, and gill plate shading.
   * U = 0 (nose) .. 1 (tail), V = 0 (belly) .. 1 (dorsal back)
   */
  public getOrCreateSkinTexture(species: FishSpecies): THREE.CanvasTexture {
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
        g.addColorStop(0.45, '#ff6306');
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
        blueGrad.addColorStop(0, '#1debff');
        blueGrad.addColorStop(0.5, '#1bffff');
        blueGrad.addColorStop(1, '#0284c7');
        ctx.fillStyle = blueGrad;
        ctx.fillRect(36, 72, 370, 44);

        // Natural crimson-red lower posterior stripe
        const redGrad = ctx.createLinearGradient(220, 0, w, 0);
        redGrad.addColorStop(0, 'rgba(220, 38, 38, 0)');
        redGrad.addColorStop(0.25, '#ff3721');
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
        g.addColorStop(0.45, '#174aa8');
        g.addColorStop(0.85, '#ba185e');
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
        ctx.strokeStyle = '#1debff';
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

        ctx.strokeStyle = '#ff3721';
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
      default:
        paintMarkings(ctx, species.pattern);
    }
    finishSkin(ctx, species);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.skinCache.set(species.id, tex);
    return tex;
  }

  /**
   * Translucent fin texture with delicate radial fin rays and feathered edge.
   */
  public getOrCreateFinTexture(species: FishSpecies, tail: boolean): THREE.CanvasTexture {
    const key = species.id + (tail ? '-tail' : '-fin');
    const cached = this.finCache.get(key);
    if (cached) return cached;

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    paintFin(ctx, species.pattern, tail);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.finCache.set(key, tex);
    return tex;
  }

  public dispose(): void {
    this.skinCache.forEach((tex) => tex.dispose());
    this.finCache.forEach((tex) => tex.dispose());
    this.skinCache.clear();
    this.finCache.clear();
  }
}
