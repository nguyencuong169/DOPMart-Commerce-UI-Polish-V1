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
  /** Highlighted card tint (active nutrition card, spec badge). */
  surface: string
  /** Foreground text color on the background. */
  ink: string
}

export interface CanArt {
  /** Cylinder metal gradient: shadow edge, body, specular highlight. */
  metal: readonly [shadow: string, body: string, highlight: string]
  globeTop: string
  globeBottom: string
  globeBand: string
  /** Signature white loop stroke from the rebrand; `null` hides it. */
  swirl: string | null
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
export type ContainerKind = 'can' | 'slim-can' | 'bottle'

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
  { id: '0.3', liters: 0.3, ml: 300, container: 'can', price: 1.29, servingsLabel: '1 serving per container' },
  { id: '0.33', liters: 0.33, ml: 330, container: 'slim-can', price: 1.49, servingsLabel: '1 serving per container' },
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
  sodiumMg: 2300,
  carbsG: 275,
  proteinG: 50,
}

const CLASSIC_SWIRL = '#FFFFFF'

export const FLAVORS: readonly Flavor[] = [
  {
    id: 'classic',
    name: 'Pepsi Classic',
    shortName: 'Pepsi Classic',
    sideLabel: 'PEPSI',
    tagline: 'The original bold, crisp cola.',
    ingredients:
      'Carbonated Water, High Fructose Corn Syrup, Caramel Color, Sugar, Phosphoric Acid, Caffeine, Citric Acid, Natural Flavor.',
    theme: {
      bg: '#004B93',
      bg2: '#005CB9',
      primary: '#0A6BD6',
      accent: '#E32934',
      surface: '#4A9BEA',
      ink: '#FFFFFF',
    },
    can: {
      metal: ['#001F4D', '#0057B8', '#5AA6F5'],
      globeTop: '#E32934',
      globeBottom: '#004B93',
      globeBand: '#FFFFFF',
      swirl: CLASSIC_SWIRL,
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
      'Carbonated Water, Caramel Color, Phosphoric Acid, Aspartame, Potassium Benzoate, Caffeine, Natural Flavor, Acesulfame Potassium, Citric Acid, Panax Ginseng Root Extract.',
    theme: {
      bg: '#0D0E11',
      bg2: '#181A20',
      primary: '#22252C',
      accent: '#D9232E',
      surface: '#D9232E',
      ink: '#FFFFFF',
    },
    can: {
      metal: ['#030304', '#17181C', '#53565E'],
      globeTop: '#D9232E',
      globeBottom: '#0D0E11',
      globeBand: '#FFFFFF',
      swirl: '#FFFFFF',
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
      'Carbonated Water, High Fructose Corn Syrup, Caramel Color, Natural and Artificial Flavor, Phosphoric Acid, Sodium Benzoate, Caffeine, Citric Acid.',
    theme: {
      bg: '#680C1D',
      bg2: '#8C1228',
      primary: '#9E1A33',
      accent: '#FF3B4A',
      surface: '#B8304A',
      ink: '#FFFFFF',
    },
    can: {
      metal: ['#33050E', '#7D1126', '#D34A63'],
      globeTop: '#E32934',
      globeBottom: '#5A0A18',
      globeBand: '#FFFFFF',
      swirl: '#FFFFFF',
      label: 'WILD',
      sublabel: 'CHERRY',
      labelColor: '#FFFFFF',
      sublabelColor: '#FFD6DC',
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
      'Carbonated Water, Caramel Color, Aspartame, Phosphoric Acid, Potassium Benzoate, Caffeine, Citric Acid, Natural Flavor, Acesulfame Potassium.',
    theme: {
      bg: '#7A7E85',
      bg2: '#9BA0A8',
      primary: '#5E6268',
      accent: '#E32934',
      surface: '#111214',
      ink: '#FFFFFF',
    },
    can: {
      metal: ['#4B4F55', '#A3A8AF', '#F4F5F7'],
      globeTop: '#E32934',
      globeBottom: '#111214',
      globeBand: '#FFFFFF',
      swirl: '#FFFFFF',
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
      surface: '#78BE20',
      ink: '#FFFFFF',
    },
    can: {
      metal: ['#002F42', '#00739A', '#4CC0E0'],
      globeTop: '#E32934',
      globeBottom: '#004B93',
      globeBand: '#FFFFFF',
      swirl: '#78BE20',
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
      surface: '#B58B55',
      ink: '#FFFFFF',
    },
    can: {
      metal: ['#24170D', '#7A5638', '#D6B08A'],
      globeTop: '#E32934',
      globeBottom: '#3B2618',
      globeBand: '#F5E6C8',
      swirl: '#F5E6C8',
      label: 'CHERRY',
      sublabel: 'VANILLA',
      labelColor: '#F5E6C8',
      sublabelColor: '#E9C98B',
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
      surface: '#7FB2DB',
      ink: '#FFFFFF',
    },
    can: {
      metal: ['#8C98A4', '#E3E9EF', '#FFFFFF'],
      globeTop: '#E32934',
      globeBottom: '#005CB9',
      globeBand: '#FFFFFF',
      swirl: '#005CB9',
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
      surface: '#C9A13B',
      ink: '#FFFFFF',
    },
    can: {
      metal: ['#01040A', '#0F2340', '#41679C'],
      globeTop: '#C8102E',
      globeBottom: '#0A192F',
      globeBand: '#F2D27A',
      swirl: '#F2D27A',
      label: 'CUBA',
      sublabel: 'LIBRE',
      labelColor: '#F2D27A',
      sublabelColor: '#FFFFFF',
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

export function dailyPercent(key: keyof Nutrition, value: number): number {
  return Math.min(100, Math.round((value / DAILY_VALUES[key]) * 100))
}

export function flavorPrice(volume: VolumeOption): number {
  return volume.price
}

/* ------------------------------------------------------------------ */
/* Merchandise                                                         */
/* ------------------------------------------------------------------ */

export type MerchId = 'tshirt' | 'skateboard'

export interface MerchVariant {
  id: string
  label: string
  /** Primary fabric / deck color used by the SVG art. */
  base: string
  /** Print color on top of the base. */
  print: string
}

export interface MerchItem {
  id: MerchId
  name: string
  price: number
  description: string
  optionLabel: string
  options: readonly string[]
  defaultOption: string
  /** Carousel variants (colorways). */
  variants: readonly MerchVariant[]
}

export const MERCH: readonly MerchItem[] = [
  {
    id: 'tshirt',
    name: 'New Pepsi T-Shirt',
    price: 32,
    description:
      'Heavyweight 220 gsm organic cotton with a puff-print globe on the chest and the rebrand wordmark across the back. Relaxed, boxy fit.',
    optionLabel: 'Size',
    options: ['S', 'M', 'L', 'XL', 'XXL'],
    defaultOption: 'M',
    variants: [
      { id: 'obsidian', label: 'Obsidian', base: '#15161A', print: '#FFFFFF' },
      { id: 'royal', label: 'Royal Blue', base: '#0057B8', print: '#FFFFFF' },
      { id: 'chalk', label: 'Chalk', base: '#ECECEA', print: '#004B93' },
    ],
  },
  {
    id: 'skateboard',
    name: 'Pepsi Skateboard',
    price: 78,
    description:
      '7-ply Canadian maple deck with a medium concave and full-bleed “MORE” graphic. Grip tape included, hardware sold separately.',
    optionLabel: 'Deck size',
    options: ['8.0" x 32.25"', '8.25" x 31.7"'],
    defaultOption: '8.0" x 32.25"',
    variants: [
      { id: 'more-blue', label: 'More Blue', base: '#005CB9', print: '#FFFFFF' },
      { id: 'more-red', label: 'More Red', base: '#E32934', print: '#FFFFFF' },
      { id: 'more-black', label: 'More Black', base: '#121317', print: '#E32934' },
    ],
  },
]

export function getMerch(id: MerchId): MerchItem {
  const item = MERCH.find((m) => m.id === id)
  if (!item) throw new Error(`Unknown merch: ${id}`)
  return item
}
