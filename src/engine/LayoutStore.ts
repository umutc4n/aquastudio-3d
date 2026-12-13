import { isSimulation } from './SimulationState';
import { getDecorById } from '../data/decorCatalog';
import type { AquariumExportPayload, PlacedDecorData, WaterType } from '../types/aquarium';
import { normalizeTankSize } from './constants';

const STORAGE_KEY = 'aquastudio-3d-layout-v2';

function isDecor(value: unknown): value is Omit<PlacedDecorData, 'uid'> {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<PlacedDecorData>;
  return typeof item.catalogId === 'string' && !!getDecorById(item.catalogId) &&
    [item.x, item.z, item.rotationY, item.scale].every(Number.isFinite) &&
    typeof item.scale === 'number' && item.scale > 0;
}

/** JSON files and legacy local storage share the same validation boundary. */
export class LayoutStore {
  public parse(input: unknown): AquariumExportPayload | null {
    if (!input || typeof input !== 'object') return null;
    const data = input as Partial<AquariumExportPayload>;
    const { waterType, lighting, decor, tankSize, heaterOn = true, targetTempC = 25.5 } = data;
    if (data.version !== undefined && data.version !== 1 && data.version !== 2) return null;
    if (waterType !== 'freshwater' && waterType !== 'saltwater') return null;
    if (lighting !== 'day' && lighting !== 'sunset' && lighting !== 'night') return null;
    if (!tankSize || ![tankSize.widthCm, tankSize.heightCm, tankSize.depthCm].every(Number.isFinite)) return null;
    if (typeof heaterOn !== 'boolean' || !Number.isFinite(targetTempC)) return null;
    if (!Array.isArray(decor) || !decor.every(isDecor)) return null;
    const size = normalizeTankSize(tankSize);
    if (data.version === 2 && !isSimulation(data.simulation, waterType, size.heightCm / 10 - 0.52)) return null;
    return {
      version: data.version ?? 1, waterType, lighting, decor, heaterOn,
      simulation: data.version === 2 ? data.simulation : undefined,
      targetTempC: Math.max(20, Math.min(30, targetTempC)),
      tankSize: size,
    };
  }

  private readonly inactive = new Map<WaterType, AquariumExportPayload>();

  /** Keep a frozen aquarium per biome. The legacy key still identifies the active one. */
  public archive(layout: AquariumExportPayload): void {
    this.inactive.set(layout.waterType, layout);
    try {
      localStorage.setItem(STORAGE_KEY + '-' + layout.waterType, JSON.stringify(layout));
    } catch {
      // An in-memory switch is still possible when storage is full or disabled.
    }
  }

  public load(type?: WaterType): AquariumExportPayload | null {
    if (type && this.inactive.has(type)) return this.inactive.get(type)!;
    try {
      const raw = localStorage.getItem(type ? STORAGE_KEY + '-' + type : STORAGE_KEY);
      const saved = raw ? this.parse(JSON.parse(raw)) : null;
      return type && saved?.waterType !== type ? null : saved;
    } catch {
      return null;
    }
  }

  public save(layout: AquariumExportPayload): boolean {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
      return true;
    } catch {
      return false;
    }
  }
}
