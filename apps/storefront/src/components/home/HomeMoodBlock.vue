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
            <button type="button" class="btn-secondary mood-swap" :disabled="controlsLocked || choices.length < 2" @click="swap">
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
            <RouterLink v-if="result !== 'idle' && attemptRoute" :to="attemptRoute" class="btn-primary mood-add" :data-phase="result === 'added' ? 'next' : 'recovery'">
              <ShoppingCart :size="17" aria-hidden="true" /> {{ result === 'added' ? 'Mở giỏ' : 'Kiểm tra giỏ' }}
            </RouterLink>
            <DopAsyncButton v-else-if="result==='idle'" class="btn-primary mood-add" :label="pending?'Đang thêm…':'Thêm 2 món'" :phase="pending?'pending':'idle'" :disabled="!canAdd" @click="addPair"/>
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
  padding-block: clamp(var(--space-4), 2.2vw, var(--space-7));
  margin: 0;
  color: var(--text-primary);
}
.mood-stage {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.55fr) minmax(0, .82fr);
  align-items: stretch;
  background: var(--bg-surface);
  border: 1px solid var(--cta-primary-hover);
  border-radius: var(--radius-md);
  box-shadow: var(--commerce-panel-shadow);
}
.mood-intro, .mood-summary {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: var(--space-3);
  min-inline-size: 0;
  padding: clamp(var(--space-4), 1.8vw, var(--space-7));
}
.mood-intro {
  align-items: flex-start;
  background: var(--cta-primary-hover);
  border-radius: var(--radius-md) 0 0 var(--radius-md);
  color: var(--text-on-brand);
}
.mood-kicker {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--badge-promo-text);
  background: var(--badge-promo-bg);
  border-radius: var(--radius-pill);
  padding: var(--space-1) var(--space-3);
  font: var(--font-extrabold) var(--text-kicker)/var(--leading-tight) var(--font-display);
  text-transform: uppercase;
  letter-spacing: var(--tracking-kicker);
  margin: 0;
}
.mood-intro h2 {
  margin: 0;
  color: var(--text-on-brand);
  font: italic var(--font-extrabold) var(--text-hero)/1.06 var(--font-display);
  letter-spacing: var(--tracking-tight);
  text-wrap: balance;
}
.mood-intro h2 span { color: var(--badge-promo-bg); }
.mood-sub, .mood-meta {
  color: var(--text-muted);
  font: var(--font-medium) var(--text-xs)/var(--leading-normal) var(--font-body);
  margin: 0;
}
.mood-sub { color: var(--text-on-brand); font-size: var(--text-sm); }
.mood-intents {
  display: grid;
  grid-template-columns: repeat(3,minmax(0,1fr));
  align-items: stretch;
  gap: var(--space-2);
  width: 100%;
}
.mood-intents button {
  min-height: calc(var(--btn-height-lg) + var(--space-2));
  min-width: 0;
  padding: var(--space-2) var(--space-1);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-1);
  background: transparent;
  border-radius: var(--radius-sm);
  border: 1px solid color-mix(in srgb, var(--text-on-brand) 46%, transparent);
  color: var(--text-on-brand);
  font: var(--font-bold) var(--text-xs)/var(--leading-tight) var(--font-body);
  text-align: center;
}
.mood-intents button:not(:disabled):hover {
  background: color-mix(in srgb, var(--text-on-brand) 16%, transparent);
}
.mood-intents button[aria-pressed="true"],
.mood-intents button[aria-pressed="true"]:not(:disabled):hover {
  background: var(--bg-surface);
  border-color: var(--bg-surface);
  color: var(--cta-primary-hover);
}
.mood-intents button[aria-pressed="true"] svg { stroke-width: 2.7px; }
.mood-budget {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: var(--space-2);
  align-items: center;
  max-inline-size: 100%;
  width: 100%;
}
.mood-budget-label {
  display:flex;
  gap:var(--space-1);
  align-items:center;
  font:var(--font-semibold) var(--text-xs)/var(--leading-snug) var(--font-body);
  color:var(--text-on-brand);
  white-space:nowrap;
}
.mood-budget-label svg { color:var(--badge-promo-bg); flex:none; }
.mood-pair {
  display: grid;
  grid-template-columns: minmax(0,1fr) var(--space-7) minmax(0,1fr);
  grid-template-rows: auto minmax(0,1fr);
  align-content: center;
  align-items: center;
  gap: var(--space-2);
  min-inline-size: 0;
  padding: clamp(var(--space-3),1.5vw,var(--space-6));
  background: var(--bg-subtle);
}
.mood-pair-head {
  grid-column: 1/-1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  min-width: 0;
}
.mood-pair-label { display: grid; gap: var(--space-1); min-width: 0; }
.mood-pair-label span {
  color: var(--cta-primary-hover);
  text-transform: uppercase;
  letter-spacing: var(--tracking-kicker);
  font: var(--font-bold) var(--text-kicker)/var(--leading-tight) var(--font-body);
}
.mood-pair-label strong {
  color: var(--text-primary);
  font: var(--font-extrabold) var(--text-lg)/var(--leading-tight) var(--font-display);
  letter-spacing: var(--tracking-tight);
}
.mood-item { min-inline-size: 0; align-self: stretch; }
.mood-plus {
  display: grid;
  place-items: center;
  align-self: center;
  width: var(--space-7);
  height: var(--space-7);
  border-radius: var(--radius-pill);
  background: var(--bg-surface);
  border: 1px solid var(--border-default);
  color: var(--text-primary);
}
.mood-empty {
  grid-column: 1/-1;
  text-align: center;
  color: var(--text-muted);
  font-size: var(--text-sm);
  margin: 0;
  line-height: var(--leading-normal);
  padding: var(--space-3);
}
.mood-summary {
  align-items: flex-start;
  border-inline-start: 1px dashed var(--border-default);
  border-radius: 0 var(--radius-md) var(--radius-md) 0;
}
.mood-destination {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-height: var(--space-7);
  padding: var(--space-1) var(--space-2);
  font: var(--font-bold) var(--text-xs)/var(--leading-tight) var(--font-body);
  color: var(--status-success-text);
  background: var(--status-success-bg);
  border-radius: var(--radius-pill);
}
.mood-total-label, .mood-remaining {
  font: var(--font-semibold) var(--text-xs)/var(--leading-snug) var(--font-body);
  color: var(--text-muted);
}
.mood-total {
  margin-block-start: calc(-1 * var(--space-2));
  color: var(--cta-primary-bg);
  font: var(--font-extrabold) var(--text-2xl)/var(--leading-tight) var(--font-display);
  letter-spacing: var(--tracking-tight);
  font-variant-numeric: tabular-nums;
}
.mood-allowance { display: grid; gap: var(--space-2); width: 100%; }
.mood-meter {
  block-size: 6px;
  inline-size: 100%;
  border-radius: var(--radius-pill);
  background: var(--bg-subtle);
  overflow: hidden;
}
.mood-meter span {
  display: block;
  block-size: 100%;
  border-radius: inherit;
  background: var(--status-success-text);
  transition: inline-size 180ms ease;
}
.mood-remaining b { color: var(--status-success-text); font-weight: var(--font-bold); }
.mood-actions { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-1); max-inline-size:100%; }
.mood-add, .mood-swap {
  min-height: var(--btn-height-md);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  font: var(--font-bold) var(--text-sm)/var(--leading-tight) var(--font-body);
  white-space: nowrap;
  text-decoration: none;
}
.mood-add {
  border-radius: var(--radius-sm);
  background: var(--cta-primary-bg);
  color: var(--cta-primary-text);
  padding-inline: var(--space-4);
}
.mood-add:hover:not(:disabled) { background: var(--cta-primary-hover); }
.mood-swap {
  padding-inline: var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--cta-secondary-bg);
  color: var(--cta-secondary-text);
  border: 1px solid var(--cta-secondary-border);
  flex: none;
}
.mood-swap:hover:not(:disabled) { border-color: var(--cta-primary-bg); background: var(--cta-secondary-hover); }
.mood-swap:disabled {
  cursor: not-allowed;
}
.mood-add:disabled, .mood-swap:disabled {
  color: var(--cta-disabled-text);
  background: var(--cta-disabled-bg);
  border-color: var(--border-subtle);
  cursor: not-allowed;
}
.mood-intents button:disabled { opacity: .65; cursor: not-allowed; }
.mood-notice { font-size:var(--text-xs); color:var(--text-secondary); margin:0; line-height:var(--leading-snug); }
.mood-notice a { color:var(--link-default); text-decoration:underline; }
.mood-notice a:hover { color:var(--link-hover); }
.mood-stage :is(a,button):focus-visible { outline:var(--focus-outline); outline-offset:2px; }
.mood-intro :is(a,button):focus-visible { outline-color:var(--badge-promo-bg); }
@media(prefers-reduced-motion: reduce) { .mood-meter span { transition:none; } }
@media(max-width:1100px) and (min-width:768px) {
  .mood-stage { grid-template-columns: minmax(0,1fr) minmax(0,1.4fr); }
  .mood-intro { border-radius:var(--radius-md) 0 0 0; }
  .mood-pair { border-radius:0 var(--radius-md) 0 0; }
  .mood-summary {
    grid-column:1/-1;
    border-inline-start:0;
    border-top:1px dashed var(--border-default);
    border-radius:0 0 var(--radius-md) var(--radius-md);
    flex-direction:row;
    align-items:center;
    flex-wrap:wrap;
  }
  .mood-total { margin-block-start:0; }
  .mood-allowance { flex:1 1 140px; }
}
@media(max-width:767px) {
  .home-mood { padding-block: var(--space-3) var(--space-4); }
  .mood-stage { grid-template-columns: minmax(0,1fr); }
  .mood-intro {
    border-radius:var(--radius-md) var(--radius-md) 0 0;
    padding:var(--space-3);
    gap:var(--space-2);
  }
  .mood-intro h2 { font-size:var(--text-xl); }
  .mood-intro h2 br { display:none; }
  .mood-kicker { font-size:var(--text-kicker); padding:var(--space-1) var(--space-2); letter-spacing:var(--tracking-kicker); }
  .mood-sub { display:none; }
  .mood-intents { gap:var(--space-1); }
  .mood-intents button {
    flex-direction:row;
    gap:var(--space-1);
    min-height:var(--btn-height-md);
    padding:var(--space-1);
  }
  .mood-intents button svg { width:15px;height:15px;flex:none; }
  .mood-pair { gap:var(--space-1); padding:var(--space-2); grid-template-columns:minmax(0,1fr) var(--space-6) minmax(0,1fr); }
  .mood-plus { width:var(--space-6);height:var(--space-6); }
  .mood-pair-label span { display:none; }
  .mood-summary {
    display:grid;
    grid-template-columns:minmax(0,1fr) auto;
    align-content:start;
    padding:var(--space-2) var(--space-3);
    gap:var(--space-1) var(--space-2);
    border-inline-start:0;
    border-top:1px dashed var(--border-default);
    border-radius:0 0 var(--radius-md) var(--radius-md);
  }
  .mood-destination { justify-self:start; grid-column:1; grid-row:1; }
  .mood-total-label { grid-column:2; grid-row:1; align-self:center; justify-self:end; text-align:end; }
  .mood-total { grid-column:1; grid-row:2; align-self:center; margin-block-start:0; font-size:var(--text-2xl); }
  .mood-actions { grid-column:2; grid-row:2; align-self:center; justify-self:end; }
  .mood-allowance { grid-column:1/-1; grid-row:3; gap:var(--space-1); }
  /* Keep notices in natural reading order after the total, with or without a pair. */
  .mood-notice, .mood-meta { grid-column:1/-1; overflow-wrap:anywhere; }
}
</style>
