import React from 'react';
import { Crosshair, Info, Minus, Plus, Ruler, ShieldAlert } from 'lucide-react';
import { getEffectiveMaxSizeCm } from '../data/fishSpecies';
import { FishSpecies, TrophicRole, WaterType } from '../types/aquarium';
import { DraggablePanel } from './DraggablePanel';

interface SpeciesDetailPanelProps {
  species: FishSpecies;
  thumbnailUrl?: string;
  activeWaterType: WaterType;
  volumeLiters: number;
  currentSizeCm: number;
  countInTank: number;
  onChangeSizeCm: (cm: number) => void;
  onAddFish: () => void;
  onRemoveFish: () => void;
  onFocusFish: () => void;
  onClose: () => void;
  zIndex: number;
  onFocus: () => void;
}

const TROPHIC_LABELS: Record<TrophicRole, string> = {
  herbivore: 'Otçul',
  omnivore: 'Hepçil',
  carnivore: 'Etçil',
  predator: 'Yırtıcı',
};

export const SpeciesDetailPanel: React.FC<SpeciesDetailPanelProps> = ({
  species,
  thumbnailUrl,
  activeWaterType,
  volumeLiters,
  currentSizeCm,
  countInTank,
  onChangeSizeCm,
  onAddFish,
  onRemoveFish,
  onFocusFish,
  onClose,
  zIndex,
  onFocus,
}) => {
  const initialX = Math.max(14, (typeof window !== 'undefined' ? window.innerWidth : 1280) - 348);
  const effectiveMaxCm = getEffectiveMaxSizeCm(species, volumeLiters);
  const clampedSize = Math.max(species.minSizeCm, Math.min(effectiveMaxCm, currentSizeCm));
  const isStunted = effectiveMaxCm < species.maxSizeCm - 0.1;

  return (
    <DraggablePanel
      title={species.name}
      subtitle={species.scientificName}
      icon={<Info className="w-3.5 h-3.5" />}
      initialPosition={{ x: initialX, y: 74 }}
      widthClass="w-[336px]"
      onClose={onClose}
      zIndex={zIndex}
      onFocus={onFocus}
    >
      {/* 3D Portrait + Origin & Summary */}
      <div className="mb-3 pb-3 border-b border-white/[0.07]">
        {thumbnailUrl && (
          <div className="mb-2.5 h-24 rounded-lg bg-gradient-to-b from-black/50 to-black/25 border border-white/[0.07] flex items-center justify-center overflow-hidden">
            <img
              src={thumbnailUrl}
              alt={species.name}
              className="h-full w-auto object-contain"
              draggable={false}
            />
          </div>
        )}
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/25"
              style={{ backgroundColor: species.primaryColor }}
              aria-hidden="true"
            />
            <span className="text-[11px] uppercase tracking-wider text-zinc-400 truncate">
              {species.origin}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {species.trophicRole === 'predator' && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-400/25">
                Yırtıcı
              </span>
            )}
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.07] text-stone-200">
              {species.waterType === 'freshwater' ? 'Tatlı Su' : 'Deniz Suyu'}
            </span>
          </div>
        </div>
        <p className="text-xs text-stone-300 leading-relaxed">{species.description}</p>
        {species.waterType !== activeWaterType && (
          <p className="mt-2 text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-400/20 rounded-md px-2 py-1.5">
            Bu tür {species.waterType === 'freshwater' ? 'tatlı su' : 'deniz suyu'} balığıdır. Eklemek için üstteki Tank ayarlarından su tipini değiştirin.
          </p>
        )}
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-3 gap-1.5 mb-3">
        <button
          type="button"
          onClick={onAddFish}
          className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-100 hover:bg-white text-zinc-950 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300"
        >
          <Plus className="w-3.5 h-3.5" />
          Ekle
        </button>
        <button
          type="button"
          onClick={onRemoveFish}
          disabled={countInTank === 0}
          className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] text-stone-200 text-xs font-medium disabled:opacity-30 disabled:pointer-events-none transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300"
        >
          <Minus className="w-3.5 h-3.5" />
          Çıkar ({countInTank})
        </button>
        <button
          type="button"
          onClick={onFocusFish}
          disabled={countInTank === 0}
          className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] text-stone-200 text-xs font-medium disabled:opacity-30 disabled:pointer-events-none transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300"
        >
          <Crosshair className="w-3.5 h-3.5" />
          Takip Et
        </button>
      </div>

      {/* Interactive Fish Size Slider with Tank-Volume Biological Stunting */}
      <div className="mb-3 rounded-lg bg-white/[0.03] border border-white/[0.07] p-2.5">
        <div className="flex items-center justify-between text-[11px] mb-1">
          <span className="inline-flex items-center gap-1 text-zinc-400">
            <Ruler className="w-3 h-3" />
            Balık Boyu Ayarı
          </span>
          <span className="font-mono text-stone-100 font-medium">{clampedSize.toFixed(1)} cm</span>
        </div>
        <input
          type="range"
          min={species.minSizeCm}
          max={effectiveMaxCm}
          step={0.5}
          value={clampedSize}
          disabled={effectiveMaxCm <= species.minSizeCm}
          aria-label={`${species.name} boy ayarı (cm)`}
          onChange={(e) => onChangeSizeCm(Number(e.target.value))}
          className="w-full accent-stone-200 cursor-pointer disabled:opacity-40"
        />
        <div className="flex items-center justify-between text-[10px] text-zinc-500 mt-0.5 tabular-nums">
          <span>Min: {species.minSizeCm} cm</span>
          <span>
            Tankta maks: {effectiveMaxCm} cm (Doğa: {species.maxSizeCm} cm)
          </span>
        </div>
        {isStunted && (
          <p className="text-[10px] text-amber-300/90 mt-1.5 leading-snug">
            Mevcut hacimde ({volumeLiters} L) en fazla {effectiveMaxCm} cm boya ulaşabilir; tam boy ({species.maxSizeCm} cm) için ≥{species.minTankLiters} L gerekir.
          </p>
        )}
      </div>

      {/* Biological & Ecological Specs Table */}
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 py-2.5 border-y border-white/[0.07] text-xs mb-3">
        <div>
          <dt className="text-[10px] uppercase tracking-wider text-zinc-500">Sıcaklık / pH</dt>
          <dd className="text-stone-200 font-medium mt-0.5">
            {species.temperature} · {species.phRange}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wider text-zinc-500">Min. Tank / Ömür</dt>
          <dd className="text-stone-200 font-medium mt-0.5">
            {species.minTankLiters} L · {species.lifespan}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wider text-zinc-500">Beslenme Sınıfı</dt>
          <dd className="text-stone-200 font-medium mt-0.5">
            {TROPHIC_LABELS[species.trophicRole]}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wider text-zinc-500">Saldırganlık</dt>
          <dd className="text-stone-200 font-medium mt-0.5">{species.aggressionLevel} / 10</dd>
        </div>
      </dl>

      {/* Encyclopedic Behavior & Compatibility */}
      <div className="space-y-2.5 text-xs">
        <div>
          <h3 className="text-[10px] uppercase tracking-wider text-zinc-500 mb-0.5">
            Doğal Davranış Standardı
          </h3>
          <p className="text-emerald-300/90 font-medium">{species.behaviorLabel}</p>
        </div>

        <div className="rounded-lg bg-white/[0.03] border border-white/[0.07] p-2.5">
          <h3 className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
            <ShieldAlert className="w-3 h-3 text-amber-400" />
            Ekosistem & Uyumluluk
          </h3>
          <p className="text-stone-300 leading-relaxed text-[11px]">{species.compatibilityNote}</p>
        </div>

        <div>
          <h3 className="text-[10px] uppercase tracking-wider text-zinc-500 mb-0.5">
            Bakım Notu
          </h3>
          <p className="text-stone-300 leading-relaxed text-[11px]">{species.careTips}</p>
        </div>
      </div>
    </DraggablePanel>
  );
};
