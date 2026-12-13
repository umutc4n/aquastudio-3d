import { LightingPreset, TankSizeCm, TankSizePreset } from '../types/aquarium';

/**
 * Dynamic 3D tank dimensions in world units (1 world unit = 10 cm).
 * Mutated via setTankDimensionsFromCm() when the user resizes the aquarium.
 */
export const TANK_DIMENSIONS = {
  width: 10.0, // 100 cm
  height: 5.0, // 50 cm
  depth: 4.5, // 45 cm
  waterLevel: 4.48,
  glassThickness: 0.08,
  marginX: 0.55,
  marginZ: 0.52,
};

// Shared by the rendered substrate and the collision height field.
export const SAND_GRID = { columns: 72, rows: 36, inset: 0.04 } as const;
export const WATER_WAVES = { x: 0.032, z: 0.025, diagonal: 0.015 } as const;

export const DEFAULT_TANK_SIZE_CM: TankSizeCm = {
  widthCm: 100,
  heightCm: 50,
  depthCm: 45,
};

export const TANK_SIZE_PRESETS: TankSizePreset[] = [
  { id: 'nano', name: 'Nano (74 L)', size: { widthCm: 60, heightCm: 35, depthCm: 35 } },
  { id: 'standard', name: 'Standart (225 L)', size: { widthCm: 100, heightCm: 50, depthCm: 45 } },
  { id: 'wide', name: 'Geniş (385 L)', size: { widthCm: 140, heightCm: 55, depthCm: 50 } },
  { id: 'panoramic', name: 'Panoramik (561 L)', size: { widthCm: 170, heightCm: 60, depthCm: 55 } },
];

export function computeVolumeLiters(size: TankSizeCm): number {
  return Math.round((size.widthCm * size.heightCm * size.depthCm) / 1000);
}

export function normalizeTankSize(size: TankSizeCm): TankSizeCm {
  return {
    widthCm: Math.max(60, Math.min(180, Math.round(size.widthCm))),
    heightCm: Math.max(35, Math.min(70, Math.round(size.heightCm))),
    depthCm: Math.max(30, Math.min(65, Math.round(size.depthCm))),
  };
}

export function setTankDimensionsFromCm(size: TankSizeCm): void {
  const bounds = normalizeTankSize(size);
  const w = bounds.widthCm / 10;
  const h = bounds.heightCm / 10;
  const d = bounds.depthCm / 10;
  TANK_DIMENSIONS.width = w;
  TANK_DIMENSIONS.height = h;
  TANK_DIMENSIONS.depth = d;
  TANK_DIMENSIONS.waterLevel = h - 0.52;
}

export interface LightingThemeConfig {
  label: string;
  backgroundHex: number;
  fogHex: number;
  fogDensity: number;
  waterSurfaceHex: number;
  backGlassTopHex: string;
  backGlassBottomHex: string;
  ambientHex: number;
  ambientIntensity: number;
  keyLightHex: number;
  keyLightIntensity: number;
  fillLightHex: number;
  fillLightIntensity: number;
  causticOpacity: number;
  rayOpacity: number;
  ledBarHex: number;
  waterTempC: number;
}

export const LIGHTING_PRESETS: Record<LightingPreset, LightingThemeConfig> = {
  day: {
    label: 'Gün Işığı',
    backgroundHex: 0x0b0e11,
    fogHex: 0x102530,
    fogDensity: 0.022,
    waterSurfaceHex: 0xcbe7ee,
    backGlassTopHex: '#1f4f63',
    backGlassBottomHex: '#0b202b',
    ambientHex: 0xd8eef5,
    ambientIntensity: 0.95,
    keyLightHex: 0xfffcf5,
    keyLightIntensity: 2.65,
    fillLightHex: 0x93c5d6,
    fillLightIntensity: 0.72,
    causticOpacity: 0.28,
    rayOpacity: 0.11,
    ledBarHex: 0xf8fafc,
    waterTempC: 25.4,
  },
  sunset: {
    label: 'Gün Batımı',
    backgroundHex: 0x0f0d0c,
    fogHex: 0x241f1c,
    fogDensity: 0.026,
    waterSurfaceHex: 0xe7c6a5,
    backGlassTopHex: '#4a3d36',
    backGlassBottomHex: '#171414',
    ambientHex: 0xf0c9a3,
    ambientIntensity: 0.78,
    keyLightHex: 0xffdfc2,
    keyLightIntensity: 2.25,
    fillLightHex: 0x9ca3af,
    fillLightIntensity: 0.58,
    causticOpacity: 0.24,
    rayOpacity: 0.12,
    ledBarHex: 0xfeeddc,
    waterTempC: 25.8,
  },
  night: {
    label: 'Ay Işığı',
    backgroundHex: 0x07090d,
    fogHex: 0x0b1524,
    fogDensity: 0.032,
    waterSurfaceHex: 0x7ba3c7,
    backGlassTopHex: '#132742',
    backGlassBottomHex: '#060e1a',
    ambientHex: 0x6b8eb8,
    ambientIntensity: 0.62,
    keyLightHex: 0x9fc2e8,
    keyLightIntensity: 1.65,
    fillLightHex: 0x5c7c9e,
    fillLightIntensity: 0.55,
    causticOpacity: 0.18,
    rayOpacity: 0.08,
    ledBarHex: 0xb8d4f0,
    waterTempC: 24.6,
  },
};

/**
 * Deterministic sculpted sand bed elevation inside the tank.
 * Gently rises toward the back and corners for natural aquascape perspective.
 */
export function getSandHeight(x: number, z: number): number {
  const halfW = Math.max(1, TANK_DIMENSIONS.width * 0.5);
  const halfD = Math.max(1, TANK_DIMENSIONS.depth * 0.5);
  const nx = Math.max(-1, Math.min(1, x / halfW));
  const nz = Math.max(-1, Math.min(1, z / halfD));

  const backSlope = (1 - nz) * 0.16;
  const cornerMound = nx * nx * 0.1;
  const ripples =
    Math.sin(x * 1.15 + z * 0.7) * 0.04 +
    Math.cos(x * 2.1 - z * 1.5) * 0.022 +
    Math.sin(x * 0.45) * 0.035;

  return Math.max(0.18, 0.26 + backSlope + cornerMound + ripples);
}

export function clampToTankBounds(
  x: number,
  z: number,
  padding = 0.55
): { x: number; z: number } {
  const maxX = Math.max(0.3, TANK_DIMENSIONS.width * 0.5 - padding);
  const maxZ = Math.max(0.3, TANK_DIMENSIONS.depth * 0.5 - padding);
  return {
    x: Math.max(-maxX, Math.min(maxX, x)),
    z: Math.max(-maxZ, Math.min(maxZ, z)),
  };
}
