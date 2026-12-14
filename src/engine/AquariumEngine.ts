import { SimulationClock, type Speed } from './SimulationClock';
import { FishInspection } from './fish/FishInspection';
import { LayoutStore } from './LayoutStore';
import { WaterSystem } from './WaterSystem';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { AQUARIUM_PRESETS } from '../data/decorCatalog';
import { FISH_SPECIES, getSpeciesById } from '../data/fishSpecies';
import {
  AppMode,
  AquariumExportPayload,
  EcosystemEvent,
  FishSexChoice,
  LightingPreset,
  PlacedDecorData,
  TankSizeCm,
  TankStats,
  WaterType,
} from '../types/aquarium';
import { AmbientAudioEngine } from './AmbientAudioEngine';
import {
  computeVolumeLiters,
  DEFAULT_TANK_SIZE_CM,
  normalizeTankSize,
  setTankDimensionsFromCm,
  TANK_DIMENSIONS,
} from './constants';
import { DecorManager } from './DecorManager';
import { FishManager } from './FishManager';
import { ParticleSystem } from './ParticleSystem';
import { ProceduralTextures } from './ProceduralTextures';
import { TankEnvironment } from './TankEnvironment';

export interface AquariumEngineCallbacks {
  onFishSelect: (speciesId: string | null, fishUid: string | null) => void;
  onDecorSelect: (decor: PlacedDecorData | null) => void;
  onStatsChange: (stats: TankStats) => void;
  onPlacementFinished?: (placed: PlacedDecorData) => void;
  onEcosystemEvent?: (event: EcosystemEvent) => void;
}

export class AquariumEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: AquariumEngineCallbacks;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;

  private readonly environment: TankEnvironment;
  private readonly envMap: THREE.WebGLRenderTarget;
  private readonly particles: ParticleSystem;
  private readonly fishManager: FishManager;
  private readonly decorManager: DecorManager;
  private readonly audioEngine = new AmbientAudioEngine();

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly defaultCamPos = new THREE.Vector3(0, 3.4, 10.6);
  private readonly defaultTarget = new THREE.Vector3(0, 2.35, 0);

  private mode: AppMode = 'explore';
  private lighting: LightingPreset = 'day';
  private waterType: WaterType = 'freshwater';
  private tankSize: TankSizeCm = { ...DEFAULT_TANK_SIZE_CM };
  private readonly inspection: FishInspection;
  private movingSelectedDecor = false;

  // Ecosystem predation & event log
  private ecosystemEvents: EcosystemEvent[] = [];
  private nextEventId = 1;

  private readonly water: WaterSystem;
  private solids: THREE.Box3[] = [];
  private readonly layouts = new LayoutStore();
  private statsBroadcastTimer = 0;
  private readonly clock = new SimulationClock();
  private saveTimer = 0;
  private saveFailed = false;

  private pointerDownPos = { x: 0, y: 0 };
  private rafId = 0;
  private lastTime = performance.now();
  private disposed = false;

  private readonly resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: AquariumEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 80);
    this.camera.position.copy(this.defaultCamPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    // Studio overhead PMREM environment for realistic wet scale, eye, and glass reflections
    this.envMap = ProceduralTextures.createAquariumEnvironmentMap(this.renderer);
    this.scene.environment = this.envMap.texture;
    this.scene.environmentIntensity = 0.72;

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.target.copy(this.defaultTarget);
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 17.5;
    this.controls.maxPolarAngle = Math.PI * 0.56;
    this.controls.minPolarAngle = 0.12;

    // Initialize modular subsystems
    this.environment = new TankEnvironment(this.scene);
    this.particles = new ParticleSystem(this.scene);
    this.water = new WaterSystem(this.environment, this.particles, this.audioEngine, () => this.emitStats());
    this.fishManager = new FishManager(this.scene);
    this.inspection = new FishInspection(this.camera, this.controls.target, this.fishManager);
    this.decorManager = new DecorManager(this.scene);

    // Restore user decor, or start with an empty freshwater tank.
    this.restoreSavedOrDefaultLayout();

    // Bind DOM events
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('pagehide', this.persistLayout);
    document.addEventListener('visibilitychange', this.visibilityChanged);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.emitStats();
    this.lastTime = performance.now();
    this.animate();
  }

  private restoreSavedOrDefaultLayout(): void {
    const saved = this.layouts.load();
    if (saved) {
      this.applyLayout(saved, false);
    } else {
      this.rebuildTank();
      this.syncLayout();
      this.adjustCameraForTankSize();
    }
  }

  private rebuildTank(): void {
    setTankDimensionsFromCm(this.tankSize);
    this.environment.rebuildTank(this.waterType, this.lighting);
    this.water.resetLevel();
    this.fishManager.setWaterLevel(this.water.level);
    this.fishManager.enforceTankSizeStunting(computeVolumeLiters(this.tankSize));
  }

  private applyLayout(layout: AquariumExportPayload, populate: boolean): void {
    this.waterType = layout.waterType;
    this.lighting = layout.lighting;
    this.water.configure(layout.targetTempC, layout.heaterOn);
    this.water.resetEcosystem(this.waterType);
    this.tankSize = layout.tankSize;
    this.rebuildTank();
    this.decorManager.loadLayout(layout.decor);
    this.decorManager.reclampAllDecorToBounds(this.environment.getEquipmentColliderBoxes());
    const state = layout.simulation;
    this.clock.restore(state?.clock);
    this.audioEngine.setPaused(this.clock.paused);
    if (!state) this.clock.automatic = layout.lighting === this.clock.light;
    this.ecosystemEvents = state?.events.slice() ?? [];
    this.nextEventId = 1 + Math.max(0, ...this.ecosystemEvents.map(event => event.id));
    if (state) {
      this.water.restore(state.water);
      this.fishManager.setWaterLevel(this.water.level);
      this.fishManager.restore(state.population, computeVolumeLiters(this.tankSize));
      this.particles.restore(state.particles);
    } else if (populate) {
      this.fishManager.spawnPopulationForWaterType(this.waterType, computeVolumeLiters(this.tankSize));
    }
    this.syncLayout();
    this.adjustCameraForTankSize();
  }

  private persistLayout = (): void => {
    this.saveTimer = 0;
    this.saveFailed = !this.layouts.save(this.exportConfig());
  };

  private adjustCameraForTankSize(): void {
    this.inspection.stop();
    const maxSpan = Math.max(TANK_DIMENSIONS.width, TANK_DIMENSIONS.height * 1.75);
    const dist = Math.max(7.2, maxSpan * 1.04);
    this.defaultTarget.set(0, TANK_DIMENSIONS.height * 0.46, 0);
    this.defaultCamPos.set(0, TANK_DIMENSIONS.height * 0.66, dist);
    this.controls.maxDistance = Math.max(17.5, dist * 1.75);
    this.camera.position.copy(this.defaultCamPos);
    this.controls.target.copy(this.defaultTarget);
    this.controls.update();
  }

  private syncLayout(): void {
    this.solids = [
      ...this.decorManager.getSolidColliderBoxes(),
      ...this.environment.getEquipmentColliderBoxes(),
    ];
    this.fishManager.clampAllFishToBounds(this.solids);
    this.water.setPlantArea(this.decorManager.getPlantArea());
    this.particles.setBubbleEmitters(this.decorManager.getBubbleEmitters());
    this.water.setAerators(this.particles.aeration);
    this.decorManager.update(0, this.water.leafGrowth, this.water.flow);
  }

  // --- Public API for React UI ---

  public setMode(mode: AppMode): void {
    this.mode = mode;
    this.movingSelectedDecor = false;
    if (mode === 'explore') {
      this.decorManager.cancelPlacement();
      this.decorManager.setSelectedDecor(null);
      this.callbacks.onDecorSelect(null);
    } else {
      this.inspection.stop();
      this.fishManager.setHoveredFish(null);
      this.callbacks.onFishSelect(null, null);
    }
    this.renderer.domElement.style.cursor = 'grab';
  }

  private visibilityChanged = (): void => {
    this.lastTime = performance.now();
    if (document.hidden) this.persistLayout();
  };

  public setSpeed(speed: Speed): void {
    this.clock.speed = speed;
    this.persistLayout();
    this.emitStats();
  }

  public togglePause(): void {
    this.clock.paused = !this.clock.paused;
    this.audioEngine.setPaused(this.clock.paused);
    this.lastTime = performance.now();
    this.persistLayout();
    this.emitStats();
  }

  public autoLight(): void {
    this.clock.automatic = true;
    this.lighting = this.clock.light;
    this.environment.applyLighting(this.lighting);
    this.persistLayout();
    this.emitStats();
  }

  public setLighting(preset: LightingPreset): void {
    this.clock.automatic = false;
    this.lighting = preset;
    this.environment.applyLighting(preset);
    this.persistLayout();
    this.emitStats();
  }

  public dropFood(): number {
    const appetite = this.fishManager.getIndividuals().reduce((sum, fish) =>
      sum + (fish.hunger >= 20 ? Math.ceil((fish.hunger - 19) / 48) : 0), 0);
    const added = this.particles.dropFood(Math.max(1, Math.min(18, appetite)));
    this.emitStats();
    return added;
  }

  public rinseFilter(): void { this.water.rinseFilter(); this.emitStats(); }
  public topUp(): void { this.water.topUp(); this.emitStats(); }

  public toggleFilter(): void {
    this.water.toggleFilter();
    this.emitStats();
  }

  public setTargetTemp(tempC: number): void {
    this.water.setTargetTemp(tempC);
    this.persistLayout();
    this.emitStats();
  }

  public toggleHeater(): void {
    this.water.toggleHeater();
    this.persistLayout();
    this.emitStats();
  }

  public startGlassClean(): void {
    this.water.startGlassClean();
    this.emitStats();
  }

  public toggleAudio(): boolean {
    const on = this.audioEngine.toggle();
    this.audioEngine.setState(this.water.filtering, this.water.changing);
    return on;
  }

  public captureSnapshotDataUrl(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  public exportConfig(): AquariumExportPayload {
    return {
      version: 2,
      simulation: {
        clock: this.clock.snapshot(),
        water: this.water.snapshot(), population: this.fishManager.snapshot(),
        particles: this.particles.snapshot(), events: this.ecosystemEvents.slice(),
      },
      waterType: this.waterType,
      lighting: this.lighting,
      tankSize: { ...this.tankSize },
      ...this.water.thermostat,
      decor: this.decorManager.exportLayout(),
    };
  }

  public importConfig(input: unknown): boolean {
    const layout = this.layouts.parse(input);
    if (!layout) return false;
    if (layout.waterType !== this.waterType) this.layouts.archive(this.exportConfig());
    this.resetSelection();
    this.applyLayout(layout, true);
    this.persistLayout();
    this.emitStats();
    return true;
  }

  public startWaterChange(): void {
    this.water.startWaterChange();
    this.emitStats();
  }

  public resetCamera(): void {
    this.inspection.stop();
    this.camera.position.copy(this.defaultCamPos);
    this.controls.target.copy(this.defaultTarget);
    this.controls.update();
    this.emitStats();
  }

  private resetSelection(): void {
    this.inspection.stop();
    this.callbacks.onFishSelect(null, null);
    this.cancelDecorPlacement();
    this.decorManager.setSelectedDecor(null);
    this.callbacks.onDecorSelect(null);
  }

  public setWaterType(nextType: WaterType): void {
    if (this.waterType === nextType) return;
    this.layouts.archive(this.exportConfig());
    const saved = this.layouts.load(nextType);
    this.resetSelection();
    if (saved) {
      this.applyLayout(saved, false);
    } else {
      this.waterType = nextType;
      this.fishManager.clearAllFish();
      this.decorManager.clearAll();
      this.ecosystemEvents = [];
      this.clock.days = 8 / 24;
      this.clock.automatic = true;
      this.lighting = this.clock.light;
      this.water.resetEcosystem(this.waterType);
      this.rebuildTank();
      this.syncLayout();
    }
    this.persistLayout();
    this.emitStats();
  }

  public setTankSize(nextSize: TankSizeCm): void {
    this.tankSize = normalizeTankSize(nextSize);
    this.rebuildTank();
    this.decorManager.reclampAllDecorToBounds(this.environment.getEquipmentColliderBoxes());
    this.syncLayout();
    this.adjustCameraForTankSize();
    this.persistLayout();
    this.emitStats();
  }

  public setSpeciesSizeCm(speciesId: string, sizeCm: number): void {
    this.fishManager.setSpeciesSizeCm(speciesId, sizeCm, computeVolumeLiters(this.tankSize));
    this.fishManager.clampAllFishToBounds(this.solids);
    this.persistLayout();
    this.emitStats();
  }

  public addFish(speciesId: string, sex: FishSexChoice = 'random') {
    const sp = getSpeciesById(speciesId);
    if (!sp) return { ok: false, reason: 'Balık türü bulunamadı.' } as const;
    if (sp.waterType !== this.waterType) {
      const targetLabel = this.waterType === 'freshwater' ? 'tatlı su' : 'deniz suyu';
      const fishLabel = sp.waterType === 'freshwater' ? 'tatlı su' : 'deniz suyu';
      return {
        ok: false as const,
        reason: `${sp.name} bir ${fishLabel} türüdür; ${targetLabel} akvaryumuna eklenemez.`,
      };
    }
    const fish = this.fishManager.addFish(speciesId, computeVolumeLiters(this.tankSize), { sex });
    if (!fish) return { ok: false, reason: 'Balık eklenemedi.' } as const;
    fish.bounds.constrain(this.water.level, this.solids);
    this.persistLayout();
    this.emitStats();
    return { ok: true, name: fish.name, female: fish.life.state.female } as const;
  }

  public renameFish(uid: string, name: string): boolean {
    if (!this.fishManager.getEntityByUid(uid)?.rename(name)) return false;
    this.persistLayout();
    this.emitStats();
    return true;
  }

  public removeFish(speciesId: string): void {
    this.fishManager.removeOneFishOfSpecies(speciesId);
    if (!this.fishManager.getSelectedFish()) this.inspection.stop();
    this.persistLayout();
    this.emitStats();
  }

  public selectIndividual(uid: string): void {
    const fish = this.fishManager.getEntityByUid(uid);
    if (!fish) return;
    this.inspection.select(fish);
    this.callbacks.onFishSelect(fish.species.id, uid);
    this.emitStats();
  }

  private speciesTarget(speciesId: string) {
    const selected = this.fishManager.getSelectedFish();
    return selected?.species.id === speciesId ? selected : this.fishManager.findFirstFishOfSpecies(speciesId);
  }

  public selectSpecies(speciesId: string): void {
    this.inspection.select(this.speciesTarget(speciesId));
    this.emitStats();
  }

  public toggleFollow(speciesId: string): void {
    const fish = this.speciesTarget(speciesId);
    if (!fish) return;
    this.inspection.toggleFollow(fish);
    this.emitStats();
  }

  public showInflation(speciesId: string): void {
    const fish = this.speciesTarget(speciesId);
    if (!fish?.rig.puffer) return;
    this.inspection.select(fish);
    fish.rig.puffer.inflate(true);
    this.emitStats();
  }

  public stopFollowingFish(): void {
    this.inspection.stop();
  }

  public startDecorPlacement(catalogId: string): void {
    this.movingSelectedDecor = false;
    this.decorManager.setSelectedDecor(null);
    this.callbacks.onDecorSelect(null);
    this.decorManager.startPlacement(catalogId);
    this.renderer.domElement.style.cursor = 'crosshair';
  }

  public cancelDecorPlacement(): void {
    this.decorManager.cancelPlacement();
    this.movingSelectedDecor = false;
    this.renderer.domElement.style.cursor = 'grab';
  }

  public startMovingSelectedDecor(): void {
    if (!this.decorManager.getSelectedDecorUid()) return;
    this.decorManager.cancelPlacement();
    this.movingSelectedDecor = true;
    this.renderer.domElement.style.cursor = 'move';
  }

  public updateSelectedDecor(patch: Partial<Pick<PlacedDecorData, 'rotationY' | 'scale'>>): void {
    const updated = this.decorManager.updateSelectedDecor(patch);
    if (updated) {
      this.syncLayout();
      this.persistLayout();
      this.callbacks.onDecorSelect(updated);
    }
  }

  public duplicateSelectedDecor(): void {
    const uid = this.decorManager.getSelectedDecorUid();
    if (!uid) return;
    const orig = this.decorManager.getDecorData(uid);
    if (!orig) return;
    const placed = this.decorManager.addDecor({
      catalogId: orig.catalogId,
      x: orig.x + 0.85,
      z: orig.z + 0.35,
      rotationY: orig.rotationY,
      scale: orig.scale,
    });
    if (placed) {
      this.decorManager.setSelectedDecor(placed.uid);
      this.syncLayout();
      this.persistLayout();
      this.callbacks.onDecorSelect(placed);
      this.emitStats();
    }
  }

  public deleteSelectedDecor(): void {
    const uid = this.decorManager.getSelectedDecorUid();
    if (!uid) return;
    this.decorManager.removeDecor(uid);
    this.movingSelectedDecor = false;
    this.syncLayout();
    this.persistLayout();
    this.callbacks.onDecorSelect(null);
    this.emitStats();
  }

  public applyPreset(presetId: string): void {
    const preset = AQUARIUM_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    this.decorManager.cancelPlacement();
    this.decorManager.setSelectedDecor(null);
    this.callbacks.onDecorSelect(null);

    if (preset.id !== 'minimal-empty' && preset.waterType !== this.waterType) {
      const existing = this.layouts.load(preset.waterType);
      this.setWaterType(preset.waterType);
      if (!existing) {
        this.fishManager.spawnPopulationForWaterType(this.waterType, computeVolumeLiters(this.tankSize));
      }
    }

    this.decorManager.loadLayout(preset.decor);
    this.decorManager.reclampAllDecorToBounds(this.environment.getEquipmentColliderBoxes());
    this.lighting = this.clock.automatic ? this.clock.light : preset.lighting;
    this.environment.applyLighting(this.lighting);
    this.syncLayout();
    this.persistLayout();
    this.emitStats();
  }

  private computeHealthWarnings(counts: Record<string, number>): string[] {
    const warnings: string[] = [];
    if (this.saveFailed) warnings.push('Otomatik kayıt başarısız. Akvaryumu JSON olarak dışa aktar.');
    const water = this.water.readings;
    const volumeLiters = water.liters;
    const individuals = this.fishManager.getIndividuals();
    if (water.oxygen < 4.5) warnings.push('Oksijen düşük. Filtreyi çalıştır veya hava taşı ekle.');
    if (water.freeAmmonia > 0.025) warnings.push('Serbest amonyak yüksek. Suyu yenile ve yem miktarını azalt.');
    if (water.nitrite > 0.18) warnings.push('Nitrit yüksek. Suyu yenile ve biyolojik filtreyi çalıştır.');
    if (water.nitrate > 8) warnings.push('Nitrat birikiyor. Suyu yenile veya bitki ekle.');
    if (water.salinity > 36.5) warnings.push('Tuzluluk arttı. Eksilen suyu tamamla.');
    if (water.flowPct < 50) warnings.push('Filtre tıkandı. Mekanik süngeri temizle.');
    const hungry = individuals.filter(f => f.hunger >= 75);
    if (hungry.length) warnings.push(hungry.length + ' balık çok aç. Yem ver.');
    if (this.water.quality < 55) {
      warnings.push('Su berraklığı düşük — Su Yenile önerilir');
    }
    if (this.water.algae >= 45) {
      warnings.push('Camda yosun birikti — Cam Temizle önerilir');
    }
    if ((counts['betta'] ?? 0) > 1) {
      warnings.push('Aynı akvaryumda birden fazla Beta kavga edebilir');
    }
    for (const sp of FISH_SPECIES) {
      if ((counts[sp.id] ?? 0) <= 0) continue;
      if (volumeLiters < sp.minTankLiters) {
        warnings.push(`${sp.name} için akvaryum küçük (min. ${sp.minTankLiters} L)`);
        break;
      }
      if (this.water.temperature < sp.minTempC - 0.4) {
        warnings.push(`${sp.name} için su soğuk (${sp.minTempC}–${sp.maxTempC} °C)`);
        break;
      }
      if (this.water.temperature > sp.maxTempC + 0.4) {
        warnings.push(`${sp.name} için su sıcak (${sp.minTempC}–${sp.maxTempC} °C)`);
        break;
      }
    }
    for (const fish of individuals) {
      if (fish.sick || fish.stress > 45 || fish.health < 65) {
        const name = fish.name + ' (' + getSpeciesById(fish.speciesId)?.name + ')';
        warnings.push(name + (fish.sick ? ' hasta' : '') + ' · Sağlık %' + fish.health + ' · ' + (fish.cause || 'Toparlanıyor'));
        break;
      }
    }
    return warnings;
  }

  private emitStats(): void {
    const speciesCounts = this.fishManager.getSpeciesCounts();
    this.callbacks.onStatsChange({
      totalFish: this.fishManager.getTotalFishCount(),
      followingUid: this.inspection.followingUid,
      individuals: this.fishManager.getIndividuals(),
      time: this.clock.label, paused: this.clock.paused, speed: this.clock.speed,
      automatic: this.clock.automatic,
      totalDecor: this.decorManager.getPlacedCount(),
      speciesCounts,
      speciesSizesCm: this.fishManager.getSpeciesSizesCm(),
      ...this.water.stats,
      lighting: this.lighting,
      waterType: this.waterType,
      tankSize: { ...this.tankSize },
      volumeLiters: computeVolumeLiters(this.tankSize),
      wasteCount: this.particles.getWasteCount(),
      healthWarnings: this.computeHealthWarnings(speciesCounts),
      ecosystemEvents: [...this.ecosystemEvents],
    });
  }

  // --- Pointer & Keyboard Interaction ---

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastSand(): THREE.Vector3 | null {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObject(this.environment.sandMesh, false);
    return hits.length > 0 ? hits[0].point : null;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e);

    if (this.mode === 'design') {
      if (this.decorManager.isPlacing()) {
        const pt = this.raycastSand();
        if (pt) {
          this.decorManager.updateGhostPosition(
            pt.x,
            pt.z,
            this.environment.getEquipmentColliderBoxes()
          );
        }
        this.renderer.domElement.style.cursor = 'crosshair';
        return;
      }

      if (this.movingSelectedDecor) {
        const pt = this.raycastSand();
        if (pt) {
          const updated = this.decorManager.updateSelectedDecor({ x: pt.x, z: pt.z });
          if (updated) {
            this.syncLayout();
            this.callbacks.onDecorSelect(updated);
          }
        }
        this.renderer.domElement.style.cursor = 'move';
        return;
      }

      // Hover check on placed decorations
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const decorHits = this.raycaster.intersectObjects(
        this.decorManager.getRaycastTargets(),
        true
      );
      this.renderer.domElement.style.cursor = decorHits.length > 0 ? 'pointer' : 'grab';
      return;
    }

    // Explore mode: hover highlight on fish
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const fishHits = this.raycaster.intersectObjects(this.fishManager.getRaycastTargets(), false);
    if (fishHits.length > 0) {
      const uid = fishHits[0].object.userData.fishUid as string | undefined;
      this.fishManager.setHoveredFish(uid ?? null);
      this.renderer.domElement.style.cursor = 'pointer';
    } else {
      this.fishManager.setHoveredFish(null);
      this.renderer.domElement.style.cursor = 'grab';
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    // Distinguish click from camera orbit drag
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    if (dist > 6) return;

    this.updatePointerNdc(e);

    if (this.mode === 'design') {
      if (this.movingSelectedDecor) {
        this.movingSelectedDecor = false;
        this.persistLayout();
        this.renderer.domElement.style.cursor = 'grab';
        return;
      }

      if (this.decorManager.isPlacing()) {
        const pt = this.raycastSand();
        if (pt) {
          this.decorManager.updateGhostPosition(
            pt.x,
            pt.z,
            this.environment.getEquipmentColliderBoxes()
          );
          const placed = this.decorManager.confirmPlacement();
          if (placed) {
            this.syncLayout();
            this.persistLayout();
            this.emitStats();
            this.callbacks.onPlacementFinished?.(placed);
          }
        }
        return;
      }

      // Select existing placed decoration
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const hits = this.raycaster.intersectObjects(this.decorManager.getRaycastTargets(), true);
      if (hits.length > 0) {
        const uid = hits[0].object.userData.decorUid as string | undefined;
        if (uid) {
          const selected = this.decorManager.setSelectedDecor(uid);
          this.callbacks.onDecorSelect(selected);
          return;
        }
      }

      this.decorManager.setSelectedDecor(null);
      this.callbacks.onDecorSelect(null);
      return;
    }

    // Explore mode: click a fish to inspect its species!
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const fishHits = this.raycaster.intersectObjects(this.fishManager.getRaycastTargets(), false);
    if (fishHits.length > 0) {
      const uid = fishHits[0].object.userData.fishUid as string | undefined;
      const speciesId = fishHits[0].object.userData.speciesId as string | undefined;
      if (uid && speciesId) {
        this.selectIndividual(uid);
        return;
      }
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (this.mode === 'design') {
      if (e.key === 'r' || e.key === 'R') {
        if (this.decorManager.isPlacing()) {
          this.decorManager.rotateGhost(Math.PI / 6);
        } else if (this.decorManager.getSelectedDecorUid()) {
          const cur = this.decorManager.getDecorData(this.decorManager.getSelectedDecorUid()!);
          if (cur) {
            this.updateSelectedDecor({ rotationY: (cur.rotationY + Math.PI / 6) % (Math.PI * 2) });
          }
        }
      } else if (e.key === 'Escape') {
        this.cancelDecorPlacement();
        this.decorManager.setSelectedDecor(null);
        this.callbacks.onDecorSelect(null);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (this.decorManager.getSelectedDecorUid()) {
          this.deleteSelectedDecor();
        }
      }
    } else if (e.key === 'Escape') {
      this.inspection.stop();
      this.callbacks.onFishSelect(null, null);
    }
  };

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const elapsed = Math.max(0, (now - this.lastTime) / 1000);
    this.lastTime = now;
    if (!document.hidden) this.clock.advance(elapsed, this.simulate);
    this.inspection.update(Math.min(0.05, elapsed));
    this.controls.update();
    this.fishManager.updateHighlights(this.camera);
    this.renderer.render(this.scene, this.camera);
  };

  private recordEvent = (message: string): void => {
    const event = { id: this.nextEventId++, message, timestamp: this.clock.label };
    this.ecosystemEvents = [event, ...this.ecosystemEvents].slice(0, 8);
    this.callbacks.onEcosystemEvent?.(event);
  };

  private simulate = (dt: number): void => {
    if (this.clock.automatic && this.lighting !== this.clock.light) {
      this.lighting = this.clock.light;
      this.environment.applyLighting(this.lighting);
    }
    this.water.setAerators(this.particles.aeration);
    this.water.update(dt, this.lighting, this.fishManager.getMetabolicLoad());
    this.environment.update(dt);
    this.decorManager.update(dt, this.water.leafGrowth, this.water.flow);
    this.particles.update(dt);

    this.fishManager.update(dt, {
      water: this.water.readings,
      lighting: this.lighting,
      obstacleBoxes: this.solids,
      anemones: this.decorManager.getAnemonePositions(),
      rocks: this.decorManager.getRockPositions(),
      foodPellets: this.particles.getActiveFood(),
      waterLevel: this.water.level,
      filterRunning: this.water.filtering,
      onEatFood: (pellet, bottomSifter) => {
        if (bottomSifter && pellet.settled && !pellet.eaten) this.water.recordCleanedFood();
        this.particles.consumeFood(pellet);
      },
      onProduceWaste: (position, mass) => this.particles.spawnFishWaste(position, mass),
      findAlgae: origin => this.water.feedingSite(origin),
      onGrazeAlgae: (site, radius, seconds) => this.water.graze(site, radius, seconds),
      onLifeEvent: this.recordEvent,
      onPredation: (predator, prey) => {
        const killed = this.fishManager.killFish(prey.uid);
        if (!killed) return;
        this.recordEvent(predator.name + ' (' + predator.species.name + ', ' + predator.sizeCm.toFixed(1)
          + ' cm), ' + prey.name + ' (' + prey.species.name + ', ' + prey.sizeCm.toFixed(1) + ' cm) avladı.');
      },
    });
    this.broadcastStats(dt);
  };

  private broadcastStats(dt: number): void {
    this.saveTimer += dt;
    if (this.saveTimer >= 10) this.persistLayout();
    this.statsBroadcastTimer += dt;
    if (this.statsBroadcastTimer >= 1.0) {
      this.statsBroadcastTimer = 0;
      this.emitStats();
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('pagehide', this.persistLayout);
    document.removeEventListener('visibilitychange', this.visibilityChanged);

    this.controls.dispose();
    this.fishManager.dispose();
    this.decorManager.dispose();
    this.audioEngine.dispose();
    this.particles.dispose();
    this.environment.dispose();
    this.envMap.dispose();
    this.renderer.dispose();

    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
