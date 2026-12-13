import React, { useMemo, useState } from 'react';
import { Copy, Layers, Move, Palette, RotateCw, Trash2, X } from 'lucide-react';
import { AQUARIUM_PRESETS, DECOR_CATALOG, getDecorById } from '../data/decorCatalog';
import { DecorCategory, PlacedDecorData, WaterType } from '../types/aquarium';
import { DraggablePanel } from './DraggablePanel';

interface DesignStudioPanelProps {
  activeWaterType: WaterType;
  placingCatalogId: string | null;
  selectedDecor: PlacedDecorData | null;
  onStartPlacement: (catalogId: string) => void;
  onCancelPlacement: () => void;
  onUpdateSelectedDecor: (patch: Partial<Pick<PlacedDecorData, 'rotationY' | 'scale'>>) => void;
  onStartMoveSelected: () => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onApplyPreset: (presetId: string) => void;
  zIndex: number;
  onFocus: () => void;
}

const CATEGORIES: { id: 'all' | DecorCategory; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'rock', label: 'Kayalar' },
  { id: 'plant', label: 'Bitkiler' },
  { id: 'coral', label: 'Mercanlar' },
  { id: 'ornament', label: 'Dekorlar' },
  { id: 'equipment', label: 'Ekipman' },
];

export const DesignStudioPanel: React.FC<DesignStudioPanelProps> = ({
  activeWaterType,
  placingCatalogId,
  selectedDecor,
  onStartPlacement,
  onCancelPlacement,
  onUpdateSelectedDecor,
  onStartMoveSelected,
  onDuplicateSelected,
  onDeleteSelected,
  onApplyPreset,
  zIndex,
  onFocus,
}) => {
  const [activeCategory, setActiveCategory] = useState<'all' | DecorCategory>('all');
  const [onlyCompatible, setOnlyCompatible] = useState(true);

  const filteredItems = useMemo(() => {
    return DECOR_CATALOG.filter((item) => {
      if (onlyCompatible && !item.waterTypes.includes(activeWaterType)) return false;
      if (activeCategory !== 'all' && item.category !== activeCategory) return false;
      return true;
    });
  }, [activeCategory, onlyCompatible, activeWaterType]);

  const selectedCatalog = selectedDecor ? getDecorById(selectedDecor.catalogId) : undefined;
  const rotationDeg = selectedDecor
    ? Math.round((((selectedDecor.rotationY * 180) / Math.PI) % 360 + 360) % 360)
    : 0;

  return (
    <DraggablePanel
      title="Dizayn Stüdyosu"
      subtitle="Dekor seçip kuma yerleştir veya düzenle"
      icon={<Palette className="w-3.5 h-3.5" />}
      initialPosition={{ x: 14, y: 74 }}
      widthClass="w-[316px]"
      zIndex={zIndex}
      onFocus={onFocus}
    >
      {/* Active Placement Notice */}
      {placingCatalogId && (
        <div className="mb-3 rounded-lg border border-white/15 bg-white/[0.06] p-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-medium text-stone-100 truncate">
              Yerleştiriliyor: {getDecorById(placingCatalogId)?.name}
            </div>
            <div className="text-[10px] text-zinc-400">Kuma tıkla · R döndür · ESC iptal</div>
          </div>
          <button
            type="button"
            onClick={onCancelPlacement}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-black/40 text-[11px] text-zinc-300 hover:text-white shrink-0"
          >
            <X className="w-3 h-3" />
            İptal
          </button>
        </div>
      )}

      {/* Selected Placed Decor Inspector */}
      {selectedDecor && selectedCatalog && (
        <div className="mb-3.5 rounded-lg border border-white/15 bg-white/[0.04] p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-100 truncate">
              {selectedCatalog.name}
            </span>
            <span className="text-[10px] text-zinc-400">Seçili</span>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
              <span className="inline-flex items-center gap-1">
                <RotateCw className="w-3 h-3" /> Açı
              </span>
              <span className="font-mono text-stone-200">{rotationDeg}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={360}
              value={rotationDeg}
              aria-label="Dekor döndürme açısı"
              onChange={(e) =>
                onUpdateSelectedDecor({
                  rotationY: (Number(e.target.value) * Math.PI) / 180,
                })
              }
              className="w-full accent-stone-200 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
              <span>Ölçek</span>
              <span className="font-mono text-stone-200">{selectedDecor.scale.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={selectedCatalog.minScale}
              max={selectedCatalog.maxScale}
              step={0.05}
              value={selectedDecor.scale}
              aria-label="Dekor boyutu"
              onChange={(e) => onUpdateSelectedDecor({ scale: Number(e.target.value) })}
              className="w-full accent-stone-200 cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5 pt-1">
            <button
              type="button"
              onClick={onStartMoveSelected}
              className="flex items-center justify-center gap-1 py-1.5 rounded-md bg-white/[0.07] hover:bg-white/[0.12] text-[11px] text-stone-200 transition-colors"
            >
              <Move className="w-3 h-3" />
              Taşı
            </button>
            <button
              type="button"
              onClick={onDuplicateSelected}
              className="flex items-center justify-center gap-1 py-1.5 rounded-md bg-white/[0.07] hover:bg-white/[0.12] text-[11px] text-stone-200 transition-colors"
            >
              <Copy className="w-3 h-3" />
              Kopyala
            </button>
            <button
              type="button"
              onClick={onDeleteSelected}
              className="flex items-center justify-center gap-1 py-1.5 rounded-md bg-white/[0.07] hover:bg-red-500/20 text-[11px] text-zinc-300 hover:text-red-200 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              Sil
            </button>
          </div>
        </div>
      )}

      {/* Water-Type Compatibility Toggle */}
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] uppercase tracking-wider text-zinc-500">
          {activeWaterType === 'freshwater' ? 'Tatlı Su Dekorları' : 'Deniz Suyu Dekorları'}
        </span>
        <button
          type="button"
          onClick={() => setOnlyCompatible((v) => !v)}
          className="text-[10px] text-zinc-400 hover:text-stone-100 underline underline-offset-2"
        >
          {onlyCompatible ? 'Tümünü göster' : 'Sadece uyumlular'}
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div role="tablist" aria-label="Dekor kategorileri" className="flex flex-wrap gap-1 mb-2.5">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            role="tab"
            type="button"
            aria-selected={activeCategory === cat.id}
            onClick={() => setActiveCategory(cat.id)}
            className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300 ${
              activeCategory === cat.id
                ? 'bg-stone-100 text-zinc-950'
                : 'text-zinc-400 hover:text-stone-100 hover:bg-white/[0.05]'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Decor Catalog Grid */}
      <div className="grid grid-cols-2 gap-1.5 mb-3.5">
        {filteredItems.map((item) => {
          const isPlacing = placingCatalogId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => (isPlacing ? onCancelPlacement() : onStartPlacement(item.id))}
              className={`text-left p-2.5 rounded-lg border transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300 ${
                isPlacing
                  ? 'border-stone-200 bg-white/[0.11]'
                  : 'border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.06] hover:border-white/15'
              }`}
            >
              <div className="flex items-center gap-1.5 mb-1">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: item.accentColor }}
                  aria-hidden="true"
                />
                <span className="text-[10px] text-zinc-500 truncate">{item.categoryLabel}</span>
              </div>
              <div className="text-xs font-medium text-stone-100 leading-snug">{item.name}</div>
            </button>
          );
        })}
      </div>

      {/* Presets */}
      <div className="pt-3 border-t border-white/[0.07]">
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-zinc-500 mb-2">
          <Layers className="w-3 h-3" />
          Hazır Temalar
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {AQUARIUM_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onApplyPreset(preset.id)}
              title={preset.description}
              className="px-2.5 py-2 rounded-lg bg-white/[0.02] hover:bg-white/[0.07] border border-white/[0.07] text-left transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-stone-300"
            >
              <div className="text-[11px] font-medium text-stone-200">{preset.name}</div>
              <div className="text-[10px] text-zinc-500">{preset.decor.length} parça</div>
            </button>
          ))}
        </div>
      </div>
    </DraggablePanel>
  );
};
