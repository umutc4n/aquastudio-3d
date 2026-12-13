import { SPEEDS, type Speed } from '../engine/SimulationClock';
import React from 'react';
import {
  Camera,
  Compass,
  Droplets,
  Fan,
  Fish,
  Moon,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Sun,
  Sunset,
  Utensils,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AppMode, LightingPreset, TankStats } from '../types/aquarium';

interface TopHudBarProps {
  mode: AppMode;
  stats: TankStats;
  onModeChange: (mode: AppMode) => void;
  onPause: () => void;
  onSpeed: (speed: Speed) => void;
  onAutoLight: () => void;
  onLightingChange: (preset: LightingPreset) => void;
  onFeedFish: () => void;
  onToggleFilter: () => void;
  onWaterChange: () => void;
  onToggleSettings: () => void;
  settingsOpen: boolean;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  onEnterPhotoMode: () => void;
  onResetCamera: () => void;
  feedPulse: boolean;
}

const LIGHTING_OPTIONS: { id: LightingPreset; label: string; icon: React.ReactNode }[] = [
  { id: 'day', label: 'Gün', icon: <Sun className="w-3.5 h-3.5" /> },
  { id: 'sunset', label: 'Gün Batımı', icon: <Sunset className="w-3.5 h-3.5" /> },
  { id: 'night', label: 'Ay Işığı', icon: <Moon className="w-3.5 h-3.5" /> },
];

export const TopHudBar: React.FC<TopHudBarProps> = ({
  mode,
  stats,
  onModeChange,
  onLightingChange,
  onPause,
  onSpeed,
  onAutoLight,
  onFeedFish,
  onToggleFilter,
  onWaterChange,
  onToggleSettings,
  settingsOpen,
  audioEnabled,
  onToggleAudio,
  onEnterPhotoMode,
  onResetCamera,
  feedPulse,
}) => {
  const qualityTone =
    stats.waterQualityPct >= 80
      ? 'text-stone-200'
      : stats.waterQualityPct >= 55
        ? 'text-amber-300'
        : 'text-rose-300';

  return (
    <header className="fixed top-3.5 left-3.5 right-3.5 z-30 pointer-events-none flex items-center justify-between gap-2 flex-nowrap max-lg:overflow-x-auto max-lg:pointer-events-auto">
      {/* Minimal Architectural Title + Subtle Metrics */}
      <div className="pointer-events-auto flex items-center gap-2.5 px-3 py-2 rounded-xl border border-white/[0.08] bg-[#121417]/86 backdrop-blur-md shadow-lg shrink-0">
        <div className="flex items-baseline gap-1.5">
          <h1 className="text-[13px] font-semibold tracking-tight text-stone-100 font-[var(--font-display)]">
            AquaStudio
          </h1>
          <span className="hidden xl:inline text-[11px] text-zinc-500">3D</span>
        </div>

        <div className="hidden xl:flex items-center gap-2.5 pl-2.5 border-l border-white/[0.08] text-[11px] text-zinc-400">
          <span
            className="px-1.5 py-0.5 rounded bg-white/[0.07] text-stone-200 font-medium"
            title="Aktif su tipi"
          >
            {stats.waterType === 'freshwater' ? 'Tatlı Su' : 'Deniz Suyu'}
          </span>
          <span className="hidden xl:inline text-zinc-400 tabular-nums" title="Akvaryum hacmi">
            {stats.volumeLiters} L
          </span>
          <span className="inline-flex items-center gap-1" title="Balık sayısı">
            <Fish className="w-3 h-3 text-zinc-400" />
            <span className="text-stone-200 font-medium tabular-nums">{stats.totalFish}</span>
          </span>
          <span className="inline-flex items-center gap-1" title="Su berraklığı">
            <Droplets className="w-3 h-3 text-zinc-400" />
            <span className={`font-medium tabular-nums ${qualityTone}`}>
              %{stats.waterQualityPct}
            </span>
          </span>
        </div>
      </div>

      {/* Mode Switcher — Clean Matte Segmented Control */}
      <nav
        aria-label="Çalışma modu"
        className="pointer-events-auto flex items-center p-1 rounded-xl border border-white/[0.09] bg-[#121417]/88 backdrop-blur-md shadow-lg shrink-0"
      >
        <button
          type="button"
          onClick={() => onModeChange('explore')}
          aria-pressed={mode === 'explore'}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300 ${
            mode === 'explore'
              ? 'bg-stone-100 text-zinc-950'
              : 'text-zinc-400 hover:text-stone-100 hover:bg-white/[0.05]'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          Balıklar
        </button>
        <button
          type="button"
          onClick={() => onModeChange('design')}
          aria-pressed={mode === 'design'}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300 ${
            mode === 'design'
              ? 'bg-stone-100 text-zinc-950'
              : 'text-zinc-400 hover:text-stone-100 hover:bg-white/[0.05]'
          }`}
        >
          <Palette className="w-3.5 h-3.5" />
          Dizayn
        </button>
      </nav>

      <div aria-label="Simülasyon saati" role="group"
        className="pointer-events-auto flex shrink-0 items-center gap-1 rounded-xl border border-white/10 bg-[#121417]/90 px-2 py-1.5 text-[11px] text-zinc-200">
        <span className="hidden lg:inline tabular-nums px-1">{stats.time}</span>
        <button type="button" aria-label={stats.paused ? 'Devam et' : 'Duraklat'}
          title={stats.paused ? 'Devam et' : 'Duraklat'} onClick={onPause}
          className="rounded-md p-1.5 bg-white/10 hover:bg-white/20 motion-safe:transition-colors focus-visible:outline-cyan-200">
          {stats.paused ? <Play className="size-3.5 text-amber-200" /> : <Pause className="size-3.5" />}
        </button>
        <select aria-label="Simülasyon hızı" className="rounded-md bg-zinc-800 py-1 pl-1 focus-visible:outline-cyan-200"
          value={stats.speed} onChange={e => onSpeed(Number(e.target.value) as Speed)}>
          {SPEEDS.map(rate => <option value={rate} key={rate}>{rate}×</option>)}
        </select>
      </div>

      {/* Care, Filter Motor, Water Renewal & Lighting Controls */}
      <div className="pointer-events-auto flex items-center gap-1.5 px-2 py-1.5 rounded-xl border border-white/[0.08] bg-[#121417]/86 backdrop-blur-md shadow-lg shrink-0">
        <button
          type="button"
          onClick={onFeedFish}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300 ${
            feedPulse
              ? 'bg-stone-200 text-zinc-950 scale-95'
              : 'bg-white/[0.06] text-stone-200 hover:bg-white/[0.12] border border-white/[0.08]'
          }`}
        >
          <Utensils className="w-3.5 h-3.5 text-zinc-300" />
          <span>Yem</span>
        </button>

        <button
          type="button"
          onClick={onToggleFilter}
          aria-pressed={stats.filterRunning}
          title={stats.filterRunning ? 'İç filtre motoru çalışıyor (Kapat)' : 'İç filtre motoru kapalı (Aç)'}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors border focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300 ${
            stats.filterRunning
              ? 'bg-white/[0.1] text-stone-100 border-white/[0.14]'
              : 'bg-black/30 text-zinc-500 border-white/[0.05] hover:text-zinc-300'
          }`}
        >
          <Fan className={`w-3.5 h-3.5 ${stats.filterRunning ? 'text-emerald-400 animate-spin' : 'text-zinc-500'}`} style={{ animationDuration: '3s' }} />
          <span className="hidden xl:inline">Motor</span>
        </button>

        <button
          type="button"
          onClick={onWaterChange}
          disabled={stats.waterChanging}
          title="Sifonla dip temizliği ve taze su yenilemesi başlat"
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors border focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300 ${
            stats.waterChanging
              ? 'bg-stone-200 text-zinc-950 border-stone-200'
              : 'bg-white/[0.06] text-stone-200 hover:bg-white/[0.12] border-white/[0.08]'
          }`}
        >
          <Droplets className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">
            {stats.waterChanging ? 'Yenileniyor...' : 'Su Yenile'}
          </span>
        </button>

        <div
          role="group"
          aria-label="Aydınlatma modu"
          className="hidden sm:flex items-center bg-black/30 rounded-lg p-0.5 border border-white/[0.06]"
        >
          <button type="button" aria-label="Otomatik gün döngüsü" title="Otomatik gün döngüsü"
            aria-pressed={stats.automatic} onClick={onAutoLight}
            className="px-1.5 py-1 rounded-md text-[10px] text-zinc-400 aria-pressed:bg-cyan-300/15 aria-pressed:text-cyan-100 motion-safe:transition-colors hover:bg-white/10">
            Oto
          </button>
          {LIGHTING_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onLightingChange(opt.id)}
              aria-pressed={!stats.automatic && stats.lighting === opt.id}
              title={opt.label}
              aria-label={opt.label}
              className={`flex items-center gap-1 px-1.5 py-1 rounded-md text-[11px] font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300 ${
                stats.lighting === opt.id
                  ? 'bg-white/[0.14] text-stone-100'
                  : 'text-zinc-500 hover:text-stone-200'
              }`}
            >
              {opt.icon}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleSettings}
          aria-pressed={settingsOpen}
          title="Akvaryum boyutu ve su tipi ayarları"
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors border focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300 ${
            settingsOpen
              ? 'bg-stone-100 text-zinc-950 border-stone-100'
              : 'bg-white/[0.06] text-stone-200 hover:bg-white/[0.12] border-white/[0.08]'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Tank</span>
        </button>

        <button
          type="button"
          onClick={onToggleAudio}
          aria-pressed={audioEnabled}
          title={audioEnabled ? 'Su ortam sesini kapat' : 'Su ortam sesini aç'}
          aria-label={audioEnabled ? 'Su ortam sesini kapat' : 'Su ortam sesini aç'}
          className={`p-1.5 rounded-lg transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300 ${
            audioEnabled
              ? 'bg-white/[0.14] text-stone-100'
              : 'text-zinc-400 hover:text-stone-100 hover:bg-white/[0.08]'
          }`}
        >
          {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={onEnterPhotoMode}
          title="Fotoğraf / İzleme Modu (HUD gizle — H)"
          aria-label="Fotoğraf ve izleme modu"
          className="p-1.5 rounded-lg text-zinc-400 hover:text-stone-100 hover:bg-white/[0.08] transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300"
        >
          <Camera className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onResetCamera}
          title="Kamerayı sıfırla"
          aria-label="Kamerayı sıfırla"
          className="p-1.5 rounded-lg text-zinc-400 hover:text-stone-100 hover:bg-white/[0.08] transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
