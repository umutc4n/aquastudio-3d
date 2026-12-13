import { EcosystemReadings } from './EcosystemReadings';
import React, { useRef } from 'react';
import {
  Box,
  Download,
  Droplets,
  Flame,
  Sliders,
  Sparkles,
  Thermometer,
  Upload,
} from 'lucide-react';
import { computeVolumeLiters, TANK_SIZE_PRESETS } from '../engine/constants';
import { AquariumExportPayload, TankSizeCm, TankStats, WaterType } from '../types/aquarium';
import { DraggablePanel } from './DraggablePanel';

interface TankSettingsPanelProps {
  waterType: WaterType;
  tankSize: TankSizeCm;
  waterTempC: number;
  targetTempC: number;
  heaterOn: boolean;
  ecology: TankStats;
  onRinse: () => void;
  onTopUp: () => void;
  onReadError: () => void;
  onWaterTypeChange: (type: WaterType) => void;
  onTankSizeChange: (size: TankSizeCm) => void;
  onTargetTempChange: (tempC: number) => void;
  onToggleHeater: () => void;
  onCleanGlass: () => void;
  onExportJson: () => void;
  onImportJson: (payload: AquariumExportPayload) => void;
  onClose: () => void;
  zIndex: number;
  onFocus: () => void;
}

export const TankSettingsPanel: React.FC<TankSettingsPanelProps> = ({
  waterType,
  tankSize,
  waterTempC,
  targetTempC,
  heaterOn,
  ecology,
  onRinse,
  onTopUp,
  onReadError,
  onWaterTypeChange,
  onTankSizeChange,
  onTargetTempChange,
  onToggleHeater,
  onCleanGlass,
  onExportJson,
  onImportJson,
  onClose,
  zIndex,
  onFocus,
}) => {
  const { algaePct, glassCleaning, bottomFoodEaten, nutrientPct, growthPerMinute,
    uneatenFood, wasteCount, lighting } = ecology;
  const nutrients = nutrientPct < 10 ? 'Çok düşük' : nutrientPct < 35 ? 'Düşük' : nutrientPct < 70 ? 'Orta' : 'Yüksek';
  const trend = lighting === 'night' ? 'Ay ışığında büyüme durur.'
    : nutrientPct === 0 ? 'Büyüme için çözünmüş besin yetersiz.'
    : Math.abs(growthPerMinute) < 0.01 ? 'Yosun yoğunluğu dengede.'
    : 'Yosun ' + (growthPerMinute > 0 ? 'artışı ' : 'azalışı ')
      + Math.abs(growthPerMinute).toFixed(2).replace('.', ',') + ' puan/dk';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const initialX = Math.max(14, (typeof window !== 'undefined' ? window.innerWidth : 1280) - 348);
  const volumeLiters = computeVolumeLiters(tankSize);


  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AquariumExportPayload;
        onImportJson(parsed);
      } catch {
        onReadError();
      }
    };
    reader.onerror = onReadError;
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <DraggablePanel
      title="Akvaryum Ayarları"
      subtitle="Su tipi, boyut, termostat ve bakım"
      icon={<Sliders className="w-3.5 h-3.5" />}
      initialPosition={{ x: initialX, y: 74 }}
      widthClass="w-[334px]"
      onClose={onClose}
      zIndex={zIndex}
      onFocus={onFocus}
    >
      {/* 1. Water Type Biome Switcher */}
      <div className="mb-3.5">
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-zinc-500 mb-2">
          <Droplets className="w-3 h-3" />
          Su Tipi (Biyotop)
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onWaterTypeChange('freshwater')}
            aria-pressed={waterType === 'freshwater'}
            className={`p-2 rounded-lg border text-left transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300 ${
              waterType === 'freshwater'
                ? 'bg-stone-100 text-zinc-950 border-stone-100'
                : 'bg-white/[0.03] text-stone-200 border-white/[0.08] hover:bg-white/[0.07]'
            }`}
          >
            <div className="text-xs font-semibold">Tatlı Su</div>
            <div
              className={`text-[10px] mt-0.5 ${
                waterType === 'freshwater' ? 'text-zinc-600' : 'text-zinc-400'
              }`}
            >
              Ayrı kayıt
            </div>
          </button>

          <button
            type="button"
            onClick={() => onWaterTypeChange('saltwater')}
            aria-pressed={waterType === 'saltwater'}
            className={`p-2 rounded-lg border text-left transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300 ${
              waterType === 'saltwater'
                ? 'bg-stone-100 text-zinc-950 border-stone-100'
                : 'bg-white/[0.03] text-stone-200 border-white/[0.08] hover:bg-white/[0.07]'
            }`}
          >
            <div className="text-xs font-semibold">Deniz Suyu</div>
            <div
              className={`text-[10px] mt-0.5 ${
                waterType === 'saltwater' ? 'text-zinc-600' : 'text-zinc-400'
              }`}
            >
              Ayrı kayıt
            </div>
          </button>
        </div>
      </div>

      <p className="mb-3 text-[10px] text-zinc-400">Su tipini değiştirince mevcut tank kaydedilir ve zamanı durur.</p>
      <EcosystemReadings stats={ecology} onRinse={onRinse} onTopUp={onTopUp} />

      {/* 2. Live Thermostat & Glass Algae Maintenance */}
      <div className="py-3 border-t border-white/[0.07] space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-zinc-500">
            <Thermometer className="w-3 h-3" />
            Termostat & Isıtıcı
          </span>
          <button
            type="button"
            onClick={onToggleHeater}
            aria-pressed={heaterOn}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium border transition-colors ${
              heaterOn
                ? 'bg-amber-500/20 text-amber-200 border-amber-400/35'
                : 'bg-black/30 text-zinc-500 border-white/[0.06]'
            }`}
          >
            <Flame className="w-3 h-3" />
            {heaterOn ? 'Açık' : 'Kapalı'}
          </button>
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
            <span>Hedef: {targetTempC.toFixed(1)} °C</span>
            <span className="font-mono text-stone-200">Anlık: {waterTempC.toFixed(1)} °C</span>
          </div>
          <input
            type="range"
            min={20}
            max={30}
            step={0.5}
            value={targetTempC}
            aria-label="Hedef su sıcaklığı (°C)"
            onChange={(e) => onTargetTempChange(Number(e.target.value))}
            className="w-full accent-stone-200 cursor-pointer"
          />
        </div>

        {/* Glass Algae & Magnetic Scraper */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="text-[11px] text-zinc-400">
            Cam yosunu <span className="text-stone-200 font-medium tabular-nums">%{algaePct.toLocaleString('tr-TR')}</span>
          </div>
          <button
            type="button"
            onClick={onCleanGlass}
            disabled={glassCleaning}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.08] text-[11px] font-medium text-stone-100 disabled:opacity-50 motion-safe:transition-colors focus-visible:outline focus-visible:outline-cyan-200"
          >
            <Sparkles className="w-3 h-3" />
            {glassCleaning ? 'Siliniyor...' : 'Cam Temizle'}
          </button>
        </div>

        <div className="space-y-1 rounded-lg bg-white/[0.035] px-2.5 py-2 text-[11px] text-stone-300">
          <div className="flex justify-between">
            <span>Çözünmüş besin</span>
            <span className="font-medium">{nutrients}</span>
          </div>
          <div className="flex justify-between tabular-nums">
            <span>Kalan yem {uneatenFood}</span>
            <span>Balık atığı {wasteCount}</span>
          </div>
          <p className="text-cyan-100/80">
            {glassCleaning ? 'Silecek ön ve yan camları tarıyor.' : trend}
          </p>
        </div>

        {bottomFoodEaten > 0 && (
          <div className="text-[10px] text-emerald-400/90">
            Çöpçü balıklar dipte {bottomFoodEaten} yem parçası bulup yedi.
          </div>
        )}
      </div>

      {/* 3. Tank Dimensions & Presets */}
      <div className="py-3 border-t border-white/[0.07]">
        <div className="flex items-center justify-between mb-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-zinc-500">
            <Box className="w-3 h-3" />
            Akvaryum Boyutu
          </span>
          <span className="text-xs font-semibold text-stone-100 tabular-nums">
            {volumeLiters} Litre
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 mb-3">
          {TANK_SIZE_PRESETS.map((preset) => {
            const active =
              preset.size.widthCm === tankSize.widthCm &&
              preset.size.heightCm === tankSize.heightCm &&
              preset.size.depthCm === tankSize.depthCm;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onTankSizeChange(preset.size)}
                aria-pressed={active}
                className={`px-2 py-1.5 rounded-lg border text-left transition-colors ${
                  active
                    ? 'bg-white/[0.14] border-white/25 text-stone-100'
                    : 'bg-white/[0.02] border-white/[0.07] text-zinc-300 hover:bg-white/[0.06]'
                }`}
              >
                <div className="text-[11px] font-medium">{preset.name}</div>
                <div className="text-[10px] text-zinc-500 tabular-nums">
                  {preset.size.widthCm}×{preset.size.depthCm}×{preset.size.heightCm} cm
                </div>
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          <div>
            <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-0.5">
              <span>Genişlik</span>
              <span className="font-mono text-stone-200">{tankSize.widthCm} cm</span>
            </div>
            <input
              type="range"
              min={60}
              max={180}
              step={5}
              value={tankSize.widthCm}
              aria-label="Akvaryum genişliği (cm)"
              onChange={(e) =>
                onTankSizeChange({ ...tankSize, widthCm: Number(e.target.value) })
              }
              className="w-full accent-stone-200 cursor-pointer"
            />
          </div>
          <div>
            <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-0.5">
              <span>Yükseklik</span>
              <span className="font-mono text-stone-200">{tankSize.heightCm} cm</span>
            </div>
            <input
              type="range"
              min={35}
              max={70}
              step={5}
              value={tankSize.heightCm}
              aria-label="Akvaryum yüksekliği (cm)"
              onChange={(e) =>
                onTankSizeChange({ ...tankSize, heightCm: Number(e.target.value) })
              }
              className="w-full accent-stone-200 cursor-pointer"
            />
          </div>
          <div>
            <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-0.5">
              <span>Derinlik</span>
              <span className="font-mono text-stone-200">{tankSize.depthCm} cm</span>
            </div>
            <input
              type="range"
              min={30}
              max={65}
              step={5}
              value={tankSize.depthCm}
              aria-label="Akvaryum derinliği (cm)"
              onChange={(e) =>
                onTankSizeChange({ ...tankSize, depthCm: Number(e.target.value) })
              }
              className="w-full accent-stone-200 cursor-pointer"
            />
          </div>
        </div>

        <div className="mt-2.5 text-[11px] text-zinc-400 flex justify-between">
          <span>Tahmini su hacmi</span>
          <span className="text-stone-200 tabular-nums">{ecology.readings.liters.toFixed(1)} L</span>
        </div>
      </div>

      {/* 4. JSON Export / Import */}
      <div className="pt-3 border-t border-white/[0.07]">
        <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-2">
          Akvaryumu Kaydet / Yükle (JSON)
        </div>
        <p className="mb-2 text-[11px] text-zinc-400">İçe aktarma, dosyadaki su tipinin mevcut kaydını değiştirir.</p>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onExportJson}
            className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-[11px] font-medium text-stone-200 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Dışa Aktar
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-[11px] font-medium text-stone-200 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            İçe Aktar
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      </div>
    </DraggablePanel>
  );
};
