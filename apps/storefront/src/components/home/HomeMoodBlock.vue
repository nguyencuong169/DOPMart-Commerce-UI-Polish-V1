<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { ArrowRight, ShoppingCart, UsersRound, Plus } from '@lucide/vue';
import { useBrowseBasket } from '../../composables/useBrowseBasket';
import { products, refreshProducts, loading, error } from '../../stores/catalog';
import { personalCartSession, personalCartStatus, refreshGuestCart, reloadRemoteCart } from '../../runtime/storefront';
import { activeGroup, groupFresh, refreshGroup } from '../../stores/groupShopping';
import * as customer from '../../services/customer';
import { readGuestCart } from '../../utils/guestCart';
import { formatMoney } from '../../utils/formatMoney';
import { homeUnitDetailLink, smallestHomeUnit } from '../../utils/homeSaleUnit';
import { addMoodPair, moodBudgets, moodIntents, selectMoodPairs, stillMatchesMoodPick, type MoodBudget, type MoodIntent, type MoodPair, type MoodPick } from '../../utils/homeMood';
import ProductArtworkImage from '../common/ProductArtworkImage.vue';
import { productFloorStyle } from '../../utils/productFloor';
import DopSelect from '../common/DopSelect.vue';

const { lines, route, blocked, target, add, forGroup } = useBrowseBasket();
const intent = ref<MoodIntent>('pair');
const budget = ref<MoodBudget>(30000);
const selectedKey = ref('');
const pending = ref(false);
const result = ref<'idle' | 'added' | 'review'>('idle');
const notice = ref('');
const attemptPair = ref<MoodPair>();
// A review must refer to the basket that received the attempted writes, not the
// currently selected browse basket. Never expose a previous account's room.
const attemptBasket = ref<{ code: string; connected: boolean; session: number; cartSession: number; owner: string }>();
const attemptSessionMatches = computed(() => {
  const basket = attemptBasket.value;
  return !!basket && customer.connected.value === basket.connected &&
    customer.sessionRevision() === basket.session && personalCartSession() === basket.cartSession &&
    (!basket.connected || (!!basket.owner && customer.checkoutOwner.value === basket.owner));
});
const attemptRoute = computed(() => {
  const basket = attemptBasket.value;
  if (!basket || !attemptSessionMatches.value) return null;
  if (!basket.code) return '/cart';
  const group = activeGroup.value;
  return groupFresh.value && group?.inviteCode === basket.code && group.isMember
    ? { name: 'group-order', params: { code: basket.code } } : null;
});
const displayedGroup = computed(() => attemptBasket.value ? !!attemptBasket.value.code : forGroup.value);
let alive = true;
onBeforeUnmount(() => { alive = false; });

const choices = computed(() => selectMoodPairs(products, lines.value, intent.value, budget.value));
const selectedPair = computed(() => choices.value.find(p => p.key === selectedKey.value) ?? choices.value[0]);
const displayed = computed(() => attemptPair.value ?? selectedPair.value);
const controlsLocked = computed(() => pending.value || result.value === 'review');
const canAdd = computed(() => !!selectedPair.value && !controlsLocked.value && result.value === 'idle' &&
  !blocked.value && !customer.busy.value && customer.sessionReady.value && !loading.value && !error.value &&
  (forGroup.value || personalCartStatus.value === 'ready'));
const budgetOptions = moodBudgets.map(value => ({ value, label: 'Tối đa ' + formatMoney(value) }));

function resetResult() {
  result.value = 'idle'; notice.value = ''; attemptPair.value = undefined; attemptBasket.value = undefined;
}
function selectIntent(next: MoodIntent) {
  if (controlsLocked.value || intent.value === next) return;
  intent.value = next; selectedKey.value = ''; resetResult();
}
function selectBudget(next: string | number) {
  if (controlsLocked.value || !moodBudgets.some(value => value === next)) return;
  budget.value = next as MoodBudget; selectedKey.value = ''; resetResult();
}
function swap() {
  if (controlsLocked.value || choices.value.length < 2) return;
  const index = choices.value.findIndex(p => p.key === displayed.value?.key);
  selectedKey.value = choices.value[(index + 1) % choices.value.length]!.key;
  resetResult();
}
function quantity(pick: MoodPick, basket = lines.value) {
  return basket.find(line => (line.productId ?? line.id.split(':')[0]) === pick.product.id &&
    (line.unitId ?? '') === pick.unitId)?.qty ?? 0;
}
function pickRoute(pick: MoodPick) {
  return homeUnitDetailLink(pick.product.id, smallestHomeUnit(pick.product));
}

async function addPair() {
  if (!canAdd.value || !selectedPair.value) return;
  const pair = selectedPair.value, destination = target.value;
  const session = customer.sessionRevision(), cartSession = personalCartSession(), connected = customer.connected.value;
  const sameContext = () => alive && target.value === destination && session === customer.sessionRevision() &&
    cartSession === personalCartSession() && connected === customer.connected.value;
  // A user who navigates, switches account, room or cart during either request
  // never has a second item silently written to a different basket.
  pending.value = true; attemptPair.value = pair; notice.value = '';
  attemptBasket.value = { code: destination, connected, session, cartSession, owner: customer.checkoutOwner.value };
  try {
    const outcome = await addMoodPair(pair, {
      async prepare(index) {
        if (!sameContext() || blocked.value || customer.busy.value) return false;
        if (destination) await refreshGroup(destination);
        else if (connected) await reloadRemoteCart();
        else refreshGuestCart();
        await refreshProducts();
        return sameContext() && !blocked.value && !customer.busy.value && !error.value &&
          (forGroup.value || personalCartStatus.value === 'ready') &&
          pair.items.every((pick,j) => stillMatchesMoodPick(pick, products, lines.value, j >= index));
      },
      async add(pick) {
        if (!sameContext()) return false;
        const prior = quantity(pick);
        // Existing per-SKU actions handle exact sale units, authoritative cart
        // refresh, group quantity conflicts, and stock/price safeguards.
        if (!await add(pick.product.id, 1, pick.unitId || undefined, destination) || !sameContext()) return false;
        // Guest action can report success despite a failed storage write;
        // do not claim success or add the second item without read-back.
        if (!connected && !destination) {
          let saved: ReturnType<typeof readGuestCart>;
          try { saved = readGuestCart(localStorage); } catch { return false; }
          return quantity(pick, saved) === prior + 1;
        }
        return quantity(pick) === prior + 1 && (!destination || !blocked.value);
      },
    });
    if (!alive) return;
    if (!sameContext()) {
      result.value = 'review'; notice.value = 'Giỏ hàng đã thay đổi. Kiểm tra giỏ trước khi tiếp tục.';
    } else if (outcome.confirmed === 2 && !outcome.review) {
      result.value = 'added'; notice.value = 'Đã thêm 2 món vào giỏ.';
    } else if (outcome.review) {
      result.value = 'review';
      notice.value = outcome.confirmed
        ? 'Đã xác nhận thêm 1 món. Món còn lại chưa được xác nhận. Kiểm tra giỏ trước khi tiếp tục.'
        : 'Chưa xác nhận được thay đổi. Kiểm tra giỏ trước khi tiếp tục.';
    } else {
      attemptPair.value = undefined; attemptBasket.value = undefined;
      notice.value = 'Giá, tồn kho hoặc giỏ hàng đã thay đổi. Hãy xem gợi ý mới trước khi thêm.';
    }
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <section id="home-mood" class="section-block home-mood" aria-labelledby="home-mood-heading">
    <div class="container">
      <div class="mood-stage">
        <div class="mood-intro">
          <p class="mood-kicker">DOP Mood</p>
          <h2 id="home-mood-heading">Giờ nghỉ này,<br /> chọn gì ngon?</h2>
          <p class="mood-sub">Chọn nhu cầu, giới hạn chi tiêu. DOP gợi ý món đang có tại DOP Mart.</p>
          <div class="mood-intents" role="group" aria-label="Chọn nhu cầu">
            <button v-for="option in moodIntents" :key="option.id" type="button"
              :aria-pressed="intent === option.id" :disabled="controlsLocked"
              @click="selectIntent(option.id)">{{ option.label }}</button>
          </div>
          <div class="mood-budget">
            <DopSelect :model-value="budget" :options="budgetOptions" label="Ngân sách" :disabled="controlsLocked"
              @change="selectBudget" />
          </div>
        </div>

        <div class="mood-pair" :aria-busy="loading || pending">
          <template v-if="displayed">
            <template v-for="(pick, i) in displayed.items" :key="pick.product.id">
              <span v-if="i" class="mood-plus" aria-hidden="true"><Plus :size="16" /></span>
              <div class="mood-item">
                <RouterLink :to="pickRoute(pick)" class="mood-art" :class="{ 'has-product-floor': productFloorStyle(pick.product.imagePath) }" :style="productFloorStyle(pick.product.imagePath)" :aria-label="'Xem ' + pick.product.name">
                  <ProductArtworkImage :product="pick.product" alt="" responsive-sizes="(max-width: 767px) 42vw, 200px" />
                </RouterLink>
                <RouterLink :to="pickRoute(pick)" class="mood-name">{{ pick.product.name }}</RouterLink>
                <span class="mood-unit">{{ pick.product.unit }}</span>
                <strong class="mood-price">{{ formatMoney(pick.price) }}</strong>
              </div>
            </template>
          </template>
          <p v-else class="mood-empty" role="status">
            {{ loading ? 'Đang tải gợi ý…' : error ? 'Chưa tải được gợi ý. Vui lòng thử lại khi có kết nối.' : 'Chưa có cặp món phù hợp. Thử nhu cầu khác hoặc tăng ngân sách.' }}
          </p>
        </div>

        <div class="mood-summary">
          <span class="mood-destination">
            <UsersRound v-if="displayedGroup" :size="14" aria-hidden="true" />
            <ShoppingCart v-else :size="14" aria-hidden="true" />
            {{ displayedGroup ? 'Giỏ nhóm' : 'Giỏ cá nhân' }}
          </span>
          <span class="mood-total-label">{{ displayed ? '2 món · tạm tính' : 'Chưa chọn món' }}</span>
          <strong class="mood-total">{{ displayed ? formatMoney(displayed.total) : '—' }}</strong>
          <span v-if="displayed" class="mood-remaining">Còn {{ formatMoney(budget - displayed.total) }} trong ngân sách</span>
          <div class="mood-actions">
            <RouterLink v-if="result !== 'idle' && attemptRoute" :to="attemptRoute" class="mood-add">
              <ShoppingCart :size="17" aria-hidden="true" /> {{ result === 'added' ? 'Mở giỏ' : 'Kiểm tra giỏ' }}
            </RouterLink>
            <button v-else-if="result === 'idle'" type="button" class="mood-add" :disabled="!canAdd" @click="addPair">
              <ShoppingCart :size="17" aria-hidden="true" /> {{ pending ? 'Đang thêm…' : 'Thêm 2 món' }}
            </button>
            <button type="button" class="mood-swap" :disabled="controlsLocked || choices.length < 2" @click="swap">
              Đổi món <ArrowRight :size="14" aria-hidden="true" />
            </button>
          </div>
          <p v-if="notice" class="mood-notice" role="status">
            {{ notice }}
            <template v-if="result !== 'idle' && !attemptRoute"> Không thể mở giỏ ban đầu. Kiểm tra lại tài khoản và quyền truy cập giỏ trước khi mua tiếp.</template>
          </p>
          <p v-else-if="blocked || (!forGroup && personalCartStatus === 'stale')" class="mood-notice" role="status">
            Giỏ hàng chưa sẵn sàng. <RouterLink :to="route">Kiểm tra giỏ</RouterLink>.
          </p>
          <p class="mood-meta">Mua lẻ theo ngân sách · không phải combo</p>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.home-mood {
  background: var(--home-waterfall-gold);
  padding-block: clamp(16px, 2.2vw, 26px);
  margin: 0;
  color: var(--commerce-ink);
}
.mood-stage {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.45fr) minmax(0, .83fr);
  background: var(--commerce-paper);
  border: 1px solid color-mix(in srgb, var(--commerce-line) 86%, var(--commerce-action));
  border-radius: var(--commerce-panel-radius);
}
.mood-intro, .mood-summary { display:flex; flex-direction:column; justify-content:center; gap: 9px; min-inline-size:0; padding: clamp(16px, 1.7vw, 24px); }
.mood-intro {
  background: color-mix(in srgb, var(--commerce-action) 7%, var(--commerce-paper));
  border-radius: var(--commerce-panel-radius) 0 0 var(--commerce-panel-radius);
}
.mood-kicker { font-weight: 850; text-transform: uppercase; letter-spacing: .07em; font-size: 12px; color: var(--commerce-action); margin: 0; }
.mood-intro h2 { color: var(--commerce-action-hover); font: 900 italic clamp(1.65rem, 2.5vw, 2.4rem)/1.13 var(--font-heading); letter-spacing: -.035em; margin: 0; }
.mood-sub, .mood-meta { color: var(--commerce-muted); font-size: 12px; line-height:1.45; margin:0; }
.mood-intents { display: flex; flex-wrap: wrap; gap: 5px; }
.mood-intents button { min-height: 44px; padding-inline: 11px; border-radius: 999px; border: 1px solid var(--commerce-line); background:var(--commerce-paper); color:var(--commerce-ink); font-size: 12px; font-weight: 700; }
.mood-intents button[aria-pressed="true"] { background:var(--commerce-action); border-color:var(--commerce-action); color:var(--commerce-paper); }
.mood-budget { align-self:flex-start; max-inline-size:100%; }
.mood-pair { display:grid; grid-template-columns:minmax(0,1fr) 26px minmax(0,1fr); align-items:center; gap:8px; min-inline-size:0; padding:16px; background:color-mix(in srgb, var(--commerce-promo-gold) 12%, var(--commerce-paper)); }
.mood-item { align-self:stretch; display:grid; grid-template-rows:150px auto auto auto; align-content:start; justify-items:center; text-align:center; gap:4px; min-width:0; }
.mood-art { display:grid; place-items:center; position:relative; isolation:isolate; width:100%; height:150px; min-width:0; overflow:hidden; }
.mood-art :deep(img), .mood-art :deep(.artwork-empty) { display:block; min-width:0; min-height:0; margin:0; object-fit:contain; }
.mood-art:not(.has-product-floor) :deep(img), .mood-art :deep(.artwork-empty) { position:absolute; inset:0; width:100%; height:100%; max-width:100%; max-height:100%; }
.mood-art :deep(.artwork-empty) { display:grid; place-items:center; }
.mood-name { font-size:13px; line-height:1.3; font-weight:700; color: var(--commerce-ink); overflow-wrap:anywhere; }
.mood-unit { color:var(--commerce-muted); font-size:12px; line-height:1.3; }
.mood-price { color: var(--commerce-action-hover); font-size:16px; font-weight:800; line-height:1.3; font-variant-numeric:tabular-nums; }
.mood-plus { display:grid; place-items:center; align-self:center; width:26px; height:26px; background:var(--commerce-paper); border:1px solid var(--commerce-line); border-radius:50%; color:var(--commerce-action-hover); }
.mood-empty { grid-column:1/-1; text-align:center; color:var(--commerce-muted); font-size:14px; margin:0; line-height:1.5; padding:12px; }
.mood-summary { align-items:flex-start; border-inline-start:1px dashed var(--commerce-line); border-radius:0 var(--commerce-panel-radius) var(--commerce-panel-radius) 0; }
.mood-destination { min-height: 25px; display:inline-flex; align-items:center; gap:5px; padding:4px 9px; font-size:12px; font-weight:700; color:var(--commerce-success); background:var(--commerce-success-bg); border-radius:999px; }
.mood-total-label, .mood-remaining { font-size:12px; font-weight:650; color:var(--commerce-muted); line-height:1.4; }
.mood-total { color:var(--commerce-action-hover); font:900 clamp(1.65rem,2.6vw,2.45rem)/1.1 var(--font-heading); letter-spacing:-.045em; }
.mood-remaining { color:var(--commerce-success); }
.mood-actions { display:flex; flex-wrap:wrap; align-items:center; gap:4px; max-inline-size:100%; }
.mood-add, .mood-swap { min-height:44px; display:inline-flex; align-items:center; justify-content:center; gap:5px; font-size:12px; font-weight:750; white-space:nowrap; }
.mood-add { border-radius:999px; background:var(--commerce-action); color:var(--commerce-paper); padding-inline:13px; }
.mood-swap { color:var(--commerce-action-hover); padding-inline:5px; }
.mood-add:hover { background:var(--commerce-action-hover); }
.mood-add:disabled, .mood-swap:disabled, .mood-intents button:disabled { opacity:.57; cursor:not-allowed; }
.mood-notice { font-size:12px; color:var(--commerce-muted); margin:0; line-height:1.4; }
.mood-notice a { color:var(--commerce-action-hover); text-decoration:underline; }
.mood-stage :is(a,button):focus-visible { outline:2px solid var(--commerce-focus); outline-offset:2px; }
@media(max-width:1080px) and (min-width:768px) {
  .mood-stage { grid-template-columns: minmax(0,1fr) minmax(0,1.2fr); }
  .mood-summary { grid-column:1/-1; border-inline-start:0; border-top:1px dashed var(--commerce-line); flex-direction:row; align-items:center; flex-wrap:wrap; }
}
@media(max-width:767px) {
  .home-mood { padding-block: 14px 18px; }
  .mood-stage { grid-template-columns: minmax(0,1fr); }
  .mood-intro { border-radius:var(--commerce-panel-radius) var(--commerce-panel-radius) 0 0; gap:6px; }
  .mood-intro, .mood-summary { padding:12px; }
  .mood-intro h2 { font-size:clamp(1.4rem,6vw,1.75rem); }
  .mood-intro h2 br { display:none; }
  .mood-sub, .mood-meta { font-size:12px; }
  .mood-intents { gap:4px; }
  .mood-intents button { padding-inline:9px; }
  .mood-budget { width:auto; }
  .mood-pair { gap:4px; padding:12px; }
  .mood-art { min-height:92px; height:clamp(100px,32vw,138px); }
  .mood-item { grid-template-rows:clamp(100px,32vw,138px) auto auto auto; }
  .mood-name { font-size:12px; }
  .mood-summary { display:grid; grid-template-columns:minmax(0,1fr) auto; grid-template-rows:auto; align-content:start; gap:5px 8px; border-inline-start:0; border-top:1px dashed var(--commerce-line); border-radius:0 0 var(--commerce-panel-radius) var(--commerce-panel-radius); }
  .mood-destination { justify-self:start; grid-column:1/-1; }
  .mood-total-label, .mood-total, .mood-remaining { grid-column:1; }
  .mood-actions { flex-direction:column; align-items:stretch; grid-column:2; grid-row:2/5; }
  .mood-meta, .mood-notice { grid-column:1/-1; }
  .mood-total { font-size:1.75rem; }
}
</style>
