<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { ArrowRight, UsersRound } from '@lucide/vue';
import * as customer from '../../services/customer';
import { actions } from '../../runtime/storefront';
import { products } from '../../stores/catalog';
import { getProductArtwork } from '../../utils/productArtwork';
import { smallestHomeUnit, homeUnitDisplay, homeUnitDetailLink } from '../../utils/homeSaleUnit';
import { stockLimit } from '../../utils/guestCart';
import { resolveCardPriceUnit } from '../../utils/productCardDisplay';
import { groupCartEntry, groupCreateNotice, parseGroupInvite, type CreatedGroup } from '../../utils/groupLifecycle';
import { formatMoney } from '../../utils/formatMoney';
import { pickGroupProducts } from '../../utils/groupPicks';
import DopSelect from '../common/DopSelect.vue';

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
const showInviteInput = ref(false);
const inviteCode = ref('');
const inviteInputRef = ref<HTMLInputElement | null>(null);

async function toggleInviteInput() {
  showInviteInput.value = !showInviteInput.value;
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
    const group = await customer.request<CreatedGroup>(
      '/commerce/group-orders',
      'POST',
      { name: 'Đơn nhóm DOP Mart', durationMinutes: duration.value },
    );
    await router.push({ name: 'group-order', params: { code: group.inviteCode } });
    const notice = groupCreateNotice(group);
    if (notice) actions.showToast(notice);
  } catch {
    actions.showToast('Chưa tạo được nhóm đặt hàng. Vui lòng thử lại.', 'error');
  } finally {
    busy.value = false;
  }
}

function handleJoinByCode() {
  const code = parseGroupInvite(inviteCode.value);
  if (!code) {
    actions.showToast('Nhập mã mời hoặc dán link phòng nhóm.', 'error');
    return;
  }
  void router.push({ name: 'group-order', params: { code } });
}

const failedImages = ref(new Set<string>());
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
                :disabled="busy"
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
              @click="toggleInviteInput"
            >
              {{ showInviteInput ? 'Đóng nhập mã' : 'Nhập mã mời' }}
            </button>
          </div>

          <form
            v-if="showInviteInput"
            class="group-invite-form"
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
            />
            <button type="submit" class="home-banner-button group-invite-submit">
              Vào nhóm
            </button>
          </form>
        </div>

        <nav v-if="groupPicks.length" class="group-picks" aria-label="Gợi ý món đặt nhóm">
          <RouterLink
            v-for="product in groupPicks"
            :key="product.id"
            class="group-pick"
            :to="homeUnitDetailLink(product.id, unitFor(product))"
          >
            <span class="group-pick-stage has-product-floor">
              <img
                :src="imageFor(product)"
                width="200"
                height="200"
                alt=""
                loading="lazy"
                decoding="async"
                @error="failedImages.add(imageFor(product))"
              />
            </span>
            <span>{{ product.name }}</span>
            <small>{{ unitFor(product)?.name || resolveCardPriceUnit(product) || product.unit }}</small>
            <strong>{{ formatMoney(displayFor(product).price) }}</strong>
          </RouterLink>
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
  gap: 4px 10px;
  width: 100%;
  margin-top: 4px;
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
  background: var(--commerce-promo-gold);
  color: var(--commerce-ink);
  text-decoration: none;
  text-align: center;
  font: 700 14px/1.35 var(--font-body);
  overflow-wrap: anywhere;
}

.group-pick:nth-child(2) {
  background: color-mix(in srgb, var(--commerce-action) 21%, var(--commerce-paper));
}

.group-pick:nth-child(3) {
  background: color-mix(in srgb, var(--pantry-green) 22%, var(--commerce-paper));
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

.group-pick:is(:hover, :focus-visible) span {
  text-decoration: underline;
  text-underline-offset: 3px;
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
