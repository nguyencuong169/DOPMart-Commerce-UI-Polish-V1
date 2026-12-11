<script setup lang="ts">
import { computed, ref, toRef } from 'vue'
import { RouterLink } from 'vue-router'
import { X, Minus, Plus, Trash2, LoaderCircle, CircleCheck, ShoppingBag } from 'lucide-vue-next'
import { getFlavor, getMerch } from '@/data/products'
import { usePepsiStore, MAX_CART_QTY, type CartLine } from '@/stores/usePepsiStore'
import { useOverlay } from '@/composables/useOverlay'
import CanVisual from '@/components/product/CanVisual.vue'
import TShirtArt from './TShirtArt.vue'
import SkateboardArt from './SkateboardArt.vue'

const store = usePepsiStore()
const panel = ref<HTMLElement | null>(null)
useOverlay(toRef(store, 'cartOpen'), () => store.closeCart(), panel)

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const shipping = computed(() => (store.subtotal === 0 || store.subtotal >= 50 ? 0 : 4.95))
const total = computed(() => store.subtotal + shipping.value)
const orderNumber = ref('')

function thumbBg(line: CartLine): string {
  return line.kind === 'flavor' ? getFlavor(line.flavorId).theme.bg : '#1B1D23'
}

function merchVariant(line: CartLine) {
  if (line.kind !== 'merch') return null
  const item = getMerch(line.merchId)
  return item.variants.find((v) => v.id === line.variantId) ?? item.variants[0]!
}

async function checkout(): Promise<void> {
  orderNumber.value = `PEP-${Math.floor(100000 + Math.random() * 900000)}`
  await store.checkout()
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="store.cartOpen" class="fixed inset-0 z-[60] bg-black/55 backdrop-blur-[2px]" aria-hidden="true" @click="store.closeCart()" />
    </Transition>

    <Transition
      enter-active-class="transition-transform duration-500 ease-out-expo"
      enter-from-class="translate-x-full"
      leave-active-class="transition-transform duration-300 ease-in"
      leave-to-class="translate-x-full"
    >
      <aside
        v-if="store.cartOpen"
        ref="panel"
        tabindex="-1"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-title"
        class="fixed inset-y-0 right-0 z-[60] flex w-full max-w-md flex-col bg-[#0F1014] text-white shadow-[-30px_0_80px_-20px_rgba(0,0,0,0.7)] outline-none"
      >
        <header class="flex items-center justify-between border-b border-white/10 px-6 pb-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
          <div>
            <h2 id="cart-title" class="font-display text-xl font-extrabold">Your Cart</h2>
            <p class="tabular text-xs text-white/50">
              {{ store.cartCount }} item{{ store.cartCount === 1 ? '' : 's' }}
            </p>
          </div>
          <button type="button" class="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-white/10" aria-label="Close cart" @click="store.closeCart()">
            <X class="h-5 w-5" />
          </button>
        </header>

        <!-- Success -->
        <div v-if="store.checkoutState === 'success'" class="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <div class="relative mb-6">
            <span class="absolute inset-0 animate-pulse-ring rounded-full bg-emerald-400/40" />
            <CircleCheck class="relative h-16 w-16 text-emerald-400" :stroke-width="1.6" />
          </div>
          <h3 class="font-display text-2xl font-extrabold">Order confirmed</h3>
          <p class="mt-2 max-w-[30ch] text-sm text-white/60">
            Thanks! This is a demo checkout, so nothing was charged. Your mock order number is
            <span class="tabular font-semibold text-white">{{ orderNumber }}</span>.
          </p>
          <button type="button" class="pill mt-8 border-2 border-white bg-white text-black hover:bg-transparent hover:text-white" @click="store.closeCart()">
            Continue shopping
          </button>
        </div>

        <!-- Empty -->
        <div v-else-if="store.cart.length === 0" class="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <div class="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-white/5">
            <ShoppingBag class="h-8 w-8 text-white/40" :stroke-width="1.6" />
          </div>
          <h3 class="font-display text-xl font-extrabold">Your cart is empty</h3>
          <p class="mt-2 max-w-[28ch] text-sm text-white/55">Pick a flavor and size, or grab something from the Pepsi Shop.</p>
          <div class="mt-8 flex flex-wrap justify-center gap-3">
            <RouterLink to="/products" class="pill border-2 border-white bg-white text-black hover:bg-transparent hover:text-white" @click="store.closeCart()">
              Browse flavors
            </RouterLink>
            <RouterLink to="/shop" class="pill border-2 border-white/30 text-white hover:border-white" @click="store.closeCart()">
              Visit shop
            </RouterLink>
          </div>
        </div>

        <!-- Lines -->
        <template v-else>
          <TransitionGroup
            tag="ul"
            class="relative flex-1 space-y-3 overflow-y-auto px-6 py-5"
            move-class="transition-transform duration-300 ease-out-expo"
            enter-active-class="transition duration-400 ease-out-expo"
            enter-from-class="translate-x-6 opacity-0"
            leave-active-class="absolute inset-x-6 transition duration-200 ease-in"
            leave-to-class="translate-x-6 opacity-0"
          >
            <li
              v-for="line in store.cart"
              :key="line.key"
              class="flex gap-4 rounded-2xl bg-white/[0.04] p-3 ring-1 ring-white/[0.06]"
              :class="store.lastAdded && store.lastAdded.label === `${line.name} · ${line.detail}` ? 'ring-white/25' : ''"
            >
              <div class="flex h-20 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl" :style="{ background: thumbBg(line) }">
                <CanVisual
                  v-if="line.kind === 'flavor'"
                  :flavor="getFlavor(line.flavorId)"
                  :condensation="false"
                  :shadow="false"
                  class="w-9"
                />
                <SkateboardArt v-else-if="line.merchId === 'skateboard'" :variant="merchVariant(line)!" class="w-5 rotate-[20deg]" />
                <TShirtArt v-else :variant="merchVariant(line)!" class="w-14" />
              </div>

              <div class="flex min-w-0 flex-1 flex-col">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <p class="truncate font-display text-sm font-bold">{{ line.name }}</p>
                    <p class="truncate text-xs text-white/50">{{ line.detail }}</p>
                  </div>
                  <button
                    type="button"
                    class="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/40 transition hover:bg-white/10 hover:text-white"
                    :aria-label="`Remove ${line.name} (${line.detail})`"
                    @click="store.removeLine(line.key)"
                  >
                    <Trash2 class="h-4 w-4" />
                  </button>
                </div>
                <div class="mt-auto flex items-center justify-between pt-2">
                  <div class="flex items-center rounded-full ring-1 ring-white/15" role="group" :aria-label="`Quantity for ${line.name}`">
                    <button
                      type="button"
                      class="flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-white/10"
                      aria-label="Decrease quantity"
                      @click="store.setQty(line.key, line.qty - 1)"
                    >
                      <Minus class="h-3.5 w-3.5" />
                    </button>
                    <span class="tabular w-7 text-center text-sm font-semibold" aria-live="polite">{{ line.qty }}</span>
                    <button
                      type="button"
                      class="flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-white/10 disabled:opacity-30"
                      aria-label="Increase quantity"
                      :disabled="line.qty >= MAX_CART_QTY"
                      @click="store.setQty(line.key, line.qty + 1)"
                    >
                      <Plus class="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p class="tabular text-sm font-bold">{{ money.format(line.unitPrice * line.qty) }}</p>
                </div>
              </div>
            </li>
          </TransitionGroup>

          <footer class="border-t border-white/10 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5">
            <dl class="tabular space-y-1.5 text-sm">
              <div class="flex justify-between text-white/60">
                <dt>Subtotal</dt>
                <dd>{{ money.format(store.subtotal) }}</dd>
              </div>
              <div class="flex justify-between text-white/60">
                <dt>Shipping</dt>
                <dd>{{ shipping === 0 ? 'Free' : money.format(shipping) }}</dd>
              </div>
              <div class="flex justify-between pt-2 font-display text-lg font-extrabold">
                <dt>Total</dt>
                <dd>{{ money.format(total) }}</dd>
              </div>
            </dl>
            <p v-if="shipping > 0" class="mt-2 text-[11px] text-white/45">
              Add {{ money.format(50 - store.subtotal) }} more for free shipping.
            </p>
            <button
              type="button"
              class="pill mt-5 w-full border-2 border-[#E32934] bg-[#E32934] py-4 text-white hover:bg-[#F0323E]"
              :disabled="store.checkoutState === 'processing'"
              :aria-busy="store.checkoutState === 'processing'"
              @click="checkout"
            >
              <template v-if="store.checkoutState === 'processing'">
                <LoaderCircle class="h-4 w-4 animate-spin" /> Processing…
              </template>
              <template v-else>Checkout · {{ money.format(total) }}</template>
            </button>
          </footer>
        </template>
      </aside>
    </Transition>
  </Teleport>
</template>
