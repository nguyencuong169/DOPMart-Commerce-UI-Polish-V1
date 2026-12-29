<script setup lang="ts">
import { computed, nextTick, reactive, shallowRef, useTemplateRef, watch } from 'vue'
import { plain } from '../domain/catalog'
import { BOARD_POINTS, classifiedBodyParts, classifiedHotScore, classifiedTags, leaderboard, recentAuthors, trendingTags } from '../../../../apps/storefront/src/utils/classifiedTrends.ts'
import { mentionParts } from '../../../../apps/storefront/src/utils/classifiedMentions.ts'
import { useClassifiedMentionPicker, useClassifiedReactors } from '../../../../apps/storefront/src/composables/useClassifiedMentions.ts'
import { adDetail, adTypes } from '../forms/validation'
import { CLASSIFIED_COMMENT_LIMIT } from '../../../../apps/storefront/src/utils/classifiedRules.ts'
import { classifiedAgo, classifiedRemaining, classifiedShortName } from '../../../../apps/storefront/src/utils/classifiedTime.ts'
import ContentPageTemplate from '../templates/ContentPageTemplate.vue'
import AppIcon from '../components/AppIcon.vue'
import FormSelect from '../components/common/FormSelect.vue'
import BaseButton from '../components/common/BaseButton.vue'
import IconButton from '../components/common/IconButton.vue'
import EmptyState from '../components/common/EmptyState.vue'
import StatusMessage from '../components/common/StatusMessage.vue'
import { focusClassifiedItem, missingClassifiedComment } from '../../../../apps/storefront/src/utils/classifiedDestination.ts'
import type { ClassifiedDestination } from '../../../../apps/storefront/src/utils/notificationDestination.ts'
import type { ReactionCounts, ReactionKind, ReactionResult } from '../services/classifieds'

export interface ClassifiedPost {
  id?: string
  type: string
  title: string
  body: string
  contact: string
  detail?: string | null
  created?: number
  until?: number
  expired?: boolean
  ended?: boolean
  author?: string
  mentionRef?: string
  likeCount?: number
  commentCount?: number
  liked?: boolean
  reaction?: ReactionKind | null
  reactions?: Partial<ReactionCounts>
  images?: { id: string; url: string }[]
}

interface Comment { id: string; author: string; mentionRef?: string; own: boolean; body: string; created: number; parentId?: string | null; likeCount?: number; liked?: boolean }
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
  linkedTarget?: ClassifiedDestination | null
  linkedMessage?: string
  linkedRetry?: boolean
  status?: 'loading' | 'ready' | 'error' | 'guest'
  error?: string
  busy?: boolean
  ownCount: number
  hiddenCount: number
  entries: ClassifiedEntry[]
  imageBase?: string
  onSelectTab: (next: 'all' | 'mine') => void
  onCopyContact: (contact: string) => void
  onLike?: (post: ClassifiedPost, kind: ReactionKind) => Promise<ReactionResult>
  onReactors?: (post: ClassifiedPost) => Promise<{ author: string; reaction: ReactionKind; own: boolean }[]>
  onLoadComments?: (id: string, focus?: string) => Promise<Comment[]>
  onAddComment?: (id: string, body: string, parentId?: string, mentionRefs?: string[]) => Promise<Comment>
  onLikeComment?: (id: string, commentId: string) => Promise<{ liked: boolean; likeCount: number }>
  onRemoveComment?: (id: string, commentId: string) => Promise<unknown>
}>()

const activeType = shallowRef<string>('Tất cả')
const query = shallowRef('')
const activeAuthor = shallowRef('')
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
const ago = (ms: number) => classifiedAgo(ms)
const remaining = (item: ClassifiedEntry) =>
  item.post.until ? classifiedRemaining({ ended: item.post.ended, expired: item.expired, until: item.post.until }) : (item.untilLabel ?? '')
const authorOf = (item: { post: { author?: string } }) => item.post.author || 'Đồng nghiệp'
const authorTone = (name: string) => {
  let sum = 0
  for (const ch of name) sum += ch.codePointAt(0) ?? 0
  return String(sum % 6)
}
const heat = (post: ClassifiedPost) => classifiedHotScore({ likeCount: post.likeCount ?? 0, commentCount: post.commentCount ?? 0, created: post.created ?? 0 })
const hotIds = computed(() => new Set([...props.entries].filter(e => e.post.id && !e.expired && heat(e.post) > 0)
  .sort((a, b) => heat(b.post) - heat(a.post)).slice(0, 3).map(e => e.post.id)))

const filteredEntries = computed(() => {
  const terms = plain(query.value).split(/\s+/).filter(Boolean)
  const rows = props.entries.filter(entry => {
    if (activeType.value !== 'Tất cả' && entry.post.type !== activeType.value) return false
    if (activeTag.value && !classifiedTags(entry.post).includes(activeTag.value)) return false
    if (activeAuthor.value && entry.post.author !== activeAuthor.value) return false
    if (!terms.length) return true
    const haystack = plain(`${entry.post.type} ${entry.post.title} ${entry.post.body} ${entry.post.contact} ${entry.post.detail ?? ''}`)
    return terms.every(t => haystack.includes(t))
  })
  return sortMode.value === 'hot' ? [...rows].sort((a, b) => heat(b.post) - heat(a.post)) : rows
})
function navigateBoardTabs(event: KeyboardEvent) {
  const tab = event.key === 'Home' ? 'all' : event.key === 'End' ? 'mine'
    : event.key === 'ArrowRight' || event.key === 'ArrowLeft' ? (props.tab === 'all' ? 'mine' : 'all') : undefined
  if (!tab) return
  event.preventDefault()
  props.onSelectTab(tab)
  void nextTick(() => document.getElementById('v43-ads-tab-' + tab)?.focus())
}
const pulseExpanded = shallowRef(false)
const boardSearch = shallowRef<HTMLInputElement | null>(null)
function clearSearch() {
  query.value = ''
  boardSearch.value?.focus()
}
const pulseFiltered = computed(() => Boolean(query.value.trim() || activeType.value !== 'Tất cả' || activeAuthor.value || activeTag.value))
function focusVisibleFilterChip(id: string) {
  if (!window.matchMedia('(max-width: 760px)').matches) return
  void nextTick(() => {
    const chip = document.getElementById(id)
    chip?.focus({ preventScroll: true })
    chip?.scrollIntoView({ block: 'center', behavior: 'instant' })
  })
}
function pickTag(tag: string) {
  activeTag.value = activeTag.value === tag ? '' : tag
  if (activeTag.value) focusVisibleFilterChip('v43-ads-tag-filter')
}
function pickAuthor(name: string) {
  activeAuthor.value = activeAuthor.value === name ? '' : name
  if (activeAuthor.value) focusVisibleFilterChip('v43-ads-author-filter')
}
function clearPulseFilter(kind: 'author' | 'tag') {
  if (kind === 'author') activeAuthor.value = ''
  else activeTag.value = ''
  void nextTick(() => {
    const toggle = document.getElementById('v43-ads-pulse-toggle')
    if (toggle?.getClientRects().length) toggle.focus({ preventScroll: true })
  })
}
watch(() => props.tab, () => { activeAuthor.value = '' })

// "Góc DOP": hot hashtags, who posted lately and the weekly board, from the same helpers V1/V3 use.
const boardPosts = computed(() => props.entries
  .filter(e => e.post.id && !e.expired && !e.post.ended && e.post.author)
  .map(e => ({ author: e.post.author!, title: e.post.title, body: e.post.body, created: e.post.created ?? 0, likeCount: e.post.likeCount ?? 0, commentCount: e.post.commentCount ?? 0 })))
const showPulse = computed(() => props.tab === 'all' && props.status === 'ready' && boardPosts.value.length > 0)
const topics = computed(() => trendingTags(boardPosts.value, 5))
const recent = computed(() => recentAuthors(boardPosts.value, Date.now(), 48, 6))
const standings = computed(() => leaderboard(boardPosts.value, 3))
const shortName = classifiedShortName

const TONES: Record<string, string> = {
  'Cần bán': 'is-sell', 'Cần mua': 'is-buy', 'Tặng đồ': 'is-gift', 'Trao đổi': 'is-swap',
  'Chia sẻ': 'is-share', 'Tìm đồ thất lạc': 'is-lost', 'Âm nhạc': 'is-music', 'Ăn uống': 'is-food',
}
const toneForType = (type: string) => TONES[type] ?? 'is-swap'
const NO_CONTACT = 'Nhắn trong bình luận'

// Likes and comments only exist on the live board (the sample board has no server to ask).
const canReact = (post: ClassifiedPost) => !post.expired && !post.ended && (!post.until || post.until > Date.now())
const archivedLink = (item: ClassifiedEntry) => Boolean(item.own && !canReact(item.post) && props.linkedTarget?.postId === item.post.id)
const social = computed(() => Boolean(props.onLike && props.onLoadComments && props.onAddComment))
const threads = reactive<Record<string, Thread>>({})
const liking = new Set<string>()
function thread(id: string): Thread {
  if (!threads[id]) threads[id] = { open: false, loaded: false, busy: false, items: [], text: '', error: '', replyTo: null }
  return threads[id]!
}

// One reaction per colleague; the emoji answers the tap at once and rolls back if the server refuses.
const REACTIONS: readonly { kind: ReactionKind; emoji: string; label: string }[] = [
  { kind: 'heart', emoji: '❤️', label: 'Thả tim' },
  { kind: 'haha', emoji: '😆', label: 'Haha' },
  { kind: 'wow', emoji: '😮', label: 'Wow' },
  { kind: 'sad', emoji: '😢', label: 'Buồn' },
]
const reactionCount = (post: ClassifiedPost, kind: ReactionKind) => post.reactions?.[kind] ?? 0
async function react(post: ClassifiedPost, kind: ReactionKind) {
  const id = post.id
  if (!id || !canReact(post) || !props.onLike || liking.has(id)) return
  liking.add(id)
  const was = { liked: Boolean(post.liked), likeCount: post.likeCount ?? 0, reaction: post.reaction ?? null, reactions: { heart: 0, haha: 0, wow: 0, sad: 0, ...post.reactions } as ReactionCounts }
  const apply = (next: { liked: boolean; likeCount: number; reaction: ReactionKind | null; reactions: ReactionCounts }) => {
    post.liked = next.liked
    post.likeCount = next.likeCount
    post.reaction = next.reaction
    post.reactions = { ...next.reactions }
  }
  const next = { liked: was.reaction !== kind, likeCount: was.likeCount, reaction: was.reaction === kind ? null : kind, reactions: { ...was.reactions } }
  if (was.reaction) { next.reactions[was.reaction] = Math.max(0, next.reactions[was.reaction] - 1); next.likeCount -= 1 }
  if (next.reaction) { next.reactions[next.reaction] += 1; next.likeCount += 1 }
  apply(next)
  try {
    apply(await props.onLike(post, kind))
  } catch {
    apply(was)
  } finally {
    liking.delete(id)
  }
}
async function toggleThread(post: ClassifiedPost, focus?: string) {
  const id = post.id
  if (!id || !props.onLoadComments) return
  const t = thread(id)
  t.open = focus ? true : !t.open
  if (!t.open || (t.loaded && !focus)) return
  try {
    t.items = await props.onLoadComments(id, focus)
    t.loaded = true
    t.error = ''
    if (!focus) post.commentCount = t.items.length
  } catch {
    t.error = 'Chưa tải được bình luận.'
  }
}
const linkedCommentMessage = shallowRef('')
const linkedEntry = computed(() => props.entries.find(e => e.post.id === props.linkedTarget?.postId)?.post.id ?? null)
let presentedLink = ''
watch([() => props.status, () => props.linkedTarget, linkedEntry, () => props.linkedMessage], async () => {
  const target = props.linkedTarget
  if (!target || props.status !== 'ready') return
  const key = target.postId + ':' + (target.commentId ?? '')
  if (props.linkedMessage && !linkedEntry.value) {
    if (presentedLink === key + ':missing') return
    presentedLink = key + ':missing'
    await nextTick()
    focusClassifiedItem('v43-linked-message')
    return
  }
  if (!linkedEntry.value || presentedLink === key) return
  const post = props.entries.find(e => e.post.id === target.postId)?.post
  if (!post) return
  presentedLink = key
  resetFilters()
  linkedCommentMessage.value = ''
  if (target.commentId) {
    await toggleThread(post, target.commentId)
    if (props.linkedTarget !== target || linkedEntry.value !== target.postId) return
    if (thread(target.postId).loaded && !thread(target.postId).items.some(c => c.id === target.commentId)) linkedCommentMessage.value = missingClassifiedComment
  }
  await nextTick()
  if (props.linkedTarget !== target || linkedEntry.value !== target.postId) return
  if (!target.commentId || !focusClassifiedItem(`v43-comment-${target.commentId}`)) focusClassifiedItem(`v43-post-title-${target.postId}`)
}, { immediate: true })

async function sendComment(post: ClassifiedPost) {
  const id = post.id
  const t = id ? thread(id) : undefined
  const body = t?.text.trim()
  if (!id || !canReact(post) || !t || !body || t.busy || !props.onAddComment) return
  t.busy = true
  t.error = ''
  try {
    t.items = [...t.items, await props.onAddComment(id, body, t.replyTo?.id, selectedMentionRefs(post))]
    clearMentionDraft(post)
    t.text = ''
    t.replyTo = null
    post.commentCount = t.items.length
  } catch (error) {
    t.error = (error as { status?: number }).status === 429 ? 'Bạn đã bình luận khá nhiều trong tin này.' : 'Chưa gửi được bình luận. Thử lại.'
  } finally {
    t.busy = false
  }
}
// The reactor list and the mention picker share one post-local lookup.
interface Reactor { author: string; mentionRef?: string; reaction: ReactionKind; own: boolean }
const { reactorsOf, toggleReactors, prime, people } = useClassifiedReactors<ClassifiedPost, Reactor>(
  post => post.id ?? '', post => post.likeCount ?? 0, post => props.onReactors?.(post) ?? Promise.resolve([]),
)
const emojiOf = (kind: ReactionKind) => REACTIONS.find(r => r.kind === kind)?.emoji ?? ''
const ownPosts = computed(() => new Set(props.entries.filter(e => e.own).map(e => e.post.id)))
const { selectedMentionRefs, clearMentionDraft, mentionOptions, mentionIndex, mentionListId, mentionOptionId, mentionActiveId, mentionFocus, mentionBlur, mentionBeforeInput, mentionInput, mentionKey, pickMention } = useClassifiedMentionPicker<ClassifiedPost>({
  prefix: 'v43-mentions', key: post => post.id ?? '',
  text: post => thread(post.id!).text, write: (post, text) => { thread(post.id!).text = text }, prime,
  names: post => [
    ...(!ownPosts.value.has(post.id) && post.author ? [{ name: post.author, ref: post.mentionRef, source: 'Người đăng' }] : []),
    ...thread(post.id!).items.filter(row => !row.own).map(row => ({ name: row.author, ref: row.mentionRef, source: 'Đã bình luận' })),
    ...people(post).filter(row => !row.own).map(row => ({ name: row.author, ref: row.mentionRef, source: 'Đã thả cảm xúc' })),
  ],
})

async function removeComment(post: ClassifiedPost, comment: Comment) {
  const id = post.id
  if (!id || !canReact(post) || !props.onRemoveComment) return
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
  if (!id || !canReact(post) || !props.onLikeComment || likingComment.has(comment.id)) return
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
const categoryLabels = computed(() => Object.fromEntries(categoryFilters.value.map(c => [c.label, `${c.label} (${c.count})`])))
const lead = computed(() => !props.live && !props.saved
  ? 'Trình duyệt đang tắt bộ nhớ cục bộ; tin vừa đăng chỉ lưu trong phiên mở hiện tại.'
  : props.live
    ? 'Tin nội bộ của đồng nghiệp: mua bán, tặng đồ, tìm đồ thất lạc, chia sẻ, âm nhạc, ăn uống. Mỗi tin hiển thị 7 ngày.'
    : 'Tin mẫu lưu trên trình duyệt này và hiển thị trong 7 ngày.')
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
  activeAuthor.value = ''
  activeTag.value = ''
  query.value = ''
}
</script>

<template>
  <ContentPageTemplate title="Rao vặt" class="v43-classifieds-page">
    <template v-if="live && status === 'ready'" #heading-actions>
      <BaseButton action="publish" :disabled="busy"><AppIcon name="plus" />Đăng tin mới</BaseButton>
    </template>
  <div class="v43-classifieds">
    <section class="v43-ads-filters" aria-label="Lọc tin rao vặt">
      <div class="v43-ads-views" role="tablist" aria-label="Bảng tin văn phòng" @keydown="navigateBoardTabs">
        <button id="v43-ads-tab-all" type="button" role="tab" :aria-selected="tab === 'all'" :tabindex="tab === 'all' ? 0 : -1" aria-controls="v43-ads-panel" @click="onSelectTab('all')">
          <AppIcon name="board" /><span>Bảng tin</span><span class="v43-ads-count">{{ tab === 'all' ? entries.length : undefined }}</span>
        </button>
        <button id="v43-ads-tab-mine" type="button" role="tab" :aria-selected="tab === 'mine'" :tabindex="tab === 'mine' ? 0 : -1" aria-controls="v43-ads-panel" @click="onSelectTab('mine')">
          <AppIcon name="person" /><span>Tin của tôi</span><span class="v43-ads-count">{{ ownCount }}</span>
        </button>
      </div>

      <div class="v43-ads-search" role="search">
        <AppIcon name="search" />
        <input ref="boardSearch" v-model="query" type="search" maxlength="80" aria-label="Tìm tin rao vặt" placeholder="Tìm tin rao vặt…" />
        <button v-if="query" type="button" class="v43-search-reset" aria-label="Xóa từ khóa tìm tin" @click="clearSearch">
          <AppIcon name="close" />
        </button>
      </div>

      <div v-if="social" class="v43-ads-sort" role="group" aria-label="Sắp xếp tin">
        <button type="button" aria-label="Mới nhất" title="Mới nhất" :aria-pressed="sortMode === 'new'" @click="sortMode = 'new'"><AppIcon name="clock" /></button>
        <button type="button" aria-label="Xu hướng" title="Xu hướng" :aria-pressed="sortMode === 'hot'" @click="sortMode = 'hot'"><AppIcon name="flame" /></button>
      </div>

      <div class="v43-ads-pick">
        <button v-if="activeAuthor" id="v43-ads-author-filter" type="button" class="v43-ads-tag" :aria-label="'Bỏ lọc ' + activeAuthor" @click="clearPulseFilter('author')">
          <span>{{ shortName(activeAuthor) }}</span><AppIcon name="close" />
        </button>
        <button v-if="activeTag" id="v43-ads-tag-filter" type="button" class="v43-ads-tag" :aria-label="'Bỏ lọc #' + activeTag" @click="clearPulseFilter('tag')">
          <span>#{{ activeTag }}</span><AppIcon name="close" />
        </button>
        <span id="ads-cat-label" class="sr">Loại tin</span>
        <div class="v43-ads-select"><FormSelect id="ads-cat" :key="categoryFilters.map(c => c.count).join()" v-model="activeType" name="loai-tin" :options="categoryFilters.map(c => c.label)" :option-labels="categoryLabels" /></div>
      </div>
      <span class="v43-ads-total" role="status" :title="lead">{{ filteredEntries.length }} / {{ entries.length }} tin</span>
    </section>

    <div id="v43-ads-panel" class="v43-ads-panel" role="tabpanel" :aria-labelledby="'v43-ads-tab-' + tab">
    <section v-if="showPulse" class="v43-ads-pulse" :class="{ 'is-filtered': pulseFiltered }" aria-label="Góc DOP">
      <button id="v43-ads-pulse-toggle" class="v43-pulse-toggle" type="button" :aria-expanded="pulseExpanded" aria-controls="v43-ads-pulse-content" @click="pulseExpanded = !pulseExpanded">
        <AppIcon name="flame" /><span>Góc DOP</span>
      </button>
      <div v-show="pulseExpanded" id="v43-ads-pulse-content" class="v43-pulse-content">
        <div v-if="topics.length" class="v43-pulse-block">
          <h3><AppIcon name="flame" />Chủ đề đang hot</h3>
          <ul class="v43-pulse-tags">
            <li v-for="t in topics" :key="t.tag">
              <button type="button" :aria-pressed="activeTag === t.tag" @click="pickTag(t.tag)">#{{ t.tag }}<span>{{ t.count }}</span></button>
            </li>
          </ul>
        </div>
        <div v-if="recent.length" class="v43-pulse-block">
          <h3><AppIcon name="person" />Vừa đăng</h3>
          <ul class="v43-pulse-people">
            <li v-for="r in recent" :key="r.author">
              <button type="button" :aria-pressed="activeAuthor === r.author" :aria-label="'Xem tin của ' + r.author" :title="r.author" @click="pickAuthor(r.author)">
                <span class="v43-ad-avatar v43-ad-avatar--sm" :data-tone="authorTone(r.author)" aria-hidden="true">{{ r.author.trim().charAt(0).toUpperCase() }}</span>
                <span>{{ shortName(r.author) }}</span>
              </button>
            </li>
          </ul>
        </div>
        <div v-if="standings.length" class="v43-pulse-block v43-pulse-board">
          <h3><AppIcon name="trophy" />Bảng vàng tuần này</h3>
          <ol>
            <li v-for="(a, i) in standings" :key="a.author">
              <button type="button" :aria-pressed="activeAuthor === a.author" :aria-label="'Xem tin của ' + a.author" @click="pickAuthor(a.author)">
                <b class="v43-pulse-rank" aria-hidden="true">{{ i + 1 }}</b>
                <span class="v43-pulse-name">{{ shortName(a.author) }}</span>
                <span class="v43-pulse-pts">{{ a.points }} điểm</span>
              </button>
            </li>
          </ol>
          <p>Mỗi bài {{ BOARD_POINTS.post }} điểm, mỗi lượt thích {{ BOARD_POINTS.like }}, mỗi bình luận {{ BOARD_POINTS.comment }}.</p>
        </div>
      </div>
    </section>

    <StatusMessage v-if="message" tone="success">{{ message }}</StatusMessage>
    <div v-if="linkedMessage" id="v43-linked-message" tabindex="-1">
      <StatusMessage tone="info">{{ linkedMessage }}</StatusMessage>
      <BaseButton v-if="linkedRetry" action="ads-retry" variant="light">Thử lại</BaseButton>
    </div>

    <div v-if="error && status === 'ready'" class="stack">
      <StatusMessage tone="error">{{ error }}</StatusMessage>
      <BaseButton action="ads-retry" variant="light">Thử lại bảng tin</BaseButton>
    </div>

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
          <span class="v43-ad-avatar" :data-tone="authorTone(authorOf(item))" aria-hidden="true">{{ authorOf(item).charAt(0).toUpperCase() }}</span>
          <div class="v43-ad-who">
            <strong>{{ item.own ? `${authorOf(item)} (bạn)` : authorOf(item) }}</strong>
            <span>
              <span v-if="item.post.created">{{ ago(item.post.created) }}</span>
              <span v-if="item.untilLabel" class="v43-ad-expiry" :class="{ 'is-ended': item.expired }" :title="item.untilLabel">{{ remaining(item) }}</span>
              <span v-if="item.post.id && hotIds.has(item.post.id)" class="v43-ad-hot" title="Đang hot"><AppIcon name="flame" /><span class="v43-hot-txt">Đang hot</span></span>
            </span>
          </div>
          <span class="v43-ad-type" :class="toneForType(item.post.type)">{{ item.post.type }}</span>

          <span v-if="archivedLink(item)">Chỉ xem</span>
          <div v-else-if="item.own" class="v43-ad-actions">
            <IconButton v-if="!item.expired && canReact(item.post)" action="edit-ad" icon="edit" label="Sửa tin của bạn" :data-id="item.index" :disabled="busy" />
            <IconButton action="delete-ad" icon="trash" label="Xóa tin của bạn" :data-id="item.index" :disabled="busy" />
          </div>
          <button v-else type="button" class="v43-ad-ico" data-act="report-ad" :data-id="item.index" :disabled="busy" aria-label="Ẩn / Báo cáo" title="Ẩn / Báo cáo"><AppIcon name="flag" /></button>
        </header>

        <div class="v43-ad-main">
          <h3 :id="`v43-post-title-${item.post.id}`" tabindex="-1">{{ item.post.title }}</h3>
          <p v-if="item.post.detail" class="v43-ad-detail"><strong>{{ detailLabel(item.post.type) }}</strong> {{ item.post.detail }}</p>
          <p><template v-for="(part, i) in classifiedBodyParts(item.post.body)" :key="i"><button v-if="part.tag" type="button" class="v43-ad-tag" @click="pickTag(part.tag)">{{ part.text }}</button><template v-else>{{ part.text }}</template></template></p>
          <ul v-if="item.post.images?.length" class="v43-ad-gallery" :data-count="item.post.images.length">
            <li v-for="(img, i) in item.post.images" :key="img.id">
              <button type="button" :aria-label="`Xem ảnh ${i + 1} trên ${item.post.images.length}: ${item.post.title}`" @click="openPhoto(item.post, i)">
                <img :src="imageSrc(img.url)" :alt="`Ảnh ${i + 1} của tin ${item.post.title}`" loading="lazy" decoding="async">
              </button>
            </li>
          </ul>
        </div>

        <footer class="v43-ad-foot">
          <div v-if="item.post.contact !== NO_CONTACT" class="v43-ad-contact">
            <AppIcon name="person" />
            <span>{{ item.post.contact }}</span>
          </div>
          <span v-else class="v43-ad-contact">Nhắn trong bình luận</span>

          <div class="v43-ad-foot-tools">
            <button
              v-if="item.own && !archivedLink(item)"
              type="button"
              class="v43-ad-ico"
              :data-act="item.expired ? 'renew-ad' : 'finish-ad'"
              :data-id="item.index"
              :disabled="busy"
              :aria-label="item.expired ? 'Đăng lại 7 ngày' : 'Kết thúc tin'"
              :title="item.expired ? 'Đăng lại 7 ngày' : 'Kết thúc tin'"
            >
              <AppIcon :name="item.expired ? 'clock' : 'tick'" />
            </button>
            <button
              v-if="item.post.contact !== NO_CONTACT"
              type="button"
              class="v43-ad-ico"
              :aria-label="'Sao chép liên hệ ' + item.post.contact"
              :title="copiedKey === item.key ? 'Đã chép' : 'Sao chép liên hệ'"
              @click="handleCopy(item.key, item.post.contact)"
            >
              <AppIcon :name="copiedKey === item.key ? 'tick' : 'copy'" />
            </button>
          </div>
        </footer>

        <div v-if="social && item.post.id" class="v43-ad-social">
          <div class="v43-ad-social-bar">
            <div v-if="canReact(item.post)" class="v43-ad-react" role="group" aria-label="Thả cảm xúc">
              <button v-for="r in REACTIONS" :key="r.kind" type="button" class="v43-ad-ghost v43-ad-emoji" :class="{ 'is-on': item.post.reaction === r.kind }" :aria-pressed="item.post.reaction === r.kind" :aria-label="r.label + ' · ' + reactionCount(item.post, r.kind)" :title="r.label" @click="react(item.post, r.kind)">
                <span aria-hidden="true">{{ r.emoji }}</span><span v-if="reactionCount(item.post, r.kind)" class="v43-ad-emoji-n">{{ reactionCount(item.post, r.kind) }}</span>
              </button>
            </div>
            <button v-if="canReact(item.post) && onReactors && (item.post.likeCount ?? 0) > 0" type="button" class="v43-ad-ghost v43-ad-ghost--sm" :aria-expanded="reactorsOf(item.post.id).open" aria-label="Ai đã thả cảm xúc" title="Ai đã thả cảm xúc" @click="toggleReactors(item.post)"><AppIcon name="person" /></button>
            <button type="button" class="v43-ad-ghost" :aria-expanded="thread(item.post.id).open" :aria-label="(canReact(item.post) ? 'Bình luận · ' : 'Xem bình luận · ') + (item.post.commentCount ?? 0)" :title="canReact(item.post) ? 'Bình luận' : 'Xem bình luận'" @click="toggleThread(item.post)">
              <AppIcon name="comment" /><span>{{ item.post.commentCount ?? 0 }}</span>
            </button>
          </div>
          <div v-if="canReact(item.post) && item.post.id && reactorsOf(item.post.id).open && (item.post.likeCount ?? 0) > 0" class="v43-ad-reactors">
            <p v-if="reactorsOf(item.post.id).loading" class="v43-ad-thread-note" role="status">Đang tải…</p>
            <p v-else-if="reactorsOf(item.post.id).error" class="v43-ad-thread-note" role="alert">Chưa tải được danh sách.</p>
            <ul v-else><li v-for="(who, i) in reactorsOf(item.post.id).items" :key="i"><span aria-hidden="true">{{ emojiOf(who.reaction) }}</span>{{ who.own ? who.author + ' (bạn)' : who.author }}</li></ul>
          </div>
          <div v-if="thread(item.post.id).open" class="v43-ad-thread">
            <ul v-if="thread(item.post.id).items.length" class="v43-ad-comments">
              <li v-for="row in threadRows(item.post.id)" :id="`v43-comment-${row.c.id}`" :key="row.c.id" tabindex="-1" :class="{ 'is-reply': row.reply }">
                <strong>{{ row.c.own ? row.c.author + ' (bạn)' : row.c.author }}</strong>
                <p><template v-for="(part, i) in mentionParts(row.c.body)" :key="i"><span v-if="part.mention" class="v43-ad-mention">{{ part.text }}</span><template v-else>{{ part.text }}</template></template></p>
                <div class="v43-ad-cmeta">
                  <button v-if="canReact(item.post) && onLikeComment" type="button" class="v43-ad-ghost v43-ad-ghost--sm v43-ad-like" :class="{ 'is-on': row.c.liked }" :aria-pressed="Boolean(row.c.liked)" :aria-label="(row.c.liked ? 'Đã thích' : 'Thích') + (row.c.likeCount ? ' · ' + row.c.likeCount : '')" :title="row.c.liked ? 'Bỏ thích' : 'Thích'" @click="likeComment(item.post, row.c)"><AppIcon name="heart" /><span v-if="row.c.likeCount">{{ row.c.likeCount }}</span></button>
                  <button v-if="canReact(item.post)" type="button" class="v43-ad-ghost v43-ad-ghost--sm" aria-label="Trả lời" title="Trả lời" @click="thread(item.post.id).replyTo = row.c"><AppIcon name="reply" /></button>
                  <button v-if="canReact(item.post) && (row.c.own || item.own)" type="button" class="v43-ad-ghost v43-ad-ghost--sm" aria-label="Xóa bình luận" title="Xóa bình luận" @click="removeComment(item.post, row.c)"><AppIcon name="trash" /></button>
                </div>
              </li>
            </ul>
            <p v-else-if="thread(item.post.id).loaded" class="v43-ad-thread-note">Chưa có bình luận. Mở lời đi nào.</p>
            <p v-if="linkedTarget?.postId === item.post.id && linkedCommentMessage" class="v43-ad-thread-note" role="status">{{ linkedCommentMessage }}</p>
            <p v-if="thread(item.post.id).error" class="v43-ad-thread-note" role="alert">{{ thread(item.post.id).error }}</p>
 <p v-if="canReact(item.post) && thread(item.post.id).replyTo" class="v43-ad-thread-note">Đang trả lời {{ thread(item.post.id).replyTo!.author }} · <button type="button" class="v43-ad-ghost v43-ad-ghost--sm" aria-label="Hủy trả lời" title="Hủy trả lời" @click="thread(item.post.id).replyTo = null"><AppIcon name="close" /></button></p>
            <form v-if="canReact(item.post)" class="v43-ad-reply" @submit.prevent="sendComment(item.post)">
              <input v-model="thread(item.post.id).text" :maxlength="CLASSIFIED_COMMENT_LIMIT" autocomplete="off" role="combobox" aria-autocomplete="list" :aria-expanded="mentionOptions(item.post).length > 0" :aria-controls="mentionActiveId(item.post) ? mentionListId(item.post) : undefined" :aria-activedescendant="mentionActiveId(item.post)" @focus="mentionFocus(item.post, $event)" @blur="mentionBlur(item.post)" @beforeinput="mentionBeforeInput(item.post, $event)" @input="mentionInput(item.post, $event)" @keydown="mentionKey(item.post, $event)" aria-label="Viết bình luận" :placeholder="thread(item.post.id).replyTo ? 'Trả lời ' + thread(item.post.id).replyTo!.author + '…' : 'Viết bình luận…'" :disabled="thread(item.post.id).busy" />
              <ul v-if="mentionOptions(item.post).length" :id="mentionListId(item.post)" class="v43-ad-mentions" role="listbox" aria-label="Nhắc đồng nghiệp">
                <li v-for="(person, i) in mentionOptions(item.post)" :id="mentionOptionId(item.post, i)" :key="person.key" role="option" :aria-selected="i === mentionIndex(item.post)" :class="{ 'is-on': i === mentionIndex(item.post) }" @mousedown.prevent @click="pickMention(item.post, person, ($event.currentTarget as HTMLElement).closest('form')?.querySelector('input'))">
                  <span class="v43-ad-avatar v43-ad-avatar--sm" :data-tone="authorTone(person.name)" aria-hidden="true">{{ person.name.charAt(0).toUpperCase() }}</span><span>{{ person.name }}<small v-if="person.hint" class="v43-mention-hint">{{ person.hint }}</small></span>
                </li>
              </ul>
              <button type="submit" class="v43-ad-send" aria-label="Gửi" title="Gửi" :disabled="thread(item.post.id).busy || !thread(item.post.id).text.trim()"><AppIcon name="send" /></button>
            </form>
            <p v-else class="v43-ad-thread-note">Bài đã đóng nên không nhận thêm bình luận.</p>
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
      <button type="button" class="v43-ad-linkbtn" data-act="show-hidden" :disabled="busy">
        Hiện lại {{ hiddenCount }} tin đã ẩn
      </button>
    </div>
    </div>
  </div>
  </ContentPageTemplate>

  <dialog ref="viewerEl" class="v43-photo-viewer" aria-label="Xem ảnh" @close="viewer = null" @click.self="closePhoto"
    @keydown.esc.stop.prevent="closePhoto" @keydown.left.prevent="stepPhoto(-1)" @keydown.right.prevent="stepPhoto(1)">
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
.v43-classifieds, .v43-ads-panel {
  display: grid;
  min-inline-size: 0;
  gap: 14px;
}

/* Same template as Voucher and Gian hàng: heading, one filter bar, then the content. */
.v43-classifieds-page {
  min-block-size: 0;
  padding-block: 0 24px;
  padding-inline: 0;
  gap: 12px;
}

.v43-classifieds-page :deep(.content-heading) {
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 3px 12px;
}


.v43-classifieds-page :deep(.signature-title) {
  margin: 0;
  font-family: inherit;
  font-style: normal;
  font-size: clamp(1.65rem, 3vw, 2.75rem);
  font-weight: 750;
  letter-spacing: -.035em;
  line-height: 1.05;
  text-shadow: none;
}

.v43-classifieds-page :deep(.signature-title)::after { display: none; }

.v43-ads-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  padding-block-end: 10px;
  border-block-end: 1px solid color-mix(in srgb, var(--on-brand) 20%, transparent);
}

.v43-ads-views {
  display: inline-flex;
  gap: 18px;
}

.v43-ads-views button {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-block-size: var(--hit);
  padding: 0 2px;
  border: 0;
  border-block-end: 2px solid transparent;
  background: none;
  color: var(--secondary);
  font-size: .92rem;
  font-weight: 600;
  white-space: nowrap;
}

.v43-ads-views button :deep(.ico) { inline-size: 18px; block-size: 18px; }
.v43-ads-views button[aria-selected=true] { color: var(--on-brand); border-block-end-color: var(--on-brand); }

.v43-ads-count:empty { display: none; }
.v43-ads-count {
  min-inline-size: 20px;
  padding: 1px 6px;
  border-radius: 8px;
  background: rgba(7, 26, 66, .4);
  color: var(--on-brand);
  font-size: .74rem;
  font-weight: 700;
  text-align: center;
}

.v43-ads-search {
  display: flex;
  flex: 1 1 200px;
  align-items: center;
  gap: 8px;
  min-block-size: var(--hit);
  padding-inline: 12px;
  border: 1px solid rgba(203, 230, 255, .24);
  border-radius: 12px;
  background: rgba(7, 26, 66, .38);
  color: var(--secondary);
}

.v43-ads-search:focus-within { border-color: var(--on-brand); }
.v43-ads-search :deep(.ico) { inline-size: 18px; block-size: 18px; }
.v43-ads-search input {
  flex: 1;
  min-inline-size: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--on-brand);
  font: inherit;
  font-size: .92rem;
}
.v43-ads-search input::-webkit-search-cancel-button { display: none; }
.v43-ads-search input::placeholder { color: var(--secondary); }

.v43-search-reset {
  display: grid;
  place-items: center;
  inline-size: var(--hit);
  block-size: var(--hit);
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--secondary);
}
.v43-search-reset :deep(.ico) { inline-size: 16px; block-size: 16px; }

.v43-ads-sort {
  display: inline-flex;
  padding: 3px;
  border: 1px solid rgba(203, 230, 255, .24);
  border-radius: 12px;
  background: rgba(7, 26, 66, .38);
}

.v43-ads-sort button {
  display: grid;
  place-items: center;
  inline-size: calc(var(--hit) - 8px);
  block-size: calc(var(--hit) - 8px);
  border: 0;
  border-radius: 9px;
  background: none;
  color: var(--secondary);
}

.v43-ads-sort button :deep(.ico) { inline-size: 19px; block-size: 19px; }
.v43-ads-sort button[aria-pressed=true] { background: var(--on-brand); color: #133c7f; }

.v43-ads-pick { display: flex; align-items: center; gap: 8px; }
.v43-ads-select { inline-size: 190px; }

.v43-ads-select :deep(.common-select) {
  min-block-size: var(--hit);
  padding: 4px 12px;
  border-radius: 12px;
  border-color: rgba(203, 230, 255, .24);
  background: rgba(7, 26, 66, .38);
  font-size: .9rem;
  font-weight: 600;
}

.v43-ads-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-block-size: var(--hit);
  padding: 4px 10px;
  border-radius: 10px;
  border: 1px solid rgba(203, 230, 255, .4);
  background: rgba(255, 255, 255, .12);
  color: var(--on-brand);
  font-size: .84rem;
  font-weight: 700;
  white-space: nowrap;
}
.v43-ads-tag :deep(.ico) { inline-size: 14px; block-size: 14px; }

.v43-ads-total { color: var(--secondary); font-size: .8rem; white-space: nowrap; }

.v43-ads-pulse {
  min-inline-size: 0;
  padding-inline: 12px;
  border-block: 1px solid color-mix(in srgb, var(--on-brand) 22%, transparent);
  background: color-mix(in srgb, var(--on-brand) 5%, transparent);
}

.v43-pulse-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  min-block-size: var(--hit);
  inline-size: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: var(--on-brand);
  font: inherit;
  font-weight: 700;
  text-align: start;
}
.v43-pulse-toggle :deep(.ico) { inline-size: 18px; block-size: 18px; }
.v43-pulse-toggle::after {
  content: '';
  margin-inline-start: auto;
  margin-inline-end: 3px;
  inline-size: 7px;
  block-size: 7px;
  border: solid currentColor;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}
.v43-pulse-toggle[aria-expanded=true]::after { transform: rotate(225deg); }
.v43-pulse-content {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr) minmax(0, 1fr);
  gap: 16px;
  padding-block: 4px 14px;
}
.v43-pulse-block { display: grid; align-content: start; gap: 8px; min-inline-size: 0; }
#drawer .v43-ads-pulse .v43-pulse-block h3 { display: flex; align-items: center; gap: 6px; margin: 0; color: var(--on-brand); font: inherit; font-size: .9rem; font-weight: 800; line-height: 1.3; letter-spacing: 0; }
.v43-pulse-block h3 :deep(.ico) { inline-size: 16px; block-size: 16px; }
#drawer .v43-ads-pulse .v43-pulse-block p { margin: 0; color: var(--secondary); font-size: .75rem; line-height: 1.4; }
.v43-pulse-block ul, .v43-pulse-block ol { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; list-style: none; }
.v43-pulse-block button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-block-size: var(--hit);
  padding: 4px 10px;
  border: 1px solid rgba(203, 230, 255, .3);
  border-radius: 10px;
  background: rgba(255, 255, 255, .08);
  color: var(--on-brand);
  font: inherit;
  font-size: .84rem;
  font-weight: 700;
  cursor: pointer;
}
.v43-pulse-block button:hover { background: rgba(255, 255, 255, .16); }
.v43-pulse-block button[aria-pressed=true] { background: var(--on-brand); border-color: var(--on-brand); color: var(--brand-ink, #123a77); }
.v43-pulse-tags span { padding-inline: 6px; border-radius: 999px; background: rgba(7, 26, 66, .4); font-size: .75rem; }
.v43-pulse-tags button[aria-pressed=true] span { background: rgba(11, 42, 91, .12); }
.v43-pulse-people .v43-ad-avatar--sm { inline-size: 26px; block-size: 26px; font-size: .78rem; }
.v43-pulse-board ol { display: grid; gap: 4px; }
.v43-pulse-board button { inline-size: 100%; justify-content: flex-start; min-block-size: 36px; padding-block: 2px; }
.v43-pulse-rank { display: grid; place-items: center; inline-size: 22px; block-size: 22px; border-radius: 50%; background: rgba(255, 255, 255, .16); font-size: .78rem; }
.v43-pulse-name { flex: 1; text-align: start; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.v43-pulse-pts { color: var(--on-brand); font-size: .78rem; font-weight: 700; }
.v43-pulse-board button[aria-pressed=true] .v43-pulse-pts { color: inherit; }
@media (max-width: 900px) {
  .v43-pulse-content { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .v43-pulse-tags, .v43-pulse-people { flex-wrap: nowrap !important; overflow-x: auto; padding-block-end: 2px; scrollbar-width: none; }
  .v43-pulse-tags::-webkit-scrollbar, .v43-pulse-people::-webkit-scrollbar { display: none; }
  .v43-pulse-tags li, .v43-pulse-people li { flex: none; }
  #drawer .v43-ads-pulse .v43-pulse-board p { display: none; }
}

@media (max-width: 760px) {
  .v43-ads-views { inline-size: 100%; justify-content: space-between; }
  .v43-ads-views button { flex: 1; justify-content: center; }
  .v43-ads-search { flex-basis: 100%; }
  .v43-ads-pick { flex: 1; justify-content: flex-end; }
  .v43-ads-select { flex: 1; inline-size: auto; max-inline-size: 240px; }
  .v43-ads-total { display: none; }
}

/* Icon-first controls: quiet squares, no pills. Only the page and panel CTAs stay filled. */
.v43-ad-ico, .v43-ad-ghost {
  display: inline-grid;
  place-items: center;
  min-block-size: var(--hit);
  min-inline-size: var(--hit);
  border: 0;
  border-radius: 10px;
  background: none;
  color: var(--secondary);
}
.v43-ad-ico :deep(.ico) { inline-size: 19px; block-size: 19px; }
.v43-ad-ghost { grid-auto-flow: column; gap: 6px; padding-inline: 10px; font-size: .88rem; font-weight: 700; }
.v43-ad-ghost :deep(.ico) { inline-size: 19px; block-size: 19px; }
.v43-ad-ghost--sm { min-block-size: 32px; min-inline-size: 32px; padding-inline: 6px; font-size: .78rem; }
.v43-ad-ghost--sm :deep(.ico) { inline-size: 16px; block-size: 16px; }
.v43-ad-send {
  display: grid;
  place-items: center;
  flex: none;
  inline-size: var(--hit);
  block-size: var(--hit);
  border: 0;
  border-radius: 50%;
  background: var(--on-brand);
  color: #133c7f;
}
.v43-ad-send:disabled { opacity: .45; }
.v43-ad-send :deep(.ico) { inline-size: 18px; block-size: 18px; }
.v43-ad-linkbtn { border: 0; background: none; color: var(--on-brand); font-size: .86rem; font-weight: 600; text-decoration: underline; min-block-size: var(--hit); }
@media (hover: hover) and (pointer: fine) {
  .v43-ad-ico:hover:not(:disabled), .v43-ad-ghost:hover:not(:disabled) { background: rgba(255, 255, 255, .12); color: var(--on-brand); }
}

.v43-ad-hot {
  display: inline-flex;
  align-items: center;
  gap: 4px;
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

.v43-ad-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

#drawer[data-page=ads] .v43-ad-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-self: start;
  padding: 20px 22px;
  border-radius: 20px;
  border: 1px solid color-mix(in srgb, var(--on-brand) 27%, transparent);
  background: color-mix(in srgb, var(--reference-banner-ink) 82%, transparent);
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--on-brand) 11%, transparent);
}

#drawer[data-page=ads] .v43-ad-card.is-expired {
  opacity: .72;
}

.v43-ad-head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.v43-ad-avatar {
  display: grid;
  flex: none;
  place-items: center;
  inline-size: 44px;
  block-size: 44px;
  border-radius: 50%;
  background: #d2223a;
  color: #fff;
  font-size: 1.05rem;
  font-weight: 800;
  box-shadow: 0 0 0 2px rgba(255, 255, 255, .22);
}
.v43-ad-avatar[data-tone="1"] { background: #1f6fd6; }
.v43-ad-avatar[data-tone="2"] { background: #17915b; }
.v43-ad-avatar[data-tone="3"] { background: #7a4ad8; }
.v43-ad-avatar[data-tone="4"] { background: #d9731a; }
.v43-ad-avatar[data-tone="5"] { background: #0e8f9e; }

.v43-ad-who {
  display: grid;
  flex: 1;
  min-inline-size: 0;
  gap: 2px;
}

.v43-ad-who strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--on-brand);
  font-size: .98rem;
  font-weight: 700;
}

.v43-ad-who > span {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 0;
  color: var(--secondary);
  font-size: .78rem;
}

.v43-ad-head > button, .v43-ad-head > div:last-child:not(.v43-ad-who) { flex: none; }

.v43-ad-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.v43-ad-type {
  flex: none;
  padding: 5px 12px;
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

.v43-ad-expiry {
  color: var(--secondary);
  font-size: .78rem;
}

.v43-ad-who > span > span + span::before { content: '·'; margin-inline: 6px; opacity: .6; }
.v43-ad-who > span > .v43-ad-hot::before { content: none; margin: 0; }
.v43-ad-who > span > .v43-ad-hot { margin-inline-start: 8px; }

.v43-ad-hot, .v43-ad-expiry { white-space: nowrap; }

.v43-ad-expiry.is-ended { color: #ffd0d7; }

.v43-ad-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.v43-ad-main {
  display: grid;
  flex: 1 1 auto;
  align-content: start;
  gap: 6px;
}

#drawer[data-page=ads] .v43-ad-main h3 {
  margin: 0;
  font-size: 1.32rem;
  font-weight: 700;
  line-height: 1.28;
  letter-spacing: -.01em;
  color: var(--on-brand);
}

.v43-ad-main p {
  margin: 0;
  color: #eaf4ff;
  font-size: .95rem;
  line-height: 1.58;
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

/* Social row: like + comment toggle, then the thread. */
.v43-ad-social { display: grid; gap: 10px; padding-top: 10px; border-top: 1px solid rgba(203, 230, 255, .16); }
.v43-ad-social-bar { display: flex; flex-wrap: wrap; gap: 4px; margin-inline: -8px; }
.v43-ad-like :deep(.ico) { inline-size: 15px; block-size: 15px; }
.v43-ad-like.is-on { color: #ff9fb2; }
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


.v43-classifieds-restore {
  display: flex;
  justify-content: center;
}

@media (max-width: 820px) {
  .v43-ad-grid {
    grid-template-columns: minmax(0, 1fr);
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

@media (max-width: 640px) {
  .v43-ad-head { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; gap: 2px 10px; }
  #drawer[data-page=ads] .v43-ad-card { padding: 14px; gap: 10px; }
  .v43-ad-head > .v43-ad-avatar { inline-size: 40px; block-size: 40px; }
  .v43-ad-type { grid-column: 2; grid-row: 2; justify-self: start; }
  .v43-ad-head > :last-child:not(.v43-ad-type) { grid-column: 3; grid-row: 2; align-self: center; }
  .v43-ad-who { grid-column: 2 / 4; grid-row: 1; }
}

.v43-ad-hot :deep(.ico) { inline-size: 13px; block-size: 13px; }
@media (max-width: 640px) {
  .v43-hot-txt { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); }
  .v43-ad-who > span { flex-wrap: wrap; column-gap: 8px; }
  .v43-ad-who > span > span { white-space: nowrap; }
  .v43-ad-who > span > .v43-ad-hot { margin-inline-start: 0; padding: 3px 6px; }
  .v43-ad-who > span > span + span::before { content: none; }
  .v43-ad-who strong { white-space: normal; }
}

.v43-ad-react { display: inline-flex; align-items: center; gap: 2px; }
.v43-ad-emoji { padding-inline: 8px; }
.v43-ad-emoji > span:first-child { font-size: 1.15rem; line-height: 1; filter: grayscale(.85); opacity: .75; transition: transform .12s ease-out, filter .12s ease-out, opacity .12s ease-out; }
.v43-ad-emoji:hover > span:first-child { filter: none; opacity: 1; transform: scale(1.15); }
.v43-ad-emoji.is-on { background: rgba(255, 255, 255, .16); box-shadow: inset 0 0 0 1.5px rgba(255, 255, 255, .55); color: var(--on-brand); }
.v43-ad-emoji.is-on > span:first-child { filter: none; opacity: 1; }
.v43-ad-emoji-n { font-size: .8rem; font-variant-numeric: tabular-nums; }
@media (prefers-reduced-motion: reduce) { .v43-ad-emoji > span:first-child { transition: none; } .v43-ad-emoji:hover > span:first-child { transform: none; } }

.v43-ad-mention { color: #9fd0ff; font-weight: 700; }
.v43-ad-reactors { padding: 8px 12px; border-radius: 12px; background: rgba(255, 255, 255, .07); }
.v43-ad-reactors ul { display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 0; padding: 0; list-style: none; }
.v43-ad-reactors li { display: inline-flex; align-items: center; gap: 6px; font-size: .84rem; color: #e3f0ff; }
.v43-ad-reply { position: relative; }
.v43-mention-hint { display: block; font-size: .75em; margin-block-start: 2px; }
.v43-ad-mentions { position: absolute; inset-inline: 0 48px; inset-block-end: calc(100% + 6px); z-index: 5; display: grid; margin: 0; padding: 4px; list-style: none; border: 1px solid rgba(160, 200, 255, .35); border-radius: 12px; background: rgba(10, 36, 88, .97); box-shadow: 0 10px 28px rgba(0, 0, 0, .35); }
.v43-ad-mentions li { display: flex; align-items: center; gap: 10px; min-block-size: 38px; padding-inline: 8px; border-radius: 8px; color: #e3f0ff; font-size: .88rem; cursor: pointer; }
.v43-ad-mentions li.is-on, .v43-ad-mentions li:hover { background: rgba(255, 255, 255, .12); }
.v43-ad-avatar--sm { inline-size: 26px; block-size: 26px; font-size: .78rem; }

/* Touch widths: every control is a 44px target (these sit last so they win over the base sizes above). */
@media (max-width: 760px) {
  .v43-classifieds, .v43-ad-social, .v43-ad-thread, .v43-ad-comments, .v43-ad-comments > li { grid-template-columns: minmax(0, 1fr); min-inline-size: 0; }
  #drawer[data-page=ads] .v43-ad-card { min-inline-size: 0; }
  .v43-ad-comments li.is-reply { margin-inline-start: clamp(10px, 4vw, 22px); }
  .v43-ad-comments strong, .v43-ad-mentions li > span:last-child { overflow-wrap: anywhere; }
  .v43-ad-reply { display: grid; grid-template-columns: minmax(0, 1fr) var(--hit); min-inline-size: 0; }
  .v43-ad-reply input { box-sizing: border-box; inline-size: 100%; }
  .v43-ads-pick { flex-wrap: wrap; min-inline-size: 0; }
  .v43-ads-tag { min-inline-size: 0; max-inline-size: 100%; }
  .v43-ads-tag span { overflow: hidden; text-overflow: ellipsis; }
  .v43-ads-tag :deep(.ico) { flex: none; }
  .v43-ads-pulse.is-filtered { display: none; }
  .v43-ads-sort { padding: 0; }
  .v43-ads-sort button { inline-size: var(--hit); block-size: var(--hit); }
  .v43-pulse-board button { min-block-size: var(--hit); }
  .v43-ad-ghost--sm { min-block-size: var(--hit); min-inline-size: var(--hit); }
}
</style>
