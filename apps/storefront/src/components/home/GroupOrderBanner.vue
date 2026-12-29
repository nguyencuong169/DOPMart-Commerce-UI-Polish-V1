<script setup lang="ts">
import DopAsyncButton from "../common/DopAsyncButton.vue";
import DopFormField from "../common/DopFormField.vue";
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { ArrowRight, UsersRound, LoaderCircle } from '@lucide/vue';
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
import { GROUP_NAME_MAX_LENGTH, groupNameIssue } from '../../utils/groupCreationIntent';
import { formatMoney } from '../../utils/formatMoney';
import { pickGroupProducts } from '../../utils/groupPicks';
import DopSelect from '../common/DopSelect.vue';
import ProductCard from '../ProductCard.vue';

// Ids of the products already on the page's shelves, so the suggestions here are new to the shopper.
const props = defineProps<{ excludeIds?: readonly string[]; smallestUnit?: boolean }>();
const emit = defineEmits<{ 'shown-products': [ids: string[]] }>();
const router = useRouter();
const groupName = ref("");
const nameError = ref("");
const nameInput = ref<HTMLInputElement>();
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
  nameError.value = '';
  duration.value = pending?.durationMinutes ?? 30;
  groupName.value = pending?.name ?? "";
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
  nameError.value = pendingCreate.value ? '' : groupNameIssue(groupName.value);
  if (nameError.value) { await nextTick(); nameInput.value?.focus(); return; }
  busy.value = true;
  try {
    const group = await createGroupWithRecovery<CreatedGroup>({ name: groupName.value.trim(), durationMinutes: duration.value });
    pendingCreate.value = false;
    await router.push({ name: 'group-order', params: { code: group.inviteCode } });
    const notice = groupCreateNotice(group);
    if (notice) actions.showToast(notice);
  } catch (error) {
    refreshPending();
    if ((error as {reason?:string})?.reason === 'INVALID_GROUP_NAME' && !pendingCreate.value) {
      nameError.value = groupNameIssue(groupName.value) || 'Vui lòng kiểm tra lại tên nhóm / dự án.';
    } else actions.showToast(isV1 && pendingCreate.value ? 'Chưa xác nhận được nhóm. Bấm Kiểm tra nhóm để kiểm tra lại.' : 'Chưa xác nhận được nhóm. Bấm Tạo nhóm để kiểm tra lại.', 'error');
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
const groupPicks = computed(() => {
  const available = products.filter(product =>
    product.category !== 'combo' && stockLimit(product, unitFor(product)?.multiplier) > 0 &&
    imageFor(product) && !failedImages.value.has(imageFor(product)),
  );
  return pickGroupProducts(available, new Set(props.excludeIds ?? []));
});
if (isV1) {
  watch(groupPicks, picks => emit('shown-products', picks.map(product => product.id)), { immediate: true });
  onBeforeUnmount(() => emit('shown-products', []));
}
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
            <DopFormField v-if="isV1" class="group-banner-name" id="home-group-name" label="Tên nhóm / dự án"
              :error="nameError" error-id="home-group-name-error" :state="busy?'pending':pendingCreate?'disabled':'idle'" v-slot="{attrs}">
              <input v-bind="attrs" ref="nameInput" v-model="groupName" class="group-invite-input" type="text" required :maxlength="GROUP_NAME_MAX_LENGTH" placeholder="Ví dụ: Team Marketing" :disabled="busy || pendingCreate"
                @input="nameError && (nameError = groupNameIssue(groupName))" @keydown.enter.prevent="handleCreateGroup" />
            </DopFormField>
            <div v-else class="group-banner-name">
              <label for="home-group-name">Tên nhóm / dự án</label>
              <input id="home-group-name" ref="nameInput" v-model="groupName" class="group-invite-input" type="text" required :maxlength="GROUP_NAME_MAX_LENGTH" placeholder="Ví dụ: Team Marketing" :disabled="busy || pendingCreate"
                :aria-invalid="nameError ? 'true' : undefined" :aria-describedby="nameError ? 'home-group-name-error' : undefined" @input="nameError && (nameError = groupNameIssue(groupName))" @keydown.enter.prevent="handleCreateGroup" />
              <p v-if="nameError" id="home-group-name-error" class="group-invite-error" role="alert">{{ nameError }}</p>
            </div>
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

            <DopAsyncButton v-if="isV1" class="home-banner-button home-banner-button--primary group-banner-cta"
              :label="busy?(pendingCreate?'Đang kiểm tra…':'Đang tạo phòng…'):pendingCreate?'Kiểm tra nhóm':'Tạo nhóm'" :phase="busy?(pendingCreate?'checking':'pending'):pendingCreate?'recovery':'idle'"
              :disabled="busy" @click="handleCreateGroup"/>
            <button v-else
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
            <DopFormField v-if="isV1" class="group-invite-field" id="home-group-invite-code" label="Mã mời hoặc link nhóm" label-class="sr-only"
              :error="inviteError" error-id="home-group-invite-error" v-slot="{attrs}">
              <input v-bind="attrs" ref="inviteInputRef" v-model="inviteCode" type="text" class="group-invite-input" placeholder="Nhập mã mời nhóm" autocomplete="off" @input="inviteError = ''" />
            </DopFormField>
            <template v-else>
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
            </template>
            <button type="submit" class="home-banner-button group-invite-submit">
              Vào nhóm
            </button>
            <p v-if="!isV1 && inviteError" id="home-group-invite-error" class="group-invite-error" role="alert">
              {{ inviteError }}
            </p>
          </form>
        </div>

        <nav v-if="groupPicks.length" class="group-picks" :class="{ 'group-picks--v1': isV1 }" aria-label="Gợi ý món đặt nhóm">
          <template v-if="isV1">
            <ProductCard v-for="product in groupPicks" :key="product.id"
              :product="product" :smallest-unit="smallestUnit" @wish="actions.toggleWish" />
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

.group-banner-name { display:grid; gap:4px; flex:1 0 100%; max-width:none; min-width:0; font-size:var(--commerce-caption-size); font-weight:700; color:var(--commerce-paper); }
.group-banner-name .group-invite-input { width:100%; max-width:390px; }
.group-banner-name :deep(.dop-field-label) { color:inherit; font:inherit; }
.group-invite-field { flex:1 1 auto; }
:is(.group-banner-name,.group-invite-field) :deep(.dop-field-error) { color:var(--commerce-promo-gold); }
.group-invite-form:has(.group-invite-field) { align-items:start; }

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

/* Group suggestions use the standard card. Only the rail belongs to the banner. */
.group-picks--v1 {
  display:grid;
  grid-template-columns:repeat(3,minmax(0,1fr));
  gap:10px;
  min-width:0;
}
@media(max-width:767px) {
  .group-picks--v1 {
    display:flex;
    justify-content:flex-start;
    overflow-x:auto;
    scroll-snap-type:x proximity;
    scrollbar-width:none;
  }
  .group-picks--v1 > :deep(.commerce-product-card) {
    flex:0 0 calc((100% - 10px) / 2);
    min-width:0;
    scroll-snap-align:start;
  }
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
