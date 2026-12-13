import * as THREE from 'three';
import { TANK_DIMENSIONS } from '../constants';
import { COLUMNS, PANEL, ROWS, WALLS, glassPoint, span, type GlassBiofilm } from './GlassBiofilm';

const SCALE = 3;
const WIDTH = COLUMNS * SCALE;
const HEIGHT = ROWS * SCALE;

/** One texture atlas for three panes, refreshed only when the film changes. */
export class GlassFilmView {
  private readonly context: CanvasRenderingContext2D;
  private readonly pixels: ImageData;
  private readonly texture: THREE.CanvasTexture;
  private readonly grain = new Float32Array(WIDTH * HEIGHT);
  private lastRevision = -1;

  constructor(group: THREE.Group) {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    this.context = canvas.getContext('2d')!;
    this.pixels = this.context.createImageData(WIDTH, HEIGHT);
    for (let i = 0; i < this.grain.length; i++) {
      const hash = Math.imul(i ^ (i >>> 8), 0x45d9f3b);
      this.grain[i] = ((hash ^ (hash >>> 16)) & 255) / 255;
    }
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({
      map: this.texture, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      toneMapped: false,
    });
    const { waterLevel } = TANK_DIMENSIONS;
    for (const wall of WALLS) {
      const { start, count } = PANEL[wall];
      const plane = new THREE.PlaneGeometry(span(wall), waterLevel);
      const uv = plane.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setX(i, (start + uv.getX(i) * count) / COLUMNS);
      }
      const mesh = new THREE.Mesh(plane, material);
      const { x, z } = glassPoint(wall, 0.5);
      mesh.position.set(x, waterLevel / 2, z);
      mesh.rotation.y = wall === 'front' ? 0 : wall === 'left' ? -Math.PI / 2 : Math.PI / 2;
      mesh.translateZ(-0.018);
      group.add(mesh);
    }
  }

  public draw(film: GlassBiofilm): void {
    if (film.revision === this.lastRevision) return;
    this.lastRevision = film.revision;
    const data = this.pixels.data;
    const cells = film.density;
    for (let y = 0; y < HEIGHT; y++) {
      const v = Math.max(0, (HEIGHT - y - 0.5) / SCALE - 0.5);
      const row = Math.floor(v);
      const a = row * COLUMNS, b = Math.min(row + 1, ROWS - 1) * COLUMNS;
      const dy = v - row;
      for (let x = 0; x < WIDTH; x++) {
        const u = Math.max(0, (x + 0.5) / SCALE - 0.5);
        const l = Math.floor(u), r = Math.min(l + 1, COLUMNS - 1);
        const dx = u - l;
        const density = (1 - dy) * ((1 - dx) * cells[a+l] + dx * cells[a+r])
          + dy * ((1 - dx) * cells[b+l] + dx * cells[b+r]);
        const i = y * WIDTH + x;
        const grain = this.grain[i];
        data[i*4] = 126 - 69 * density + 18 * grain;
        data[i*4+1] = 135 - 31 * density + 26 * grain;
        data[i*4+2] = 51 - 25 * density + 16 * grain;
        data[i*4+3] = Math.min(210, density ** 0.78 * (116 + 130 * grain));
      }
    }
    this.context.putImageData(this.pixels, 0, 0);
    this.texture.needsUpdate = true;
  }

  // Meshes and the shared material are disposed by the tank hierarchy.
  public dispose(): void { this.texture.dispose(); }
}
