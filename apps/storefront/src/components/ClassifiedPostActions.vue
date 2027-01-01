<script setup lang="ts">
// The action row of one Rao vặt post in V1 and V3: one reaction button, comments, the next step and a ⋯ menu.
// Each version styles the `cf-*` classes from its own stylesheet.
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { Check, Ellipsis, Flag, Handshake, Heart, Link, LoaderCircle, MessageCircle, Pencil, Repeat, SmilePlus, Trash, UsersRound } from '@lucide/vue';
import { CLASSIFIED_REACTIONS, classifiedState, type Classified, type ClassifiedReactionKind } from '../services/classifieds';
import { contactAction } from '../utils/classifiedContact';
import { copyText } from '../../../clipboard-copy';
import DopAsyncButton from './common/DopAsyncButton.vue';

const props = defineProps<{ post: Classified; readOnly: boolean; threadOpen: boolean; reactorsOpen: boolean; busy: boolean; networkLocked?: boolean; pendingAction?: "finish"|"renew"|"delete"|"report"|""; reactionPhase?: 'idle'|'pending'|'checking'|'recovery' }>();
const emit = defineEmits<{
  react: [kind: ClassifiedReactionKind]; thread: []; ask: []; reactors: []; report: [];
  edit: []; finish: []; renew: []; remove: [];
}>();

const router = useRouter();
const active = computed(() => classifiedState(props.post) === 'active');
const shownReactions = computed(() => CLASSIFIED_REACTIONS.filter(r => props.post.reactions[r.kind]));
const chosen = computed(() => CLASSIFIED_REACTIONS.find(r => r.kind === props.post.reaction));
const reactionBusy = computed(() => props.reactionPhase === 'pending' || props.reactionPhase === 'checking');
const reactionRecovery = computed(() => props.reactionPhase === 'recovery');
const likeLabel = computed(() => {
  if (reactionBusy.value) return props.reactionPhase === 'checking' ? 'Đang kiểm tra cảm xúc' : 'Đang cập nhật cảm xúc';
  if (reactionRecovery.value) return 'Kiểm tra cảm xúc';
  const action = chosen.value ? `Bỏ ${chosen.value.label.toLowerCase()}` : 'Thả tim';
  return props.post.likeCount ? `${action}, ${props.post.likeCount} cảm xúc` : action;
});
const step = computed(() => (props.post.own || !active.value ? null : contactAction(props.post.type, props.post.contact)));

const root = ref<HTMLElement | null>(null);
const open = ref<'' | 'react' | 'menu'>('');
const copied = ref<'' | 'done' | 'failed'>('');
const copying = ref(false);
const v1Board = __STOREFRONT_DESIGN__ === 'v1';
const reserveEditLabels = ['Đang kết thúc…', 'Sửa'];
const reserveRenewLabels = ['Đang gia hạn…', 'Gia hạn 7 ngày'];
const reserveCopyLabels = ['Đang sao chép…', 'Đã sao chép', 'Chưa sao chép được', 'Sao chép liên kết'];
const copyValue = computed(() => new URL(router.resolve({ path: '/rao-vat', query: { post: props.post.id } }).href, window.location.origin).href);
/** The menu opens upwards near the bottom of the screen, where the phone navigation would cover it. */
const menuUp = ref(false);
function toggle(which: 'react' | 'menu') {
  if (which === 'react' && (props.networkLocked || reactionBusy.value || reactionRecovery.value)) return;
  open.value = open.value === which ? '' : which;
  copied.value = '';
  menuUp.value = (root.value?.getBoundingClientRect().bottom ?? 0) > window.innerHeight - 280;
}
function outside(event: Event) {
  if (v1Board && copying.value && event.type === 'focusin') return; // Clipboard fallback temporarily focuses a hidden text field.
  const area = root.value?.querySelector(open.value === 'menu' ? '.cf-overflow' : '.cf-like');
  if (!area?.contains(event.target as Node)) open.value = '';
}
function onKey(event: KeyboardEvent) {
  if (event.key !== 'Escape') return;
  const opener = root.value?.querySelector<HTMLElement>(open.value === 'menu' ? '.cf-overflow > button' : '.cf-like-pick');
  open.value = '';
  opener?.focus();
}
function listen(on: boolean) {
  const change = on ? 'addEventListener' : 'removeEventListener';
  document[change]('pointerdown', outside);
  document[change]('focusin', outside);
  document[change]('keydown', onKey as EventListener);
}
watch(open, (now, was) => {
  if (!!now !== !!was) listen(!!now);
  if (now) void nextTick(() => root.value?.querySelector<HTMLElement>('.cf-pop button')?.focus({ preventScroll: true }));
});
onUnmounted(() => listen(false));
watch(() => [props.reactionPhase, props.networkLocked], () => {
  if ((props.networkLocked || reactionBusy.value || reactionRecovery.value) && open.value === 'react') open.value = '';
});

function pick(kind: ClassifiedReactionKind) {
  if (props.networkLocked || reactionBusy.value || reactionRecovery.value) return;
  emit('react', kind);
  open.value = '';
  root.value?.querySelector<HTMLElement>('.cf-like-main')?.focus();
}
function choose(run: () => void) {
  open.value = '';
  root.value?.querySelector<HTMLElement>('.cf-overflow > button')?.focus();
  run();
}
async function copyLink(event: MouseEvent) {
  if (!v1Board) {
    try { await navigator.clipboard.writeText(copyValue.value); copied.value = 'done'; } catch { copied.value = 'failed'; }
    return;
  }
  if (copying.value) return;
  copying.value = true;
  copied.value = '';
  const value = copyValue.value;
  try {
    const ok = await copyText(value, event.currentTarget as HTMLElement);
    if (copyValue.value === value) copied.value = ok ? 'done' : 'failed';
  } finally { copying.value = false; }
}
</script>

<template>
  <div ref="root" class="cf-actions">
    <div v-if="active" class="cf-like" role="group" aria-label="Cảm xúc">
      <button type="button" class="cf-act cf-like-main" :class="{ 'is-on': !!chosen && !reactionBusy && !reactionRecovery, 'dop-inline-action': reactionPhase !== undefined }" :data-phase="reactionPhase" :disabled="networkLocked||reactionBusy" :aria-busy="reactionBusy||undefined" :aria-pressed="reactionRecovery?undefined:!!chosen" :aria-label="likeLabel" :title="reactionRecovery?'Kiểm tra lại cảm xúc, không gửi thêm':undefined" @click="emit('react', post.reaction ?? 'heart')">
        <LoaderCircle v-if="reactionBusy" :size="18" aria-hidden="true" class="dop-action-icon"/>
        <span v-else-if="!reactionRecovery && shownReactions.length" class="cf-like-emoji" aria-hidden="true"><span v-for="r in shownReactions" :key="r.kind">{{ r.emoji }}</span></span>
        <Heart v-else-if="!reactionRecovery" :size="18" aria-hidden="true" />
        <span aria-hidden="true">{{ reactionRecovery?'Kiểm tra':post.likeCount || 'Thích' }}</span>
      </button>
      <button type="button" class="cf-act cf-like-pick" aria-label="Chọn cảm xúc khác" title="Chọn cảm xúc khác" :aria-expanded="open === 'react'" :disabled="networkLocked||reactionBusy||reactionRecovery" @click="toggle('react')"><SmilePlus :size="18" aria-hidden="true" /></button>
      <div v-if="open === 'react'" class="cf-pop cf-picker" role="group" aria-label="Thả cảm xúc">
        <button v-for="r in CLASSIFIED_REACTIONS" :key="r.kind" type="button" class="cf-react-btn" :class="{ 'is-on': post.reaction === r.kind }" :aria-pressed="post.reaction === r.kind" :aria-label="r.label" :title="r.label" :disabled="networkLocked||reactionBusy||reactionRecovery" @click="pick(r.kind)"><span aria-hidden="true">{{ r.emoji }}</span></button>
      </div>
    </div>
    <!-- A closed post takes no reactions, so its totals are read-only. -->
    <span v-else-if="post.likeCount" class="cf-like-total" :aria-label="`${post.likeCount} cảm xúc`" role="img"><span class="cf-like-emoji"><span v-for="r in shownReactions" :key="r.kind">{{ r.emoji }}</span></span>{{ post.likeCount }}</span>

    <button type="button" class="cf-act cf-act--comment" title="Bình luận" :aria-expanded="threadOpen" @click="emit('thread')">
      <MessageCircle :size="18" aria-hidden="true" /><span class="cf-act-label" :class="{ 'is-quiet': post.commentCount }">Bình luận</span><span v-if="post.commentCount" class="cf-act-count">{{ post.commentCount }}</span>
    </button>

    <div class="cf-act-end">
      <span v-if="readOnly" class="cf-thread-note">Chỉ xem</span>
      <template v-else>
        <a v-if="step?.href" class="cf-step" :href="step.href" :title="post.contact" :target="step.href.startsWith('https:') ? '_blank' : undefined" rel="noopener noreferrer">{{ step.label }}<span class="commerce27-sr-only"> cho {{ post.author }}</span></a>
        <button v-else-if="step" type="button" class="cf-step" @click="emit('ask')">{{ step.label }}</button>
        <DopAsyncButton v-else-if="v1Board && post.own && active" class="cf-step cf-step--own" variant="outline" icon="none" icon-position="start"
          :label="pendingAction==='finish'?'Đang kết thúc…':'Sửa'" :reserve-labels="reserveEditLabels"
          :phase="pendingAction==='finish'?'pending':'idle'" :disabled="busy" @click="emit('edit')"><template #icon><Pencil :size="18" aria-hidden="true"/></template></DopAsyncButton>
        <button v-else-if="post.own && active" type="button" class="cf-step cf-step--own" :class="{'dop-inline-action':v1Board}" :data-phase="v1Board&&pendingAction==='finish'?'pending':undefined" :disabled="busy" @click="emit('edit')" :aria-busy="pendingAction==='finish'||undefined"><LoaderCircle v-if="pendingAction==='finish'" :size="16" :class="{'dop-action-icon':v1Board}" aria-hidden="true"/><Pencil v-else :size="16" aria-hidden="true" />{{pendingAction==='finish'?'Đang kết thúc…':'Sửa'}}</button>
        <DopAsyncButton v-else-if="v1Board && post.own" class="cf-step cf-step--own" variant="outline" icon="none" icon-position="start"
          :label="pendingAction==='renew'?'Đang gia hạn…':'Gia hạn 7 ngày'" :reserve-labels="reserveRenewLabels"
          :phase="pendingAction==='renew'?'pending':'idle'" :disabled="busy||networkLocked" @click="emit('renew')"><template #icon><Repeat :size="18" aria-hidden="true"/></template></DopAsyncButton>
        <button v-else-if="post.own" type="button" class="cf-step cf-step--own" :class="{'dop-inline-action':v1Board}" :data-phase="v1Board&&pendingAction==='renew'?'pending':undefined" :disabled="busy||networkLocked" @click="emit('renew')" :aria-busy="pendingAction==='renew'||undefined"><LoaderCircle v-if="pendingAction==='renew'" :size="16" :class="{'dop-action-icon':v1Board}" aria-hidden="true"/><Repeat v-else :size="16" aria-hidden="true" />{{pendingAction==='renew'?'Đang gia hạn…':'Gia hạn 7 ngày'}}</button>
        <div class="cf-overflow">
          <button type="button" class="cf-act" aria-label="Thêm thao tác" title="Thêm thao tác" :aria-expanded="open === 'menu'" @click="toggle('menu')"><Ellipsis :size="20" aria-hidden="true" /></button>
          <div v-if="open === 'menu'" class="cf-pop cf-menu" :data-up="menuUp" role="group" aria-label="Thao tác với bài">
            <DopAsyncButton v-if="v1Board" variant="ghost" icon="copy" allow-repeat-success icon-position="start" live
              :label="copying?'Đang sao chép…':copied==='done'?'Đã sao chép':copied==='failed'?'Chưa sao chép được':'Sao chép liên kết'"
              :reserve-labels="reserveCopyLabels"
              :phase="copying?'pending':copied==='done'?'success':copied==='failed'?'retry':'idle'" :disabled="copying" @click="copyLink"/>
            <button v-else type="button" :class="{'dop-inline-action':v1Board}" :data-phase="v1Board?(copying?'pending':copied==='done'?'success':copied==='failed'?'retry':undefined):undefined" :disabled="v1Board && copying" :aria-busy="v1Board && copying||undefined" @click="copyLink"><component :is="v1Board && copying?LoaderCircle:copied === 'done' ? Check : Link" :class="{'dop-action-icon':v1Board && copying}" :size="18" aria-hidden="true" /><span role="status">{{ v1Board && copying?'Đang sao chép…':copied === 'done' ? 'Đã sao chép' : copied === 'failed' ? 'Chưa sao chép được' : 'Sao chép liên kết' }}</span></button>
            <input v-if="v1Board && copied==='failed'" :value="copyValue" readonly size="20" aria-label="Liên kết đầy đủ của bài viết" @focus="($event.currentTarget as HTMLInputElement).select()"/>
            <button v-if="post.likeCount" type="button" :aria-expanded="reactorsOpen" @click="choose(() => emit('reactors'))"><UsersRound :size="18" aria-hidden="true" />{{ reactorsOpen ? 'Ẩn' : 'Xem' }} ai đã thả cảm xúc</button>
            <template v-if="post.own">
              <button v-if="active" type="button" :disabled="busy||networkLocked" @click="choose(() => emit('finish'))"><Handshake :size="18" aria-hidden="true" />Kết thúc bài</button>
              <button type="button" class="is-danger" :disabled="busy||networkLocked" @click="choose(() => emit('remove'))"><Trash :size="18" aria-hidden="true" />Xóa bài</button>
            </template>
            <button v-else type="button" :disabled="v1Board && (busy||networkLocked)" @click="choose(() => emit('report'))"><Flag :size="18" aria-hidden="true" />Báo cáo</button>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>
