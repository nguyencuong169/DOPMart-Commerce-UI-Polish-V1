import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import {
  DEFAULT_VOLUME,
  FLAVORS,
  getFlavor,
  getMerch,
  getThemePalette,
  getVolume,
  isFlavorId,
  type Flavor,
  type FlavorId,
  type MerchId,
  type ThemeKey,
  type ThemePalette,
  type VolumeId,
} from '@/data/products'

interface CartLineBase {
  /** Stable identity: same product + options merge into one line. */
  key: string
  name: string
  detail: string
  unitPrice: number
  qty: number
}

export interface FlavorCartLine extends CartLineBase {
  kind: 'flavor'
  flavorId: FlavorId
  volumeId: VolumeId
}

export interface MerchCartLine extends CartLineBase {
  kind: 'merch'
  merchId: MerchId
  option: string
  variantId: string
}

export type CartLine = FlavorCartLine | MerchCartLine

export type CheckoutState = 'idle' | 'processing' | 'success'

const CART_STORAGE_KEY = 'pepsi-concept:cart:v1'
const MAX_QTY = 24

function isCartLine(value: unknown): value is CartLine {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return (
    (v.kind === 'flavor' || v.kind === 'merch') &&
    typeof v.key === 'string' &&
    typeof v.name === 'string' &&
    typeof v.unitPrice === 'number' &&
    typeof v.qty === 'number'
  )
}

function loadCart(): CartLine[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isCartLine) : []
  } catch {
    return []
  }
}

export const usePepsiStore = defineStore('pepsi', () => {
  /* ---------------------------- Theme engine ---------------------------- */
  const activeFlavorId = ref<FlavorId>('classic')
  const themeKey = ref<ThemeKey>('classic')

  const activeFlavor = computed<Flavor>(() => getFlavor(activeFlavorId.value))
  const theme = computed<ThemePalette>(() => getThemePalette(themeKey.value))

  const activeIndex = computed(() => FLAVORS.findIndex((f) => f.id === activeFlavorId.value))
  const nextFlavor = computed<Flavor>(() => FLAVORS[(activeIndex.value + 1) % FLAVORS.length]!)
  const prevFlavor = computed<Flavor>(
    () => FLAVORS[(activeIndex.value - 1 + FLAVORS.length) % FLAVORS.length]!,
  )

  /** Selects a flavor and lets it drive the page palette. */
  function setFlavor(id: FlavorId): void {
    activeFlavorId.value = id
    themeKey.value = id
  }

  /** Used by non-product surfaces (home, shop, newsletter) to pick a palette. */
  function setTheme(key: ThemeKey): void {
    themeKey.value = key
    if (isFlavorId(key)) activeFlavorId.value = key
  }

  /* ---------------------------- Volume ---------------------------- */
  const selectedVolumeId = ref<VolumeId>(DEFAULT_VOLUME)
  const selectedVolume = computed(() => getVolume(selectedVolumeId.value))

  function setVolume(id: VolumeId): void {
    selectedVolumeId.value = id
  }

  /* ---------------------------- Cart ---------------------------- */
  const cart = ref<CartLine[]>(loadCart())
  const cartOpen = ref(false)
  const checkoutState = ref<CheckoutState>('idle')
  /** Short-lived confirmation shown by the toast after an add. */
  const lastAdded = ref<{ id: number; label: string } | null>(null)

  const cartCount = computed(() => cart.value.reduce((n, l) => n + l.qty, 0))
  const subtotal = computed(() => cart.value.reduce((sum, l) => sum + l.unitPrice * l.qty, 0))

  watch(
    cart,
    (lines) => {
      try {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(lines))
      } catch {
        /* storage may be unavailable (private mode); cart stays in memory */
      }
    },
    { deep: true },
  )

  function upsert(line: CartLine): void {
    const existing = cart.value.find((l) => l.key === line.key)
    if (existing) {
      existing.qty = Math.min(MAX_QTY, existing.qty + line.qty)
    } else {
      cart.value.push(line)
    }
    checkoutState.value = 'idle'
    lastAdded.value = { id: Date.now(), label: `${line.name} · ${line.detail}` }
    cartOpen.value = true
  }

  function addFlavorToCart(flavorId: FlavorId = activeFlavorId.value, volumeId: VolumeId = selectedVolumeId.value): void {
    const flavor = getFlavor(flavorId)
    const volume = getVolume(volumeId)
    upsert({
      kind: 'flavor',
      key: `flavor:${flavorId}:${volumeId}`,
      flavorId,
      volumeId,
      name: flavor.name,
      detail: `${volume.liters} L ${volume.container === 'bottle' ? 'bottle' : 'can'}`,
      unitPrice: volume.price,
      qty: 1,
    })
  }

  function addMerchToCart(merchId: MerchId, option: string, variantId: string): void {
    const item = getMerch(merchId)
    const variant = item.variants.find((v) => v.id === variantId) ?? item.variants[0]!
    upsert({
      kind: 'merch',
      key: `merch:${merchId}:${variant.id}:${option}`,
      merchId,
      option,
      variantId: variant.id,
      name: item.name,
      detail: `${variant.label} · ${option}`,
      unitPrice: item.price,
      qty: 1,
    })
  }

  function setQty(key: string, qty: number): void {
    const line = cart.value.find((l) => l.key === key)
    if (!line) return
    if (qty <= 0) {
      removeLine(key)
      return
    }
    line.qty = Math.min(MAX_QTY, qty)
  }

  function removeLine(key: string): void {
    cart.value = cart.value.filter((l) => l.key !== key)
  }

  function openCart(): void {
    cartOpen.value = true
  }

  function closeCart(): void {
    cartOpen.value = false
    if (checkoutState.value === 'success') checkoutState.value = 'idle'
  }

  /** Mock checkout: simulates a network round-trip, then clears the cart. */
  async function checkout(): Promise<void> {
    if (cart.value.length === 0 || checkoutState.value === 'processing') return
    checkoutState.value = 'processing'
    await new Promise<void>((resolve) => setTimeout(resolve, 1400))
    cart.value = []
    checkoutState.value = 'success'
  }

  return {
    // theme
    activeFlavorId,
    activeFlavor,
    themeKey,
    theme,
    nextFlavor,
    prevFlavor,
    setFlavor,
    setTheme,
    // volume
    selectedVolumeId,
    selectedVolume,
    setVolume,
    // cart
    cart,
    cartOpen,
    cartCount,
    subtotal,
    checkoutState,
    lastAdded,
    addFlavorToCart,
    addMerchToCart,
    setQty,
    removeLine,
    openCart,
    closeCart,
    checkout,
  }
})

export const MAX_CART_QTY = MAX_QTY
