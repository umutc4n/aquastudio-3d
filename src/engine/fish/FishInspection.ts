import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import type { FishEntity } from '../FishEntity';
import type { FishManager } from '../FishManager';

/** Follow a live individual. Optical zoom keeps the camera outside the glass. */
export class FishInspection {
  private uid: string | null = null;
  private readonly previousTarget = new Vector3();
  private viewHeight = 1;

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly target: Vector3,
    private readonly population: FishManager,
  ) {}

  public get followingUid(): string | null { return this.uid; }

  public select(fish?: FishEntity): void {
    if (this.uid && this.uid !== fish?.uid) this.stop();
    this.population.setSelectedFish(fish?.uid ?? null);
  }

  public toggleFollow(fish: FishEntity): void {
    if (this.uid === fish.uid) {
      this.stop();
      this.select(fish);
      return;
    }
    if (!this.uid) this.previousTarget.copy(this.target);
    this.uid = fish.uid;
    this.population.setSelectedFish(fish.uid);
    const distance = this.camera.position.distanceTo(fish.position);
    this.viewHeight = 2 * distance * Math.tan(MathUtils.degToRad(this.camera.fov / 2));
  }

  public stop(): void {
    if (this.uid) this.target.copy(this.previousTarget);
    this.uid = null;
    this.population.setSelectedFish(null);
    this.setZoom(1);
  }

  public update(dt: number): void {
    if (!this.uid) return;
    const fish = this.population.getEntityByUid(this.uid);
    if (!fish) return this.stop();
    this.target.lerp(fish.position, 1 - Math.exp(-dt * 12));
    const span = fish.rig.root.scale.x * fish.rig.turnDiameter;
    const zoom = MathUtils.clamp(0.445 * this.viewHeight / span, 1, 12);
    const diff = zoom - this.camera.zoom;
    this.setZoom(Math.abs(diff) < 0.001 ? zoom : this.camera.zoom + diff * (1 - Math.exp(-dt * 5)));
  }

  private setZoom(value: number): void {
    if (value === this.camera.zoom) return;
    this.camera.zoom = value;
    this.camera.updateProjectionMatrix();
  }
}
