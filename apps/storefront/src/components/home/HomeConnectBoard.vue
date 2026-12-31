<script setup lang="ts">
import { ArrowRight, ArrowUpRight, Plus } from '@lucide/vue';
import HomeConnectPostDialog from './HomeConnectPostDialog.vue';
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { RouterLink, type RouteLocationRaw, type LocationQueryRaw } from 'vue-router';
import { classifiedAgo, classifiedShortName } from '../../utils/classifiedTime';
import { filtersToQuery } from '../../utils/classifiedFilters';
import type { HomeBoardFilter, HomeBoardPreview } from '../../utils/homeCommunity';

const props = defineProps<{
  posts: HomeBoardPreview[];
  filter: HomeBoardFilter;
  signal: 'checking'|'private'|'stale'|'ready';
  signalLabel: string;
  now: number;
  authenticated: boolean;
  composeTarget: RouteLocationRaw;
}>();
const emit = defineEmits<{ filter: [value: HomeBoardFilter]; retry: [] }>();
const openedPost=ref<string|null>(null), postTrigger=ref<HTMLElement|null>(null), desktopDialog=ref(false);
const hoverPreview=ref(false);
let desktopQuery:MediaQueryList|undefined;
let hoverTimer:ReturnType<typeof setTimeout>|undefined, leaveTimer:ReturnType<typeof setTimeout>|undefined;
function clearHoverTimers(){clearTimeout(hoverTimer);clearTimeout(leaveTimer);}
function restorePostFocus(){return feed.value?.querySelector<HTMLElement>('.connect-filters button[aria-pressed="true"], .connect-filters a[aria-current="page"]')??feed.value?.querySelector<HTMLElement>('.connect-filters button, .connect-filters a')??null;}
function closePost(){clearHoverTimers();openedPost.value=null;postTrigger.value=null;hoverPreview.value=false;}
function syncDesktop(){desktopDialog.value=!!desktopQuery?.matches;if(!desktopDialog.value)closePost();}
function canPreview(){return desktopDialog.value&&props.authenticated&&typeof HTMLDialogElement!=='undefined'&&'showModal' in HTMLDialogElement.prototype;}
function openPost(event:MouseEvent,post:HomeBoardPreview,navigate:(event:MouseEvent)=>unknown){
  // Keep real anchors including modifier/new-tab and mobile navigation.
  if(!canPreview()||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey){void navigate(event);return;}
  event.preventDefault();clearHoverTimers();
  if(openedPost.value&&!hoverPreview.value)return;
  postTrigger.value=event.currentTarget as HTMLElement;
  hoverPreview.value=false;
  openedPost.value=post.id;
}
function hoverPost(event:PointerEvent,post:HomeBoardPreview){
  if(!canPreview()||event.pointerType!=='mouse'||!window.matchMedia('(hover: hover) and (pointer: fine)').matches||(openedPost.value&&!hoverPreview.value))return;
  clearHoverTimers();
  const trigger=event.currentTarget as HTMLElement;
  if(openedPost.value===post.id)return;
  hoverTimer=setTimeout(()=>{
    if(!trigger.isConnected||!trigger.matches(':hover')||!canPreview())return;
    postTrigger.value=trigger;hoverPreview.value=true;openedPost.value=post.id;
  },340);
}
function holdPreview(){clearTimeout(leaveTimer);}
function leavePreview(){
  clearTimeout(hoverTimer);clearTimeout(leaveTimer);
  if(!hoverPreview.value)return;
  leaveTimer=setTimeout(()=>{
    const pane=document.querySelector<HTMLElement>('.connect-projector[data-preview="hover"]');
    if(hoverPreview.value&&!postTrigger.value?.matches(':hover')&&!pane?.matches(':hover')&&!pane?.contains(document.activeElement))closePost();
  },500);
}
watch(()=>props.authenticated,auth=>{if(!auth)closePost();},{flush:'sync'});

// Match the real board taxonomy. The artwork's “Đặc sản” node represents
// the existing Ăn uống channel; do not create an unsupported post type.
const channels = [
  {type:'Cần bán', label:'Cần bán', x:24, y:18, path:'M96 72L200 200'},
  {type:'Tặng đồ', label:'Tặng đồ', x:76, y:12, path:'M304 48L200 200'},
  {type:'Ăn uống', label:'Ăn uống', x:16, y:50, path:'M64 200L200 200'},
  {type:'Tìm đồ thất lạc', label:'Tìm đồ', x:26, y:83, path:'M104 332L200 200'},
  {type:'Âm nhạc', label:'Âm nhạc', x:80, y:92, path:'M320 368L200 200'},
] as const;
const boardRoute = (filter: HomeBoardFilter = 'new') => ({name:'classifieds',query:filtersToQuery({
  view:filter==='hot'?'hot':'new', type:filter==='new'||filter==='hot'?'all':filter,tag:'',author:'',query:'',
}) as LocationQueryRaw});
const inviteFirst = computed(()=>props.signal==='ready' && props.filter==='new' && props.posts.length===0);
const isFresh = (post: HomeBoardPreview) => props.signal==='ready' && props.now>=post.created && props.now-post.created<300_000;
// The line ends follow the real card centers, rather than fixed mock data.
const network = ref<HTMLElement|null>(null), feed = ref<HTMLElement|null>(null);
const feedEnds = ref<number[]>([]);
const feedPaths = computed(()=>feedEnds.value.map(y=>`M400 ${y} C295 ${y} 290 200 200 200`));

// Decorative connections represent channels, not live user presence.
// A single scheduler launches one inward pulse at a time with overlapping
// lifetimes (2–3 in motion), never a synchronized flash of all the wires.
const flowDuration = 2000;
const flows = ref<{id:string; serial:number; expiresAt:number}[]>([]);
const flowAllowed = ref(false), narrow = ref(false);
const flowRoutes = computed(()=>[
  ...channels.map(channel=>({id:'channel:'+channel.type,path:channel.path,gold:false})),
  ...(!narrow.value && props.signal==='ready' ? props.posts.flatMap((post,index)=>
    feedPaths.value[index] && isFresh(post) ? [{id:'post:'+post.id,path:feedPaths.value[index]!,gold:true}] : []) : []),
]);
const renderedFlows = computed(()=>flows.value.flatMap(flow=>{
  const route=flowRoutes.value.find(route=>route.id===flow.id);
  return route ? [{...flow,...route}] : [];
}));
let flowTimer: ReturnType<typeof setTimeout> | undefined, serial=0, lastRoute='';
let inView=false;
let motion: MediaQueryList|undefined, mobile: MediaQueryList|undefined;
let visibilityObserver: IntersectionObserver|undefined;
function stopFlows() {
  clearTimeout(flowTimer);flowTimer=undefined;flows.value=[];lastRoute='';
}
function nextFlow() {
  flowTimer=undefined;
  if(!flowAllowed.value)return;
  const time=Date.now();
  flows.value=flows.value.filter(flow=>flow.expiresAt>time && flowRoutes.value.some(route=>route.id===flow.id));
  if(flows.value.length<3) {
    const options=flowRoutes.value.filter(route=>!flows.value.some(flow=>flow.id===route.id));
    const varied=options.filter(route=>route.id!==lastRoute);
    const pool=varied.length?varied:options;
    const chosen=pool[Math.floor(Math.random()*pool.length)];
    if(chosen) {
      lastRoute=chosen.id;
      flows.value=[...flows.value,{id:chosen.id,serial:++serial,expiresAt:time+flowDuration}];
    }
  }
  flowTimer=setTimeout(nextFlow,680+Math.floor(Math.random()*170));
}
function syncFlow() {
  narrow.value=mobile?.matches??false;
  flowAllowed.value=inView && !document.hidden && !(motion?.matches??false) && props.signal!=='stale';
  if(!flowAllowed.value)stopFlows();
  else {
    flows.value=flows.value.filter(flow=>flowRoutes.value.some(route=>route.id===flow.id));
    if(flowTimer===undefined)nextFlow();
  }
}
function finishFlow(serial:number) {flows.value=flows.value.filter(flow=>flow.serial!==serial);}

let observer: ResizeObserver | undefined;
function alignFeedWires() {
  if(!network.value || !feed.value)return;
  const box=network.value.getBoundingClientRect();
  if(!box.height)return;
  feedEnds.value=[...feed.value.querySelectorAll('.connect-post,.connect-invite')].map(el=>{
    const card=el.getBoundingClientRect();
    return Math.round(Math.min(400,Math.max(0,(card.top+card.height/2-box.top)/box.height*400)));
  });
}
onMounted(()=>{
  desktopQuery=window.matchMedia('(min-width: 1024px)');
  syncDesktop();desktopQuery.addEventListener('change',syncDesktop);
  alignFeedWires();
  if(typeof ResizeObserver!=='undefined') {
    observer=new ResizeObserver(alignFeedWires);
    if(network.value)observer.observe(network.value);
    if(feed.value)observer.observe(feed.value);
  }
  window.addEventListener('resize',alignFeedWires);
  motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  mobile=window.matchMedia('(max-width: 650px)');
  motion.addEventListener('change',syncFlow);mobile.addEventListener('change',syncFlow);
  document.addEventListener('visibilitychange',syncFlow);
  if(typeof IntersectionObserver!=='undefined' && network.value) {
    visibilityObserver=new IntersectionObserver(entries=>{
      inView=entries.some(entry=>entry.isIntersecting);
      syncFlow();
    });
    visibilityObserver.observe(network.value);
  } else {inView=true;syncFlow();}
});
watch(()=>[props.posts,props.filter,props.signal],alignFeedWires,{flush:'post'});
watch(()=>props.signal,syncFlow);
onBeforeUnmount(()=>{
  clearHoverTimers();stopFlows();observer?.disconnect();visibilityObserver?.disconnect();desktopQuery?.removeEventListener('change',syncDesktop);
  motion?.removeEventListener('change',syncFlow);mobile?.removeEventListener('change',syncFlow);
  document.removeEventListener('visibilitychange',syncFlow);window.removeEventListener('resize',alignFeedWires);
});
const filters = [{value:'new',label:'Tin mới'},{value:'hot',label:'Được quan tâm'}] as const;
</script>

<template>
  <div class="connect-board" :data-signal="signal">
    <header class="connect-intro">
      <p class="connect-brand">DOP Connect</p>
      <h2 id="community-board-heading">Bàn bên đang <span class="connect-heading-phrase">rao gì?</span></h2>
      <p class="connect-description">Rao vặt nội bộ: mua bán, cho tặng, tìm đồ. Một tin đăng lên, cả văn phòng bắt được sóng.</p>
      <div class="connect-actions">
        <RouterLink class="connect-entry" :class="inviteFirst?'connect-secondary':'connect-main'" :to="boardRoute()">Vào rao vặt <ArrowRight :size="16" aria-hidden="true"/></RouterLink>
        <RouterLink class="connect-compose" :class="inviteFirst?'connect-main':'connect-secondary'" :to="composeTarget"><Plus :size="17" aria-hidden="true"/> Đăng bài</RouterLink>
      </div>
    </header>

    <div ref="network" class="connect-network" aria-label="Mạng chuyên mục rao vặt">
      <svg class="connect-wires" :style="{'--connect-flow-duration':flowDuration+'ms'}" viewBox="0 0 400 400" preserveAspectRatio="none" fill="none" aria-hidden="true">
        <path class="connect-polygon" d="M96 72L304 48L320 368L104 332L64 200Z"/>
        <path v-for="channel in channels" :key="channel.type" :d="channel.path" class="connect-wire"/>
        <path v-for="(path,index) in feedPaths" :key="index" :d="path" class="connect-wire connect-feed-wire" :class="{'connect-wire-empty':!posts[index]}"/>
        <path v-for="pulse in renderedFlows" :key="pulse.serial" :d="pulse.path" pathLength="1000"
          class="connect-pulse" :class="{'connect-pulse-gold':pulse.gold,'connect-feed-pulse':pulse.id.startsWith('post:')}"
          :data-flow-id="pulse.id" @animationend="finishFlow(pulse.serial)"/>
      </svg>
      <div class="connect-hub">
        <RouterLink :to="boardRoute()" aria-label="Mở mạng rao vặt DOP">DOP</RouterLink>
      </div>
      <template v-for="channel in channels" :key="channel.type">
        <button v-if="authenticated" type="button" class="connect-node" :style="{'--node-x':channel.x+'%','--node-y':channel.y+'%'}" :aria-label="channel.type" :aria-pressed="filter===channel.type" @click="emit('filter',channel.type)">
          <i aria-hidden="true"/>{{ channel.label }}
        </button>
        <RouterLink v-else class="connect-node" :style="{'--node-x':channel.x+'%','--node-y':channel.y+'%'}" :to="boardRoute(channel.type)" :aria-label="channel.type"><i aria-hidden="true"/>{{ channel.label }}</RouterLink>
      </template>
    </div>

    <div ref="feed" class="connect-feed">
      <div class="connect-feed-top">
        <span class="connect-status" :data-signal="signal" role="status"><i aria-hidden="true"/>{{ signalLabel }}</span>
        <div class="connect-filters" role="group" aria-label="Lọc tin rao vặt">
          <template v-for="item in filters" :key="item.value">
            <button v-if="authenticated" type="button" :aria-pressed="filter===item.value" @click="emit('filter',item.value)">{{ item.label }}</button>
            <RouterLink v-else :to="boardRoute(item.value)">{{ item.label }}</RouterLink>
          </template>
        </div>
      </div>
      <div v-if="signal==='stale'" class="connect-notice" role="status">Chưa cập nhật được bảng tin. <button type="button" @click="emit('retry')">Thử lại</button></div>
      <p v-else-if="signal==='checking' && !posts.length" class="connect-notice" role="status">Đang tải bảng tin…</p>
      <ul v-if="posts.length" class="connect-posts" aria-label="Tin từ đồng nghiệp">
        <li v-for="post in posts" :key="post.id">
          <RouterLink :to="{name:'classifieds',query:{post:post.id}}" custom v-slot="{href,navigate}">
          <a :href="href" class="connect-post community-post" :data-fresh="isFresh(post)" :aria-haspopup="desktopDialog&&authenticated ? 'dialog' : undefined" @pointerenter="hoverPost($event,post)" @pointerleave="leavePreview" @click="openPost($event,post,navigate)">
            <span class="connect-post-meta" :data-gift="post.type==='Tặng đồ'">{{ post.type }}<span v-if="isFresh(post)" class="connect-fresh"><i aria-hidden="true"/> Vừa đăng</span><span v-else class="connect-post-time">· {{ classifiedAgo(post.created,now) }}</span></span>
            <strong>{{ post.title }}</strong><ArrowUpRight class="connect-post-arrow" :size="18" aria-hidden="true"/>
            <span class="connect-post-counts">{{ classifiedShortName(post.author) }} · {{ post.likeCount }} thích · {{ post.commentCount }} bình luận</span>
          </a></RouterLink>
        </li>
      </ul>
      <p v-else-if="signal==='ready'" class="connect-notice">{{ filter==='hot'?'Chưa có tin nhận tương tác.':'Chưa có tin đang hiển thị ở mục này.' }}</p>
      <RouterLink v-if="filter!=='new'" class="connect-more community-all" :to="boardRoute(filter)">Xem thêm <ArrowRight :size="16" aria-hidden="true"/></RouterLink>
      <RouterLink class="connect-invite" :to="composeTarget">
        <strong><Plus :size="18" aria-hidden="true"/> Đường truyền này chờ bạn</strong>
        <span>{{ inviteFirst ? 'Đăng bài đầu tiên, kết nối cả văn phòng.' : 'Chia sẻ một món đồ với đồng nghiệp.' }}</span>
      </RouterLink>
      <RouterLink v-if="signal==='private'" class="connect-login" :to="{name:'login',query:{redirect:'/rao-vat'}}">Đăng nhập xem tin</RouterLink>
    </div>
    <HomeConnectPostDialog v-if="openedPost" :key="openedPost" :post-id="openedPost" :trigger="postTrigger" :hover-preview="hoverPreview" :restore-fallback="restorePostFocus" :now="now" @close="closePost" @hold="holdPreview" @leave="leavePreview" @pin="hoverPreview=false" @changed="emit('retry')"/>
  </div>
</template>

<style scoped>
/* Local palette follows the supplied navy/cyan/gold network artwork. All
   colours derive from the existing V1 info, surface and golden accent. */
.connect-board {
  --connect-bg: color-mix(in srgb,var(--status-info-text) 48%,var(--v1-logo-ink));
  --connect-node: color-mix(in srgb,var(--status-info-text) 65%,var(--connect-bg));
  --connect-light: color-mix(in srgb,var(--status-info-bg) 82%,var(--status-info-text));
  --connect-signal: color-mix(in srgb,var(--status-info-bg) 56%,var(--status-info-text));
  --connect-wire: color-mix(in srgb,var(--status-info-text) 84%,var(--bg-surface));
  display:grid;grid-template-columns:minmax(0,.95fr) minmax(0,1.15fr) minmax(0,1.18fr);
  align-items:center;gap:0;min-height:calc(var(--space-12)*10);
  padding:var(--space-12);border-radius:var(--radius-lg);
  background-color:var(--connect-bg);
  background-image:
    radial-gradient(ellipse at 48% 49%,color-mix(in srgb,var(--status-info-text) 86%,var(--bg-surface)) 0%,color-mix(in srgb,var(--status-info-text) 72%,var(--connect-bg)) 23%,transparent 51%),
    linear-gradient(115deg,color-mix(in srgb,var(--v1-logo-ink) 72%,var(--connect-bg)),var(--connect-bg) 57%,color-mix(in srgb,var(--v1-logo-ink) 66%,var(--connect-bg)));
  position:relative;
  color:var(--text-on-brand);font:var(--font-regular) var(--text-sm)/var(--leading-normal) var(--font-heading);
  isolation:isolate;
}
.connect-intro {display:flex;flex-direction:column;gap:var(--space-4);align-items:start;min-width:0;position:relative;z-index:2;}
.connect-brand {margin:0;color:var(--connect-light);font:var(--font-bold) var(--text-kicker)/var(--leading-normal) var(--font-body);letter-spacing:var(--tracking-kicker);text-transform:uppercase;}
.connect-intro h2 {margin:0;color:var(--text-on-brand);font:var(--font-bold) var(--text-2xl)/var(--leading-snug) var(--font-heading);letter-spacing:var(--tracking-tight);}
.connect-heading-phrase {display:inline-block;white-space:nowrap;}
.connect-description {max-width:38ch;margin:0;color:var(--connect-light);font-size:var(--text-base);}
.connect-actions {display:flex;flex-wrap:wrap;gap:var(--space-3);margin-top:var(--space-1);}
.connect-actions a {display:inline-flex;align-items:center;justify-content:center;gap:var(--space-2);min-height:var(--btn-height-lg);padding:0 var(--space-5);border-radius:var(--radius-sm);font:var(--font-semibold) var(--text-sm)/var(--leading-snug) var(--font-heading);text-decoration:none;}
.connect-main {background:var(--accent);color:var(--text-primary);border:1px solid var(--accent);}
.connect-main:hover {background:var(--badge-promo-bg);}
.connect-actions .connect-secondary {color:var(--text-on-brand);border:1px solid transparent;background:transparent;padding-inline:var(--space-2);}
.connect-actions .connect-secondary:hover {color:var(--accent);text-decoration:underline;text-underline-offset:4px;}
.connect-network {position:relative;align-self:stretch;min-height:calc(var(--space-12)*8);min-width:0;z-index:1;}
.connect-network::before {
  content:'';position:absolute;inset:0;pointer-events:none;
  background-image:
    repeating-radial-gradient(circle at center,transparent 0,transparent calc(var(--space-8) - 1px),color-mix(in srgb,var(--connect-light) 14%,transparent) var(--space-8),transparent calc(var(--space-8) + 1px)),
    radial-gradient(circle,color-mix(in srgb,var(--connect-light) 22%,transparent) 1px,transparent 1px);
  background-size:auto,var(--space-5) var(--space-5);
  mask-image:radial-gradient(ellipse at center,var(--text-primary) 30%,transparent 75%);
}
.connect-wires {position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;}
.connect-wire,.connect-polygon {stroke:var(--connect-light);stroke-opacity:.48;stroke-width:1.25;vector-effect:non-scaling-stroke;}
.connect-polygon,.connect-wire-empty {stroke-dasharray:4 7;}
.connect-pulse {stroke:var(--connect-signal);stroke-width:3;stroke-linecap:round;stroke-dasharray:75 925;stroke-dashoffset:75;vector-effect:non-scaling-stroke;filter:drop-shadow(0 0 6px var(--connect-signal));animation:connect-wave var(--connect-flow-duration) linear both;}
.connect-pulse-gold {stroke:var(--accent);filter:drop-shadow(0 0 6px var(--accent));}
@keyframes connect-wave {
  0% {stroke-dashoffset:75;opacity:0;}
  8%,88% {opacity:1;}
  100% {stroke-dashoffset:-1000;opacity:0;}
}
.connect-hub {position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);display:grid;place-items:center;}
.connect-hub a {display:grid;place-items:center;width:calc(var(--space-12)*2);aspect-ratio:1;position:relative;z-index:2;color:var(--text-on-brand);background:var(--status-info-text);border:3px solid var(--connect-light);border-radius:50%;box-shadow:0 0 0 var(--space-2) color-mix(in srgb,var(--connect-light) 15%,transparent),0 0 var(--space-10) color-mix(in srgb,var(--connect-light) 65%,transparent);font-size:var(--text-xl);font-weight:var(--font-bold);text-decoration:none;}
.connect-node {position:absolute;left:var(--node-x);top:var(--node-y);transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;gap:var(--space-2);min-height:var(--btn-height-md);padding-inline:var(--space-3);border-radius:0;border:0;border-bottom:1px solid var(--connect-wire);color:var(--text-on-brand);background:var(--connect-node);font:var(--font-medium) var(--text-label)/var(--leading-snug) var(--font-heading);white-space:nowrap;text-decoration:none;cursor:pointer;z-index:2;}
.connect-node i,.connect-status i,.connect-fresh i {display:block;flex:none;border-radius:50%;width:var(--space-2);height:var(--space-2);background:var(--connect-light);}
.connect-node:hover,.connect-node[aria-pressed=true] {background:var(--status-info-text);border-color:var(--connect-light);}
.connect-node[aria-pressed=true] {background:var(--connect-node);color:var(--accent);border-color:var(--accent);box-shadow:inset 0 -2px var(--accent);}
.connect-node[aria-pressed=true] i {background:var(--accent);}
.connect-feed {display:flex;flex-direction:column;gap:var(--space-3);min-width:0;position:relative;z-index:2;}
.connect-feed-top {display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:var(--space-2);}
.connect-status {display:inline-flex;align-items:center;gap:var(--space-2);color:var(--connect-light);font-size:var(--text-xs);}
.connect-status[data-signal=ready] i {background:var(--status-success-bg);outline:1px solid var(--status-success-border);box-shadow:0 0 6px var(--status-success-bg);}
.connect-status[data-signal=stale] {color:var(--accent);}
.connect-status[data-signal=stale] i {background:var(--accent);}
.connect-filters {display:flex;flex-wrap:wrap;gap:var(--space-1);border-bottom:1px solid color-mix(in srgb,var(--connect-light) 38%,transparent);}
.connect-filters :is(a,button) {display:inline-flex;align-items:center;min-height:var(--btn-height-md);padding-inline:var(--space-2);border:0;border-bottom:2px solid transparent;border-radius:0;background:transparent;color:var(--connect-light);font:var(--font-medium) var(--text-label)/1.3 var(--font-heading);text-decoration:none;cursor:pointer;}
.connect-filters :is(a,button):hover {color:var(--text-on-brand);border-color:var(--connect-light);}
.connect-filters button[aria-pressed=true] {background:transparent;color:var(--accent);border-color:var(--accent);font-weight:var(--font-semibold);}
.connect-posts {display:grid;gap:0;list-style:none;margin:0;padding:0;border-radius:var(--radius-md);background:var(--bg-surface);overflow:hidden;}
.connect-posts li+li {border-top:1px solid var(--border-subtle);}
.connect-post {position:relative;display:flex;flex-direction:column;justify-content:center;gap:var(--space-1);padding:var(--space-4) calc(var(--space-10) + var(--space-2)) var(--space-4) var(--space-4);min-height:calc(var(--space-12)*2);border-radius:0;background:var(--bg-surface);color:var(--text-primary);text-decoration:none;transition:background .18s;overflow-wrap:anywhere;}
.connect-post-arrow {position:absolute;right:var(--space-3);top:50%;translate:0 -50%;color:var(--status-info-text);}
.connect-post:hover {background:var(--status-info-bg);}.connect-post:focus-visible {outline-offset:-3px!important;}
.connect-post strong {font:var(--font-bold) var(--text-base)/var(--leading-snug) var(--font-heading);}
.connect-post-meta {display:flex;align-items:center;flex-wrap:wrap;gap:var(--space-1);font:var(--font-semibold) var(--text-label)/var(--leading-snug) var(--font-heading);color:var(--status-info-text);}
.connect-post-time {font-weight:var(--font-regular);color:var(--text-secondary);}
.connect-post-meta[data-gift=true] {color:var(--status-warning-text);}
.connect-fresh {display:inline-flex;align-items:center;gap:var(--space-1);margin-inline-start:var(--space-1);color:var(--status-success-text);font-size:var(--text-xs);}
.connect-fresh i {background:var(--status-success-text);width:var(--space-1);height:var(--space-1);}
.connect-post-counts {color:var(--text-muted);font-size:var(--text-label);}
.connect-notice {margin:0;padding:var(--space-3);color:var(--connect-light);font-size:var(--text-label);border:1px dashed var(--connect-wire);border-radius:var(--radius-sm);}
.connect-notice button {min-height:var(--btn-height-md);color:var(--accent);background:transparent;border:0;text-decoration:underline;cursor:pointer;}
.connect-invite {display:flex;flex-direction:column;justify-content:center;gap:var(--space-1);min-height:calc(var(--space-12)*2);padding:var(--space-4) var(--space-5);border:0;border-top:1px dashed color-mix(in srgb,var(--connect-light) 55%,transparent);border-radius:0;background:transparent;text-decoration:none;color:var(--connect-light);}
.connect-invite strong {display:flex;align-items:center;gap:var(--space-1);color:var(--text-on-brand);font-size:var(--text-base);}
.connect-invite strong svg {color:var(--accent);}
.connect-invite:hover strong {text-decoration:underline;text-underline-offset:4px;}
.connect-more,.connect-login {display:inline-flex;align-items:center;gap:var(--space-1);min-height:var(--btn-height-md);color:var(--connect-light);text-decoration:underline;}
.connect-board :is(a,button):focus-visible {outline:3px solid var(--accent);outline-offset:3px;}
@media(max-width:1160px) { .connect-board {padding:var(--space-6);grid-template-columns:minmax(0,.95fr) minmax(0,1.1fr) minmax(0,1.1fr);} .connect-intro h2 {font-size:var(--text-2xl);} .connect-actions {gap:var(--space-2);} .connect-actions a {padding:0 var(--space-3);} }
@media(max-width:1000px) { .connect-board {grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--space-4);min-height:0;} .connect-intro {grid-column:1/-1;} .connect-intro h2 {font-size:var(--text-2xl);} .connect-description {max-width:60ch;} .connect-network {min-height:calc(var(--space-12)*7);} }
@media(max-width:650px) {
  .connect-board {grid-template-columns:minmax(0,1fr);padding:var(--space-4);gap:var(--space-3);
    background-image:radial-gradient(ellipse at 50% calc(var(--space-12)*3.8),color-mix(in srgb,var(--status-info-text) 86%,var(--bg-surface)),transparent 60%),linear-gradient(160deg,var(--connect-bg) 20%,color-mix(in srgb,var(--v1-logo-ink) 65%,var(--connect-bg)));}
  .connect-intro {grid-column:auto;gap:0;}
  .connect-brand,.connect-description {display:none;}
  /* Keep the section heading for assistive technology without spending a
     second marketing header above the actual network and feed on phones. */
  .connect-intro h2 {position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0;}
  .connect-actions {margin:0;width:100%;display:flex;justify-content:space-between;gap:var(--space-2);}.connect-actions .connect-main {flex:1 1 auto;}
  .connect-actions a {min-height:var(--btn-height-md);padding-inline:var(--space-2);}
  .connect-network {min-height:calc(var(--space-12)*4.4);}
  .connect-hub a {width:calc(var(--space-10)*2);}
  .connect-node {padding-inline:var(--space-2);}
  .connect-wire-empty,.connect-feed-wire,.connect-feed-pulse {display:none;}
  .connect-post {padding:var(--space-3) var(--space-10) var(--space-3) var(--space-3);min-height:calc(var(--space-10)*2);}
  .connect-invite {padding:var(--space-3);min-height:0;}
  .connect-feed-top {gap:var(--space-2);}
  .connect-feed {gap:var(--space-2);}
}
@media(max-width:359px) {
  .connect-hub a {width:calc(var(--space-8)*2);}
  .connect-network {min-height:calc(var(--space-12)*4.7);}
}
@media(prefers-reduced-motion:reduce) {
  .connect-pulse {display:none;animation:none;}
  .connect-post {transition:none;}
}
</style>
