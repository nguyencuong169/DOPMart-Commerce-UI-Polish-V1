<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { plain } from '../domain/catalog'
import { adTypes } from '../forms/validation'
import AppIcon from '../components/AppIcon.vue'
import BaseButton from '../components/common/BaseButton.vue'
import IconButton from '../components/common/IconButton.vue'
import EmptyState from '../components/common/EmptyState.vue'
import StatusMessage from '../components/common/StatusMessage.vue'

export interface ClassifiedPost {
  id?: string
  type: string
  title: string
  body: string
  contact: string
  created?: number
  until?: number
  ended?: boolean
}

export interface ClassifiedEntry {
  key: string
  index: number | string
  own: boolean
  expired: boolean
  untilLabel?: string
  post: ClassifiedPost
}

const props = defineProps<{
  tab: 'all' | 'mine'
  live: boolean
  saved: boolean
  message: string
  status?: 'loading' | 'ready' | 'error' | 'guest'
  error?: string
  busy?: boolean
  ownCount: number
  hiddenCount: number
  entries: ClassifiedEntry[]
  onSelectTab: (next: 'all' | 'mine') => void
  onCopyContact: (contact: string) => void
}>()

const activeType = shallowRef<string>('Tất cả')
const query = shallowRef('')
const copiedKey = shallowRef('')

const categoryFilters = computed(() => {
  const counts = new Map<string, number>()
  for (const item of props.entries) {
    counts.set(item.post.type, (counts.get(item.post.type) ?? 0) + 1)
  }
  return [
    { label: 'Tất cả', count: props.entries.length },
    ...adTypes.map(type => ({ label: type, count: counts.get(type) ?? 0 })),
  ]
})

const filteredEntries = computed(() => {
  const terms = plain(query.value).split(/\s+/).filter(Boolean)
  return props.entries.filter(entry => {
    if (activeType.value !== 'Tất cả' && entry.post.type !== activeType.value) return false
    if (!terms.length) return true
    const haystack = plain(`${entry.post.type} ${entry.post.title} ${entry.post.body} ${entry.post.contact}`)
    return terms.every(t => haystack.includes(t))
  })
})

function toneForType(type: string): string {
  if (type === 'Cần bán') return 'is-sell'
  if (type === 'Cần mua') return 'is-buy'
  if (type === 'Tặng đồ') return 'is-gift'
  return 'is-swap'
}

function handleCopy(key: string, contact: string) {
  props.onCopyContact(contact)
  copiedKey.value = key
  window.setTimeout(() => {
    if (copiedKey.value === key) copiedKey.value = ''
  }, 2200)
}

function resetFilters() {
  activeType.value = 'Tất cả'
  query.value = ''
}
</script>

<template>
  <div class="v43-classifieds">
    <div class="v43-classifieds-top">
      <div class="v43-classifieds-tabs" role="tablist" aria-label="Bảng tin văn phòng">
        <button
          type="button"
          role="tab"
          class="v43-classifieds-tab"
          :aria-selected="tab === 'all'"
          @click="onSelectTab('all')"
        >
          <span>Bảng tin</span>
          <span class="v43-tab-count">{{ tab === 'all' ? entries.length : undefined }}</span>
        </button>
        <button
          type="button"
          role="tab"
          class="v43-classifieds-tab"
          :aria-selected="tab === 'mine'"
          @click="onSelectTab('mine')"
        >
          <span>Tin của tôi</span>
          <span class="v43-tab-count">{{ ownCount }}</span>
        </button>
      </div>

      <label class="v43-classifieds-search">
        <AppIcon name="search" />
        <span class="sr">Tìm tin rao vặt</span>
        <input
          v-model="query"
          type="search"
          maxlength="80"
          placeholder="Tìm món đồ, phòng ban, tầng…"
        />
        <button
          v-if="query"
          type="button"
          class="v43-search-reset"
          aria-label="Xóa từ khóa tìm tin"
          @click="query = ''"
        >
          <AppIcon name="close" />
        </button>
      </label>
    </div>

    <div class="v43-classifieds-chips" role="group" aria-label="Lọc theo loại tin">
      <button
        v-for="cat in categoryFilters"
        :key="cat.label"
        type="button"
        class="v43-classifieds-chip"
        :aria-pressed="activeType === cat.label"
        @click="activeType = cat.label"
      >
        <span>{{ cat.label }}</span>
        <small>{{ cat.count }}</small>
      </button>
    </div>

    <StatusMessage v-if="message" tone="success">{{ message }}</StatusMessage>

    <StatusMessage v-if="error && status === 'ready'" tone="error">{{ error }}</StatusMessage>
    <p class="v43-classifieds-note">
      {{
        !live && !saved
          ? 'Trình duyệt đang tắt bộ nhớ cục bộ; tin vừa đăng chỉ lưu trong phiên mở hiện tại.'
          : live
            ? 'Bảng tin nội bộ dành cho đồng nghiệp trao đổi đồ dùng cá nhân, sách và phụ kiện bàn làm việc. Mỗi tin hiển thị trong 7 ngày.'
            : 'Tin mẫu lưu trên trình duyệt này và hiển thị trong 7 ngày.'
      }}
    </p>

    <EmptyState v-if="status === 'guest'" icon="board" title="Đăng nhập để xem bảng tin" description="Tin rao và báo cáo được lưu theo tài khoản của bạn.">
      <BaseButton action="ads-login">Đăng nhập</BaseButton>
    </EmptyState>
    <StatusMessage v-else-if="status === 'loading'" tone="info">Đang tải bảng tin…</StatusMessage>
    <div v-else-if="status === 'error'" class="stack">
      <StatusMessage tone="error">{{ error }}</StatusMessage>
      <BaseButton action="ads-retry" variant="light">Thử lại</BaseButton>
    </div>
    <div v-else-if="filteredEntries.length" class="v43-ad-grid">
      <article
        v-for="item in filteredEntries"
        :key="item.key"
        class="ad v43-ad-card"
        :class="{ 'is-expired': item.expired, 'is-own': item.own }"
      >
        <header class="v43-ad-head">
          <div class="v43-ad-badges">
            <span class="v43-ad-type" :class="toneForType(item.post.type)">{{ item.post.type }}</span>
            <span v-if="item.own" class="v43-ad-owner-tag">Tin của bạn</span>
            <span v-if="item.untilLabel" class="v43-ad-expiry" :class="{ 'is-ended': item.expired }">
              {{ item.untilLabel }}
            </span>
          </div>

          <div v-if="item.own" class="v43-ad-actions">
            <IconButton action="edit-ad" icon="edit" label="Sửa tin của bạn" :data-id="item.index" :disabled="busy" />
            <IconButton action="delete-ad" icon="trash" label="Xóa tin của bạn" :data-id="item.index" :disabled="busy" />
          </div>
          <button
            v-else
            type="button"
            class="v43-ad-report"
            data-act="report-ad"
            :data-id="item.index"
            :disabled="busy"
          >
            Ẩn / Báo cáo
          </button>
        </header>

        <div class="v43-ad-main">
          <h3>{{ item.post.title }}</h3>
          <p>{{ item.post.body }}</p>
        </div>

        <footer class="v43-ad-foot">
          <div class="v43-ad-contact">
            <AppIcon name="person" />
            <span>{{ item.post.contact }}</span>
          </div>

          <div class="v43-ad-foot-tools">
            <button
              v-if="item.own"
              type="button"
              class="v43-ad-pill-btn"
              :data-act="item.expired ? 'renew-ad' : 'finish-ad'"
              :data-id="item.index"
            :disabled="busy"
            >
              {{ item.expired ? 'Đăng lại 7 ngày' : 'Kết thúc tin' }}
            </button>
            <button
              type="button"
              class="v43-ad-copy-btn"
              :aria-label="'Sao chép liên hệ ' + item.post.contact"
              @click="handleCopy(item.key, item.post.contact)"
            >
              <AppIcon name="copy" />
              <span>{{ copiedKey === item.key ? 'Đã chép' : 'Chép liên hệ' }}</span>
            </button>
          </div>
        </footer>
      </article>
    </div>

    <EmptyState
      v-else
      icon="board"
      :title="entries.length ? 'Không có tin khớp bộ lọc' : tab === 'mine' ? 'Bạn chưa đăng tin nào' : 'Chưa có tin đang hiển thị'"
      :description="entries.length ? 'Thử đổi loại tin hoặc xóa từ khóa tìm kiếm.' : 'Đăng tin cần mua, thanh lý, trao đổi hoặc tặng đồ cho đồng nghiệp cùng tòa nhà.'"
    >
      <BaseButton v-if="entries.length" variant="light" @click="resetFilters">Xóa bộ lọc</BaseButton>
    </EmptyState>

    <div v-if="tab === 'all' && hiddenCount > 0 && (!live || status === 'ready')" class="v43-classifieds-restore">
      <button type="button" class="v43-ad-pill-btn" data-act="show-hidden" :disabled="busy">
        Hiện lại {{ hiddenCount }} tin đã ẩn
      </button>
    </div>
  </div>
</template>

<style scoped>
.v43-classifieds {
  display: grid;
  gap: 14px;
}

.v43-classifieds-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
}

.v43-classifieds-tabs {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  border-radius: 999px;
  background: rgba(7, 26, 66, .48);
  box-shadow: inset 0 0 0 1px rgba(203, 230, 255, .22);
}

.v43-classifieds-tab {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-block-size: var(--hit);
  padding: 6px 15px;
  border-radius: 999px;
  color: rgba(232, 243, 255, .88);
  font-size: .88rem;
  font-weight: 600;
}

.v43-classifieds-tab[aria-selected=true] {
  background: var(--on-brand);
  color: #133c7f;
  font-weight: 700;
  box-shadow: 0 4px 12px rgba(3, 19, 50, .24);
}

.v43-tab-count:empty {
  display: none;
}

.v43-tab-count {
  display: inline-grid;
  place-items: center;
  min-inline-size: 1.6em;
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, .14);
  font-size: .75rem;
  font-variant-numeric: tabular-nums;
}

.v43-classifieds-tab[aria-selected=true] .v43-tab-count {
  background: rgba(19, 60, 127, .12);
  color: #133c7f;
}

.v43-classifieds-search {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 250px;
  max-inline-size: 380px;
  min-block-size: var(--hit);
  padding-inline: 14px 6px;
  border-radius: 999px;
  border: 1px solid rgba(203, 230, 255, .26);
  background: rgba(7, 26, 66, .38);
}

.v43-classifieds-search:focus-within {
  border-color: var(--on-brand);
  background: rgba(7, 26, 66, .58);
}

.v43-classifieds-search :deep(.ico) {
  flex: none;
  inline-size: 18px;
  block-size: 18px;
  color: var(--secondary);
}

.v43-classifieds-search input {
  flex: 1;
  min-inline-size: 0;
  min-block-size: 40px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--on-brand);
  font: inherit;
  font-size: .88rem;
  outline: none;
}

.v43-classifieds-search input::placeholder {
  color: var(--secondary);
}

.v43-search-reset {
  display: grid;
  place-items: center;
  inline-size: var(--hit);
  block-size: var(--hit);
  border-radius: 50%;
}

.v43-classifieds-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.v43-classifieds-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-block-size: var(--hit);
  padding: 6px 13px;
  border-radius: 999px;
  border: 1px solid rgba(203, 230, 255, .2);
  background: rgba(255, 255, 255, .055);
  color: var(--secondary);
  font-size: .83rem;
  font-weight: 600;
}

.v43-classifieds-chip small {
  font-size: .75rem;
  opacity: .82;
  font-variant-numeric: tabular-nums;
}

.v43-classifieds-chip[aria-pressed=true] {
  background: rgba(255, 255, 255, .18);
  border-color: rgba(203, 230, 255, .52);
  color: var(--on-brand);
}

.v43-classifieds-note {
  margin: 0;
  color: var(--secondary);
  font-size: .84rem;
  line-height: 1.45;
}

.v43-ad-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

#drawer[data-page=ads] .v43-ad-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 20px;
  border-radius: 20px;
  border: 1px solid rgba(203, 230, 255, .24);
  background: linear-gradient(165deg, rgba(255, 255, 255, .11), rgba(255, 255, 255, .04));
  box-shadow: 0 12px 28px rgba(3, 19, 50, .18);
}

#drawer[data-page=ads] .v43-ad-card.is-expired {
  opacity: .72;
}

.v43-ad-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.v43-ad-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.v43-ad-type {
  padding: 4px 11px;
  border-radius: 999px;
  font-size: .76rem;
  font-weight: 700;
}

.v43-ad-type.is-sell {
  background: rgba(255, 226, 154, .2);
  color: #ffe29a;
}

.v43-ad-type.is-buy {
  background: rgba(164, 216, 255, .2);
  color: #cdeaff;
}

.v43-ad-type.is-gift {
  background: rgba(169, 243, 208, .2);
  color: #b8f7d8;
}

.v43-ad-type.is-swap {
  background: rgba(214, 196, 255, .2);
  color: #e4d7ff;
}

.v43-ad-owner-tag,
.v43-ad-expiry {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(255, 255, 255, .09);
  color: var(--secondary);
  font-size: .75rem;
  font-weight: 500;
}

.v43-ad-expiry.is-ended {
  background: rgba(255, 160, 178, .16);
  color: #ffd0d7;
}

.v43-ad-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.v43-ad-report {
  min-block-size: var(--hit);
  padding-inline: 10px;
  border-radius: 999px;
  color: var(--secondary);
  font-size: .78rem;
  font-weight: 500;
}

.v43-ad-report:hover {
  color: var(--on-brand);
  background: rgba(255, 255, 255, .08);
}

.v43-ad-main {
  display: grid;
  gap: 6px;
}

#drawer[data-page=ads] .v43-ad-main h3 {
  margin: 0;
  font-size: 1.12rem;
  line-height: 1.32;
  color: var(--on-brand);
}

.v43-ad-main p {
  margin: 0;
  color: #e3f0ff;
  font-size: .9rem;
  line-height: 1.52;
}

.v43-ad-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding-top: 10px;
  border-top: 1px solid rgba(203, 230, 255, .16);
}

.v43-ad-contact {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-inline-size: 0;
  color: var(--secondary);
  font-size: .84rem;
  font-weight: 500;
}

.v43-ad-contact :deep(.ico) {
  flex: none;
  inline-size: 16px;
  block-size: 16px;
}

.v43-ad-foot-tools {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.v43-ad-copy-btn,
.v43-ad-pill-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-block-size: var(--hit);
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid rgba(203, 230, 255, .24);
  background: rgba(255, 255, 255, .07);
  color: var(--on-brand);
  font-size: .8rem;
  font-weight: 600;
}

.v43-ad-copy-btn :deep(.ico) {
  inline-size: 15px;
  block-size: 15px;
}

@media (hover: hover) and (pointer: fine) {
  .v43-ad-copy-btn:hover,
  .v43-ad-pill-btn:hover {
    border-color: rgba(203, 230, 255, .48);
    background: rgba(255, 255, 255, .14);
  }
}

.v43-classifieds-restore {
  display: flex;
  justify-content: center;
}

@media (max-width: 820px) {
  .v43-ad-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .v43-classifieds-search {
    max-inline-size: none;
  }
}
</style>
