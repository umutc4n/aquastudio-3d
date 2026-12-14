export type AppMode = 'explore' | 'design';

export type WaterType = 'freshwater' | 'saltwater';

export type LightingPreset = 'day' | 'sunset' | 'night';

export type SwimZone = 'top' | 'mid' | 'bottom';

export interface TankSizeCm {
  widthCm: number;
  heightCm: number;
  depthCm: number;
}

export interface TankSizePreset {
  id: string;
  name: string;
  size: TankSizeCm;
}

export type FishBodyShape =
  | 'oval'
  | 'torpedo'
  | 'angelfish'
  | 'betta'
  | 'disc'
  | 'tang'
  | 'corydoras'
  | 'pleco'
  | 'piranha'
  | 'eel'
  | 'shark'
  | 'lionfish'
  | 'puffer'
  | 'fantail'
  | 'butterfly';

export type TrophicRole = 'herbivore' | 'omnivore' | 'carnivore' | 'predator';

export type FishBehaviorProfile =
  | 'glass-cleaner'
  | 'bottom-sifter'
  | 'tight-school'
  | 'majestic-hover'
  | 'surface-labyrinth'
  | 'calm-cruiser'
  | 'anemone-host'
  | 'reef-patrol'
  | 'rock-grazer'
  | 'cave-dweller'
  | 'current-hover'
  | 'apex-patrol'
  | 'ambush-predator'
  | 'pack-hunter';

export interface FishSpecies {
  id: string;
  name: string;
  scientificName: string;
  waterType: WaterType;
  origin: string;
  habitat: string;
  temperament: string;
  trophicRole: TrophicRole;
  aggressionLevel: number; // 1 (very peaceful) .. 10 (apex predator)
  preyMaxRatio?: number; // Can hunt fish smaller than own sizeCm * preyMaxRatio
  huntHungerThreshold?: number; // Hunger level (0..100) required before hunting prey
  compatibilityNote: string;
  diet: string;
  temperature: string;
  minTempC: number;
  maxTempC: number;
  phRange: readonly [number, number];
  minSizeCm: number;
  maxSizeCm: number;
  minTankLiters: number;
  lifespanYears: readonly [number, number];
  swimZone: SwimZone;
  behavior: FishBehaviorProfile;
  behaviorLabel: string;
  schooling: boolean;
  speed: number;
  scale: number;
  bodyShape: FishBodyShape;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  pattern:
    | 'clown'
    | 'tang-blue'
    | 'neon'
    | 'angel-stripes'
    | 'betta-veil'
    | 'tang-yellow'
    | 'discus'
    | 'cory'
    | 'gramma'
    | 'firefish'
    | 'pleco'
    | 'blenny'
    | 'piranha'
    | 'eel'
    | 'shark'
    | 'lionfish'
    | 'pea'
    | 'porcupine'
    | 'guppy'
    | 'fantail'
    | 'barb'
    | 'copperband'
    | 'emperor'
    | 'banggai';
  description: string;
  careTips: string;
  funFact: string;
  defaultCount: number;
}

export type DecorCategory = 'rock' | 'plant' | 'coral' | 'ornament' | 'equipment';

export interface DecorCatalogItem {
  id: string;
  name: string;
  category: DecorCategory;
  categoryLabel: string;
  waterTypes: WaterType[];
  description: string;
  footprintRadius: number;
  defaultScale: number;
  minScale: number;
  maxScale: number;
  accentColor: string;
  emitsBubbles?: boolean;
  swaysInCurrent?: boolean;
}

export interface PlacedDecorData {
  uid: string;
  catalogId: string;
  x: number;
  z: number;
  rotationY: number;
  scale: number;
}

export interface AquariumPreset {
  id: string;
  name: string;
  waterType: WaterType;
  description: string;
  lighting: LightingPreset;
  decor: Omit<PlacedDecorData, 'uid'>[];
}

export interface FishInstanceSummary {
  uid: string;
  speciesId: string;
  name: string;
}

export interface EcosystemEvent {
  id: number;
  message: string;
  timestamp: string;
}

export interface WaterReadings {
  oxygen: number;
  co2: number;
  salinity: number;
  ph: number;
  tan: number;
  freeAmmonia: number;
  nitrite: number;
  nitrate: number;
  bacteriaPct: number;
  flowPct: number;
  liters: number;
  temp: number;
}

export type FishSexChoice = 'random' | 'female' | 'male';

export interface IndividualStats {
  uid: string;
  name: string;
  speciesId: string;
  size: number;
  health: number;
  hunger: number;
  stress: number;
  cause: string;
  selected: boolean;
  stage: string;
  age: number;
  female: boolean;
  sick: boolean;
  brood: number;
}

export interface TankStats {
  followingUid: string | null;
  time: string;
  speed: import('../engine/SimulationClock').Speed;
  paused: boolean;
  automatic: boolean;
  readings: WaterReadings;
  individuals: IndividualStats[];
  missingLiters: number;
  aerators: number;
  totalFish: number;
  totalDecor: number;
  speciesCounts: Record<string, number>;
  speciesSizesCm: Record<string, number>;
  waterTempC: number;
  targetTempC: number;
  heaterOn: boolean;
  lighting: LightingPreset;
  waterType: WaterType;
  tankSize: TankSizeCm;
  volumeLiters: number;
  waterQualityPct: number;
  algaePct: number;
  nutrientPct: number;
  growthPerMinute: number;
  uneatenFood: number;
  glassCleaning: boolean;
  filterRunning: boolean;
  waterChanging: boolean;
  wasteCount: number;
  bottomFoodEaten: number;
  healthWarnings: string[];
  ecosystemEvents: EcosystemEvent[];
}

export interface AquariumExportPayload {
  simulation?: import('../engine/SimulationState').SimulationState;
  version: number;
  waterType: WaterType;
  lighting: LightingPreset;
  tankSize: TankSizeCm;
  targetTempC: number;
  heaterOn: boolean;
  decor: Omit<PlacedDecorData, 'uid'>[];
}
