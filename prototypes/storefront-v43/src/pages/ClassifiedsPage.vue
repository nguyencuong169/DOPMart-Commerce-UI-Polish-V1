<script setup lang="ts">
import { computed, nextTick, reactive, shallowRef, useTemplateRef } from 'vue'
import { plain } from '../domain/catalog'
import { classifiedBodyParts, classifiedHotScore, classifiedTags } from '../../../../apps/storefront/src/utils/classifiedTrends.ts'
import { adDetail, adTypes } from '../forms/validation'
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
  detail?: string | null
  created?: number
  until?: number
  ended?: boolean
  author?: string
  likeCount?: number
  commentCount?: number
  liked?: boolean
  images?: { id: string; url: string }[]
}

interface Comment { id: string; author: string; own: boolean; body: string; created: number; parentId?: string | null; likeCount?: number; liked?: boolean }
interface Thread { open: boolean; loaded: boolean; busy: boolean; items: Comment[]; text: string; error: string; replyTo: Comment | null }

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
  imageBase?: string
  onSelectTab: (next: 'all' | 'mine') => void
  onCopyContact: (contact: string) => void
  onLike?: (post: ClassifiedPost) => Promise<{ liked: boolean; likeCount: number }>
  onLoadComments?: (id: string) => Promise<Comment[]>
  onAddComment?: (id: string, body: string, parentId?: string) => Promise<Comment>
  onLikeComment?: (id: string, commentId: string) => Promise<{ liked: boolean; likeCount: number }>
  onRemoveComment?: (id: string, commentId: string) => Promise<unknown>
}>()

const activeType = shallowRef<string>('Tất cả')
const query = shallowRef('')
const copiedKey = shallowRef('')
const sortMode = shallowRef<'new' | 'hot'>('new')
const activeTag = shallowRef('')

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

// Trending reads engagement and age; sample posts have neither, so they keep their saved order.
const heat = (post: ClassifiedPost) => classifiedHotScore({ likeCount: post.likeCount ?? 0, commentCount: post.commentCount ?? 0, created: post.created ?? 0 })
const hotIds = computed(() => new Set([...props.entries].filter(e => e.post.id && !e.expired && heat(e.post) > 0)
  .sort((a, b) => heat(b.post) - heat(a.post)).slice(0, 3).map(e => e.post.id)))

const filteredEntries = computed(() => {
  const terms = plain(query.value).split(/\s+/).filter(Boolean)
  const rows = props.entries.filter(entry => {
    if (activeType.value !== 'Tất cả' && entry.post.type !== activeType.value) return false
    if (activeTag.value && !classifiedTags(entry.post).includes(activeTag.value)) return false
    if (!terms.length) return true
    const haystack = plain(`${entry.post.type} ${entry.post.title} ${entry.post.body} ${entry.post.contact} ${entry.post.detail ?? ''}`)
    return terms.every(t => haystack.includes(t))
  })
  return sortMode.value === 'hot' ? [...rows].sort((a, b) => heat(b.post) - heat(a.post)) : rows
})
const pickTag = (tag: string) => { activeTag.value = activeTag.value === tag ? '' : tag }

const TONES: Record<string, string> = {
  'Cần bán': 'is-sell', 'Cần mua': 'is-buy', 'Tặng đồ': 'is-gift', 'Trao đổi': 'is-swap',
  'Chia sẻ': 'is-share', 'Tìm đồ thất lạc': 'is-lost', 'Âm nhạc': 'is-music', 'Ăn uống': 'is-food',
}
const toneForType = (type: string) => TONES[type] ?? 'is-swap'
const NO_CONTACT = 'Nhắn trong bình luận'

// Likes and comments only exist on the live board (the sample board has no server to ask).
const social = computed(() => Boolean(props.onLike && props.onLoadComments && props.onAddComment))
const threads = reactive<Record<string, Thread>>({})
const liking = new Set<string>()
const thread = (id: string): Thread => (threads[id] ??= { open: false, loaded: false, busy: false, items: [], text: '', error: '', replyTo: null })

async function like(post: ClassifiedPost) {
  const id = post.id
  if (!id || !props.onLike || liking.has(id)) return
  liking.add(id)
  const was = { liked: Boolean(post.liked), count: post.likeCount ?? 0 }
  post.liked = !was.liked
  post.likeCount = Math.max(0, was.count + (post.liked ? 1 : -1))
  try {
    const result = await props.onLike(post)
    post.liked = result.liked
    post.likeCount = result.likeCount
  } catch {
    post.liked = was.liked
    post.likeCount = was.count
  } finally {
    liking.delete(id)
  }
}
async function toggleThread(post: ClassifiedPost) {
  const id = post.id
  if (!id || !props.onLoadComments) return
  const t = thread(id)
  t.open = !t.open
  if (!t.open || t.loaded) return
  try {
    t.items = await props.onLoadComments(id)
    t.loaded = true
    t.error = ''
    post.commentCount = t.items.length
  } catch {
    t.error = 'Chưa tải được bình luận.'
  }
}
async function sendComment(post: ClassifiedPost) {
  const id = post.id
  const t = id ? thread(id) : undefined
  const body = t?.text.trim()
  if (!id || !t || !body || t.busy || !props.onAddComment) return
  t.busy = true
  t.error = ''
  try {
    t.items = [...t.items, await props.onAddComment(id, body, t.replyTo?.id)]
    t.text = ''
    t.replyTo = null
    post.commentCount = t.items.length
  } catch (error) {
    t.error = (error as { status?: number }).status === 429 ? 'Bạn đã bình luận khá nhiều trong tin này.' : 'Chưa gửi được bình luận. Thử lại.'
  } finally {
    t.busy = false
  }
}
async function removeComment(post: ClassifiedPost, comment: Comment) {
  const id = post.id
  if (!id || !props.onRemoveComment) return
  const t = thread(id)
  try {
    await props.onRemoveComment(id, comment.id)
    t.items = t.items.filter(c => c.id !== comment.id && c.parentId !== comment.id)
    if (t.replyTo && !t.items.some(c => c.id === t.replyTo!.id)) t.replyTo = null
    post.commentCount = t.items.length
  } catch {
    t.error = 'Chưa xóa được bình luận. Thử lại.'
  }
}

// Each comment is followed by its replies; a reply whose comment is gone stands on its own.
function threadRows(id: string) {
  const items = thread(id).items, ids = new Set(items.map(c => c.id))
  return items.filter(c => !c.parentId || !ids.has(c.parentId)).flatMap(c => [{ c, reply: false }, ...items.filter(r => r.parentId === c.id).map(r => ({ c: r, reply: true }))])
}
const likingComment = new Set<string>()
async function likeComment(post: ClassifiedPost, comment: Comment) {
  const id = post.id
  if (!id || !props.onLikeComment || likingComment.has(comment.id)) return
  likingComment.add(comment.id)
  const was = { liked: Boolean(comment.liked), count: comment.likeCount ?? 0 }
  comment.liked = !was.liked
  comment.likeCount = Math.max(0, was.count + (comment.liked ? 1 : -1))
  try {
    const result = await props.onLikeComment(id, comment.id)
    comment.liked = result.liked
    comment.likeCount = result.likeCount
  } catch {
    comment.liked = was.liked
    comment.likeCount = was.count
  } finally {
    likingComment.delete(comment.id)
  }
}
// Photos open in a native dialog; each post keeps its own index.
const viewer = shallowRef<{ images: { id: string; url: string }[]; index: number; title: string } | null>(null)
const viewerEl = useTemplateRef<HTMLDialogElement>('viewerEl')
const imageSrc = (url: string) => (props.imageBase ?? '') + url
function openPhoto(post: ClassifiedPost, index: number) {
  viewer.value = { images: [...(post.images ?? [])], index, title: post.title }
  void nextTick(() => { if (viewerEl.value && !viewerEl.value.open) viewerEl.value.showModal() })
}
function closePhoto() { viewerEl.value?.close() }
function stepPhoto(by: number) {
  const v = viewer.value
  if (v) viewer.value = { ...v, index: (v.index + by + v.images.length) % v.images.length }
}
const detailLabel = (type: string) => adDetail[type]?.label ?? 'Chi tiết'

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

      <button v-if="social" type="button" class="v43-classifieds-chip v43-classifieds-trend" :aria-pressed="sortMode === 'hot'" @click="sortMode = sortMode === 'hot' ? 'new' : 'hot'">
        Xu hướng
      </button>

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
      <button v-if="activeTag" type="button" class="v43-classifieds-chip" aria-pressed="true" :aria-label="'Bỏ lọc #' + activeTag" @click="activeTag = ''">
        <span>#{{ activeTag }}</span><small>✕</small>
      </button>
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
            ? 'Bảng tin nội bộ của đồng nghiệp: mua bán, tặng đồ, tìm đồ thất lạc, chia sẻ, âm nhạc và ăn uống. Mỗi tin hiển thị trong 7 ngày.'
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
            <span v-if="item.post.id && hotIds.has(item.post.id)" class="v43-ad-hot">Đang hot</span>
            <span v-if="item.own" class="v43-ad-owner-tag">Tin của bạn</span>
            <span v-else-if="item.post.author" class="v43-ad-owner-tag">{{ item.post.author }}</span>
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
          <p v-if="item.post.detail" class="v43-ad-detail"><strong>{{ detailLabel(item.post.type) }}</strong> {{ item.post.detail }}</p>
          <ul v-if="item.post.images?.length" class="v43-ad-gallery" :data-count="item.post.images.length">
            <li v-for="(img, i) in item.post.images" :key="img.id">
              <button type="button" :aria-label="`Xem ảnh ${i + 1} trên ${item.post.images.length}: ${item.post.title}`" @click="openPhoto(item.post, i)">
                <img :src="imageSrc(img.url)" :alt="`Ảnh ${i + 1} của tin ${item.post.title}`" loading="lazy" decoding="async">
              </button>
            </li>
          </ul>
          <p><template v-for="(part, i) in classifiedBodyParts(item.post.body)" :key="i"><button v-if="part.tag" type="button" class="v43-ad-tag" @click="pickTag(part.tag)">{{ part.text }}</button><template v-else>{{ part.text }}</template></template></p>
        </div>

        <footer class="v43-ad-foot">
          <div v-if="item.post.contact !== NO_CONTACT" class="v43-ad-contact">
            <AppIcon name="person" />
            <span>{{ item.post.contact }}</span>
          </div>
          <span v-else class="v43-ad-contact">Nhắn trong bình luận</span>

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
              v-if="item.post.contact !== NO_CONTACT"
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

        <div v-if="social && item.post.id" class="v43-ad-social">
          <div class="v43-ad-social-bar">
            <button type="button" class="v43-ad-pill-btn v43-ad-like" :class="{ 'is-on': item.post.liked }" :aria-pressed="Boolean(item.post.liked)" @click="like(item.post)">
              <AppIcon name="heart" />
              <span>{{ item.post.liked ? 'Đã thích' : 'Thích' }} · {{ item.post.likeCount ?? 0 }}</span>
            </button>
            <button type="button" class="v43-ad-pill-btn" :aria-expanded="thread(item.post.id).open" @click="toggleThread(item.post)">
              <span>Bình luận · {{ item.post.commentCount ?? 0 }}</span>
            </button>
          </div>
          <div v-if="thread(item.post.id).open" class="v43-ad-thread">
            <ul v-if="thread(item.post.id).items.length" class="v43-ad-comments">
              <li v-for="row in threadRows(item.post.id)" :key="row.c.id" :class="{ 'is-reply': row.reply }">
                <strong>{{ row.c.own ? row.c.author + ' (bạn)' : row.c.author }}</strong>
                <p>{{ row.c.body }}</p>
                <div class="v43-ad-cmeta">
                  <button v-if="onLikeComment" type="button" class="v43-ad-report" :class="{ 'is-on': row.c.liked }" :aria-pressed="Boolean(row.c.liked)" @click="likeComment(item.post, row.c)">{{ row.c.liked ? 'Đã thích' : 'Thích' }}{{ row.c.likeCount ? ' · ' + row.c.likeCount : '' }}</button>
                  <button type="button" class="v43-ad-report" @click="thread(item.post.id).replyTo = row.c">Trả lời</button>
                  <button v-if="row.c.own || item.own" type="button" class="v43-ad-report" @click="removeComment(item.post, row.c)">Xóa</button>
                </div>
              </li>
            </ul>
            <p v-else-if="thread(item.post.id).loaded" class="v43-ad-thread-note">Chưa có bình luận. Mở lời đi nào.</p>
            <p v-if="thread(item.post.id).error" class="v43-ad-thread-note" role="alert">{{ thread(item.post.id).error }}</p>
 <p v-if="thread(item.post.id).replyTo" class="v43-ad-thread-note">Đang trả lời {{ thread(item.post.id).replyTo!.author }} · <button type="button" class="v43-ad-report" @click="thread(item.post.id).replyTo = null">Hủy</button></p>
            <form class="v43-ad-reply" @submit.prevent="sendComment(item.post)">
              <input v-model="thread(item.post.id).text" maxlength="300" autocomplete="off" aria-label="Viết bình luận" :placeholder="thread(item.post.id).replyTo ? 'Trả lời ' + thread(item.post.id).replyTo!.author + '…' : 'Viết bình luận…'" :disabled="thread(item.post.id).busy" />
              <button type="submit" class="v43-ad-pill-btn" :disabled="thread(item.post.id).busy || !thread(item.post.id).text.trim()">Gửi</button>
            </form>
          </div>
        </div>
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

  <dialog ref="viewerEl" class="v43-photo-viewer" aria-label="Xem ảnh" @close="viewer = null" @click.self="closePhoto"
    @keydown.left.prevent="stepPhoto(-1)" @keydown.right.prevent="stepPhoto(1)">
    <template v-if="viewer">
      <img :src="imageSrc(viewer.images[viewer.index]!.url)" :alt="`Ảnh ${viewer.index + 1} của tin ${viewer.title}`">
      <button type="button" class="v43-photo-btn v43-photo-close" aria-label="Đóng ảnh" @click="closePhoto">×</button>
      <template v-if="viewer.images.length > 1">
        <button type="button" class="v43-photo-btn v43-photo-prev" aria-label="Ảnh trước" @click="stepPhoto(-1)">‹</button>
        <button type="button" class="v43-photo-btn v43-photo-next" aria-label="Ảnh sau" @click="stepPhoto(1)">›</button>
        <p class="v43-photo-count" role="status">{{ viewer.index + 1 }} / {{ viewer.images.length }}</p>
      </template>
    </template>
  </dialog>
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

.v43-ad-hot {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(255, 226, 154, .22);
  color: #ffe29a;
  font-size: .76rem;
  font-weight: 800;
}

.v43-ad-tag {
  display: inline;
  min-block-size: 0;
  padding: 0;
  border: 0;
  background: none;
  color: #cdeaff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.v43-ad-tag:hover { text-decoration: underline; }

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

.v43-ad-type.is-share {
  background: rgba(255, 197, 49, .2);
  color: #ffe08a;
}

.v43-ad-type.is-lost {
  background: rgba(255, 160, 110, .2);
  color: #ffd2b8;
}

.v43-ad-type.is-music {
  background: rgba(240, 160, 255, .2);
  color: #f6d3ff;
}

.v43-ad-type.is-food {
  background: rgba(255, 150, 150, .2);
  color: #ffd0d0;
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

/* Social row: like + comment toggle, then the thread. */
.v43-ad-social { display: grid; gap: 10px; padding-top: 10px; border-top: 1px solid rgba(203, 230, 255, .16); }
.v43-ad-social-bar { display: flex; flex-wrap: wrap; gap: 6px; }
.v43-ad-like :deep(.ico) { inline-size: 15px; block-size: 15px; }
.v43-ad-like.is-on { border-color: rgba(255, 160, 178, .6); background: rgba(255, 160, 178, .18); color: #ffd0d7; }
.v43-ad-like.is-on :deep(.ico) { fill: currentColor; }
.v43-ad-thread { display: grid; gap: 8px; }
.v43-ad-comments { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.v43-ad-comments li { display: grid; gap: 2px; padding: 8px 12px; border-radius: 12px; background: rgba(255, 255, 255, .07); }
.v43-ad-comments strong { font-size: .8rem; color: var(--on-brand); }
.v43-ad-comments p, .v43-ad-thread-note { margin: 0; color: #e3f0ff; font-size: .86rem; line-height: 1.45; overflow-wrap: anywhere; }
.v43-ad-comments li.is-reply { margin-inline-start: 22px; background: rgba(255, 255, 255, .04); }
.v43-ad-cmeta { display: flex; flex-wrap: wrap; gap: 4px 12px; }
.v43-ad-cmeta .is-on { color: #ffd0d7; }
.v43-ad-detail { margin: 6px 0 0; padding: 6px 12px; inline-size: fit-content; max-inline-size: 100%; border-radius: 10px; background: rgba(255, 255, 255, .1); color: var(--on-brand); font-size: .86rem; }
.v43-ad-reply { display: flex; gap: 6px; }
.v43-ad-reply input { flex: 1; min-inline-size: 0; min-block-size: var(--hit); padding: 0 14px; border-radius: 999px; border: 1px solid rgba(203, 230, 255, .24); background: rgba(7, 26, 66, .48); color: var(--on-brand); font: inherit; }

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
.v43-ad-gallery { display: grid; inline-size: 100%; gap: 4px; margin: 8px 0 0; padding: 0; list-style: none; border-radius: 12px; overflow: hidden; aspect-ratio: 16 / 10; max-block-size: 360px; }
.v43-ad-gallery li { min-inline-size: 0; min-block-size: 0; }
.v43-ad-gallery[data-count="1"] { grid-template-columns: 1fr; }
.v43-ad-gallery[data-count="2"], .v43-ad-gallery[data-count="4"] { grid-template-columns: 1fr 1fr; }
.v43-ad-gallery[data-count="4"] { grid-template-rows: 1fr 1fr; }
.v43-ad-gallery[data-count="3"] { grid-template-columns: 2fr 1fr; grid-template-rows: 1fr 1fr; }
.v43-ad-gallery[data-count="3"] li:first-child { grid-row: span 2; }
.v43-ad-gallery button { display: block; inline-size: 100%; block-size: 100%; padding: 0; border: 0; background: rgba(255, 255, 255, .08); cursor: zoom-in; }
.v43-ad-gallery img { display: block; inline-size: 100%; block-size: 100%; object-fit: cover; }
.v43-ad-gallery button:focus-visible { outline: 3px solid var(--on-brand); outline-offset: -3px; }
.v43-photo-viewer { inline-size: 100vw; max-inline-size: 100vw; block-size: 100dvh; max-block-size: 100dvh; margin: 0; padding: 0; border: 0; background: transparent; color: var(--on-brand); }
.v43-photo-viewer[open] { display: grid; place-items: center; }
.v43-photo-viewer::backdrop { background: rgba(0, 0, 0, .86); }
.v43-photo-viewer img { max-inline-size: min(94vw, 1280px); max-block-size: 88dvh; object-fit: contain; }
.v43-photo-btn { position: absolute; display: grid; place-items: center; inline-size: 48px; block-size: 48px; padding: 0 0 4px; border: 0; border-radius: 50%; background: rgba(0, 0, 0, .6); color: inherit; font-size: 1.8rem; line-height: 1; cursor: pointer; }
.v43-photo-btn:hover { background: rgba(0, 0, 0, .85); }
.v43-photo-close { inset-block-start: 16px; inset-inline-end: 16px; }
.v43-photo-prev { inset-inline-start: 16px; inset-block-start: 50%; transform: translateY(-50%); }
.v43-photo-next { inset-inline-end: 16px; inset-block-start: 50%; transform: translateY(-50%); }
.v43-photo-count { position: absolute; inset-block-end: 18px; inset-inline: 0; margin: 0; text-align: center; font-weight: 700; }
</style>
