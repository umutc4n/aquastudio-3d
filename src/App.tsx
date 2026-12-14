import { WaterChemistry } from './engine/ecology/WaterChemistry';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Camera, Eye } from 'lucide-react';
import { DesignStudioPanel } from './components/DesignStudioPanel';
import { SpeciesDetailPanel } from './components/SpeciesDetailPanel';
import { SpeciesExplorerPanel } from './components/SpeciesExplorerPanel';
import { TankSettingsPanel } from './components/TankSettingsPanel';
import { TopHudBar } from './components/TopHudBar';
import { getDecorById } from './data/decorCatalog';
import { getSpeciesById } from './data/fishSpecies';
import { AquariumEngine } from './engine/AquariumEngine';
import { computeVolumeLiters, DEFAULT_TANK_SIZE_CM } from './engine/constants';
import { generateFishThumbnails } from './engine/SpeciesThumbnailGenerator';
import {
  AppMode,
  AquariumExportPayload,
  FishSexChoice,
  FishSpecies,
  LightingPreset,
  PlacedDecorData,
  TankSizeCm,
  TankStats,
  WaterType,
} from './types/aquarium';

const INITIAL_STATS: TankStats = {
  followingUid: null,
  totalFish: 0,
  individuals: [],
  paused: false, automatic: true, time: '1. gün · 08:00', speed: 1,
  readings: new WaterChemistry().read(183.6, 25.5),
  missingLiters: 0,
  aerators: 0,
  totalDecor: 0,
  speciesCounts: {},
  speciesSizesCm: {},
  waterTempC: 25.5,
  targetTempC: 25.5,
  heaterOn: true,
  lighting: 'day',
  waterType: 'freshwater',
  tankSize: { ...DEFAULT_TANK_SIZE_CM },
  volumeLiters: computeVolumeLiters(DEFAULT_TANK_SIZE_CM),
  waterQualityPct: 100,
  algaePct: 0,
  nutrientPct: 0,
  growthPerMinute: 0,
  uneatenFood: 0,
  glassCleaning: false,
  filterRunning: true,
  waterChanging: false,
  wasteCount: 0,
  bottomFoodEaten: 0,
  healthWarnings: [],
  ecosystemEvents: [],
};

export const App: React.FC = () => {
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<AquariumEngine | null>(null);

  const [mode, setMode] = useState<AppMode>('explore');
  const [stats, setStats] = useState<TankStats>(INITIAL_STATS);
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<string | null>(null);
  const [selectedDecor, setSelectedDecor] = useState<PlacedDecorData | null>(null);
  const [placingCatalogId, setPlacingCatalogId] = useState<string | null>(null);
  const [movingDecor, setMovingDecor] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [photoMode, setPhotoMode] = useState(false);
  const [feedPulse, setFeedPulse] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [topPanel, setTopPanel] = useState<'left' | 'right'>('left');

  // Generate crisp 3D side-profile portraits for all fish species once
  const fishThumbnails = useMemo(() => {
    try {
      return generateFishThumbnails();
    } catch {
      return {};
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Keyboard shortcut 'H' to toggle Photo/Zen mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'h' || e.key === 'H') {
        setPhotoMode((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const engine = new AquariumEngine(host, {
      onFishSelect: (speciesId) => {
        setSelectedSpeciesId(speciesId);
        if (speciesId) {
          setSettingsOpen(false);
          setTopPanel('right');
        }
      },
      onDecorSelect: (decor) => {
        setSelectedDecor(decor);
        setMovingDecor(false);
      },
      onStatsChange: (nextStats) => {
        setStats(nextStats);
      },
      onPlacementFinished: (placed) => {
        const cat = getDecorById(placed.catalogId);
        if (cat) {
          showToast(`${cat.name} akvaryuma yerleştirildi`);
        }
      },
      onEcosystemEvent: (ev) => {
        showToast(ev.message);
      },
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [showToast]);

  const handleModeChange = useCallback((nextMode: AppMode) => {
    setMode(nextMode);
    setPlacingCatalogId(null);
    setMovingDecor(false);
    engineRef.current?.setMode(nextMode);
    if (nextMode === 'design') {
      setSelectedSpeciesId(null);
    } else {
      setSelectedDecor(null);
    }
  }, []);

  const handleLightingChange = useCallback((preset: LightingPreset) => {
    engineRef.current?.setLighting(preset);
  }, []);

  const handleFeedFish = useCallback(() => {
    const added = engineRef.current?.dropFood() ?? 0;
    if (!added) {
      showToast('Tankta hâlâ yem var. Yeni yem eklenmedi.');
      return;
    }
    setFeedPulse(true);
    showToast(added + ' parça yem eklendi');
    window.setTimeout(() => setFeedPulse(false), 260);
  }, [showToast]);

  const handleToggleFilter = useCallback(() => {
    engineRef.current?.toggleFilter();
    showToast(stats.filterRunning ? 'İç filtre motoru durduruldu' : 'İç filtre motoru çalıştırıldı');
  }, [showToast, stats.filterRunning]);

  const handleWaterChange = useCallback(() => {
    engineRef.current?.startWaterChange();
    showToast('Sifonla dip temizliği ve su yenileme başlatıldı...');
  }, [showToast]);

  const handleCleanGlass = useCallback(() => {
    engineRef.current?.startGlassClean();
    showToast('Manyetik cam sileceği çalıştırıldı');
  }, [showToast]);

  const handleToggleAudio = useCallback(() => {
    const on = engineRef.current?.toggleAudio() ?? false;
    setAudioEnabled(on);
    showToast(on ? 'Su altı ortam sesi açıldı' : 'Ortam sesi kapatıldı');
  }, [showToast]);

  const handleDownloadSnapshot = useCallback(() => {
    const dataUrl = engineRef.current?.captureSnapshotDataUrl();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `aquastudio-3d-${Date.now()}.png`;
    link.click();
    showToast('Akvaryum fotoğrafı PNG olarak indirildi');
  }, [showToast]);

  const handleExportJson = useCallback(() => {
    const cfg = engineRef.current?.exportConfig();
    if (!cfg) return;
    const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aquastudio-tasarim-${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('Akvaryum ve canlılar JSON olarak kaydedildi');
  }, [showToast]);

  const handleImportJson = useCallback(
    (payload: AquariumExportPayload) => {
      const ok = engineRef.current?.importConfig(payload);
      showToast(ok ? 'Akvaryum yüklendi' : 'Geçersiz akvaryum dosyası');
    },
    [showToast]
  );

  const handleResetCamera = useCallback(() => {
    engineRef.current?.resetCamera();
  }, []);

  const handleSelectSpeciesFromPanel = useCallback((species: FishSpecies) => {
    setSelectedSpeciesId(species.id);
    setSettingsOpen(false);
    setTopPanel('right');
    engineRef.current?.selectSpecies(species.id);
  }, []);

  const handleAddFish = useCallback(
    (speciesId: string, sex: FishSexChoice = 'random') => {
      const res = engineRef.current?.addFish(speciesId, sex);
      if (!res) return;
      if (!res.ok) return showToast(res.reason);
      showToast(`${res.name} · ${res.female ? 'Dişi' : 'Erkek'} · ${getSpeciesById(speciesId)?.name} eklendi`);
    },
    [showToast]
  );

  const handleWaterTypeChange = useCallback(
    (nextType: WaterType) => {
      engineRef.current?.setWaterType(nextType);
      showToast(
        nextType === 'freshwater'
          ? 'Tatlı Su akvaryumuna geçildi'
          : 'Deniz Suyu (Resif) akvaryumuna geçildi'
      );
    },
    [showToast]
  );

  const handleTankSizeChange = useCallback((nextSize: TankSizeCm) => {
    engineRef.current?.setTankSize(nextSize);
  }, []);

  const handleTargetTempChange = useCallback((tempC: number) => {
    engineRef.current?.setTargetTemp(tempC);
  }, []);

  const handleToggleHeater = useCallback(() => {
    engineRef.current?.toggleHeater();
  }, []);

  const handleRemoveFish = useCallback((speciesId: string) => {
    engineRef.current?.removeFish(speciesId);
  }, []);

  const handleChangeSpeciesSizeCm = useCallback((speciesId: string, cm: number) => {
    engineRef.current?.setSpeciesSizeCm(speciesId, cm);
  }, []);

  const handleStartPlacement = useCallback((catalogId: string) => {
    setPlacingCatalogId(catalogId);
    setMovingDecor(false);
    setSelectedDecor(null);
    engineRef.current?.startDecorPlacement(catalogId);
  }, []);

  const handleCancelPlacement = useCallback(() => {
    setPlacingCatalogId(null);
    setMovingDecor(false);
    engineRef.current?.cancelDecorPlacement();
  }, []);

  const handleUpdateSelectedDecor = useCallback(
    (patch: Partial<Pick<PlacedDecorData, 'rotationY' | 'scale'>>) => {
      engineRef.current?.updateSelectedDecor(patch);
    },
    []
  );

  const handleStartMoveSelected = useCallback(() => {
    setMovingDecor(true);
    engineRef.current?.startMovingSelectedDecor();
  }, []);

  const handleDuplicateSelected = useCallback(() => {
    engineRef.current?.duplicateSelectedDecor();
    showToast('Dekor kopyalandı');
  }, [showToast]);

  const handleDeleteSelected = useCallback(() => {
    engineRef.current?.deleteSelectedDecor();
    showToast('Dekor kaldırıldı');
  }, [showToast]);

  const handleApplyPreset = useCallback(
    (presetId: string) => {
      setPlacingCatalogId(null);
      setMovingDecor(false);
      engineRef.current?.applyPreset(presetId);
      showToast('Akvaryum teması uygulandı');
    },
    [showToast]
  );

  const selectedSpecies = selectedSpeciesId ? getSpeciesById(selectedSpeciesId) : undefined;

  let bottomHint =
    stats.totalFish === 0 && stats.totalDecor === 0
      ? 'Akvaryum boş — soldan balık ekle veya Dizayn sekmesinden dekor/hava taşı yerleştir'
      : 'Balığa tıkla ve adını düzenle • Takip Et ile yakınlaş • H ile izleme modu';
  if (mode === 'design') {
    if (placingCatalogId) {
      bottomHint = 'Yerleştirmek için akvaryum kumuna tıkla • R: Döndür • ESC: İptal';
    } else if (movingDecor) {
      bottomHint = 'Yeni konuma götür ve bırakmak için tıkla • ESC: İptal';
    } else if (selectedDecor) {
      bottomHint = 'Seçili dekoru panelden düzenle • R: Döndür • Delete: Sil • ESC: Seçimi kaldır';
    } else {
      bottomHint = 'Soldan dekor seçip kuma yerleştir veya mevcut bir dekora tıklayarak düzenle';
    }
  }

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b0e11]">
      {/* Three.js Fullscreen Aquarium Viewport */}
      <div
        ref={canvasHostRef}
        className="w-full h-full"
        aria-label="3D İnteraktif Akvaryum Sahnesi"
      />

      {!photoMode ? (
        <>
          <TopHudBar
            mode={mode}
            stats={stats}
            onModeChange={handleModeChange}
            onLightingChange={handleLightingChange}
            onPause={() => engineRef.current?.togglePause()}
            onSpeed={speed => engineRef.current?.setSpeed(speed)}
            onAutoLight={() => engineRef.current?.autoLight()}
            onFeedFish={handleFeedFish}
            onToggleFilter={handleToggleFilter}
            onWaterChange={handleWaterChange}
            onToggleSettings={() => {
              setSettingsOpen((o) => !o);
              setTopPanel('right');
            }}
            settingsOpen={settingsOpen}
            audioEnabled={audioEnabled}
            onToggleAudio={handleToggleAudio}
            onEnterPhotoMode={() => setPhotoMode(true)}
            onResetCamera={handleResetCamera}
            feedPulse={feedPulse}
          />

          {/* Live Health / Thermostat Warning Pill */}
          {stats.healthWarnings.length > 0 && (
            <div
              role="alert"
              className="fixed top-[66px] left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1 rounded-lg border border-amber-400/30 bg-[#181510]/90 backdrop-blur-md text-[11px] text-amber-200 shadow-lg"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>{stats.healthWarnings[0]}</span>
            </div>
          )}

          {mode === 'explore' ? (
            <SpeciesExplorerPanel
              activeWaterType={stats.waterType}
              thumbnails={fishThumbnails}
              selectedSpeciesId={selectedSpeciesId}
              speciesCounts={stats.speciesCounts}
              onSelectSpecies={handleSelectSpeciesFromPanel}
              onAddFish={handleAddFish}
              onRemoveFish={handleRemoveFish}
              zIndex={topPanel === 'left' ? 25 : 20}
              onFocus={() => setTopPanel('left')}
            />
          ) : (
            <DesignStudioPanel
              activeWaterType={stats.waterType}
              placingCatalogId={placingCatalogId}
              selectedDecor={selectedDecor}
              onStartPlacement={handleStartPlacement}
              onCancelPlacement={handleCancelPlacement}
              onUpdateSelectedDecor={handleUpdateSelectedDecor}
              onStartMoveSelected={handleStartMoveSelected}
              onDuplicateSelected={handleDuplicateSelected}
              onDeleteSelected={handleDeleteSelected}
              onApplyPreset={handleApplyPreset}
              zIndex={topPanel === 'left' ? 25 : 20}
              onFocus={() => setTopPanel('left')}
            />
          )}

          {settingsOpen ? (
            <TankSettingsPanel
              waterType={stats.waterType}
              tankSize={stats.tankSize}
              waterTempC={stats.waterTempC}
              targetTempC={stats.targetTempC}
              heaterOn={stats.heaterOn}
              ecology={stats}
              onTopUp={() => engineRef.current?.topUp()}
              onRinse={() => engineRef.current?.rinseFilter()}
              onReadError={() => showToast('Akvaryum dosyası okunamadı. Geçerli bir JSON seç.')}
              onWaterTypeChange={handleWaterTypeChange}
              onTankSizeChange={handleTankSizeChange}
              onTargetTempChange={handleTargetTempChange}
              onToggleHeater={handleToggleHeater}
              onCleanGlass={handleCleanGlass}
              onExportJson={handleExportJson}
              onImportJson={handleImportJson}
              onClose={() => setSettingsOpen(false)}
              zIndex={topPanel === 'right' ? 25 : 20}
              onFocus={() => setTopPanel('right')}
            />
          ) : (
            mode === 'explore' &&
            selectedSpecies && (
              <SpeciesDetailPanel
                species={selectedSpecies}
                individuals={stats.individuals.filter(fish => fish.speciesId === selectedSpecies.id)}
                onSelect={uid => engineRef.current?.selectIndividual(uid)}
                onRename={(uid, name) => engineRef.current?.renameFish(uid, name) ?? false}
                followingUid={stats.followingUid}
                thumbnailUrl={fishThumbnails[selectedSpecies.id]}
                activeWaterType={stats.waterType}
                volumeLiters={stats.volumeLiters}
                currentSizeCm={
                  stats.speciesSizesCm[selectedSpecies.id] ?? selectedSpecies.minSizeCm
                }
                countInTank={stats.speciesCounts[selectedSpecies.id] ?? 0}
                onChangeSizeCm={(cm) => handleChangeSpeciesSizeCm(selectedSpecies.id, cm)}
                onAddFish={sex => handleAddFish(selectedSpecies.id, sex)}
                onRemoveFish={() => handleRemoveFish(selectedSpecies.id)}
                onInflate={() => engineRef.current?.showInflation(selectedSpecies.id)}
                onFocusFish={() => engineRef.current?.toggleFollow(selectedSpecies.id)}
                onClose={() => {
                  setSelectedSpeciesId(null);
                  engineRef.current?.stopFollowingFish();
                }}
                zIndex={topPanel === 'right' ? 25 : 20}
                onFocus={() => setTopPanel('right')}
              />
            )
          )}

          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 pointer-events-none max-w-[92vw]">
            <div className="px-3.5 py-1.5 rounded-lg border border-white/[0.08] bg-[#121417]/80 backdrop-blur-md text-[11px] text-zinc-400 shadow-lg text-center truncate">
              {bottomHint}
            </div>
          </div>
        </>
      ) : (
        /* Minimal Photo / Zen Mode Floating Bar */
        <div className="fixed bottom-4 right-4 z-30 flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadSnapshot}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-white text-zinc-950 text-xs font-medium shadow-lg transition-colors"
          >
            <Camera className="w-3.5 h-3.5" />
            PNG İndir
          </button>
          <button
            type="button"
            onClick={() => setPhotoMode(false)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-[#121417]/88 hover:bg-[#1a1d22] text-stone-100 text-xs font-medium backdrop-blur-md shadow-lg transition-colors"
          >
            <Eye className="w-3.5 h-3.5" />
            Arayüzü Göster
          </button>
        </div>
      )}

      {/* Ephemeral Action Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 left-1/2 -translate-x-1/2 z-40 w-max max-w-[90vw] break-words px-3.5 py-1.5 rounded-lg border border-white/15 bg-[#121417]/92 backdrop-blur-md text-xs font-medium text-stone-100 shadow-xl animate-panel-enter pointer-events-none"
        >
          {toastMessage}
        </div>
      )}
    </main>
  );
};

export default App;
