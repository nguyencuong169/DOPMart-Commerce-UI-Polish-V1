<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowRight, UsersRound } from '@lucide/vue';
import * as customer from '../../services/customer';
import { actions } from '../../runtime/storefront';
import groupOrderArtwork from '../../assets/banner/group-order-team.jpg';

const router = useRouter();
const duration = ref(30);
const busy = ref(false);
const showInviteInput = ref(false);
const inviteCode = ref('');
const inviteInputRef = ref<HTMLInputElement | null>(null);

async function toggleInviteInput() {
  showInviteInput.value = !showInviteInput.value;
  if (showInviteInput.value) {
    await nextTick();
    inviteInputRef.value?.focus({ preventScroll: true });
    inviteInputRef.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

function normalizeInviteCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/group-order\/([A-Za-z0-9_-]+)/i);
  return (match?.[1] ?? trimmed).replace(/\s+/g, '');
}

async function handleCreateGroup() {
  if (busy.value) return;
  if (!customer.remote) {
    actions.showToast('Đặt nhóm cần kết nối API và tài khoản khách hàng.', 'error');
    return;
  }
  if (!customer.connected.value) {
    actions.showToast('Đăng nhập để mở phòng đặt đơn nhóm cùng đồng nghiệp.');
    void router.push({ name: 'login', query: { redirect: '/cart#cart-group-order' } });
    return;
  }
  busy.value = true;
  try {
    const group = await customer.request<{ inviteCode: string }>(
      '/commerce/group-orders',
      'POST',
      { name: 'Đơn nhóm DOP Mart', durationMinutes: duration.value },
    );
    await router.push({ name: 'group-order', params: { code: group.inviteCode } });
  } catch {
    actions.showToast('Chưa tạo được nhóm đặt hàng. Vui lòng thử lại.', 'error');
  } finally {
    busy.value = false;
  }
}

function handleJoinByCode() {
  const code = normalizeInviteCode(inviteCode.value);
  if (!code) {
    actions.showToast('Nhập mã mời hoặc dán link phòng nhóm.', 'error');
    return;
  }
  void router.push({ name: 'group-order', params: { code } });
}
</script>

<template>
  <section
    id="group-order-banner"
    class="section-block group-banner-section"
    aria-labelledby="group-banner-heading"
  >
    <div class="container">
      <div class="group-banner-card">
        <div class="group-banner-copy">
          <p class="group-banner-kicker">ĐẶT ĐƠN NHÓM DOP MART</p>
          <h2 id="group-banner-heading" class="group-banner-title">
            Rủ cả team chọn món.
            <span class="group-banner-highlight">Giao chung một đơn.</span>
          </h2>
          <p class="group-banner-desc">
            Mở phòng đặt nhóm ngay tại đây, gửi link cho đồng nghiệp tự thêm snack hay đồ uống rồi chốt thanh toán một lần.
          </p>

          <ol class="group-banner-steps" aria-label="Quy trình đặt đơn nhóm">
            <li>
              <span class="group-step-index">01</span>
              <span class="group-step-text">Mở phòng theo khung giờ</span>
            </li>
            <li>
              <span class="group-step-index">02</span>
              <span class="group-step-text">Chia sẻ link mời đồng nghiệp</span>
            </li>
            <li>
              <span class="group-step-index">03</span>
              <span class="group-step-text">Chốt giỏ và giao tận bàn</span>
            </li>
          </ol>

          <div class="group-banner-actions">
            <label class="group-duration-field">
              <span class="sr-only">Thời gian mở nhóm</span>
              <select
                v-model.number="duration"
                class="group-duration-select"
                aria-label="Thời gian mở nhóm"
                :disabled="busy"
              >
                <option :value="15">Mở 15 phút</option>
                <option :value="30">Mở 30 phút</option>
                <option :value="60">Mở 60 phút</option>
              </select>
            </label>

            <button
              type="button"
              class="group-banner-cta"
              :disabled="busy"
              @click="handleCreateGroup"
            >
              <UsersRound :size="18" aria-hidden="true" />
              <span>{{ busy ? 'Đang tạo phòng…' : 'Tạo đơn nhóm ngay' }}</span>
              <ArrowRight :size="17" aria-hidden="true" />
            </button>

            <button
              type="button"
              class="group-invite-toggle"
              :aria-expanded="showInviteInput"
              @click="toggleInviteInput"
            >
              {{ showInviteInput ? 'Đóng nhập mã' : 'Đã có mã mời?' }}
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
            <button type="submit" class="group-invite-submit">
              Vào nhóm
            </button>
          </form>
        </div>

        <div class="group-banner-visual" aria-hidden="true">
          <div class="group-visual-frame">
            <img
              :src="groupOrderArtwork"
              alt=""
              width="1200"
              height="900"
              loading="lazy"
              decoding="async"
            />
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.group-banner-card {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1.18fr) minmax(0, 0.82fr);
  align-items: center;
  gap: clamp(20px, 2.8vw, 44px);
  padding: clamp(22px, 2.6vw, 34px) clamp(24px, 3vw, 40px);
  border-radius: 20px;
  border: 1px solid color-mix(in srgb, var(--commerce-paper) 14%, transparent);
  background: linear-gradient(
    122deg,
    color-mix(in srgb, var(--pantry-green) 64%, var(--gray-700)) 0%,
    color-mix(in srgb, var(--pantry-green) 88%, var(--gray-700)) 54%,
    color-mix(in srgb, var(--pantry-green) 72%, var(--gray-700)) 100%
  );
  color: var(--commerce-paper);
  box-shadow: 0 14px 36px color-mix(in srgb, var(--gray-700) 18%, transparent);
  overflow: hidden;
  isolation: isolate;
}

.group-banner-card::before {
  content: "";
  position: absolute;
  inset: -35% -12% auto auto;
  width: 58%;
  aspect-ratio: 1;
  border-radius: 9999px;
  background: radial-gradient(
    circle at center,
    color-mix(in srgb, var(--commerce-promo-gold) 16%, transparent) 0%,
    transparent 68%
  );
  pointer-events: none;
  z-index: -1;
}

.group-banner-copy {
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 14px;
}

.group-banner-kicker {
  margin: 0;
  font-size: 11px;
  font-weight: 800;
  line-height: 1.4;
  letter-spacing: 0.11em;
  text-transform: uppercase;
  color: var(--commerce-promo-gold);
}

.group-banner-title {
  margin: 0;
  font-family: var(--font-heading);
  font-size: clamp(24px, 2.5vw, 36px);
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: -0.03em;
  color: var(--commerce-paper);
  text-wrap: balance;
}

.group-banner-highlight {
  display: block;
  margin-top: 4px;
  color: var(--commerce-promo-gold);
}

.group-banner-desc {
  margin: 0;
  max-width: 50ch;
  font-size: 14.5px;
  line-height: 1.6;
  color: color-mix(in srgb, var(--commerce-paper) 88%, var(--commerce-promo-warm));
  text-wrap: pretty;
}

.group-banner-steps {
  width: 100%;
  margin: 4px 0 2px;
  padding: 14px 0 0;
  border-top: 1px solid color-mix(in srgb, var(--commerce-paper) 16%, transparent);
  list-style: none;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px 18px;
}

.group-banner-steps li {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.group-step-index {
  font-family: var(--font-heading);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.06em;
  font-variant-numeric: tabular-nums;
  color: var(--commerce-promo-gold);
}

.group-step-text {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.38;
  color: var(--commerce-paper);
}

.group-banner-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 12px;
  margin-top: 4px;
  width: 100%;
}

.group-duration-field {
  display: inline-flex;
  flex: 0 0 auto;
}

.group-duration-select {
  min-height: 44px;
  padding: 0 14px;
  border-radius: var(--commerce-btn-radius, 10px);
  border: 1px solid color-mix(in srgb, var(--commerce-paper) 28%, transparent);
  background: color-mix(in srgb, var(--gray-700) 40%, transparent);
  color: var(--commerce-paper);
  font: 650 13.5px/1 var(--font-body);
  cursor: pointer;
  transition: border-color 160ms var(--ease-out), background-color 160ms var(--ease-out);
}

.group-duration-select:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--commerce-paper) 52%, transparent);
  background: color-mix(in srgb, var(--gray-700) 56%, transparent);
}

.group-duration-select option {
  background: var(--gray-700);
  color: var(--commerce-paper);
}

.group-banner-cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 20px;
  border: 0;
  border-radius: var(--commerce-btn-radius, 10px);
  background: var(--commerce-paper);
  color: var(--commerce-action-hover);
  font: 750 14px/1 var(--font-body);
  white-space: nowrap;
  cursor: pointer;
  box-shadow: 0 6px 18px color-mix(in srgb, var(--gray-700) 24%, transparent);
  transition:
    background-color 160ms var(--ease-out),
    color 160ms var(--ease-out),
    transform 160ms var(--ease-out);
}

.group-banner-cta svg {
  flex: none;
}

.group-banner-cta:hover:not(:disabled) {
  background: var(--commerce-promo-gold);
  color: var(--gray-700);
  transform: translateY(-1px);
}

.group-banner-cta:active:not(:disabled) {
  transform: scale(0.985);
}

.group-banner-cta:disabled {
  opacity: 0.72;
  cursor: wait;
}

.group-invite-toggle {
  min-height: 44px;
  padding: 0 10px;
  border: 0;
  background: transparent;
  color: color-mix(in srgb, var(--commerce-paper) 92%, var(--commerce-promo-gold));
  font: 650 13.5px/1 var(--font-body);
  text-decoration: underline;
  text-underline-offset: 4px;
  white-space: nowrap;
  cursor: pointer;
  transition: color 160ms var(--ease-out);
}

.group-invite-toggle:hover {
  color: var(--commerce-promo-gold);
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
  padding: 0 14px;
  border-radius: var(--commerce-btn-radius, 10px);
  border: 1px solid color-mix(in srgb, var(--commerce-paper) 34%, transparent);
  background: var(--commerce-paper);
  color: var(--commerce-ink);
  font: 550 14px/1 var(--font-body);
}

.group-invite-input::placeholder {
  color: var(--commerce-muted);
}

.group-invite-submit {
  flex: 0 0 auto;
  min-height: 44px;
  padding: 0 16px;
  border: 0;
  border-radius: var(--commerce-btn-radius, 10px);
  background: var(--commerce-promo-gold);
  color: var(--gray-700);
  font: 750 13.5px/1 var(--font-body);
  white-space: nowrap;
  cursor: pointer;
  transition: filter 160ms var(--ease-out);
}

.group-invite-submit:hover {
  filter: brightness(0.96);
}

.group-banner-card :is(button, select, input):focus-visible {
  outline: 2px solid var(--commerce-promo-gold);
  outline-offset: 2px;
}

.group-banner-visual {
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.group-visual-frame {
  position: relative;
  width: 100%;
  max-height: 360px;
  aspect-ratio: 4 / 3;
  border-radius: 16px;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--commerce-paper) 16%, transparent);
  box-shadow: 0 14px 32px color-mix(in srgb, var(--gray-700) 28%, transparent);
  background: color-mix(in srgb, var(--pantry-green) 80%, var(--gray-700));
}

.group-visual-frame::after {
  content: "";
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse at center,
    transparent 58%,
    color-mix(in srgb, var(--pantry-green) 36%, var(--gray-700)) 100%
  );
  pointer-events: none;
}

.group-visual-frame img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 54%;
  transition: transform 280ms var(--ease-out);
}

@media (hover: hover) {
  .group-banner-card:hover .group-visual-frame img {
    transform: scale(1.03);
  }
}

@media (max-width: 991px) {
  .group-banner-card {
    grid-template-columns: minmax(0, 1fr) minmax(0, 0.85fr);
    gap: 20px;
    padding: 24px;
  }
  .group-banner-steps {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px 12px;
  }
}

@media (max-width: 767px) {
  .group-banner-card {
    grid-template-columns: 1fr;
    gap: 16px;
    padding: 16px;
    border-radius: 18px;
  }
  .group-banner-visual {
    order: -1;
  }
  .group-visual-frame {
    aspect-ratio: 16 / 9;
    border-radius: 14px;
  }
  .group-banner-copy {
    gap: 10px;
  }
  .group-banner-kicker {
    font-size: 10px;
  }
  .group-banner-title {
    font-size: 22px;
    line-height: 1.18;
  }
  .group-banner-highlight {
    display: inline;
    margin-top: 0;
  }
  .group-banner-desc {
    font-size: 13.5px;
    line-height: 1.5;
  }
  .group-banner-steps {
    grid-template-columns: 1fr;
    gap: 8px;
    padding-top: 10px;
    margin-top: 2px;
  }
  .group-banner-steps li {
    flex-direction: row;
    align-items: baseline;
    gap: 10px;
  }
  .group-banner-actions {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 8px;
    margin-top: 4px;
  }
  .group-duration-select {
    min-height: 44px;
    padding: 0 8px;
    font-size: 13px;
  }
  .group-banner-cta {
    width: 100%;
    min-height: 44px;
    padding: 0 12px;
    gap: 6px;
    font-size: 13px;
    border-radius: 10px;
  }
  .group-invite-toggle {
    grid-column: 1 / -1;
    justify-self: start;
    min-height: 40px;
    padding-inline: 2px;
    font-size: 13px;
  }
  .group-invite-form {
    max-width: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .group-visual-frame img,
  .group-banner-cta {
    transition: none;
    transform: none;
  }
}
</style>
