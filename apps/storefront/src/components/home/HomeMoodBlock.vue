<script setup lang="ts">
import DopAsyncButton from "../common/DopAsyncButton.vue";
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { Sparkles, CupSoda, Soup, Cookie, Wallet, RefreshCw, ShoppingCart, UsersRound, Plus } from '@lucide/vue';
import { useBrowseBasket } from '../../composables/useBrowseBasket';
import { products, refreshProducts, loading, error } from '../../stores/catalog';
import { personalCartSession, personalCartStatus, refreshGuestCart, reloadRemoteCart } from '../../runtime/storefront';
import { activeGroup, groupFresh, refreshGroup } from '../../stores/groupShopping';
import * as customer from '../../services/customer';
import { readGuestCart } from '../../utils/guestCart';
import { formatMoney } from '../../utils/formatMoney';
import { addMoodPair, moodBudgets, moodIntents, selectMoodPairs, stillMatchesMoodPick, type MoodBudget, type MoodIntent, type MoodPair, type MoodPick } from '../../utils/homeMood';
import ProductCard from '../ProductCard.vue';
import DopSelect from '../common/DopSelect.vue';

const emit = defineEmits<{ 'shown-products': [ids: string[]] }>();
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
onBeforeUnmount(() => { alive = false; emit('shown-products', []); });

const choices = computed(() => selectMoodPairs(products, lines.value, intent.value, budget.value));
const selectedPair = computed(() => choices.value.find(p => p.key === selectedKey.value) ?? choices.value[0]);
const displayed = computed(() => attemptPair.value ?? selectedPair.value);
// Exclude what the shopper sees, including a review pair, rather than every candidate.
watch(displayed, pair => emit('shown-products', pair?.items.map(pick => pick.product.id) ?? []), { immediate: true });
const controlsLocked = computed(() => pending.value || result.value === 'review');
const canAdd = computed(() => !!selectedPair.value && !controlsLocked.value && result.value === 'idle' &&
  !blocked.value && !customer.busy.value && customer.sessionReady.value && !loading.value && !error.value &&
  (forGroup.value || personalCartStatus.value === 'ready'));
const budgetOptions = moodBudgets.map(value => ({ value, label: 'Tối đa ' + formatMoney(value) }));
const intentIcons = { pair: CupSoda, meal: Soup, sweet: Cookie } as const;
const budgetUsed = computed(() => Math.min(100, ((displayed.value?.total ?? 0) / budget.value) * 100));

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
          <p class="mood-kicker"><Sparkles :size="16" aria-hidden="true" /> DOP Mood</p>
          <h2 id="home-mood-heading">Giờ nghỉ này,<br /> <span>chọn gì ngon?</span></h2>
          <p class="mood-sub">Bạn chọn mood, DOP phối món vừa túi.</p>
          <div class="mood-intents" role="group" aria-label="Chọn nhu cầu">
            <button v-for="option in moodIntents" :key="option.id" type="button"
              :aria-pressed="intent === option.id" :disabled="controlsLocked"
              @click="selectIntent(option.id)">
              <component :is="intentIcons[option.id]" :size="19" aria-hidden="true" />
              {{ option.label }}
            </button>
          </div>
          <div class="mood-budget">
            <span class="mood-budget-label" aria-hidden="true"><Wallet :size="17" /> Ngân sách</span>
            <DopSelect :model-value="budget" :options="budgetOptions" label="Ngân sách" :show-label="false"
              variant="inverse" :disabled="controlsLocked" @change="selectBudget" />
          </div>
        </div>

        <div class="mood-pair" :aria-busy="loading || pending">
          <div class="mood-pair-head">
            <div class="mood-pair-label">
              <span>Gợi ý theo lựa chọn</span>
              <strong>Bộ đôi hợp mood</strong>
            </div>
            <button type="button" class="mood-swap" :disabled="controlsLocked || choices.length < 2" @click="swap">
              <RefreshCw :size="16" aria-hidden="true" /> Đổi món
            </button>
          </div>
          <template v-if="displayed">
            <template v-for="(pick, i) in displayed.items" :key="pick.product.id">
              <span v-if="i" class="mood-plus" aria-hidden="true"><Plus :size="16" /></span>
              <ProductCard class="mood-item" :product="pick.product"
                :detail-unit="pick.product.units?.find(unit => unit.id === pick.unitId)" preview-only />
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
          <div v-if="displayed" class="mood-allowance">
            <div class="mood-meter" role="progressbar" aria-label="Ngân sách tạm tính"
              :aria-valuemin="0" :aria-valuemax="budget" :aria-valuenow="displayed.total"
              :aria-valuetext="formatMoney(displayed.total) + ' / ' + formatMoney(budget)">
              <span :style="{ inlineSize: budgetUsed + '%' }"></span>
            </div>
            <span class="mood-remaining">Còn <b>{{ formatMoney(budget - displayed.total) }}</b> trong ngân sách</span>
          </div>
          <div class="mood-actions">
            <RouterLink v-if="result !== 'idle' && attemptRoute" :to="attemptRoute" class="mood-add" :data-phase="result === 'added' ? 'next' : 'recovery'">
              <ShoppingCart :size="17" aria-hidden="true" /> {{ result === 'added' ? 'Mở giỏ' : 'Kiểm tra giỏ' }}
            </RouterLink>
            <DopAsyncButton v-else-if="result==='idle'" class="mood-add" :label="pending?'Đang thêm…':'Thêm 2 món'" :phase="pending?'pending':'idle'" :disabled="!canAdd" @click="addPair"/>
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
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.55fr) minmax(0, .82fr);
  align-items: stretch;
  background: var(--commerce-paper);
  border: 1px solid var(--commerce-action-hover);
  border-radius: var(--commerce-panel-radius);
  box-shadow: var(--commerce-panel-shadow);
}
.mood-intro, .mood-summary {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
  min-inline-size: 0;
  padding: clamp(16px, 1.8vw, 28px);
}
.mood-intro {
  align-items: flex-start;
  background: var(--commerce-action-hover);
  border-radius: var(--commerce-panel-radius) 0 0 var(--commerce-panel-radius);
  color: var(--commerce-paper);
}
.mood-kicker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--commerce-action-hover);
  background: var(--commerce-promo-gold);
  border-radius: 999px;
  padding: 6px 11px;
  font: 850 var(--commerce-caption-size)/1.3 var(--font-heading);
  text-transform: uppercase;
  letter-spacing: .1em;
  margin: 0;
}
.mood-intro h2 {
  margin: 0;
  color: var(--commerce-paper);
  font: italic 900 clamp(1.75rem, 2.85vw, 2.85rem)/1.04 var(--font-heading);
  letter-spacing: -.045em;
  text-wrap: balance;
}
.mood-intro h2 span { color: var(--commerce-promo-gold); }
.mood-sub, .mood-meta {
  color: var(--commerce-muted);
  font: 500 var(--commerce-caption-size)/1.45 var(--font-body);
  margin: 0;
}
.mood-sub { color: var(--commerce-paper); font-size: var(--commerce-body-size); }
.mood-intents {
  display: grid;
  grid-template-columns: repeat(3,minmax(0,1fr));
  align-items: stretch;
  gap: 6px;
  width: 100%;
}
.mood-intents button {
  min-height: 58px;
  min-width: 0;
  padding: 7px 3px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  background: transparent;
  border-radius: var(--commerce-control-radius);
  border: 1px solid color-mix(in srgb, var(--commerce-paper) 44%, transparent);
  color: var(--commerce-paper);
  font: 700 var(--commerce-caption-size)/1.25 var(--font-body);
  text-align: center;
}
.mood-intents button:not(:disabled):hover {
  background: color-mix(in srgb, var(--commerce-paper) 15%, transparent);
}
.mood-intents button[aria-pressed="true"],
.mood-intents button[aria-pressed="true"]:not(:disabled):hover {
  background: var(--commerce-paper);
  border-color: var(--commerce-paper);
  color: var(--commerce-action-hover);
}
.mood-intents button[aria-pressed="true"] svg { stroke-width: 2.7px; }
.mood-budget {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 8px;
  align-items: center;
  max-inline-size: 100%;
  width: 100%;
}
.mood-budget-label {
  display:flex;
  gap:5px;
  align-items:center;
  font:650 var(--commerce-caption-size)/1.35 var(--font-body);
  color:var(--commerce-paper);
  white-space:nowrap;
}
.mood-budget-label svg { color:var(--commerce-promo-gold); flex:none; }
.mood-pair {
  display: grid;
  grid-template-columns: minmax(0,1fr) 28px minmax(0,1fr);
  grid-template-rows: auto minmax(0,1fr);
  align-content: center;
  align-items: center;
  gap: 10px;
  min-inline-size: 0;
  padding: clamp(12px,1.5vw,22px);
  background: var(--commerce-promo-warm);
}
.mood-pair-head {
  grid-column: 1/-1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.mood-pair-label { display: grid; gap: 3px; min-width: 0; }
.mood-pair-label span {
  color: var(--commerce-action-hover);
  text-transform: uppercase;
  letter-spacing: .07em;
  font: 750 var(--commerce-caption-size)/1.2 var(--font-body);
}
.mood-pair-label strong {
  font: 800 clamp(17px,1.6vw,24px)/1.25 var(--font-heading);
  letter-spacing: -.025em;
}
.mood-item { min-inline-size: 0; align-self: stretch; }
.mood-plus {
  display: grid;
  place-items: center;
  align-self: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--commerce-action);
  color: var(--commerce-paper);
}
.mood-empty {
  grid-column: 1/-1;
  text-align: center;
  color: var(--commerce-muted);
  font-size: var(--commerce-body-size);
  margin: 0;
  line-height: 1.5;
  padding: 12px;
}
.mood-summary {
  align-items: flex-start;
  border-inline-start: 1px dashed var(--commerce-action-hover);
  border-radius: 0 var(--commerce-panel-radius) var(--commerce-panel-radius) 0;
}
.mood-destination {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 26px;
  padding: 4px 9px;
  font: 700 var(--commerce-caption-size)/1.2 var(--font-body);
  color: var(--commerce-success);
  background: var(--commerce-success-bg);
  border-radius: 999px;
}
.mood-total-label, .mood-remaining {
  font: 650 var(--commerce-caption-size)/1.4 var(--font-body);
  color: var(--commerce-muted);
}
.mood-total {
  margin-block-start:-7px;
  color: var(--commerce-action-hover);
  font: 800 clamp(20px,3.1vw,28px)/1.2 var(--font-heading);
  letter-spacing: -.045em;
}
.mood-allowance { display: grid; gap: 6px; width: 100%; }
.mood-meter {
  block-size: 6px;
  inline-size: 100%;
  border-radius: 999px;
  background: var(--commerce-neutral);
  overflow: hidden;
}
.mood-meter span {
  display: block;
  block-size: 100%;
  border-radius: inherit;
  background: var(--commerce-success);
  transition: inline-size 180ms ease;
}
.mood-remaining b { color: var(--commerce-success); font-weight: 700; }
.mood-actions { display:flex; flex-wrap:wrap; align-items:center; gap:4px; max-inline-size:100%; }
.mood-add, .mood-swap {
  min-height: var(--commerce-touch);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font: 750 var(--commerce-caption-size)/1.3 var(--font-body);
  white-space: nowrap;
}
.mood-add {
  border-radius: var(--commerce-control-radius);
  background: var(--commerce-action);
  color: var(--commerce-paper);
  padding-inline: 15px;
}
.mood-add:hover:not(:disabled) { background: var(--commerce-action-hover); }
.mood-swap {
  padding-inline: 10px;
  border-radius: var(--commerce-control-radius);
  background: var(--commerce-paper);
  color: var(--commerce-action-hover);
  border: 1px solid var(--commerce-line);
  flex: none;
}
.mood-swap:hover:not(:disabled) { border-color: var(--commerce-action); background: var(--commerce-action-soft); }
.mood-swap:disabled {
  cursor: not-allowed;
}
.mood-add:disabled, .mood-swap:disabled {
  color: var(--commerce-disabled-ink);
  background: var(--commerce-disabled-bg);
  cursor: not-allowed;
}
.mood-intents button:disabled { opacity: .65; cursor: not-allowed; }
.mood-notice { font-size:var(--commerce-caption-size); color:var(--commerce-muted); margin:0; line-height:1.4; }
.mood-notice a { color:var(--commerce-action-hover); text-decoration:underline; }
.mood-stage :is(a,button):focus-visible { outline:2px solid var(--commerce-focus); outline-offset:2px; }
.mood-intro :is(a,button):focus-visible { outline-color:var(--commerce-promo-gold); }
@media(prefers-reduced-motion: reduce) { .mood-meter span { transition:none; } }
@media(max-width:1100px) and (min-width:768px) {
  .mood-stage { grid-template-columns: minmax(0,1fr) minmax(0,1.4fr); }
  .mood-intro { border-radius:var(--commerce-panel-radius) 0 0 0; }
  .mood-pair { border-radius:0 var(--commerce-panel-radius) 0 0; }
  .mood-summary {
    grid-column:1/-1;
    border-inline-start:0;
    border-top:1px dashed var(--commerce-action-hover);
    border-radius:0 0 var(--commerce-panel-radius) var(--commerce-panel-radius);
    flex-direction:row;
    align-items:center;
    flex-wrap:wrap;
  }
  .mood-total { margin-block-start:0; }
  .mood-allowance { flex:1 1 140px; }
}
@media(max-width:767px) {
  .home-mood { padding-block: 14px 18px; }
  .mood-stage { grid-template-columns: minmax(0,1fr); }
  .mood-intro {
    border-radius:var(--commerce-panel-radius) var(--commerce-panel-radius) 0 0;
    padding:10px 12px;
    gap:6px;
  }
  .mood-intro h2 { font-size:clamp(20px,6vw,24px); }
  .mood-intro h2 br { display:none; }
  .mood-kicker { font-size:11px; padding:3px 9px; letter-spacing:.05em; }
  .mood-sub { display:none; }
  .mood-intents { gap:5px; }
  .mood-intents button {
    flex-direction:row;
    gap:5px;
    min-height:44px;
    padding:6px 3px;
  }
  .mood-intents button svg { width:15px;height:15px;flex:none; }
  .mood-pair { gap:5px; padding:8px; grid-template-columns:minmax(0,1fr) 24px minmax(0,1fr); }
  .mood-plus { width:24px;height:24px; }
  .mood-pair-label span { display:none; }
  .mood-summary {
    display:grid;
    grid-template-columns:minmax(0,1fr) auto;
    align-content:start;
    padding:9px 12px;
    gap:4px 8px;
    border-inline-start:0;
    border-top:1px dashed var(--commerce-action-hover);
    border-radius:0 0 var(--commerce-panel-radius) var(--commerce-panel-radius);
  }
  .mood-destination { justify-self:start; grid-column:1; grid-row:1; }
  .mood-total-label { grid-column:2; grid-row:1; align-self:center; justify-self:end; text-align:end; }
  .mood-total { grid-column:1; grid-row:2; align-self:center; margin-block-start:0; font-size:1.8rem; }
  .mood-actions { grid-column:2; grid-row:2; align-self:center; justify-self:end; }
  .mood-allowance { grid-column:1/-1; grid-row:3; gap:3px; }
  /* Keep notices in natural reading order after the total, with or without a pair. */
  .mood-notice, .mood-meta { grid-column:1/-1; overflow-wrap:anywhere; }
}
</style>
