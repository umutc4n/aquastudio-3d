import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { AQUARIUM_PRESETS } from '../data/decorCatalog';
import { FISH_SPECIES, getSpeciesById } from '../data/fishSpecies';
import {
  AppMode,
  AquariumExportPayload,
  EcosystemEvent,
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
  LIGHTING_PRESETS,
  setTankDimensionsFromCm,
  TANK_DIMENSIONS,
} from './constants';
import { DecorManager } from './DecorManager';
import { FishManager } from './FishManager';
import { ParticleSystem } from './ParticleSystem';
import { ProceduralTextures } from './ProceduralTextures';
import { TankEnvironment } from './TankEnvironment';

const STORAGE_KEY = 'aquastudio-3d-layout-v2';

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
  private readonly envMap: THREE.Texture;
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
  private followFishUid: string | null = null;
  private movingSelectedDecor = false;

  // Ecosystem predation & event log
  private ecosystemEvents: EcosystemEvent[] = [];
  private nextEventId = 1;

  // Biological filtration, thermostat, glass algae & water renewal state
  private filterRunning = true;
  private waterQualityPct = 100;
  private waterTempC = 25.5;
  private targetTempC = 25.5;
  private heaterOn = true;
  private algaePct = 0;
  private glassCleaning = false;
  private glassCleanTimer = 0;
  private cleanedWasteCount = 0;
  private waterChangePhase: 'idle' | 'draining' | 'refilling' = 'idle';
  private waterChangeTimer = 0;
  private currentWaterLevel: number = TANK_DIMENSIONS.waterLevel;
  private statsBroadcastTimer = 0;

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
    this.scene.environment = this.envMap;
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
    this.particles.setFilterConfig(this.environment.getFilterOutflowPosition(), this.filterRunning);
    this.fishManager = new FishManager(this.scene);
    this.decorManager = new DecorManager(this.scene);

    // Load saved layout or default Tropical Reef preset
    this.restoreSavedOrDefaultLayout();

    // Bind DOM events
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('keydown', this.handleKeyDown);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.emitStats();
    this.lastTime = performance.now();
    this.animate();
  }

  private restoreSavedOrDefaultLayout(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          lighting?: LightingPreset;
          waterType?: WaterType;
          tankSize?: TankSizeCm;
          decor?: Omit<PlacedDecorData, 'uid'>[];
        };
        if (parsed.tankSize) {
          this.tankSize = { ...parsed.tankSize };
          setTankDimensionsFromCm(this.tankSize);
          this.currentWaterLevel = TANK_DIMENSIONS.waterLevel;
        }
        if (parsed.waterType === 'freshwater' || parsed.waterType === 'saltwater') {
          this.waterType = parsed.waterType;
        }
        this.environment.rebuildTank(this.waterType);
        this.fishManager.enforceTankSizeStunting(computeVolumeLiters(this.tankSize));
        this.particles.setFilterConfig(this.environment.getFilterOutflowPosition(), this.filterRunning);
        this.particles.setWaterLevel(this.currentWaterLevel);

        if (parsed.lighting && LIGHTING_PRESETS[parsed.lighting]) {
          this.lighting = parsed.lighting;
          this.environment.applyLighting(this.lighting);
        }
        if (Array.isArray(parsed.decor)) {
          this.decorManager.loadLayout(parsed.decor);
          this.decorManager.reclampAllDecorToBounds(this.environment.getEquipmentColliderBoxes());
          this.syncEmitters();
          this.adjustCameraForTankSize();
          return;
        }
      }
    } catch {
      // Fall back to empty clean tank if storage is unavailable
    }

    // Fresh start: COMPLETELY EMPTY aquarium (0 fish, 0 decor, 0 phantom bubbles)
    this.waterType = 'freshwater';
    this.lighting = 'day';
    this.environment.rebuildTank(this.waterType);
    this.environment.applyLighting(this.lighting);
    this.fishManager.clearAllFish();
    this.decorManager.clearAll();
    this.syncEmitters();
    this.adjustCameraForTankSize();
  }

  private persistLayout(): void {
    try {
      const payload = {
        lighting: this.lighting,
        waterType: this.waterType,
        tankSize: this.tankSize,
        decor: this.decorManager.exportLayout(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
  }

  private adjustCameraForTankSize(): void {
    const maxSpan = Math.max(TANK_DIMENSIONS.width, TANK_DIMENSIONS.height * 1.75);
    const dist = Math.max(7.2, maxSpan * 1.04);
    this.defaultTarget.set(0, TANK_DIMENSIONS.height * 0.46, 0);
    this.defaultCamPos.set(0, TANK_DIMENSIONS.height * 0.66, dist);
    this.controls.maxDistance = Math.max(17.5, dist * 1.75);
    this.camera.position.copy(this.defaultCamPos);
    this.controls.target.copy(this.defaultTarget);
    this.controls.update();
  }

  private syncEmitters(): void {
    this.particles.setBubbleEmitters(this.decorManager.getBubbleEmitterPositions());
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
      this.followFishUid = null;
      this.fishManager.setSelectedFish(null);
      this.fishManager.setHoveredFish(null);
      this.callbacks.onFishSelect(null, null);
    }
    this.renderer.domElement.style.cursor = 'grab';
  }

  public setLighting(preset: LightingPreset): void {
    this.lighting = preset;
    this.environment.applyLighting(preset);
    this.persistLayout();
    this.emitStats();
  }

  public dropFood(): void {
    this.particles.dropFood(18);
  }

  public toggleFilter(): void {
    this.filterRunning = !this.filterRunning;
    this.environment.setFilterRunning(this.filterRunning);
    this.particles.setFilterConfig(this.environment.getFilterOutflowPosition(), this.filterRunning);
    this.audioEngine.setState(this.filterRunning, this.waterChangePhase !== 'idle');
    this.emitStats();
  }

  public setTargetTemp(tempC: number): void {
    this.targetTempC = Math.max(20, Math.min(30, Number(tempC.toFixed(1))));
    this.persistLayout();
    this.emitStats();
  }

  public toggleHeater(): void {
    this.heaterOn = !this.heaterOn;
    this.environment.setHeaterActive(this.heaterOn && this.waterTempC < this.targetTempC);
    this.persistLayout();
    this.emitStats();
  }

  public startGlassClean(): void {
    if (this.glassCleaning) return;
    this.glassCleaning = true;
    this.glassCleanTimer = 0;
    this.environment.setScraperProgress(true, 0);
    this.emitStats();
  }

  public toggleAudio(): boolean {
    const on = this.audioEngine.toggle();
    this.audioEngine.setState(this.filterRunning, this.waterChangePhase !== 'idle');
    return on;
  }

  public captureSnapshotDataUrl(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  public exportConfig(): AquariumExportPayload {
    return {
      version: 1,
      waterType: this.waterType,
      lighting: this.lighting,
      tankSize: { ...this.tankSize },
      targetTempC: this.targetTempC,
      heaterOn: this.heaterOn,
      decor: this.decorManager.exportLayout(),
    };
  }

  public importConfig(payload: AquariumExportPayload): boolean {
    if (!payload || !payload.tankSize || !Array.isArray(payload.decor)) return false;
    this.waterType = payload.waterType === 'freshwater' ? 'freshwater' : 'saltwater';
    this.lighting = LIGHTING_PRESETS[payload.lighting] ? payload.lighting : 'day';
    this.targetTempC = Math.max(20, Math.min(30, payload.targetTempC ?? 25.5));
    this.waterTempC = this.targetTempC;
    this.heaterOn = payload.heaterOn ?? true;
    this.tankSize = {
      widthCm: Math.max(60, Math.min(180, Math.round(payload.tankSize.widthCm))),
      heightCm: Math.max(35, Math.min(70, Math.round(payload.tankSize.heightCm))),
      depthCm: Math.max(30, Math.min(65, Math.round(payload.tankSize.depthCm))),
    };
    setTankDimensionsFromCm(this.tankSize);
    this.currentWaterLevel = TANK_DIMENSIONS.waterLevel;
    this.environment.rebuildTank(this.waterType);
    this.environment.applyLighting(this.lighting);
    this.fishManager.spawnPopulationForWaterType(this.waterType);
    this.decorManager.loadLayout(payload.decor);
    this.decorManager.reclampAllDecorToBounds(this.environment.getEquipmentColliderBoxes());
    this.particles.setFilterConfig(this.environment.getFilterOutflowPosition(), this.filterRunning);
    this.particles.setWaterLevel(this.currentWaterLevel);
    this.syncEmitters();
    this.adjustCameraForTankSize();
    this.persistLayout();
    this.emitStats();
    return true;
  }

  public startWaterChange(): void {
    if (this.waterChangePhase !== 'idle') return;
    this.waterChangePhase = 'draining';
    this.waterChangeTimer = 0;
    this.environment.setSiphonVisible(true, 0);
    this.audioEngine.setState(this.filterRunning, true);
    this.emitStats();
  }

  public resetCamera(): void {
    this.followFishUid = null;
    this.camera.position.copy(this.defaultCamPos);
    this.controls.target.copy(this.defaultTarget);
    this.controls.update();
  }

  public setWaterType(nextType: WaterType): void {
    if (this.waterType === nextType) return;
    this.waterType = nextType;
    this.followFishUid = null;
    this.callbacks.onFishSelect(null, null);
    this.decorManager.cancelPlacement();
    this.decorManager.setSelectedDecor(null);
    this.callbacks.onDecorSelect(null);

    this.environment.rebuildTank(nextType);
    this.fishManager.clearAllFish();
    this.decorManager.clearAll();
    this.particles.clearWaste(1);
    this.waterQualityPct = 100;
    this.environment.setWaterQuality(100);
    this.fishManager.enforceTankSizeStunting(computeVolumeLiters(this.tankSize));

    this.particles.setFilterConfig(this.environment.getFilterOutflowPosition(), this.filterRunning);
    this.syncEmitters();
    this.persistLayout();
    this.emitStats();
  }

  public setTankSize(nextSize: TankSizeCm): void {
    this.tankSize = {
      widthCm: Math.max(60, Math.min(180, Math.round(nextSize.widthCm))),
      heightCm: Math.max(35, Math.min(70, Math.round(nextSize.heightCm))),
      depthCm: Math.max(30, Math.min(65, Math.round(nextSize.depthCm))),
    };
    setTankDimensionsFromCm(this.tankSize);
    this.currentWaterLevel = TANK_DIMENSIONS.waterLevel;
    this.waterChangePhase = 'idle';

    this.environment.rebuildTank(this.waterType);
    this.decorManager.reclampAllDecorToBounds(this.environment.getEquipmentColliderBoxes());
    this.fishManager.enforceTankSizeStunting(computeVolumeLiters(this.tankSize));
    this.fishManager.clampAllFishToBounds();
    this.particles.setFilterConfig(this.environment.getFilterOutflowPosition(), this.filterRunning);
    this.particles.setWaterLevel(this.currentWaterLevel);
    this.syncEmitters();
    this.adjustCameraForTankSize();
    this.persistLayout();
    this.emitStats();
  }

  public setSpeciesSizeCm(speciesId: string, sizeCm: number): void {
    this.fishManager.setSpeciesSizeCm(speciesId, sizeCm, computeVolumeLiters(this.tankSize));
    this.emitStats();
  }

  public addFish(speciesId: string): { ok: boolean; reason?: string } {
    const sp = getSpeciesById(speciesId);
    if (!sp) return { ok: false };
    if (sp.waterType !== this.waterType) {
      const targetLabel = this.waterType === 'freshwater' ? 'tatlı su' : 'deniz suyu';
      const fishLabel = sp.waterType === 'freshwater' ? 'tatlı su' : 'deniz suyu';
      return {
        ok: false,
        reason: `${sp.name} bir ${fishLabel} türüdür; ${targetLabel} akvaryumuna eklenemez.`,
      };
    }
    this.fishManager.addFish(speciesId, computeVolumeLiters(this.tankSize));
    this.emitStats();
    return { ok: true };
  }

  public removeFish(speciesId: string): void {
    this.fishManager.removeOneFishOfSpecies(speciesId);
    if (this.followFishUid && !this.fishManager.getEntityByUid(this.followFishUid)) {
      this.followFishUid = null;
    }
    this.emitStats();
  }

  public focusSpecies(speciesId: string): void {
    const fish = this.fishManager.findFirstFishOfSpecies(speciesId);
    if (!fish) return;
    this.fishManager.setSelectedFish(fish.uid);
    this.followFishUid = fish.uid;
    this.callbacks.onFishSelect(fish.species.id, fish.uid);
  }

  public stopFollowingFish(): void {
    this.followFishUid = null;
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
      this.syncEmitters();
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
      this.syncEmitters();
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
    this.syncEmitters();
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
      this.waterType = preset.waterType;
      this.environment.rebuildTank(this.waterType);
      this.fishManager.spawnPopulationForWaterType(this.waterType);
      this.particles.setFilterConfig(this.environment.getFilterOutflowPosition(), this.filterRunning);
    }

    this.decorManager.loadLayout(preset.decor);
    this.decorManager.reclampAllDecorToBounds(this.environment.getEquipmentColliderBoxes());
    this.lighting = preset.lighting;
    this.environment.applyLighting(preset.lighting);
    this.syncEmitters();
    this.persistLayout();
    this.emitStats();
  }

  private computeHealthWarnings(counts: Record<string, number>): string[] {
    const warnings: string[] = [];
    const volumeLiters = computeVolumeLiters(this.tankSize);
    if (this.waterQualityPct < 55) {
      warnings.push('Su berraklığı düşük — Su Yenile önerilir');
    }
    if (this.algaePct >= 45) {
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
      if (this.waterTempC < sp.minTempC - 0.4) {
        warnings.push(`${sp.name} için su soğuk (${sp.minTempC}–${sp.maxTempC} °C)`);
        break;
      }
      if (this.waterTempC > sp.maxTempC + 0.4) {
        warnings.push(`${sp.name} için su sıcak (${sp.minTempC}–${sp.maxTempC} °C)`);
        break;
      }
    }
    return warnings;
  }

  private emitStats(): void {
    const speciesCounts = this.fishManager.getSpeciesCounts();
    this.callbacks.onStatsChange({
      totalFish: this.fishManager.getTotalFishCount(),
      totalDecor: this.decorManager.getPlacedCount(),
      speciesCounts,
      speciesSizesCm: this.fishManager.getSpeciesSizesCm(),
      waterTempC: Number(this.waterTempC.toFixed(1)),
      targetTempC: this.targetTempC,
      heaterOn: this.heaterOn,
      lighting: this.lighting,
      waterType: this.waterType,
      tankSize: { ...this.tankSize },
      volumeLiters: computeVolumeLiters(this.tankSize),
      waterQualityPct: Math.round(this.waterQualityPct),
      algaePct: Math.round(this.algaePct),
      glassCleaning: this.glassCleaning,
      filterRunning: this.filterRunning,
      waterChanging: this.waterChangePhase !== 'idle',
      wasteCount: this.particles.getWasteCount(),
      cleanedWasteCount: this.cleanedWasteCount,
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
            this.syncEmitters();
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
            this.syncEmitters();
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
        this.fishManager.setSelectedFish(uid);
        this.followFishUid = uid;
        this.callbacks.onFishSelect(speciesId, uid);
        return;
      }
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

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
      this.followFishUid = null;
      this.fishManager.setSelectedFish(null);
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
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.environment.update(dt);
    this.decorManager.update(dt);
    this.particles.update(dt);

    this.fishManager.update(dt, this.camera, {
      obstacleBoxes: [
        ...this.decorManager.getSolidColliderBoxes(),
        ...this.environment.getEquipmentColliderBoxes(),
      ],
      anemones: this.decorManager.getAnemonePositions(),
      rocks: this.decorManager.getRockPositions(),
      foodPellets: this.particles.getActiveFood(),
      settledWaste: this.particles.getSettledWaste(),
      waterLevel: this.currentWaterLevel,
      filterRunning: this.filterRunning,
      onEatFood: (pellet) => {
        this.particles.consumeFood(pellet);
      },
      onProduceWaste: (wastePos) => {
        this.particles.spawnFishWaste(wastePos);
      },
      onCleanWaste: (waste) => {
        if (this.particles.consumeWaste(waste)) {
          this.cleanedWasteCount++;
          this.waterQualityPct = Math.min(100, this.waterQualityPct + 0.6);
        }
      },
      onGrazeAlgae: (amount) => {
        // Glass-clinging Vatoz/Blenny & rock-grazing Yellow Tang actively reduce algae buildup!
        this.algaePct = Math.max(0, this.algaePct - amount);
      },
      onPredation: (predator, prey) => {
        const killed = this.fishManager.killFish(prey.uid);
        if (!killed) return;
        const nowStr = new Date().toLocaleTimeString('tr-TR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        const isOpportunistic = predator.species.trophicRole !== 'predator';
        const ev: EcosystemEvent = {
          id: this.nextEventId++,
          message: isOpportunistic
            ? `Aç kalan ${predator.species.name} (${predator.sizeCm} cm), ${prey.species.name} (${prey.sizeCm} cm) bireyini yedi.`
            : `${predator.species.name} (${predator.sizeCm} cm), ${prey.species.name} (${prey.sizeCm} cm) bireyini avladı.`,
          timestamp: nowStr,
        };
        this.ecosystemEvents = [ev, ...this.ecosystemEvents].slice(0, 8);
        this.callbacks.onEcosystemEvent?.(ev);
        this.emitStats();
      },
    });

    // Update water quality degradation & animated water renewal (siphon drain + fresh refill)
    this.updateWaterLifecycle(dt);

    // Smooth camera target follow when inspecting a clicked fish
    if (this.followFishUid) {
      const fish = this.fishManager.getEntityByUid(this.followFishUid);
      if (fish) {
        this.controls.target.lerp(fish.position, Math.min(1, dt * 3.5));
      } else {
        this.followFishUid = null;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  private updateWaterLifecycle(dt: number): void {
    const fullLevel = TANK_DIMENSIONS.waterLevel;
    const drainedLevel = fullLevel - 0.95;

    if (this.waterChangePhase === 'draining') {
      this.waterChangeTimer += dt;
      const progress = Math.min(1, this.waterChangeTimer / 2.6);
      this.currentWaterLevel = THREE.MathUtils.lerp(fullLevel, drainedLevel, progress);
      this.environment.setWaterLevel(this.currentWaterLevel);
      this.particles.setWaterLevel(this.currentWaterLevel);
      this.environment.setSiphonVisible(true, this.waterChangeTimer);

      // Siphon vacuums up accumulated waste from the sand as water drains
      if (progress > 0.35 && this.particles.getWasteCount() > 0) {
        this.particles.clearWaste(0.35);
      }

      if (progress >= 1) {
        this.particles.clearWaste(1);
        this.waterChangePhase = 'refilling';
        this.waterChangeTimer = 0;
        this.environment.setSiphonVisible(false);
      }
    } else if (this.waterChangePhase === 'refilling') {
      this.waterChangeTimer += dt;
      const progress = Math.min(1, this.waterChangeTimer / 2.4);
      this.currentWaterLevel = THREE.MathUtils.lerp(drainedLevel, fullLevel, progress);
      this.environment.setWaterLevel(this.currentWaterLevel);
      this.particles.setWaterLevel(this.currentWaterLevel);

      // Fresh water rapidly restores clarity to 100%
      this.waterQualityPct = Math.min(100, this.waterQualityPct + dt * 42);
      this.environment.setWaterQuality(this.waterQualityPct);

      if (progress >= 1) {
        this.waterQualityPct = 100;
        this.environment.setWaterQuality(100);
        this.waterChangePhase = 'idle';
        this.audioEngine.setState(this.filterRunning, false);
        this.emitStats();
      }
    } else {
      // Natural biological load from fish + waste degrades water clarity; filter motor slows it down
      const wasteLoad = this.particles.getWasteCount() * 0.085;
      const bioLoad = this.fishManager.getTotalFishCount() * 0.015;
      const rate = this.filterRunning ? (wasteLoad + bioLoad) * 0.32 : (wasteLoad + bioLoad) * 1.35 + 0.25;
      this.waterQualityPct = Math.max(25, this.waterQualityPct - rate * dt);
      this.environment.setWaterQuality(this.waterQualityPct);
    }

    // Thermostat simulation: smoothly drift waterTempC toward target (or cool toward room 20.5°C if heater off)
    const desiredTemp = this.heaterOn ? this.targetTempC : 20.5;
    const tempRate = this.heaterOn ? 0.55 : 0.28;
    const diff = desiredTemp - this.waterTempC;
    if (Math.abs(diff) > 0.02) {
      this.waterTempC += Math.sign(diff) * Math.min(Math.abs(diff), tempRate * dt);
    }
    this.environment.setHeaterActive(this.heaterOn && this.waterTempC < this.targetTempC + 0.05);

    // Glass algae buildup & magnetic scraper animation
    if (this.glassCleaning) {
      this.glassCleanTimer += dt;
      const p = Math.min(1, this.glassCleanTimer / 2.8);
      this.environment.setScraperProgress(true, p);
      this.algaePct = Math.max(0, this.algaePct * (1 - p * 0.25));
      this.environment.setAlgaeLevel(this.algaePct);
      if (p >= 1) {
        this.algaePct = 0;
        this.environment.setAlgaeLevel(0);
        this.environment.setScraperProgress(false);
        this.glassCleaning = false;
        this.emitStats();
      }
    } else {
      const lightFactor = this.lighting === 'day' ? 0.22 : this.lighting === 'sunset' ? 0.12 : 0.03;
      const murkFactor = (100 - this.waterQualityPct) * 0.008;
      this.algaePct = Math.min(100, this.algaePct + (lightFactor + murkFactor) * dt);
      this.environment.setAlgaeLevel(this.algaePct);
    }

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
