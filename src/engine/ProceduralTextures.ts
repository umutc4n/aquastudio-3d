import { disposeMeshes } from './disposeMeshes';
import * as THREE from 'three';

/**
 * Shared procedural PBR texture & PMREM environment generator.
 * Produces realistic bump, roughness, caustic, stone, wood, leaf, and fish-scale maps
 * without external network assets.
 */
export class ProceduralTextures {
  private static instance: ProceduralTextures | null = null;

  public readonly fishScaleBump: THREE.CanvasTexture;
  public readonly stoneDiffuse: THREE.CanvasTexture;
  public readonly stoneBump: THREE.CanvasTexture;
  public readonly woodDiffuse: THREE.CanvasTexture;
  public readonly woodBump: THREE.CanvasTexture;
  public readonly leafDiffuse: THREE.CanvasTexture;
  public readonly leafBump: THREE.CanvasTexture;
  public readonly sandDiffuse: THREE.CanvasTexture;
  public readonly sandBump: THREE.CanvasTexture;
  public readonly clayDiffuse: THREE.CanvasTexture;
  public readonly coralBump: THREE.CanvasTexture;
  public readonly causticMap: THREE.CanvasTexture;

  private constructor() {
    this.fishScaleBump = this.createFishScaleBump();
    this.stoneDiffuse = this.createStoneDiffuse();
    this.stoneBump = this.createStoneBump();
    this.woodDiffuse = this.createWoodDiffuse();
    this.woodBump = this.createWoodBump();
    this.leafDiffuse = this.createLeafDiffuse();
    this.leafBump = this.createLeafBump();
    this.sandDiffuse = this.createSandDiffuse();
    this.sandBump = this.createSandBump();
    this.clayDiffuse = this.createClayDiffuse();
    this.coralBump = this.createCoralBump();
    this.causticMap = this.createVoronoiCausticMap();
  }

  public static get(): ProceduralTextures {
    if (!ProceduralTextures.instance) {
      ProceduralTextures.instance = new ProceduralTextures();
    }
    return ProceduralTextures.instance;
  }

  /**
   * Builds a studio-lit overhead aquarium environment map so wet fish scales,
   * eyes, glass walls, and water ripples catch realistic soft reflections.
   */
  public static createAquariumEnvironmentMap(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0c1b24);

    // Overhead softbox representing aquarium LED fixture
    const topLight = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 5),
      new THREE.MeshBasicMaterial({ color: 0xf4fbff, side: THREE.DoubleSide })
    );
    topLight.position.set(0, 6, 0);
    topLight.rotation.x = Math.PI / 2;
    envScene.add(topLight);

    // Soft aqua bounce walls
    const sideMat = new THREE.MeshBasicMaterial({ color: 0x1c4a5e, side: THREE.DoubleSide });
    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(12, 8), sideMat);
    leftWall.position.set(-8, 1, 0);
    leftWall.rotation.y = Math.PI / 2;
    envScene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(12, 8), sideMat);
    rightWall.position.set(8, 1, 0);
    rightWall.rotation.y = -Math.PI / 2;
    envScene.add(rightWall);

    // Warm sand floor bounce from below
    const floorBounce = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 12),
      new THREE.MeshBasicMaterial({ color: 0x5c5140, side: THREE.DoubleSide })
    );
    floorBounce.position.set(0, -5, 0);
    floorBounce.rotation.x = -Math.PI / 2;
    envScene.add(floorBounce);

    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    disposeMeshes(envScene);
    return rt;
  }

  private createFishScaleBump(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#707070';
    ctx.fillRect(0, 0, size, size);

    const r = 10;
    for (let x = -r; x < size + r; x += r * 1.35) {
      const col = Math.round(x / (r * 1.35));
      const yOff = col % 2 === 0 ? 0 : r * 0.68;
      for (let y = -r; y < size + r; y += r * 1.35) {
        const grad = ctx.createRadialGradient(x + 2, y + yOff, 1, x, y + yOff, r);
        grad.addColorStop(0, '#dcdcdc');
        grad.addColorStop(0.75, '#969696');
        grad.addColorStop(1, '#303030');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y + yOff, r * 0.92, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1.8);
    return tex;
  }

  private createStoneDiffuse(): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    // Seiryu / natural wet river rock base
    ctx.fillStyle = '#5a6065';
    ctx.fillRect(0, 0, size, size);

    // Layered sedimentary mineral strata
    for (let y = 0; y < size; y += 3) {
      const v = 78 + Math.sin(y * 0.09) * 16 + Math.cos(y * 0.23) * 9;
      ctx.fillStyle = `rgba(${v}, ${v + 3}, ${v + 6}, 0.25)`;
      ctx.fillRect(0, y, size, 3);
    }

    // Subtle mineral speckles & dark crevices
    for (let i = 0; i < 6500; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const rad = Math.random() * 2.4 + 0.5;
      const r = Math.random();
      if (r < 0.45) ctx.fillStyle = 'rgba(35, 40, 44, 0.28)';
      else if (r < 0.82) ctx.fillStyle = 'rgba(130, 138, 142, 0.22)';
      else ctx.fillStyle = 'rgba(72, 92, 66, 0.22)'; // subtle natural algae patina
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle pale quartz veins characteristic of Seiryu stone
    ctx.strokeStyle = 'rgba(210, 216, 220, 0.22)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      let vx = Math.random() * size;
      let vy = Math.random() * size;
      ctx.moveTo(vx, vy);
      for (let s = 0; s < 6; s++) {
        vx += (Math.random() - 0.3) * 45;
        vy += (Math.random() - 0.5) * 30;
        ctx.lineTo(vx, vy);
      }
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createStoneBump(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 4500; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const g = Math.floor(Math.random() * 190 + 35);
      ctx.fillStyle = `rgba(${g},${g},${g},0.35)`;
      ctx.fillRect(x, y, Math.random() * 6 + 1, Math.random() * 3 + 1);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  private createWoodDiffuse(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#4a3221';
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 2) {
      const shade = Math.sin(y * 0.25) * 14 + (Math.random() - 0.5) * 12;
      ctx.fillStyle = `rgb(${Math.round(72 + shade)}, ${Math.round(48 + shade * 0.7)}, ${Math.round(31 + shade * 0.5)})`;
      ctx.fillRect(0, y, size, 2);
    }

    // Subtle dark wet waterlogged grain streaks
    ctx.strokeStyle = 'rgba(22, 14, 9, 0.42)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 36; i++) {
      const y = Math.random() * size;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.33, y + (Math.random() - 0.5) * 14, size * 0.66, y + (Math.random() - 0.5) * 14, size, y);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createWoodBump(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#7c7c7c';
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 3) {
      const v = Math.round(90 + Math.sin(y * 0.35) * 45 + (Math.random() - 0.5) * 35);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, size, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  private createLeafDiffuse(): THREE.CanvasTexture {
    const w = 256;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    // Natural aquatic plant chlorophyll gradient (darker base, luminous sunlit tip)
    const grad = ctx.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, '#1e4620');
    grad.addColorStop(0.5, '#2f6e2d');
    grad.addColorStop(0.88, '#4a8f3a');
    grad.addColorStop(1, '#68ab48');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Central midrib vein
    ctx.strokeStyle = 'rgba(163, 217, 119, 0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w / 2, h);
    ctx.lineTo(w / 2, 12);
    ctx.stroke();

    // Parallel/lateral aquatic veins
    ctx.strokeStyle = 'rgba(163, 217, 119, 0.25)';
    ctx.lineWidth = 1.6;
    for (let y = h - 30; y > 40; y -= 26) {
      ctx.beginPath();
      ctx.moveTo(w / 2, y);
      ctx.quadraticCurveTo(w * 0.24, y - 16, 12, y - 48);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(w / 2, y);
      ctx.quadraticCurveTo(w * 0.76, y - 16, w - 12, y - 48);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createLeafBump(): THREE.CanvasTexture {
    const w = 128;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#d8d8d8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w / 2, h);
    ctx.lineTo(w / 2, 0);
    ctx.stroke();

    ctx.lineWidth = 1.2;
    for (let y = h - 16; y > 16; y -= 14) {
      ctx.beginPath();
      ctx.moveTo(w / 2, y);
      ctx.lineTo(8, y - 24);
      ctx.moveTo(w / 2, y);
      ctx.lineTo(w - 8, y - 24);
      ctx.stroke();
    }

    return new THREE.CanvasTexture(canvas);
  }

  private createSandDiffuse(): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#b9a382';
    ctx.fillRect(0, 0, size, size);

    // Soft natural underwater sand ripple bands
    for (let y = 0; y < size; y += 2) {
      const wave = Math.sin(y * 0.09) * 8;
      ctx.fillStyle = `rgba(${Math.round(185 + wave)}, ${Math.round(163 + wave)}, ${Math.round(130 + wave * 0.8)}, 0.3)`;
      ctx.fillRect(0, y, size, 2);
    }

    // Fine mineral quartz & river sand grains
    for (let i = 0; i < 22000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = Math.random() * 1.5 + 0.4;
      const s = Math.random();
      if (s < 0.36) ctx.fillStyle = 'rgba(132, 110, 82, 0.42)';
      else if (s < 0.72) ctx.fillStyle = 'rgba(222, 205, 178, 0.42)';
      else if (s < 0.92) ctx.fillStyle = 'rgba(168, 148, 118, 0.38)';
      else ctx.fillStyle = 'rgba(84, 75, 63, 0.5)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4.5, 2.2);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createSandBump(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 9000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const v = Math.floor(Math.random() * 160 + 50);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4.5, 2.2);
    return tex;
  }

  private createClayDiffuse(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#9c5a3c';
    ctx.fillRect(0, 0, size, size);

    // Aged submerged patina + mineral deposits + green algae mottling
    for (let i = 0; i < 2400; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = Math.random() * 6 + 1;
      const p = Math.random();
      if (p < 0.4) ctx.fillStyle = 'rgba(65, 42, 30, 0.14)';
      else if (p < 0.72) ctx.fillStyle = 'rgba(182, 128, 96, 0.12)';
      else ctx.fillStyle = 'rgba(62, 88, 56, 0.18)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createCoralBump(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#909090';
    ctx.fillRect(0, 0, size, size);

    // Porous calcium carbonate coral corallites
    for (let i = 0; i < 1600; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.fillStyle = '#383838';
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d4d4d4';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    return tex;
  }

  /**
   * True tileable Voronoi cell-edge caustic texture:
   * bright sharp refracted light filaments with dark interiors, just like real water caustics.
   */
  private createVoronoiCausticMap(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(size, size);

    // Deterministic tileable feature points
    const pts: { x: number; y: number }[] = [];
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const count = 28;
    for (let i = 0; i < count; i++) {
      pts.push({ x: rand() * size, y: rand() * size });
    }

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let d1 = 1e9;
        let d2 = 1e9;
        for (let i = 0; i < count; i++) {
          let dx = Math.abs(x - pts[i].x);
          let dy = Math.abs(y - pts[i].y);
          if (dx > size * 0.5) dx = size - dx;
          if (dy > size * 0.5) dy = size - dy;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < d1) {
            d2 = d1;
            d1 = dist;
          } else if (dist < d2) {
            d2 = dist;
          }
        }
        // Thin bright filament right along Voronoi cell boundary (d2 - d1 near 0)
        const edge = Math.max(0, 1 - (d2 - d1) / 8.5);
        const intensity = Math.pow(edge, 2.3);
        const idx = (y * size + x) * 4;
        img.data[idx] = Math.round(215 * intensity);
        img.data[idx + 1] = Math.round(244 * intensity);
        img.data[idx + 2] = Math.round(255 * intensity);
        img.data[idx + 3] = Math.round(255 * intensity);
      }
    }
    ctx.putImageData(img, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3.4, 1.8);
    return tex;
  }
}
