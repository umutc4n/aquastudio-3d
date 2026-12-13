import React, { useMemo, useState } from 'react';
import { Fish, Minus, Plus, Search } from 'lucide-react';
import { FISH_SPECIES } from '../data/fishSpecies';
import { FishSpecies, WaterType } from '../types/aquarium';
import { DraggablePanel } from './DraggablePanel';

interface SpeciesExplorerPanelProps {
  activeWaterType: WaterType;
  thumbnails: Record<string, string>;
  selectedSpeciesId: string | null;
  speciesCounts: Record<string, number>;
  onSelectSpecies: (species: FishSpecies) => void;
  onAddFish: (speciesId: string) => void;
  onRemoveFish: (speciesId: string) => void;
  zIndex: number;
  onFocus: () => void;
}

type FilterTab = 'compatible' | 'freshwater' | 'saltwater';

export const SpeciesExplorerPanel: React.FC<SpeciesExplorerPanelProps> = ({
  activeWaterType,
  thumbnails,
  selectedSpeciesId,
  speciesCounts,
  onSelectSpecies,
  onAddFish,
  onRemoveFish,
  zIndex,
  onFocus,
}) => {
  const [query, setQuery] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('compatible');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FISH_SPECIES.filter((s) => {
      if (filterTab === 'compatible' && s.waterType !== activeWaterType) return false;
      if (filterTab === 'freshwater' && s.waterType !== 'freshwater') return false;
      if (filterTab === 'saltwater' && s.waterType !== 'saltwater') return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.scientificName.toLowerCase().includes(q) ||
        s.origin.toLowerCase().includes(q)
      );
    });
  }, [query, filterTab, activeWaterType]);

  return (
    <DraggablePanel
      title="Balık Türleri"
      subtitle={
        activeWaterType === 'freshwater'
          ? 'Aktif tank: Tatlı Su'
          : 'Aktif tank: Deniz Suyu'
      }
      icon={<Fish className="w-3.5 h-3.5" />}
      initialPosition={{ x: 14, y: 74 }}
      widthClass="w-[318px]"
      zIndex={zIndex}
      onFocus={onFocus}
    >
      {/* Water Type Filter Tabs */}
      <div role="tablist" aria-label="Su tipi filtresi" className="grid grid-cols-3 gap-1 mb-2.5">
        {(
          [
            { id: 'compatible', label: 'Uyumlu' },
            { id: 'freshwater', label: 'Tatlı Su' },
            { id: 'saltwater', label: 'Deniz' },
          ] as { id: FilterTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={filterTab === tab.id}
            onClick={() => setFilterTab(tab.id)}
            className={`py-1 rounded-md text-[11px] font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300 ${
              filterTab === tab.id
                ? 'bg-stone-100 text-zinc-950'
                : 'text-zinc-400 hover:text-stone-100 hover:bg-white/[0.05]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="relative mb-2.5">
        <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tür ara..."
          aria-label="Balık türü ara"
          className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-black/35 border border-white/[0.08] text-xs text-stone-100 placeholder:text-zinc-500 focus:outline-none focus:border-white/25"
        />
      </div>

      <div className="divide-y divide-white/[0.06]">
        {filtered.map((species) => {
          const count = speciesCounts[species.id] ?? 0;
          const isSelected = selectedSpeciesId === species.id;
          const isCompatible = species.waterType === activeWaterType;
          const thumbUrl = thumbnails[species.id];

          return (
            <div
              key={species.id}
              className={`flex items-center justify-between gap-2 py-2 px-1.5 -mx-1.5 rounded-lg transition-colors ${
                isSelected ? 'bg-white/[0.09]' : 'hover:bg-white/[0.04]'
              } ${!isCompatible ? 'opacity-65' : ''}`}
            >
              <button
                type="button"
                onClick={() => onSelectSpecies(species)}
                className="flex items-center gap-2.5 text-left min-w-0 flex-1 focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300 rounded"
              >
                {/* Live 3D Fish Preview Portrait */}
                <div className="w-12 h-9 rounded-md bg-black/45 border border-white/[0.08] shrink-0 overflow-hidden flex items-center justify-center">
                  {thumbUrl ? (
                    <img
                      src={thumbUrl}
                      alt={species.name}
                      className="w-full h-full object-contain"
                      draggable={false}
                    />
                  ) : (
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: species.primaryColor }}
                    />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium text-stone-100 truncate">
                      {species.name}
                    </span>
                    {species.trophicRole === 'predator' && (
                      <span className="text-[9px] px-1 py-0.2 rounded bg-red-500/20 text-red-300 shrink-0">
                        Yırtıcı
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-zinc-500 truncate">
                    <span>{species.minSizeCm}–{species.maxSizeCm} cm</span>
                    <span>·</span>
                    <span
                      className={
                        species.behavior === 'glass-cleaner' || species.behavior === 'bottom-sifter'
                          ? 'text-emerald-400/90 truncate'
                          : 'truncate'
                      }
                    >
                      {species.behaviorLabel}
                    </span>
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-0.5 bg-black/35 rounded-md p-0.5 border border-white/[0.07] shrink-0">
                <button
                  type="button"
                  onClick={() => onRemoveFish(species.id)}
                  disabled={count === 0}
                  aria-label={`${species.name} çıkar`}
                  className="p-1 rounded text-zinc-400 hover:text-stone-100 hover:bg-white/[0.08] disabled:opacity-25 disabled:pointer-events-none transition-colors"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="text-[11px] font-medium text-stone-200 min-w-[18px] text-center tabular-nums">
                  {count}
                </span>
                <button
                  type="button"
                  onClick={() => onAddFish(species.id)}
                  title={
                    isCompatible
                      ? `${species.name} ekle`
                      : `Uyumsuz su tipi (${species.waterType === 'freshwater' ? 'Tatlı Su' : 'Deniz Suyu'})`
                  }
                  aria-label={`${species.name} ekle`}
                  className="p-1 rounded text-zinc-400 hover:text-stone-100 hover:bg-white/[0.08] transition-colors"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <p className="text-xs text-zinc-500 text-center py-6">Sonuç bulunamadı.</p>
        )}
      </div>
    </DraggablePanel>
  );
};
