<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { ArrowRight, UsersRound, ShoppingCart, Check, LoaderCircle } from '@lucide/vue';
import * as customer from '../../services/customer';
import { actions } from '../../runtime/storefront';
import { products } from '../../stores/catalog';
import { getProductArtwork } from '../../utils/productArtwork';
import { productThumbnailSrcset } from '../../../../product-artwork-variants';
import { smallestHomeUnit, homeUnitDisplay, homeUnitDetailLink } from '../../utils/homeSaleUnit';
import { stockLimit } from '../../utils/guestCart';
import { resolveCardPriceUnit } from '../../utils/productCardDisplay';
import { groupCartEntry, groupCreateNotice, parseGroupInvite, type CreatedGroup } from '../../utils/groupLifecycle';
import { createGroupWithRecovery, pendingGroupCreate } from '../../utils/groupCreation';
import { formatMoney } from '../../utils/formatMoney';
import { pickGroupProducts } from '../../utils/groupPicks';
import DopSelect from '../common/DopSelect.vue';
import { useBrowseBasket } from '../../composables/useBrowseBasket';
import { purchasePlan } from '../../utils/productPurchase';
import { useTransientConfirmation } from '../../composables/useTransientConfirmation';
import { productFloorStyle } from '../../utils/productFloor';
import { productPhotoSize } from '../../../../product-photo-size';

// Ids of the products already on the page's shelves, so the suggestions here are new to the shopper.
const props = defineProps<{ excludeIds?: readonly string[]; smallestUnit?: boolean }>();
const router = useRouter();
const duration = ref(30);
const durationOptions = [
  { value: 15, label: 'Mở 15 phút' },
  { value: 30, label: 'Mở 30 phút' },
  { value: 60, label: 'Mở 60 phút' },
];
const busy = ref(false);
const pendingCreate = ref(false);
function refreshPending(owner = customer.checkoutOwner.value) {
  const pending = pendingGroupCreate(owner);
  pendingCreate.value = Boolean(pending);
  duration.value = pending?.durationMinutes ?? 30;
}
watch(customer.checkoutOwner, refreshPending, { immediate: true });
const showInviteInput = ref(false);
const inviteCode = ref('');
const inviteError = ref('');
const inviteInputRef = ref<HTMLInputElement | null>(null);

async function toggleInviteInput() {
  showInviteInput.value = !showInviteInput.value;
  inviteError.value = '';
  if (showInviteInput.value) {
    await nextTick();
    inviteInputRef.value?.focus({ preventScroll: true });
    inviteInputRef.value?.scrollIntoView({ block: 'nearest' });
  }
}

async function handleCreateGroup() {
  if (busy.value) return;
  if (!customer.remote) {
    actions.showToast('Đặt nhóm cần kết nối API và tài khoản khách hàng.', 'error');
    return;
  }
  if (!customer.connected.value) {
    actions.showToast('Đăng nhập để mở phòng đặt đơn nhóm cùng đồng nghiệp.');
    void router.push({ name: 'login', query: { redirect: groupCartEntry } });
    return;
  }
  busy.value = true;
  try {
    const group = await createGroupWithRecovery<CreatedGroup>({ name: 'Đơn nhóm DOP Mart', durationMinutes: duration.value });
    pendingCreate.value = false;
    await router.push({ name: 'group-order', params: { code: group.inviteCode } });
    const notice = groupCreateNotice(group);
    if (notice) actions.showToast(notice);
  } catch {
    refreshPending();
    actions.showToast('Chưa xác nhận được nhóm. Bấm Tạo nhóm để kiểm tra lại.', 'error');
  } finally {
    busy.value = false;
  }
}

function handleJoinByCode() {
  const code = parseGroupInvite(inviteCode.value);
  if (!code) {
    inviteError.value = 'Nhập mã mời hợp lệ hoặc dán link phòng nhóm.';
    inviteInputRef.value?.focus({ preventScroll: true });
    return;
  }
  inviteError.value = '';
  void router.push({ name: 'group-order', params: { code } });
}

const failedImages = ref(new Set<string>());
const failedVariants = ref(new Set<string>());
function imageVariants(product: (typeof products)[number]) {
 const source=imageFor(product);
 return failedVariants.value.has(source)?undefined:productThumbnailSrcset(source);
}
function imageFailed(product: (typeof products)[number]) {
 const source=imageFor(product);
 if(imageVariants(product))failedVariants.value.add(source);else failedImages.value.add(source);
}
function unitFor(product: (typeof products)[number]) {
  return props.smallestUnit ? smallestHomeUnit(product) : undefined;
}
function displayFor(product: (typeof products)[number]) {
  const unit = unitFor(product);
  return unit ? homeUnitDisplay(product, unit) : product;
}
function imageFor(product: (typeof products)[number]) {
  return getProductArtwork(displayFor(product));
}
const isV1 = __STOREFRONT_DESIGN__ === 'v1';
const { lines, blocked, forGroup, add, target } = useBrowseBasket();
const pendingPick = ref('');
const confirmedPick = ref('');
const { confirmed, confirm, clear } = useTransientConfirmation();
function quickPlan(product: (typeof products)[number]) {
  return purchasePlan(product, lines.value, 1, unitFor(product));
}
function canQuickAdd(product: (typeof products)[number]) {
  return !blocked.value && !pendingPick.value && product.partnerStore?.isOpenNow !== false && quickPlan(product).canAdd;
}
async function quickAdd(product: (typeof products)[number]) {
  if (!canQuickAdd(product)) return;
  const id = product.id, unit = unitFor(product)?.id, basket = target.value;
  clear(); pendingPick.value = id;
  try {
    if (await add(id, 1, unit, basket) && target.value === basket) {
      confirmedPick.value = id;
      confirm();
    }
  } finally { pendingPick.value = ''; }
}
const groupPicks = computed(() => {
  const available = products.filter(product =>
    product.category !== 'combo' && stockLimit(product, unitFor(product)?.multiplier) > 0 &&
    imageFor(product) && !failedImages.value.has(imageFor(product)),
  );
  return pickGroupProducts(available, new Set(props.excludeIds ?? []));
});
</script>

<template>
  <section
    id="group-order-banner"
    class="section-block group-banner-section"
    aria-labelledby="group-banner-heading"
  >
    <div class="container" data-reveal>
      <div class="home-banner group-banner-card" :class="{ 'group-banner-card--compact': !groupPicks.length }">
        <div class="group-banner-copy">
          <h2 id="group-banner-heading" class="home-banner-title">Đặt nhóm,<span>cả team chọn!</span></h2>
          <p class="home-banner-description">
            Tạo nhóm, gửi link cho đồng nghiệp chọn món. DOP Mart giao chung một đơn đến văn phòng.
          </p>

          <div class="group-banner-actions">
            <div class="group-duration-field">
              <DopSelect
                :model-value="duration"
                :options="durationOptions"
                label="Thời gian mở nhóm"
                :show-label="false"
                size="lg"
                variant="inverse"
                :disabled="busy || pendingCreate"
                @change="duration = Number($event)"
              />
            </div>

            <button
              type="button"
              class="home-banner-button home-banner-button--primary group-banner-cta"
              :disabled="busy"
              @click="handleCreateGroup"
            >
              <UsersRound :size="18" aria-hidden="true" />
              <span>{{ busy ? 'Đang tạo phòng…' : 'Tạo nhóm' }}</span>
              <ArrowRight :size="17" aria-hidden="true" />
            </button>

            <button
              type="button"
              class="home-banner-link group-invite-toggle"
              :aria-expanded="showInviteInput"
              aria-controls="home-group-invite-form"
              @click="toggleInviteInput"
            >
              {{ showInviteInput ? 'Đóng nhập mã' : 'Nhập mã mời' }}
            </button>
          </div>

          <form
            v-if="showInviteInput"
            id="home-group-invite-form"
            class="group-invite-form"
            novalidate
            @submit.prevent="handleJoinByCode"
          >
            <label class="sr-only" for="home-group-invite-code">Mã mời hoặc link nhóm</label>
            <input
              id="home-group-invite-code"
              ref="inviteInputRef"
              v-model="inviteCode"
              type="text"
              class="group-invite-input"
              placeholder="Nhập mã mời nhóm"
              autocomplete="off"
              :aria-invalid="inviteError ? 'true' : undefined"
              :aria-describedby="inviteError ? 'home-group-invite-error' : undefined"
              @input="inviteError = ''"
            />
            <button type="submit" class="home-banner-button group-invite-submit">
              Vào nhóm
            </button>
            <p v-if="inviteError" id="home-group-invite-error" class="group-invite-error" role="alert">
              {{ inviteError }}
            </p>
          </form>
        </div>

        <nav v-if="groupPicks.length" class="group-picks" aria-label="Gợi ý món đặt nhóm">
          <template v-if="isV1">
            <article v-for="product in groupPicks" :key="product.id" class="group-pick group-pick--v1">
              <RouterLink class="group-pick-link" :to="homeUnitDetailLink(product.id, unitFor(product))">
                <span class="group-pick-stage" :class="{ 'has-product-floor': productFloorStyle(displayFor(product).imagePath) }" :style="productFloorStyle(displayFor(product).imagePath)">
                  <img :key="imageFor(product)" :data-photo-calibrated="!!productPhotoSize(imageFor(product)) || undefined" :data-photo-bag="productPhotoSize(imageFor(product))?.bag || undefined" :style="{ '--photo-scale': productPhotoSize(imageFor(product))?.scale }" :src="imageFor(product)" :srcset="imageVariants(product)" :sizes="imageVariants(product) ? '200px' : undefined" width="200" height="200" alt="" loading="lazy" decoding="async" @load="($event.currentTarget as HTMLImageElement).dataset.loaded = 'true'" @error="imageFailed(product)"/>
                </span>
                <span class="group-pick-name">{{ product.name }}</span>
                <small>{{ unitFor(product)?.name || resolveCardPriceUnit(product) || product.unit }}</small>
              </RouterLink>
              <div class="group-pick-buy">
                <strong>{{ formatMoney(displayFor(product).price) }}</strong>
                <button type="button" class="cart-add-btn group-pick-add"
                  :class="{added: confirmed && confirmedPick === product.id}"
                  :aria-label="'Thêm ' + product.name + ' ' + (unitFor(product)?.name || product.unit || '') + (forGroup ? ' vào giỏ nhóm' : ' vào giỏ')"
                  :aria-busy="pendingPick === product.id || undefined" :disabled="!canQuickAdd(product)"
                  :title="product.partnerStore?.isOpenNow === false ? 'Gian hàng tạm nghỉ' : !quickPlan(product).canAdd ? 'Đã đạt giới hạn tồn kho' : forGroup ? 'Thêm vào giỏ nhóm' : 'Thêm vào giỏ'"
                  @click="quickAdd(product)">
                  <LoaderCircle v-if="pendingPick === product.id" class="commerce214-spinner" :size="17" aria-hidden="true"/>
                  <Check v-else-if="confirmed && confirmedPick === product.id" :size="18" aria-hidden="true"/>
                  <ShoppingCart v-else :size="18" aria-hidden="true"/>
                  <span class="sr-only" aria-live="polite">{{ confirmed && confirmedPick === product.id ? 'Đã thêm' : '' }}</span>
                </button>
              </div>
            </article>
          </template>
          <template v-else>
          <RouterLink
            v-for="product in groupPicks"
            :key="product.id"
            class="group-pick"
            :to="homeUnitDetailLink(product.id, unitFor(product))"
          >
            <span class="group-pick-stage has-product-floor">
              <img
                :src="imageFor(product)" :srcset="imageVariants(product)" :sizes="imageVariants(product) ? '200px' : undefined"
                width="200"
                height="200"
                alt=""
                loading="lazy"
                decoding="async"
                @error="imageFailed(product)"
              />
            </span>
            <span>{{ product.name }}</span>
            <small>{{ unitFor(product)?.name || resolveCardPriceUnit(product) || product.unit }}</small>
            <strong>{{ formatMoney(displayFor(product).price) }}</strong>
          </RouterLink>
          </template>
        </nav>
      </div>
    </div>
  </section>
</template>

<style scoped>
.group-banner-card {
  display: grid;
  grid-template-columns: minmax(340px, 2fr) minmax(0, 3fr);
  align-items: center;
  gap: clamp(18px, 2.5vw, 36px);
  padding: clamp(22px, 2.6vw, 38px);
  background: linear-gradient(115deg, color-mix(in srgb, var(--pantry-green) 74%, var(--gray-700)), var(--pantry-green));
}

.group-banner-card--compact {
  grid-template-columns: 1fr;
  justify-items: center;
}

.group-banner-copy {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: start;
  gap: 12px;
  min-width: 0;
}

.group-banner-copy .home-banner-title {
  font-size: clamp(30px, 3.7vw, 56px);
}

.group-banner-copy .home-banner-description {
  max-width: 50ch;
}

.group-banner-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  width: 100%;
  margin-top: 4px;
}

.group-invite-error {
  flex: 1 1 100%;
  margin: 4px 0 0;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--commerce-promo-gold);
}

.group-duration-field :deep(.dop-select-trigger) {
  min-height: 44px;
}

.group-banner-cta,
.group-invite-submit {
  white-space: nowrap;
}

/* The default red action sits at 1.2:1 on this green card. Gold keeps the action the brightest
   element here; the duration picker is the quiet inverse select. */
.group-banner-cta:not(:disabled) {
  background: var(--commerce-promo-gold);
  color: var(--commerce-ink);
}

.group-banner-cta:not(:disabled):is(:hover, :active) {
  background: color-mix(in srgb, var(--commerce-promo-gold) 86%, var(--commerce-paper));
}

.group-invite-form {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  max-width: 390px;
}

.group-invite-input {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 44px;
  padding: 0 12px;
  border: 1px solid var(--commerce-line);
  border-radius: var(--commerce-btn-radius);
  background: var(--commerce-paper);
  color: var(--commerce-ink);
  font: 550 14px/1.3 var(--font-body);
}

.group-invite-input::placeholder {
  color: var(--commerce-muted);
}

.group-picks {
  display: flex;
  justify-content: center;
  gap: clamp(10px, 1.4vw, 22px);
}

.group-pick {
  display: flex;
  flex: 1 1 0;
  min-width: 0;
  max-width: 240px;
  flex-direction: column;
  align-items: center;
  padding: 8px 8px 14px;
  gap: 2px;
  border-radius: 50% 50% 16px 16px / 45% 45% 16px 16px;
  background: var(--commerce-media-bg);
  color: var(--commerce-ink);
  text-decoration: none;
  text-align: center;
  font: 700 14px/1.35 var(--font-body);
  overflow-wrap: anywhere;
}

.group-pick-stage {
  position: relative;
  isolation: isolate;
  width: 92%;
  height: clamp(132px, 12vw, 180px);
  --product-floor-position: 96%;
}
.group-pick img {
  position: relative;
  z-index: 1;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  transform: rotate(-8deg);
}

.group-pick:nth-child(2) img {
  transform: rotate(6deg);
}

.group-pick > span:not(.group-pick-stage) {
  margin: auto 0;
}

.group-pick small {
  font: 500 12px/1.4 var(--font-body);
  margin-top: 2px;
}

.group-pick strong {
  margin-top: 3px;
  color: var(--commerce-action-hover);
  font: 800 18px/1.2 var(--font-heading);
}

/* Match the standard product title hover and preserve accessible focus.
   The cart button is separate from the product link. */
.group-pick--v1 { padding-bottom:10px; }
.group-pick-link { display:flex; flex:1 1 auto; flex-direction:column; align-items:center; width:100%; min-width:0; gap:2px; color:var(--commerce-ink); text-decoration:none; }
.group-pick-link:is(:hover,:focus-visible) { color:var(--commerce-action); text-decoration:none; }
.group-pick-link:is(:hover,:focus-visible) .group-pick-name { text-decoration:none; color:var(--commerce-action); }
.group-pick-link:focus-visible { outline:2px solid var(--commerce-focus); outline-offset:2px; border-radius:12px; }
.group-pick-name { margin-block:auto 0; }
.group-pick-link small { color:var(--commerce-muted); }
.group-pick-buy { width:100%; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:4px 8px; margin-top:4px; padding-inline:6px; }
.group-pick-buy strong { margin:0; white-space:nowrap; }
.group-pick-add { display:grid; place-items:center; flex:0 0 auto; width:44px; height:44px; min-width:44px; min-height:44px; padding:0; border:1px solid var(--commerce-action); border-radius:50%; background:var(--commerce-action); color:var(--commerce-paper); cursor:pointer; box-shadow:none; }
.group-pick-add svg { width:18px; height:18px; flex:none; }
.group-pick-add:not(:disabled):hover { background:var(--commerce-action-hover); border-color:var(--commerce-action-hover); }
.group-pick-add.added { background:var(--commerce-success-bg); color:var(--commerce-success); border-color:var(--commerce-success); }
.group-pick-add:focus-visible { outline:2px solid var(--commerce-focus); outline-offset:2px; }
@media(max-width:767px) {
  .group-pick-add { width:44px; height:44px; min-width:44px; min-height:44px; }
  .group-pick-buy { justify-content:center; padding-inline:0; gap:4px; }
}

@media (max-width: 850px) {
  .group-banner-card {
    grid-template-columns: minmax(0, 1fr);
    padding: 20px 16px;
  }

  .group-banner-actions {
    column-gap: 7px;
  }

  .group-banner-actions .group-banner-cta {
    padding-inline: 10px;
  }

  .group-banner-cta svg:last-child {
    display: none;
  }

  .group-pick {
    font-size: clamp(12px, 2.5vw, 14px);
    padding: 4px 5px 10px;
  }

  .group-pick-stage {
    height: clamp(80px, 25vw, 155px);
  }

  .group-pick strong {
    font-size: clamp(14px, 3vw, 17px);
  }
}
</style>
