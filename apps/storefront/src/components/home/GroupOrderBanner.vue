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
    class="section-block group-ribbon-section"
    aria-labelledby="group-banner-heading"
  >
    <div class="container">
      <div class="group-ribbon-card">
        <div class="group-ribbon-copy">
          <p class="group-ribbon-brand">DOP Mart · Đặt đơn nhóm văn phòng</p>
          <h2 id="group-banner-heading" class="group-ribbon-headline">
            Rủ cả team chọn món —
            <span class="group-ribbon-accent">Giao chung một đơn</span>
          </h2>
          <p class="group-ribbon-sub">
            Mở phòng gửi link mời đồng nghiệp tự chọn snack &amp; đồ uống, chốt giỏ một lần giao tận bàn.
          </p>

          <div class="group-ribbon-controls">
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
              class="group-ribbon-cta"
              :disabled="busy"
              @click="handleCreateGroup"
            >
              <UsersRound :size="17" aria-hidden="true" />
              <span>{{ busy ? 'Đang tạo phòng…' : 'Tạo đơn nhóm ngay' }}</span>
              <ArrowRight :size="16" aria-hidden="true" />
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

        <div class="group-ribbon-media" aria-hidden="true">
          <img
            :src="groupOrderArtwork"
            alt=""
            width="1200"
            height="900"
            loading="eager"
            decoding="sync"
          />
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.group-ribbon-card {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1.24fr) minmax(0, 0.76fr);
  align-items: stretch;
  min-height: 224px;
  border-radius: 30px;
  overflow: hidden;
  isolation: isolate;
  background: linear-gradient(
    112deg,
    var(--commerce-action-hover) 0%,
    var(--commerce-action) 48%,
    color-mix(in srgb, var(--commerce-action-hover) 62%, var(--gray-700)) 100%
  );
  color: var(--commerce-paper);
  box-shadow: 0 16px 38px color-mix(in srgb, var(--commerce-action-hover) 20%, transparent);
}

/* Vibrant diagonal ribbon accents echoing Image 1 bottom banner in DOP Mart crimson + gold */
.group-ribbon-card::before {
  content: "";
  position: absolute;
  left: -34px;
  bottom: -68px;
  width: 240px;
  height: 180px;
  border-radius: 40px;
  transform: rotate(-18deg);
  background: linear-gradient(135deg, var(--accent) 0%, var(--commerce-action) 82%);
  opacity: 0.28;
  pointer-events: none;
  z-index: 0;
}

.group-ribbon-card::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(
    96deg,
    var(--commerce-action-hover) 0%,
    var(--commerce-action) 46%,
    color-mix(in srgb, var(--commerce-action) 92%, transparent) 54%,
    color-mix(in srgb, var(--commerce-action) 42%, transparent) 64%,
    transparent 76%
  );
  pointer-events: none;
  z-index: 1;
}

.group-ribbon-copy {
  position: relative;
  z-index: 2;
  min-width: 0;
  padding: clamp(24px, 2.8vw, 34px) clamp(24px, 3vw, 40px);
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
  gap: 10px;
}

.group-ribbon-brand {
  margin: 0;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.11em;
  text-transform: uppercase;
  color: var(--commerce-promo-gold);
}

.group-ribbon-headline {
  position: relative;
  margin: 0;
  padding-bottom: 8px;
  font-family: var(--font-heading);
  font-size: clamp(22px, 2.35vw, 34px);
  font-weight: 850;
  font-style: normal;
  line-height: 1.15;
  letter-spacing: -0.03em;
  color: var(--commerce-paper);
  text-wrap: balance;
}

.group-ribbon-headline::after {
  content: "";
  position: absolute;
  left: 0;
  bottom: 0;
  width: clamp(110px, 22%, 180px);
  height: 3px;
  border-radius: 9999px;
  background: linear-gradient(90deg, var(--accent) 0%, var(--commerce-promo-gold) 70%, transparent 100%);
}

.group-ribbon-accent {
  color: var(--commerce-promo-gold);
}

.group-ribbon-sub {
  margin: 0;
  max-width: 54ch;
  font-size: 14px;
  line-height: 1.5;
  color: color-mix(in srgb, var(--commerce-paper) 92%, var(--commerce-promo-warm));
}

.group-ribbon-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 6px;
}

.group-duration-field {
  display: inline-flex;
  flex: 0 0 auto;
}

.group-duration-select {
  min-height: 44px;
  padding: 0 32px 0 16px;
  border-radius: 9999px;
  border: 1px solid color-mix(in srgb, var(--commerce-paper) 34%, transparent);
  background: color-mix(in srgb, var(--gray-700) 26%, transparent);
  color: var(--commerce-paper);
  font: 650 13.5px/1 var(--font-body);
  cursor: pointer;
  transition: border-color 160ms var(--ease-out), background-color 160ms var(--ease-out);
}

.group-duration-select:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--commerce-paper) 60%, transparent);
  background: color-mix(in srgb, var(--gray-700) 40%, transparent);
}

.group-duration-select option {
  background: var(--gray-700);
  color: var(--commerce-paper);
}

.group-ribbon-cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 22px;
  border: 0;
  border-radius: 9999px;
  background: var(--commerce-paper);
  color: var(--commerce-action-hover);
  font: 750 14px/1 var(--font-body);
  white-space: nowrap;
  cursor: pointer;
  box-shadow: 0 8px 20px color-mix(in srgb, var(--gray-700) 22%, transparent);
  transition:
    background-color 160ms var(--ease-out),
    color 160ms var(--ease-out),
    transform 160ms var(--ease-out);
}

.group-ribbon-cta svg {
  flex: none;
}

.group-ribbon-cta:hover:not(:disabled) {
  background: var(--commerce-promo-gold);
  color: var(--gray-700);
  transform: translateY(-1px);
}

.group-ribbon-cta:active:not(:disabled) {
  transform: scale(0.985);
}

.group-ribbon-cta:disabled {
  opacity: 0.72;
  cursor: wait;
}

.group-invite-toggle {
  min-height: 44px;
  padding: 0 10px;
  border: 0;
  background: transparent;
  color: var(--commerce-paper);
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
  margin-top: 2px;
}

.group-invite-input {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 44px;
  padding: 0 16px;
  border-radius: 9999px;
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
  padding: 0 18px;
  border: 0;
  border-radius: 9999px;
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

.group-ribbon-card :is(button, select, input):focus-visible {
  outline: 2px solid var(--commerce-promo-gold);
  outline-offset: 2px;
}

.group-ribbon-media {
  position: relative;
  z-index: 0;
  min-height: 224px;
  margin-left: -24%;
  overflow: hidden;
}

.group-ribbon-media img {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 42%;
  transition: transform 320ms var(--ease-out);
}

@media (hover: hover) {
  .group-ribbon-card:hover .group-ribbon-media img {
    transform: scale(1.035);
  }
}

@media (max-width: 959px) {
  .group-ribbon-card {
    grid-template-columns: 1fr;
    border-radius: 24px;
  }
  .group-ribbon-card::after {
    background: linear-gradient(
      180deg,
      transparent 0%,
      color-mix(in srgb, var(--commerce-action-hover) 58%, transparent) 38%,
      var(--commerce-action-hover) 52%,
      var(--commerce-action) 100%
    );
  }
  .group-ribbon-media {
    order: -1;
    margin-left: 0;
    min-height: 0;
    aspect-ratio: 16 / 9;
  }
  .group-ribbon-media img {
    position: static;
  }
  .group-ribbon-copy {
    padding: 18px 18px 22px;
  }
}

@media (max-width: 767px) {
  .group-ribbon-card {
    border-radius: 20px;
  }
  .group-ribbon-copy {
    padding: 16px 16px 20px;
    gap: 8px;
  }
  .group-ribbon-headline {
    font-size: 21px;
  }
  .group-ribbon-sub {
    font-size: 13px;
  }
  .group-ribbon-controls {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 8px;
    width: 100%;
  }
  .group-duration-select {
    padding: 0 10px;
    font-size: 13px;
  }
  .group-ribbon-cta {
    width: 100%;
    padding: 0 14px;
    gap: 6px;
    font-size: 13px;
  }
  .group-invite-toggle {
    grid-column: 1 / -1;
    justify-self: start;
    min-height: 38px;
    padding-inline: 2px;
    font-size: 13px;
  }
  .group-invite-form {
    max-width: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .group-ribbon-media img,
  .group-ribbon-cta {
    transition: none;
    transform: none;
  }
}
</style>
