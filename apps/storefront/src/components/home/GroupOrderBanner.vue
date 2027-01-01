<script setup lang="ts">
import DopAsyncButton from "../common/DopAsyncButton.vue";
import DopTextField from "../common/DopTextField.vue";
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
import { groupCartEntry, groupCreateNotice, parseGroupInvite, validCreatedGroup, type CreatedGroup } from '../../utils/groupLifecycle';
import { createGroupWithRecovery, pendingGroupCreate } from '../../utils/groupCreation';
import { GROUP_NAME_MAX_LENGTH, groupNameIssue } from '../../utils/groupCreationIntent';
import { formatMoney } from '../../utils/formatMoney';
import { pickGroupProducts } from '../../utils/groupPicks';
import DopSelect from '../common/DopSelect.vue';
import ProductCard from '../ProductCard.vue';
import HorizontalCarousel from '../common/HorizontalCarousel.vue';

// Ids of the products already on the page's shelves, so the suggestions here are new to the shopper.
const props = defineProps<{ excludeIds?: readonly string[]; smallestUnit?: boolean }>();
const emit = defineEmits<{ 'shown-products': [ids: string[]] }>();
const router = useRouter();
const isV1 = __STOREFRONT_DESIGN__ === 'v1';
let alive = true;
onBeforeUnmount(() => { alive = false; });
const groupName = ref("");
const nameError = ref("");
const nameInput = ref<{ focus: (options?: FocusOptions) => void } | HTMLInputElement>();
const duration = ref(30);
const durationOptions = [
  { value: 15, label: 'Mở 15 phút' },
  { value: 30, label: 'Mở 30 phút' },
  { value: 60, label: 'Mở 60 phút' },
];
const busy = ref(false);
const pendingCreate = ref(false);
// Unsubmitted guest text is not a server creation intent. Keep it local to this
// tab, expire it, and bind it to the first verified returning account.
const draftKey = 'dopmart.home.group.draft.v1';
const draftTtl = 60 * 60_000;
type HomeDraft = { name: string; durationMinutes: number; owner: string; expiresAt: number };
function writeDraft(draft: HomeDraft) {
  try { sessionStorage.setItem(draftKey, JSON.stringify(draft)); } catch { /* storage unavailable */ }
}
function readDraft(owner: string): HomeDraft | null {
  if (!isV1) return null;
  try {
    const raw = sessionStorage.getItem(draftKey);
    if (!raw) return null;
    const draft = JSON.parse(raw) as HomeDraft;
    if (groupNameIssue(draft?.name) || ![15, 30, 60].includes(draft?.durationMinutes) ||
        typeof draft.owner !== 'string' || !Number.isFinite(draft.expiresAt) || draft.expiresAt <= Date.now()) {
      sessionStorage.removeItem(draftKey); return null;
    }
    if (draft.owner && draft.owner !== owner) return null;
    if (owner && !draft.owner) { draft.owner = owner; writeDraft(draft); }
    return draft;
  } catch { return null; }
}
function clearDraft(owner: string) {
  if (readDraft(owner)?.owner === owner) {
    try { sessionStorage.removeItem(draftKey); } catch { /* storage unavailable */ }
  }
}
function refreshPending(owner = customer.checkoutOwner.value) {
  const pending = pendingGroupCreate(owner);
  pendingCreate.value = Boolean(pending);
  nameError.value = '';
  const draft = pending ?? readDraft(owner);
  duration.value = draft?.durationMinutes ?? 30;
  groupName.value = draft?.name ?? "";
}
watch(customer.checkoutOwner, refreshPending, { immediate: true });
const showInviteInput = ref(false);
const inviteCode = ref('');
const inviteError = ref('');
const inviteInputRef = ref<{ focus: (options?: FocusOptions) => void; scrollIntoView: (options?: boolean | ScrollIntoViewOptions) => void } | HTMLInputElement | null>(null);

async function toggleInviteInput() {
  if (busy.value && isV1) return;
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
  if (isV1 || customer.connected.value) {
    nameError.value = pendingCreate.value ? '' : groupNameIssue(groupName.value);
    if (nameError.value) { await nextTick(); nameInput.value?.focus(); return; }
  }
  if (!customer.connected.value) {
    if (isV1) writeDraft({ name: groupName.value.trim(), durationMinutes: duration.value, owner: '', expiresAt: Date.now() + draftTtl });
    actions.showToast('Đăng nhập để mở phòng đặt đơn nhóm cùng đồng nghiệp.');
    void router.push({ name: 'login', query: { redirect: isV1 ? '/#group-order-banner' : groupCartEntry } });
    return;
  }
  busy.value = true;
  const session = customer.sessionRevision(), route = router.currentRoute.value.fullPath;
  const current = () => alive && router.currentRoute.value.fullPath === route &&
    customer.sessionRevision() === session;
  try {
    const group = await createGroupWithRecovery<CreatedGroup>({ name: groupName.value.trim(), durationMinutes: duration.value }, isV1 ? current : undefined, isV1 ? validCreatedGroup : undefined);
    if (isV1 && !current()) return;
    pendingCreate.value = false;
    if (isV1) clearDraft(customer.checkoutOwner.value);
    await router.push({ name: 'group-order', params: { code: group.inviteCode } });
    const notice = groupCreateNotice(group);
    if (notice && (!isV1 || customer.sessionRevision() === session)) actions.showToast(notice);
  } catch (error) {
    if (isV1 && !current()) return;
    refreshPending();
    if ((error as {reason?:string})?.reason === 'INVALID_GROUP_NAME' && !pendingCreate.value) {
      nameError.value = groupNameIssue(groupName.value) || 'Vui lòng kiểm tra lại tên nhóm / dự án.';
    } else actions.showToast(isV1 && pendingCreate.value ? 'Chưa xác nhận được nhóm. Bấm Kiểm tra nhóm để kiểm tra lại.' : 'Chưa xác nhận được nhóm. Bấm Tạo nhóm để kiểm tra lại.', 'error');
  } finally {
    busy.value = false;
  }
}

function handleJoinByCode() {
  if (isV1 && busy.value) return;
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
const groupPicks = computed(() => {
  const available = products.filter(product =>
    product.category !== 'combo' && stockLimit(product, unitFor(product)?.multiplier) > 0 &&
    imageFor(product) && !failedImages.value.has(imageFor(product)),
  );
  const excluded = new Set(props.excludeIds ?? []);
  // Keep the original three diverse picks when unique choices are scarce.
  // On a wider V1 rail offer more unseen products, without repeating editorial
  // cards just to fill extra slots; overflow stays reachable by scrolling.
  const limit = isV1 ? Math.max(3, Math.min(6, available.filter(product=>!excluded.has(product.id)).length)) : 3;
  return pickGroupProducts(available, excluded, limit);
});
if (isV1) {
  watch(groupPicks, picks => emit('shown-products', picks.map(product => product.id)), { immediate: true });
  onBeforeUnmount(() => emit('shown-products', []));
}
const createGroupPhaseLabels = { idle: 'Tạo nhóm', pending: 'Đang tạo…', checking: 'Kiểm tra…', recovery: 'Kiểm tra' };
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
            <DopTextField
              v-if="isV1"
              ref="nameInput"
              v-model="groupName"
              id="home-group-name"
              class="group-banner-name"
              input-class="group-invite-input"
              label="Tên nhóm / dự án"
              required
              :maxlength="GROUP_NAME_MAX_LENGTH"
              placeholder="Ví dụ: Team Marketing"
              :error="nameError"
              error-id="home-group-name-error"
              :disabled="busy || pendingCreate"
              :state="busy ? 'pending' : pendingCreate ? 'disabled' : 'idle'"
              @change="nameError && (nameError = groupNameIssue(groupName))"
              @blur="groupName.trim() && (nameError = groupNameIssue(groupName))"
              @enter.prevent="handleCreateGroup"
            />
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

            <DopAsyncButton
              v-if="isV1"
              class="btn-primary home-banner-button home-banner-button--primary group-banner-cta"
              variant="primary"
              lock-width
              live
              :phase-labels="createGroupPhaseLabels"
              :label="busy ? (pendingCreate ? 'Kiểm tra…' : 'Đang tạo…') : pendingCreate ? 'Kiểm tra' : 'Tạo nhóm'"
              :phase="busy ? (pendingCreate ? 'checking' : 'pending') : pendingCreate ? 'recovery' : 'idle'"
              :disabled="busy"
              @click="handleCreateGroup"
            />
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
              :class="{ 'btn-ghost': isV1 }"
              :disabled="isV1 && busy"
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
            <DopTextField
              v-if="isV1"
              ref="inviteInputRef"
              v-model="inviteCode"
              id="home-group-invite-code"
              class="group-invite-field"
              input-class="group-invite-input"
              label="Mã mời hoặc link nhóm"
              label-class="sr-only"
              placeholder="Nhập mã mời nhóm"
              autocomplete="off"
              :error="inviteError"
              error-id="home-group-invite-error"
              :disabled="busy"
              @change="inviteError = ''"
            />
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
            <DopAsyncButton
              v-if="isV1"
              type="submit"
              variant="outline"
              icon="none"
              lock-width
              class="btn-secondary home-banner-button group-invite-submit"
              label="Vào nhóm"
              :disabled="busy"
            />
            <button v-else type="submit" class="home-banner-button group-invite-submit">
              Vào nhóm
            </button>
            <p v-if="!isV1 && inviteError" id="home-group-invite-error" class="group-invite-error" role="alert">
              {{ inviteError }}
            </p>
          </form>
        </div>

        <nav v-if="groupPicks.length" class="group-picks" aria-label="Gợi ý món đặt nhóm">
          <HorizontalCarousel v-if="isV1" label="Gợi ý món đặt nhóm" track-class="group-picks--v1" item-variant="product">
            <ProductCard v-for="product in groupPicks" :key="product.id"
              :product="product" :smallest-unit="smallestUnit" @wish="actions.toggleWish" />
          </HorizontalCarousel>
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
  grid-template-columns: minmax(calc(var(--container-sm) * 0.53), 2fr) minmax(0, 3fr);
  align-items: center;
  gap: clamp(var(--space-4), 2.5vw, var(--space-9));
  padding: clamp(var(--space-5), 2.6vw, var(--space-9));
  background: linear-gradient(115deg, color-mix(in srgb, var(--status-success-text) 78%, var(--bg-inverse)), var(--status-success-text));
}

.group-banner-card--compact {
  grid-template-columns: 1fr;
  justify-items: center;
}

.group-banner-copy {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: start;
  gap: var(--space-3);
  min-width: 0;
}

.group-banner-copy .home-banner-title {
  font-size: var(--text-hero);
}

.group-banner-copy .home-banner-description {
  max-width: 50ch;
}

.group-banner-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  width: 100%;
  margin-top: var(--space-1);
}

.group-banner-name { display:grid; gap:var(--space-1); flex:1 0 100%; max-width:none; min-width:0; font-size:var(--text-xs); font-weight:var(--font-bold); color:var(--text-on-brand); }
.group-banner-name .group-invite-input { width:100%; max-width:calc(var(--container-sm) * 0.62); }
.group-banner-name :deep(.dop-field-label) { color:inherit; font:inherit; }
.group-invite-field { flex:1 1 auto; }
.group-banner-actions :deep(.btn-primary.group-banner-cta.dop-action-primary) {
  background: var(--commerce-promo-gold);
  border-color: transparent;
  color: var(--text-primary);
}
.group-banner-actions :deep(.btn-primary.group-banner-cta.dop-action-primary:hover:not(:disabled)) {
  background: var(--badge-promo-bg);
  color: var(--text-primary);
}
:is(.group-banner-name,.group-invite-field) :deep(.dop-field-error) {
  display: inline-block;
  margin-top: var(--space-1);
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--status-danger-bg);
  border: 1px solid var(--status-danger-border);
  color: var(--status-danger-text);
}
.group-invite-form:has(.group-invite-field) { align-items:start; }

.group-invite-error {
  flex: 1 1 100%;
  margin: var(--space-1) 0 0;
  font-size: var(--text-xs);
  font-weight: var(--font-semibold);
  color: var(--badge-promo-bg);
}

.group-duration-field :deep(.dop-select-trigger) {
  min-height: var(--btn-height-md);
}

.group-banner-cta,
.group-invite-submit {
  white-space: nowrap;
}

/* On the dark emerald banner, warm honey-gold keeps the single Primary CTA
   at >= 6.99:1 label contrast and >= 8:1 against the card; secondary & ghost
   actions step back clearly. */
.group-banner-cta:not(:disabled) {
  background: var(--badge-promo-bg);
  border-color: transparent;
  color: var(--badge-promo-text);
}

.group-banner-cta:not(:disabled):is(:hover, :active) {
  background: color-mix(in srgb, var(--badge-promo-bg) 88%, var(--bg-surface));
  color: var(--badge-promo-text);
}

.group-invite-submit.btn-secondary:not(:disabled) {
  background: var(--cta-secondary-bg);
  border: 1px solid var(--cta-secondary-border);
  color: var(--cta-secondary-text);
}

.group-invite-submit.btn-secondary:not(:disabled):is(:hover, :active) {
  background: var(--cta-secondary-hover);
  border-color: var(--cta-primary-bg);
  color: var(--cta-primary-hover);
}

.group-invite-toggle.btn-ghost {
  background: transparent;
  border-color: transparent;
  color: var(--text-on-brand);
}

.group-invite-toggle.btn-ghost:not(:disabled):is(:hover, :active) {
  background: color-mix(in srgb, var(--text-on-brand) 14%, transparent);
  color: var(--badge-promo-bg);
}

.group-invite-form {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  width: 100%;
  max-width: calc(var(--container-sm) * 0.62);
}

.group-invite-input {
  flex: 1 1 auto;
  min-width: 0;
  min-height: var(--btn-height-md);
  padding: 0 var(--space-3);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  background: var(--bg-surface);
  color: var(--text-primary);
  font: var(--font-medium) var(--text-sm)/var(--leading-snug) var(--font-body);
}

.group-invite-input::placeholder {
  color: var(--text-muted);
}

.group-picks {
  display: flex;
  justify-content: center;
  gap: clamp(var(--space-2), 1.4vw, var(--space-6));
}

.group-pick {
  display: flex;
  flex: 1 1 0;
  min-width: 0;
  max-width: calc(var(--container-sm) * 0.375);
  flex-direction: column;
  align-items: center;
  padding: var(--space-2) var(--space-2) var(--space-3);
  gap: var(--space-1);
  border-radius: 50% 50% var(--radius-md) var(--radius-md) / 45% 45% var(--radius-md) var(--radius-md);
  background: var(--bg-subtle);
  color: var(--text-primary);
  text-decoration: none;
  text-align: center;
  font: var(--font-bold) var(--text-sm)/var(--leading-snug) var(--font-body);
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
  font: var(--font-medium) var(--text-xs)/var(--leading-snug) var(--font-body);
  color: var(--text-secondary);
  margin-top: var(--space-1);
}

.group-pick strong {
  margin-top: var(--space-1);
  color: var(--cta-primary-bg);
  font: var(--font-extrabold) var(--text-md)/var(--leading-tight) var(--font-display);
}

/* V1 suggestions share the standard product carousel. A short list is
   centered at regular card sizes, while overflow remains native scroll. */
.group-picks :deep(.group-picks--v1) { justify-content:safe center; }

@media (max-width: 850px) {
  .group-banner-card {
    grid-template-columns: minmax(0, 1fr);
    padding: var(--space-5) var(--space-4);
  }

  .group-banner-actions {
    column-gap: var(--space-2);
  }

  .group-banner-actions .group-banner-cta {
    padding-inline: var(--space-3);
  }

  .group-banner-cta svg:last-child {
    display: none;
  }

  .group-pick {
    font-size: var(--text-xs);
    padding: var(--space-1) var(--space-1) var(--space-2);
  }

  .group-pick-stage {
    height: clamp(80px, 25vw, 155px);
  }

  .group-pick strong {
    font-size: var(--text-sm);
  }
}
</style>
