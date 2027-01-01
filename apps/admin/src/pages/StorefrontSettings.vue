<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { AdminRequestError, adminRequest } from '../auth';
import PosButton from '../components/common/PosButton.vue';
import PosError from '../components/common/PosError.vue';
import PosPanelHead from '../components/common/PosPanelHead.vue';
import PosSkeleton from '../components/common/PosSkeleton.vue';
import { useToast } from '../composables/useToast';
import { defaultNotFoundDesign, isNotFoundDesign, notFoundDesigns, type NotFoundDesign } from '../../../storefront-404-designs';

const giftConcepts = [
  { id: 'break-club', label: 'DOP Break Club', description: 'Typography knockout, nền sáng theo màu thẻ và đồ họa thương hiệu DOP.' },
  { id: 'hero-arena', label: 'Hero Arena', description: 'Sân khấu điện ảnh, thẻ và nhân vật đại diện.' },
] as const;
type GiftConcept = typeof giftConcepts[number]['id'];
type Settings = { notFoundDesign: NotFoundDesign; giftConcept: GiftConcept; revision: number };
const endpoint = '/storefront-settings';
const { showToast } = useToast();
const confirmed = ref<Settings | null>(null);
const selected = ref<NotFoundDesign>(defaultNotFoundDesign);
const gift = ref<GiftConcept>('break-club');
const loading = ref(false);
const saving = ref(false);
const error = ref('');
const needsReload = ref(false);
const controller = new AbortController();
const dirty = computed(() => !!confirmed.value && (selected.value !== confirmed.value.notFoundDesign || gift.value !== confirmed.value.giftConcept));
const currentLabel = computed(() => notFoundDesigns.find(item => item.id === confirmed.value?.notFoundDesign)?.label);
const valid = (value: Settings) => isNotFoundDesign(value?.notFoundDesign) && giftConcepts.some(c => c.id === value?.giftConcept) && Number.isSafeInteger(value.revision) && value.revision >= 1;
function accept(value: Settings) {
  if (!valid(value)) throw new Error('Invalid settings');
  confirmed.value = value;
  selected.value = value.notFoundDesign;
  gift.value = value.giftConcept;
  needsReload.value = false;
}
async function load() {
  if (loading.value || saving.value) return;
  loading.value = true;
  error.value = '';
  try {
    const value = await adminRequest<Settings>(endpoint, 'GET', undefined, controller.signal);
    if (!controller.signal.aborted) accept(value);
  } catch {
    if (!controller.signal.aborted) {
      needsReload.value = true;
      error.value = 'Không tải được cài đặt. Vui lòng tải lại.';
    }
  } finally { loading.value = false; }
}
async function save() {
  if (!confirmed.value || !dirty.value || saving.value || loading.value || needsReload.value) return;
  const desired = selected.value;
  const desiredGift = gift.value;
  const revision = confirmed.value.revision;
  const confirmsIntent = (value: Settings) => valid(value) && value.notFoundDesign === desired &&
    value.giftConcept === desiredGift && value.revision > revision;
  saving.value = true;
  error.value = '';
  try {
    const saved = await adminRequest<Settings>(endpoint, 'PATCH', { notFoundDesign: desired, giftConcept: desiredGift, revision }, controller.signal);
    if (!confirmsIntent(saved)) throw new Error('Unverified settings response');
    if (controller.signal.aborted) return;
    accept(saved);
    if (!controller.signal.aborted) showToast('Đã lưu cài đặt Storefront V1', 'neon');
  } catch (failure) {
    if (controller.signal.aborted) return;
    if (failure instanceof AdminRequestError && failure.status === 409) {
      needsReload.value = true;
      error.value = 'Cài đặt đã thay đổi ở phiên khác. Tải lại trước khi lưu.';
    } else {
      // An interrupted response may follow a committed save. Read back before
      // reporting the outcome; never automatically send another PATCH.
      try {
        const server = await adminRequest<Settings>(endpoint, 'GET', undefined, controller.signal);
        if (controller.signal.aborted) return;
        if (confirmsIntent(server)) {
          accept(server);
          showToast('Đã xác nhận cài đặt được lưu', 'neon');
        } else {
          needsReload.value = true;
          error.value = 'Chưa xác nhận lưu thành công. Tải lại để kiểm tra cài đặt hiện tại.';
        }
      } catch {
        if (!controller.signal.aborted) {
          needsReload.value = true;
          error.value = 'Mất kết nối, chưa xác nhận kết quả lưu. Tải lại khi có mạng.';
        }
      }
    }
  } finally { saving.value = false; }
}
onMounted(load);
onBeforeUnmount(() => controller.abort());
</script>

<template>
  <section class="pos-workspace settings-workspace">
    <section class="receipt-ticket settings-panel" :aria-busy="loading || saving">
      <PosPanelHead title="Giao diện Storefront V1" subtitle="Cấu hình đồng bộ cho mọi khách truy cập Storefront V1. Không ảnh hưởng V3/V43."
        :tag-label="confirmed ? 'Đang dùng: ' + currentLabel : ''" />
      <PosError :message="error" />
      <PosSkeleton v-if="loading && !confirmed" :lines="0" :blocks="2" aria-hidden="true" />
      <p v-if="loading && !confirmed" role="status">Đang tải cài đặt…</p>
      <form v-if="confirmed" @submit.prevent="save">
        <fieldset class="settings-choices" :disabled="loading || saving || needsReload">
          <legend class="settings-legend">Trang 404 · Chọn 1 trong 4 mẫu</legend>
          <label v-for="item in notFoundDesigns" :key="item.id" class="settings-choice" :class="{ 'is-selected': selected === item.id }">
            <span class="settings-art"><img :src="item.artwork" :alt="item.description" :width="item.width" :height="item.height" /></span>
            <span class="settings-choice-detail">
              <input v-model="selected" type="radio" name="404-design" :value="item.id" />
              <span class="settings-choice-text">
                <strong>{{ item.label }}</strong>
                <small>{{ item.description }}</small>
                <span v-if="confirmed.notFoundDesign === item.id" class="settings-current">Đang sử dụng</span>
                <span v-else-if="defaultNotFoundDesign === item.id" class="settings-default">Mặc định hệ thống</span>
              </span>
            </span>
          </label>
        </fieldset>
        <fieldset class="settings-choices gift-choices" :disabled="loading || saving || needsReload">
          <legend class="settings-legend">Thẻ trả trước · Concept hiển thị V1</legend>
          <label v-for="item in giftConcepts" :key="item.id" class="settings-choice" :class="{ 'is-selected': gift === item.id }">
            <span class="settings-choice-detail">
              <input v-model="gift" type="radio" name="gift-concept" :value="item.id" />
              <span class="settings-choice-text">
                <strong>{{ item.label }}</strong>
                <small>{{ item.description }}</small>
                <span v-if="confirmed.giftConcept === item.id" class="settings-current">Đang sử dụng</span>
                <span v-else-if="item.id === 'break-club'" class="settings-default">Mặc định hệ thống</span>
              </span>
            </span>
          </label>
        </fieldset>
        <div class="settings-actions">
          <p role="status">{{ needsReload ? 'Cần tải lại để xác nhận dữ liệu.' : dirty ? 'Có thay đổi chưa lưu.' : 'Cài đặt đã đồng bộ.' }}</p>
          <PosButton :disabled="saving || loading" @click="load">Tải lại</PosButton>
          <PosButton tone="primary" type="submit" :disabled="!dirty || needsReload || loading" :loading="saving">{{ saving ? 'Đang lưu…' : 'Lưu cài đặt' }}</PosButton>
        </div>
      </form>
      <PosButton v-else-if="!loading" @click="load">Thử lại</PosButton>
    </section>
  </section>
</template>

<style scoped>
.settings-panel { min-width: 0; padding: 20px; }
.settings-choices { border: 0; margin: 0; padding: 0; min-width: 0; display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,260px),1fr)); gap: 16px; }
.gift-choices { margin-top: 24px; }
.settings-legend { margin-bottom: 12px; color: var(--text-ink); font-weight: 700; }
.settings-choice { display: flex; flex-direction: column; min-width: 0; border: 1px solid var(--line-crisp); border-radius: 12px; overflow: hidden; cursor: pointer; }
.settings-choice.is-selected { border-color: var(--neon); outline: 1px solid var(--neon); }
.settings-choice:focus-within { outline: 2px solid var(--sky); outline-offset: 3px; }
.settings-art { position: relative; flex: none; overflow: hidden; aspect-ratio: 16 / 10; background: var(--surface-receipt-paper); }
.settings-art img { position: absolute; inset: 12px; display: block; width: calc(100% - 24px); height: calc(100% - 24px); object-fit: contain; }
.settings-choice-detail { display: flex; align-items: flex-start; padding: 12px; gap: 12px; min-height: 72px; }
.settings-choice-detail input { flex: 0 0 auto; width: 20px; height: 20px; margin-top: 2px; accent-color: var(--neon); }
.settings-choice-text { display: grid; gap: 6px; min-width: 0; color: var(--text-ink); }
.settings-choice-text small { color: var(--text-dim); line-height: 1.5; }
.settings-current, .settings-default { font-weight: 700; font-size: var(--fs-xs); }
.settings-current { color: var(--neon); }
.settings-default { color: var(--sky); }
.settings-actions { display: flex; align-items: center; justify-content: flex-end; gap: 12px; margin-top: 20px; flex-wrap: wrap; }
.settings-actions p { margin: 0 auto 0 0; color: var(--text-dim); }
@media (min-width: 375px) and (max-width: 767px) {
  .settings-choices { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .settings-choice-detail { padding: 10px; gap: 7px; min-height: 62px; }
  .settings-choice-detail input { width: 17px; height: 17px; }
  .settings-choice-text strong { font-size: var(--fs-xs); }
  /* The image alt already describes the illustration; keep all four choices compact on phones. */
  .settings-choices:not(.gift-choices) .settings-choice-text small { display: none; }
  .settings-art img { inset: 6px; width: calc(100% - 12px); height: calc(100% - 12px); }
}
@media(max-width: 767px) {
  .settings-panel { padding: 14px; }
  .settings-choices { gap: 12px; }
  .settings-actions { margin-top: 12px; }
  .settings-actions p { flex: 1 0 100%; }
  .settings-actions .pos-btn { min-height: 44px; }
}
</style>
