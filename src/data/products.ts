/**
 * Typed mock catalogue for the Pepsi rebrand concept.
 *
 * Nutrition values are stored per 330 ml reference serving and scaled
 * linearly by the selected container volume (see `scaleNutrition`).
 */

export const FLAVOR_IDS = [
  'classic',
  'zero-sugar',
  'wild-cherry',
  'diet',
  'lime',
  'cherry-vanilla',
  'crystal',
  'cuba-libre',
] as const

export type FlavorId = (typeof FLAVOR_IDS)[number]

/** Every surface that can drive the global theme engine. */
export type ThemeKey = FlavorId | 'shop'

export interface ThemePalette {
  /** Primary page background (gradient start). */
  bg: string
  /** Secondary background (gradient end / glow). */
  bg2: string
  /** Brand primary used for solid fills that sit on the background. */
  primary: string
  /** Accent for badges, active dots, bottom bars. */
  accent: string
  /** Highlighted nutrition card (the first card in the reference). */
  surface: string
  /** Percent strip under the highlighted nutrition card. */
  strip: string
  /** Percent strip under the ordinary nutrition cards. */
  cellStrip: string
  /** Serving-size spec box flush to the bottom-right corner. */
  badge: string
  /** Thin strip at the bottom of the spec box. */
  badgeStrip: string
  /** Foreground text color on the background. */
  ink: string
}

export interface CanArt {
  /** Cylinder metal gradient: shadow edge, body, specular highlight. */
  metal: readonly [shadow: string, body: string, highlight: string]
  /** Filled disc of the rebrand mark. */
  disc: string
  /** Offset ring stroke of the rebrand mark. */
  ring: string
  /** Fill of the small ring at the lower-left of the mark (`null` = hollow). */
  ringFill: string | null
  /** Optional coloured band painted across the top of the body. */
  topBand: string | null
  label: string
  sublabel: string
  labelColor: string
  sublabelColor: string
}

export interface Nutrition {
  calories: number
  fatG: number
  sodiumMg: number
  carbsG: number
  proteinG: number
}

export interface Flavor {
  id: FlavorId
  name: string
  shortName: string
  /** Bold vertical copy revealed on catalogue hover. */
  sideLabel: string
  tagline: string
  ingredients: string
  theme: ThemePalette
  can: CanArt
  /** Per 330 ml reference serving. */
  nutrition: Nutrition
}

export type VolumeId = '0.3' | '0.33' | '0.5' | '1' | '1.5' | '2'
export type ContainerKind = 'can' | 'bottle'

export interface VolumeOption {
  id: VolumeId
  liters: number
  ml: number
  container: ContainerKind
  /** Mock retail price in USD. */
  price: number
  servingsLabel: string
}

export const REFERENCE_ML = 330

export const VOLUMES: readonly VolumeOption[] = [
  { id: '0.3', liters: 0.3, ml: 300, container: 'bottle', price: 1.29, servingsLabel: '1 serving per container' },
  { id: '0.33', liters: 0.33, ml: 330, container: 'can', price: 1.49, servingsLabel: '1 serving per container' },
  { id: '0.5', liters: 0.5, ml: 500, container: 'bottle', price: 1.99, servingsLabel: 'About 1.5 servings' },
  { id: '1', liters: 1, ml: 1000, container: 'bottle', price: 2.79, servingsLabel: 'About 3 servings' },
  { id: '1.5', liters: 1.5, ml: 1500, container: 'bottle', price: 3.49, servingsLabel: 'About 4.5 servings' },
  { id: '2', liters: 2, ml: 2000, container: 'bottle', price: 3.99, servingsLabel: 'About 6 servings' },
]

export const DEFAULT_VOLUME: VolumeId = '0.33'

/** FDA-style daily reference values used for the percentage bars. */
export const DAILY_VALUES: Readonly<Nutrition> = {
  calories: 2000,
  fatG: 78,
  sodiumMg: 2400,
  carbsG: 300,
  proteinG: 50,
}

export const FLAVORS: readonly Flavor[] = [
  {
    id: 'classic',
    name: 'Pepsi Classic',
    shortName: 'Pepsi Classic',
    sideLabel: 'PEPSI',
    tagline: 'The original bold, crisp cola.',
    ingredients:
      'Carbonated Water, High Fructose Corn Syrup, Caramel Color, Sugar, Phosphoric Acid, Caffeine, Citric Acid, Natural Flavor',
    theme: {
      bg: '#004B93',
      bg2: '#005CB9',
      primary: '#0A6BD6',
      accent: '#E32934',
      surface: '#2E7AD4',
      strip: '#4C93E6',
      cellStrip: 'rgba(255,255,255,0.14)',
      badge: '#3A86DD',
      badgeStrip: '#2F72C2',
      ink: '#FFFFFF',
    },
    can: {
      metal: ['#001F4D', '#0057B8', '#5AA6F5'],
      disc: '#E32934',
      ring: '#FFFFFF',
      ringFill: null,
      topBand: null,
      label: 'PEPSI',
      sublabel: 'CLASSIC',
      labelColor: '#FFFFFF',
      sublabelColor: '#CFE3FF',
    },
    nutrition: { calories: 150, fatG: 0, sodiumMg: 30, carbsG: 41, proteinG: 0 },
  },
  {
    id: 'zero-sugar',
    name: 'Pepsi Zero Sugar',
    shortName: 'Zero Sugar',
    sideLabel: 'PEPSI ZERO',
    tagline: 'Maximum taste. Zero sugar.',
    ingredients:
      'Carbonated Water, Caramel Color, Aspartame, Phosphoric Acid, Potassium Benzoate (preserves Freshness), Caffeine, Citric Acid, Natural Flavor, Acesulfame Potassium',
    theme: {
      bg: '#0D0E11',
      bg2: '#181A20',
      primary: '#22252C',
      accent: '#D9232E',
      surface: '#B7202C',
      strip: '#6E121B',
      cellStrip: 'rgba(0,0,0,0.5)',
      badge: '#050506',
      badgeStrip: '#B7202C',
      ink: '#FFFFFF',
    },
    can: {
      metal: ['#030304', '#17181C', '#53565E'],
      disc: '#E32934',
      ring: '#FFFFFF',
      ringFill: null,
      topBand: '#D9232E',
      label: 'MAX',
      sublabel: 'ZERO SUGAR',
      labelColor: '#E32934',
      sublabelColor: '#FFFFFF',
    },
    nutrition: { calories: 0, fatG: 0, sodiumMg: 40, carbsG: 0, proteinG: 0 },
  },
  {
    id: 'wild-cherry',
    name: 'Pepsi Wild Cherry',
    shortName: 'Wild Cherry',
    sideLabel: 'WILD CHERRY',
    tagline: 'Bold cola with a burst of cherry.',
    ingredients:
      'Carbonated Water, High Fructose Corn Syrup, Caramel Color, Natural and Artificial Flavor, Phosphoric Acid, Sodium Benzoate, Caffeine, Citric Acid',
    theme: {
      bg: '#680C1D',
      bg2: '#8C1228',
      primary: '#9E1A33',
      accent: '#FF3B4A',
      surface: '#A8203B',
      strip: '#5E0F1F',
      cellStrip: 'rgba(0,0,0,0.32)',
      badge: '#8A1430',
      badgeStrip: '#C23A54',
      ink: '#FFFFFF',
    },
    can: {
      metal: ['#2D040C', '#7C1125', '#C73D57'],
      disc: '#580A19',
      ring: '#FFFFFF',
      ringFill: '#580A19',
      topBand: null,
      label: 'WILD',
      sublabel: 'CHERRY',
      labelColor: '#FFFFFF',
      sublabelColor: '#F8D4DC',
    },
    nutrition: { calories: 160, fatG: 0, sodiumMg: 35, carbsG: 43, proteinG: 0 },
  },
  {
    id: 'diet',
    name: 'Diet Pepsi',
    shortName: 'Diet Pepsi',
    sideLabel: 'DIET PEPSI',
    tagline: 'Light, crisp and zero calories.',
    ingredients:
      'Carbonated Water, Caramel Color, Aspartame, Phosphoric Acid, Potassium Benzoate (preserves Freshness), Caffeine, Citric Acid, Natural Flavor, Acesulfame Potassium',
    theme: {
      bg: '#7A7E85',
      bg2: '#9BA0A8',
      primary: '#5E6268',
      accent: '#E32934',
      surface: '#0B0B0C',
      strip: '#D01F33',
      cellStrip: 'rgba(255,255,255,0.16)',
      badge: '#0B0B0C',
      badgeStrip: '#D01F33',
      ink: '#FFFFFF',
    },
    can: {
      metal: ['#585C63', '#AFB4BC', '#F4F6F8'],
      disc: '#D9232E',
      ring: '#FFFFFF',
      ringFill: '#111214',
      topBand: null,
      label: 'DIET',
      sublabel: 'PEPSI',
      labelColor: '#111214',
      sublabelColor: '#2A2C30',
    },
    nutrition: { calories: 0, fatG: 0, sodiumMg: 35, carbsG: 0, proteinG: 0 },
  },
  {
    id: 'lime',
    name: 'Pepsi Lime',
    shortName: 'Lime',
    sideLabel: 'PEPSI LIME',
    tagline: 'Cola with a zesty twist of lime.',
    ingredients:
      'Carbonated Water, High Fructose Corn Syrup, Caramel Color, Phosphoric Acid, Natural Flavor, Caffeine, Citric Acid, Lime Juice Concentrate.',
    theme: {
      bg: '#006B8F',
      bg2: '#0089B0',
      primary: '#0A7FA6',
      accent: '#78BE20',
      surface: '#2E9A4E',
      strip: '#78BE20',
      cellStrip: 'rgba(255,255,255,0.14)',
      badge: '#0A5E7A',
      badgeStrip: '#78BE20',
      ink: '#FFFFFF',
    },
    can: {
      metal: ['#001B45', '#004E9E', '#3E8AE0'],
      disc: '#78BE20',
      ring: '#FFFFFF',
      ringFill: null,
      topBand: '#D9232E',
      label: 'LIME',
      sublabel: 'PEPSI',
      labelColor: '#9BE03A',
      sublabelColor: '#FFFFFF',
    },
    nutrition: { calories: 150, fatG: 0, sodiumMg: 30, carbsG: 41, proteinG: 0 },
  },
  {
    id: 'cherry-vanilla',
    name: 'Pepsi Cherry Vanilla',
    shortName: 'Cherry Vanilla',
    sideLabel: 'CHERRY VANILLA',
    tagline: 'Smooth vanilla meets sweet cherry.',
    ingredients:
      'Carbonated Water, High Fructose Corn Syrup, Caramel Color, Natural Flavor, Phosphoric Acid, Caffeine, Sodium Benzoate, Citric Acid, Vanilla Extract.',
    theme: {
      bg: '#4A3525',
      bg2: '#634733',
      primary: '#6E5039',
      accent: '#E9C98B',
      surface: '#8A6338',
      strip: '#E9C98B',
      cellStrip: 'rgba(255,255,255,0.12)',
      badge: '#2F2016',
      badgeStrip: '#E9C98B',
      ink: '#FFFFFF',
    },
    can: {
      metal: ['#4A3520', '#9E7B56', '#DFC29E'],
      disc: '#6C1427',
      ring: '#FBF4E6',
      ringFill: '#6C1427',
      topBand: null,
      label: 'CHERRY',
      sublabel: 'VANILLA',
      labelColor: '#FFFFFF',
      sublabelColor: '#F5E6C8',
    },
    nutrition: { calories: 160, fatG: 0, sodiumMg: 35, carbsG: 43, proteinG: 0 },
  },
  {
    id: 'crystal',
    name: 'Pepsi Crystal',
    shortName: 'Crystal',
    sideLabel: 'CRYSTAL',
    tagline: 'Clear, caffeine-free refreshment.',
    ingredients:
      'Carbonated Water, Sugar, Citric Acid, Natural Flavor, Sodium Citrate, Potassium Benzoate. Caffeine free, no artificial colors.',
    theme: {
      bg: '#2B5B84',
      bg2: '#4479A8',
      primary: '#3A6F9E',
      accent: '#E32934',
      surface: '#4F8CC2',
      strip: '#E32934',
      cellStrip: 'rgba(255,255,255,0.16)',
      badge: '#1F4A70',
      badgeStrip: '#E32934',
      ink: '#FFFFFF',
    },
    can: {
      metal: ['#96A0AB', '#E4E9EF', '#FFFFFF'],
      disc: '#0A4E9E',
      ring: '#FFFFFF',
      ringFill: null,
      topBand: '#D9232E',
      label: 'CRYSTAL',
      sublabel: 'PEPSI',
      labelColor: '#1E4A72',
      sublabelColor: '#E32934',
    },
    nutrition: { calories: 140, fatG: 0, sodiumMg: 25, carbsG: 38, proteinG: 0 },
  },
  {
    id: 'cuba-libre',
    name: 'Pepsi Cuba Libre',
    shortName: 'Cuba Libre',
    sideLabel: 'CUBA LIBRE',
    tagline: 'Cola, lime and a hint of rum spice.',
    ingredients:
      'Carbonated Water, High Fructose Corn Syrup, Caramel Color, Phosphoric Acid, Natural Flavors, Caffeine, Citric Acid, Lime Extract.',
    theme: {
      bg: '#0A192F',
      bg2: '#13284A',
      primary: '#1B3560',
      accent: '#C8102E',
      surface: '#B8902F',
      strip: '#7D5E14',
      cellStrip: 'rgba(255,255,255,0.1)',
      badge: '#050C18',
      badgeStrip: '#C8102E',
      ink: '#FFFFFF',
    },
    can: {
      metal: ['#030B1A', '#0D3166', '#2B62AD'],
      disc: '#C81D2B',
      ring: '#F1F5F9',
      ringFill: '#65A30D',
      topBand: null,
      label: 'LIMITED',
      sublabel: 'EDITION',
      labelColor: '#E2E8F0',
      sublabelColor: '#CBD5E1',
    },
    nutrition: { calories: 145, fatG: 0, sodiumMg: 30, carbsG: 39, proteinG: 0 },
  },
]

/** Non-flavor surfaces that still participate in the theme engine. */
export const SURFACE_THEMES: Readonly<Record<Exclude<ThemeKey, FlavorId>, ThemePalette>> = {
  shop: {
    bg: '#0A0B0E',
    bg2: '#16181D',
    primary: '#1E2027',
    accent: '#E32934',
    surface: '#E32934',
    strip: '#8E141C',
    cellStrip: 'rgba(0,0,0,0.5)',
    badge: '#050506',
    badgeStrip: '#E32934',
    ink: '#FFFFFF',
  },
}

const FLAVOR_MAP: ReadonlyMap<FlavorId, Flavor> = new Map(FLAVORS.map((f) => [f.id, f]))

export function isFlavorId(value: unknown): value is FlavorId {
  return typeof value === 'string' && (FLAVOR_IDS as readonly string[]).includes(value)
}

export function getFlavor(id: FlavorId): Flavor {
  const flavor = FLAVOR_MAP.get(id)
  if (!flavor) throw new Error(`Unknown flavor: ${id}`)
  return flavor
}

export function getVolume(id: VolumeId): VolumeOption {
  return VOLUMES.find((v) => v.id === id) ?? VOLUMES[1]!
}

export function getThemePalette(key: ThemeKey): ThemePalette {
  return key === 'shop' ? SURFACE_THEMES.shop : getFlavor(key).theme
}

/** Scales the per-330 ml reference values to an arbitrary serving volume. */
export function scaleNutrition(base: Nutrition, ml: number): Nutrition {
  const k = ml / REFERENCE_ML
  return {
    calories: Math.round(base.calories * k),
    fatG: Math.round(base.fatG * k * 10) / 10,
    sodiumMg: Math.round(base.sodiumMg * k),
    carbsG: Math.round(base.carbsG * k),
    proteinG: Math.round(base.proteinG * k * 10) / 10,
  }
}

/** Percent of the daily value. Calories keep one decimal ("7.5%"), the rest are whole numbers. */
export function dailyPercent(key: keyof Nutrition, value: number): number {
  const raw = (value / DAILY_VALUES[key]) * 100
  const pct = key === 'calories' ? Math.round(raw * 10) / 10 : Math.round(raw)
  return Math.min(100, pct)
}

/* ------------------------------------------------------------------ */
/* Catalogue categories (desktop vertical pager)                       */
/* ------------------------------------------------------------------ */

export interface CatalogCategory {
  id: string
  label: string
  flavors: readonly FlavorId[]
}

export const CATALOG_CATEGORIES: readonly CatalogCategory[] = [
  { id: 'all', label: 'All Flavors', flavors: FLAVOR_IDS },
  { id: 'zero', label: 'Zero Sugar', flavors: ['zero-sugar', 'diet'] },
  { id: 'twists', label: 'Flavor Twists', flavors: ['wild-cherry', 'lime', 'cherry-vanilla', 'cuba-libre'] },
]

export function flavorPrice(volume: VolumeOption): number {
  return volume.price
}

/* ------------------------------------------------------------------ */
/* Merchandise                                                         */
/* ------------------------------------------------------------------ */

export type MerchId = 'tshirt' | 'skateboard'

export interface MerchItem {
  id: MerchId
  name: string
  price: number
  description: string
  optionLabel: string
  options: readonly string[]
  defaultOption: string
  /** `tile` = squared pills (T-shirt sizes); `text` = plain labels with a tile on the selected one. */
  pillStyle: 'tile' | 'text'
}

export const MERCH: readonly MerchItem[] = [
  {
    id: 'tshirt',
    name: 'New Pepsi T-Shirt',
    price: 32,
    description:
      "This relaxed-fit tall men's T-shirt has a generous fit for taller men with longer sleeves and body. Equipped with a double stitched seamless rib collar.",
    optionLabel: 'Size',
    options: ['S', 'M', 'L', 'XL', 'XXL'],
    defaultOption: 'M',
    pillStyle: 'tile',
  },
  {
    id: 'skateboard',
    name: 'Pepsi Skateboard',
    price: 78,
    description:
      'This set-up is designed and intended for youngsters just starting out or smaller riders in general. Comes ready to roll and ride straight out of the box. Hit the streets or cruise through the skatepark.',
    optionLabel: 'Deck size',
    options: ['8.5" x 32.25"', '8.25" x 31.7"'],
    defaultOption: '8.5" x 32.25"',
    pillStyle: 'text',
  },
]

export function getMerch(id: MerchId): MerchItem {
  const item = MERCH.find((m) => m.id === id)
  if (!item) throw new Error(`Unknown merch: ${id}`)
  return item
}
