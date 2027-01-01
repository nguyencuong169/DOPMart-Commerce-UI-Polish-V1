<script setup lang="ts">
import { ArrowLeft, ArrowRight, ArrowUpRight, Heart, MessageCircle, Radio, RefreshCw, X, Reply, Pin, Send, SmilePlus, LoaderCircle } from '@lucide/vue';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { checkoutOwner, connected, matchesStoredSession, request, sessionReady, sessionRevision } from '../../services/customer';
import { CLASSIFIED_COMMENT_LIMIT, CLASSIFIED_REACTIONS, classifiedImageSrc, commentThreads, classifiedsApi, classifiedCommentOperation, type Classified, type ClassifiedComment, type ClassifiedCommentOperation, type ClassifiedReactionKind, type ClassifiedReactor } from '../../services/classifieds';
import { readPendingComment, savePendingComment, clearPendingComment } from '../../utils/classifiedDraftStore';
import { useClassifiedMentionPicker, useClassifiedReactors } from '../../composables/useClassifiedMentions';
import DopAsyncButton from '../common/DopAsyncButton.vue';
import { CONTACT_FALLBACK, detailSpec, needsContact } from '../../utils/classifiedRules';
import { classifiedAgo, classifiedRemaining } from '../../utils/classifiedTime';
import { validHomeBoardPreview } from '../../utils/homeCommunity';
import { trapTab } from '../../utils/modalFocus';

const props=defineProps<{ postId:string; now:number; trigger:HTMLElement|null; hoverPreview:boolean; restoreFallback:()=>HTMLElement|null }>();
const emit=defineEmits<{ close:[];hold:[];leave:[];pin:[];changed:[] }>();
const dialog=ref<HTMLDialogElement|null>(null), closeButton=ref<HTMLButtonElement|null>(null);
const titleId=useId();
const post=ref<Classified|null>(null);
const phase=ref<'loading'|'ready'|'unavailable'|'error'>('loading');
const photo=ref(0);
const comments=ref<ClassifiedComment[]>([]);
const commentsPhase=ref<'loading'|'ready'|'error'>('loading');
const threads=computed(()=>commentThreads(comments.value));
const visibleThreads=computed(()=>props.hoverPreview?threads.value.slice(0,1).map(t=>({...t,replies:t.replies.slice(0,1)})):threads.value);
const visibleCount=computed(()=>visibleThreads.value.reduce((n,t)=>n+1+t.replies.length,0));
const expanded=ref(false),bodyOverflow=ref(false),bodyEl=ref<HTMLElement|null>(null),scrollRegion=ref<HTMLElement|null>(null),hasMoreScroll=ref(false);
const composer=ref<HTMLInputElement|null>(null),composerId=useId(),commentText=ref(''),replyId=ref<string|null>(null);
const replyTarget=computed(()=>comments.value.find(c=>c.id===replyId.value));
const writeBusy=ref<'react'|'checking'|'comment'|'comment-like'|''>('');
const writeMessage=ref(''),reactionRecovery=ref(false),commentLikeRecovery=ref<string|null>(null);
const reactionPicker=ref(false),commentPending=ref<ClassifiedCommentOperation|undefined>();
const composerRequested=ref(false);
let refreshAfterWrite=false, resizeBody:ResizeObserver|undefined,resizeThread:ResizeObserver|undefined;
const canWrite=computed(()=>!props.hoverPreview&&phase.value==='ready'&&!!post.value&&post.value.until>props.now&&authorized()&&online.value);
const online=ref(navigator.onLine);
const {prime,people,clear:clearReactors}=useClassifiedReactors<Classified,ClassifiedReactor>(p=>p.id,p=>p.likeCount,async p=>(await classifiedsApi.reactors(p.id)).reactions,p=>JSON.stringify([p.reaction,p.reactions]));
const {selectedMentionRefs,clearMentionDraft,mentionOptions,mentionIndex,mentionListId,mentionOptionId,mentionActiveId,mentionFocus,mentionBlur,mentionBeforeInput,mentionInput,mentionKey,pickMention,clear:clearMentions}=useClassifiedMentionPicker<Classified>({
  prefix:'projector-mentions',key:p=>p.id,text:()=>commentText.value,write:(_p,text)=>{commentText.value=text;},prime,
  names:p=>[...(!p.own?[{name:p.author,ref:p.mentionRef,source:'Người đăng'}]:[]),...comments.value.filter(c=>!c.own).map(c=>({name:c.author,ref:c.mentionRef,source:'Đã bình luận'})),...people(p).filter(r=>!r.own).map(r=>({name:r.author,ref:r.mentionRef,source:'Đã thả cảm xúc'}))]
});
function measureBody(){const el=bodyEl.value;if(el&&!expanded.value)bodyOverflow.value=el.scrollHeight>el.clientHeight+1;}
watch(bodyEl,el=>{resizeBody?.disconnect();if(el&&typeof ResizeObserver!=='undefined'){resizeBody=new ResizeObserver(measureBody);resizeBody.observe(el);}void nextTick(measureBody);});
function measureScroll(){const el=scrollRegion.value;hasMoreScroll.value=!!el&&el.scrollHeight-el.clientHeight-el.scrollTop>4;}
watch(scrollRegion,el=>{resizeThread?.disconnect();if(el&&typeof ResizeObserver!=='undefined'){resizeThread=new ResizeObserver(measureScroll);resizeThread.observe(el);}void nextTick(measureScroll);});
watch(()=>[comments.value.length,expanded.value,post.value?.id,post.value?.body,props.hoverPreview,writeMessage.value],()=>void nextTick(measureScroll));
function toggleBody(){expanded.value=!expanded.value;if(props.hoverPreview)emit('pin');void nextTick(()=>{measureBody();measureScroll();});}

const positioned=ref<Record<string,string>>({});
const initial=(author:string)=>author.trim().split(/\s+/).at(-1)?.charAt(0).toUpperCase()||'?';
function validComment(c:unknown):c is ClassifiedComment {
  const item=c as Partial<ClassifiedComment>|null;
  return !!item&&typeof item.id==='string'&&typeof item.author==='string'&&typeof item.body==='string'&&
    typeof item.created==='number'&&Number.isFinite(item.created)&&(item.parentId===null||typeof item.parentId==='string')&&
    typeof item.likeCount==='number'&&item.likeCount>=0&&typeof item.liked==='boolean'&&typeof item.own==='boolean';
}
const detail=computed(()=>post.value?.detail&&detailSpec(post.value.type)?{label:detailSpec(post.value.type)!.label,value:post.value.detail}:null);
const currentPhoto=computed(()=>post.value?.images[photo.value]);
const showContact=computed(()=>post.value&&post.value.contact.trim()&&(needsContact(post.value.type)||post.value.contact!==CONTACT_FALLBACK));
const postRoute=computed(()=>({name:'classifieds',query:{post:props.postId}}));
let alive=true, pending:AbortController|undefined, backdropStart=false, previousOverflow='';
let navigating=false, scrollLocked=false,restoreFocus=false;
let trigger:HTMLElement|null=null;
function invalidate() {pending?.abort();pending=undefined;post.value=null;photo.value=0;comments.value=[];commentsPhase.value='loading';expanded.value=false;bodyOverflow.value=false;}
function validDetail(entry:unknown):entry is Classified {
  if(!validHomeBoardPreview(entry))return false;
  const p=entry as Partial<Classified>;
  return p.id===props.postId&&typeof p.body==='string'&&typeof p.contact==='string'&&
    (typeof p.detail==='string'||p.detail===null)&&Array.isArray(p.images)&&p.images.every(img=>
      img&&typeof img.id==='string'&&typeof img.url==='string'&&img.url.startsWith('/')&&!img.url.startsWith('//'));
}
function authorized(){return connected.value&&sessionReady.value&&matchesStoredSession();}
async function load() {
  if(!alive||pending)return;
  if(writeBusy.value){refreshAfterWrite=true;return;}
  if(!authorized()){emit('close');return;}
  post.value=null;photo.value=0;comments.value=[];commentsPhase.value='loading';expanded.value=false;bodyOverflow.value=false;
  if(!navigator.onLine){phase.value='error';return;}
  phase.value='loading';
  const controller=new AbortController();pending=controller;
  const revision=sessionRevision(), owner=checkoutOwner.value;
  const current=()=>alive&&pending===controller&&!controller.signal.aborted&&authorized()&&sessionRevision()===revision&&checkoutOwner.value===owner;
  try {
    const entry=await request<unknown>('/commerce/classifieds/'+encodeURIComponent(props.postId),'GET',undefined,controller.signal);
    if(!current())return;
    if(!validDetail(entry))throw Error('Invalid post');
    if(entry.ended||entry.expired||entry.until<=Date.now()){phase.value='unavailable';return;}
    post.value=entry;phase.value='ready';
    // Fetch the real thread only after the post was authorised. Never embed
    // comments (or other private detail) into the homepage preview snapshot.
    if(entry.commentCount===0){commentsPhase.value='ready';return;}
    try{
      const data=await request<{comments?:unknown;commentCount?:unknown}>('/commerce/classifieds/'+encodeURIComponent(props.postId)+'/comments','GET',undefined,controller.signal);
      if(!current())return;
      if(!Array.isArray(data.comments)||!data.comments.every(validComment))throw Error('Invalid thread');
      comments.value=data.comments;commentsPhase.value='ready';
      if(typeof data.commentCount==='number'&&Number.isSafeInteger(data.commentCount)&&data.commentCount>=0)post.value!.commentCount=data.commentCount;
    }catch(error){
      if(!current())return;
      if([403,404,410].includes((error as {status?:number}).status??0)){post.value=null;comments.value=[];phase.value='unavailable';}
      else commentsPhase.value='error';
    }
  }catch(error){
    if(!current())return;
    phase.value=[403,404,410].includes((error as {status?:number}).status??0)?'unavailable':'error';
  }finally{if(pending===controller)pending=undefined;}
}
function onOffline(){online.value=false;invalidate();phase.value='error';}
function onOnline(){online.value=navigator.onLine;if(alive&&dialog.value?.open)void load();}
function onVisible(){if(!document.hidden)onOnline();}
function dismiss(){invalidate();emit('close');}
function onCancel(event:Event){event.preventDefault();dismiss();}
function onKey(event:KeyboardEvent){
  if(event.key==='Escape'&&!props.hoverPreview)event.stopPropagation();
  if(dialog.value&&!props.hoverPreview)trapTab(event,dialog.value);
}
function closeHoverOutside(event:PointerEvent){
  if(props.hoverPreview&&!dialog.value?.contains(event.target as Node)&&!trigger?.contains(event.target as Node))dismiss();
}
function hoverEscape(event:KeyboardEvent){
  if(props.hoverPreview&&event.key==='Escape'){event.preventDefault();dismiss();}
}
function positionPreview(){
  if(!props.hoverPreview){positioned.value={'--projector-modal-height':Math.max(160,innerHeight-48)+'px'};return;}
  if(!trigger?.isConnected)return;
  const r=trigger.getBoundingClientRect();
  const header=document.querySelector('.site-header')?.getBoundingClientRect();
  const topSafe=Math.max(16,(header?.bottom??0)+16);
  const w=Math.min(innerWidth<=1100?480:innerWidth<=1440?540:580,innerWidth-32);
  const width=r.left>=440?Math.min(w,r.left-32):w;
  const left=r.left>=440?Math.max(16,r.left-width-16):Math.max(16,Math.min(r.left,innerWidth-width-16));
  const desiredBottom=Math.max(16,innerHeight-Math.max(r.bottom,Math.min(innerHeight-16,innerHeight*.78)));
  const bottom=Math.min(desiredBottom,Math.max(16,innerHeight-topSafe-320));
  const height=Math.max(160,Math.min(540,innerHeight-topSafe-bottom));
  positioned.value={'--projector-width':width+'px','--projector-left':left+'px','--projector-bottom':bottom+'px','--projector-max-height':height+'px'};
}
function restorePendingDraft(){
  if(commentPending.value||commentText.value)return;
  const saved=readPendingComment(checkoutOwner.value,props.postId);
  if(!saved)return;
  const [text,parent]=JSON.parse(saved.intent) as [string,string|null,string[]];
  commentPending.value=saved;commentText.value=text;replyId.value=parent;
  writeMessage.value='Lần gửi trước chưa xác nhận. Gửi lại sẽ dùng cùng mã để không tạo trùng.';
}
function wantComment(){
  composerRequested.value=true;
  if(props.hoverPreview)emit('pin');else void nextTick(()=>composer.value?.focus({preventScroll:true}));
}
function chooseReply(comment:ClassifiedComment){
  replyId.value=comment.id;wantComment();
}
function currentWrite(revision:number,owner:string,id:string){
  return alive&&authorized()&&sessionRevision()===revision&&checkoutOwner.value===owner&&post.value?.id===id&&post.value.until>Date.now();
}
function finishWrite(){
  writeBusy.value='';
  if(refreshAfterWrite&&alive){refreshAfterWrite=false;void load();}
}
function validReactionFields(value:unknown):value is Pick<Classified,'liked'|'reaction'|'likeCount'|'reactions'>{
  const p=value as Partial<Classified>|null;
  return !!p&&typeof p.liked==='boolean'&&(p.reaction===null||CLASSIFIED_REACTIONS.some(r=>r.kind===p.reaction))&&
    typeof p.likeCount==='number'&&Number.isSafeInteger(p.likeCount)&&p.likeCount>=0&&!!p.reactions&&
    CLASSIFIED_REACTIONS.every(r=>Number.isSafeInteger(p.reactions![r.kind])&&p.reactions![r.kind]>=0);
}
async function react(kind:ClassifiedReactionKind){
  if(!canWrite.value||writeBusy.value||pending||!post.value)return;
  const id=post.value.id,revision=sessionRevision(),owner=checkoutOwner.value,checking=reactionRecovery.value;
  const current=()=>currentWrite(revision,owner,id);
  const desired=post.value.reaction===kind?null:kind;
  reactionPicker.value=false;writeMessage.value='';writeBusy.value=checking?'checking':'react';
  function settle(result:unknown){
    if(!validReactionFields(result))throw Error('Invalid reaction');
    if(!current())return;
    const p=post.value!;p.liked=result.liked;p.reaction=result.reaction;p.likeCount=result.likeCount;p.reactions={...result.reactions};
    reactionRecovery.value=false;emit('changed');
  }
  try{
    if(checking){const actual=await classifiedsApi.detail(id);if(actual.id!==id)throw Error('Invalid post');settle(actual);}
    else settle(await classifiedsApi.react(id,kind,desired));
  }catch{
    if(!current())return;
    if(!checking){writeBusy.value='checking';try{const actual=await classifiedsApi.detail(id);if(actual.id!==id)throw Error('Invalid post');settle(actual);if(current()&&actual.reaction!==desired)writeMessage.value='Chưa cập nhật cảm xúc. Bạn có thể thử lại.';return;}catch{/* Do not replay the write. */}}
    if(current()){reactionRecovery.value=true;writeMessage.value='Chưa xác nhận cảm xúc. Bấm Kiểm tra để đọc lại trạng thái.';}
  }finally{finishWrite();}
}
async function sendComment(){
  const p=post.value,text=commentText.value.trim();
  if(!p||!canWrite.value||writeBusy.value||pending||!text||text.length>CLASSIFIED_COMMENT_LIMIT)return;
  const id=p.id,owner=checkoutOwner.value,revision=sessionRevision(),parent=replyId.value??undefined;
  const current=()=>currentWrite(revision,owner,id);
  let refs=selectedMentionRefs(p).sort();
  if(commentPending.value){
    const prior=JSON.parse(commentPending.value.intent) as [string,string|null,string[]];
    if(prior[0]===text&&prior[1]===(parent??null)&&!refs.length)refs=prior[2];
  }
  const operation=classifiedCommentOperation(commentPending.value,text,parent,refs);
  commentPending.value=operation;savePendingComment(owner,id,operation);
  writeBusy.value='comment';writeMessage.value='';
  try{
    const created=await classifiedsApi.comment(id,text,parent,refs,operation.requestId);
    if(!validComment(created)||!created.own||created.body.trim()!==text)throw Error('Invalid comment');
    clearPendingComment(owner,id,operation.requestId);
    if(alive&&authorized()&&sessionRevision()===revision&&checkoutOwner.value===owner&&commentPending.value?.requestId===operation.requestId){
      commentPending.value=undefined;commentText.value='';replyId.value=null;clearMentionDraft(p);
    }
    if(!current())return;
    if(!comments.value.some(c=>c.id===created.id))comments.value=[...comments.value,created];
    if(typeof created.commentCount==='number'&&Number.isSafeInteger(created.commentCount)&&created.commentCount>=0)post.value!.commentCount=created.commentCount;
    else{try{const actual=await classifiedsApi.detail(id);if(current()&&actual.id===id)post.value!.commentCount=actual.commentCount;}catch{/* next refresh verifies total */}}
    commentsPhase.value='ready';writeMessage.value='Đã gửi bình luận.';emit('changed');
    void nextTick(()=>{scrollRegion.value?.scrollTo({top:scrollRegion.value.scrollHeight,behavior:'instant'});composer.value?.focus({preventScroll:true});});
  }catch(error){
    if(!current())return;
    const failure=error as {status?:number;reason?:string};
    writeMessage.value=failure.reason==='CLASSIFIED_COMMENT_REMOVED'?'Bình luận đã được gửi nhưng sau đó bị xóa.':failure.reason==='CLASSIFIED_COMMENT_REQUEST_CONFLICT'?'Mã gửi đã được sử dụng cho nội dung khác. Hãy kiểm tra lại.':failure.status===429?'Bạn đã bình luận khá nhiều. Thử lại sau.':'Chưa xác nhận được lần gửi. Gửi lại sẽ dùng cùng mã để không tạo trùng.';
  }finally{finishWrite();}
}
async function likeComment(c:ClassifiedComment){
  const p=post.value;if(!p||!canWrite.value||writeBusy.value||pending)return;
  const id=p.id,revision=sessionRevision(),owner=checkoutOwner.value,checking=commentLikeRecovery.value===c.id;
  const current=()=>currentWrite(revision,owner,id);
  const desired=!c.liked;writeBusy.value=checking?'checking':'comment-like';writeMessage.value='';
  function settle(result:{liked:boolean;likeCount:number}){
    if(typeof result.liked!=='boolean'||!Number.isSafeInteger(result.likeCount)||result.likeCount<0)throw Error('Invalid comment like');
    if(!current())return;
    const item=comments.value.find(row=>row.id===c.id);if(item){item.liked=result.liked;item.likeCount=result.likeCount;}
    commentLikeRecovery.value=null;
  }
  async function readBack(){
    const data=await classifiedsApi.comments(id);
    if(!Array.isArray(data.comments)||!data.comments.every(validComment))throw Error('Invalid thread');
    if(!current())return;
    comments.value=data.comments;commentLikeRecovery.value=null;
  }
  try{if(checking)await readBack();else settle(await classifiedsApi.likeComment(id,c.id,desired));}
  catch{
    if(!current())return;
    if(!checking){writeBusy.value='checking';try{await readBack();return;}catch{/* Read again, never automatically resend. */}}
    if(current()){commentLikeRecovery.value=c.id;writeMessage.value='Chưa xác nhận lượt thích. Bấm lại để kiểm tra.';}
  }finally{finishWrite();}
}
function lockModal(){
  const surface=dialog.value;if(!surface)return;
  positionPreview();
  if(surface.open)surface.close();
  surface.showModal();previousOverflow=document.documentElement.style.overflow;
  document.documentElement.style.overflow='hidden';scrollLocked=true;restoreFocus=true;
  restorePendingDraft();
  void nextTick(()=>{if(composerRequested.value&&composer.value)composer.value.focus({preventScroll:true});else closeButton.value?.focus({preventScroll:true});});
}
watch(()=>props.hoverPreview,value=>{if(!value&&alive&&dialog.value?.open&&!scrollLocked)lockModal();});
function onPreviewScroll(){
  if(!props.hoverPreview)return;
  const r=trigger?.getBoundingClientRect();
  if(!r||r.bottom<=0||r.top>=innerHeight){dismiss();return;}
  positionPreview();
}
function onPointer(event:PointerEvent){backdropStart=!props.hoverPreview&&event.target===dialog.value;}
function onClick(event:MouseEvent){if(backdropStart&&event.target===dialog.value)dismiss();backdropStart=false;}
function followPost(event:MouseEvent){if(event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.shiftKey){navigating=true;dismiss();}}
watch([connected,sessionReady,checkoutOwner],()=>{if(!authorized()||post.value||pending)dismiss();},{flush:'sync'});
watch(()=>props.now,now=>{if(post.value&&post.value.until<=now){invalidate();phase.value='unavailable';}});
onMounted(async()=>{
  if(!authorized()){emit('close');return;}
  trigger=props.trigger;
  if(props.hoverPreview){positionPreview();dialog.value?.setAttribute('open','');}
  else lockModal();
  document.addEventListener('pointerdown',closeHoverOutside);
  document.addEventListener('keydown',hoverEscape);
  window.addEventListener('resize',positionPreview);
  window.addEventListener('scroll',onPreviewScroll,{passive:true});
  window.addEventListener('offline',onOffline);window.addEventListener('online',onOnline);
  document.addEventListener('visibilitychange',onVisible);
  await nextTick();void load();
});
onBeforeUnmount(()=>{
  restoreFocus=restoreFocus||!!dialog.value?.contains(document.activeElement);
  alive=false;invalidate();resizeBody?.disconnect();resizeThread?.disconnect();clearReactors();clearMentions();
  document.removeEventListener('pointerdown',closeHoverOutside);document.removeEventListener('keydown',hoverEscape);
  window.removeEventListener('resize',positionPreview);window.removeEventListener('scroll',onPreviewScroll);
  window.removeEventListener('offline',onOffline);window.removeEventListener('online',onOnline);
  document.removeEventListener('visibilitychange',onVisible);
  if(dialog.value?.open)dialog.value.close();
  if(scrollLocked&&document.documentElement.style.overflow==='hidden')document.documentElement.style.overflow=previousOverflow;
  if(!navigating&&restoreFocus)void nextTick(()=>{
    const target=trigger?.isConnected?trigger:props.restoreFallback();
    if(target?.isConnected)target.focus({preventScroll:true});
  });
});
const reserveSendCommentLabels=['Đang gửi…','Gửi lại','Gửi bình luận'];
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="connect-projector" :aria-labelledby="titleId" :aria-modal="!hoverPreview" :data-preview="hoverPreview?'hover':'modal'" :style="positioned"
      @cancel="onCancel" @keydown="onKey" @pointerdown="onPointer" @click="onClick" @pointerenter="emit('hold')" @pointerleave="emit('leave')" @focusout="emit('leave')">
      <div class="projector-frame">
        <div class="projector-glass" aria-hidden="true"><i/></div>
        <div class="projector-content" :aria-busy="phase==='loading'">
          <header class="projector-header">
            <div v-if="post&&phase==='ready'" class="projector-byline"><span class="projector-avatar" aria-hidden="true">{{initial(post.author)}}</span><div><strong>{{post.author}}</strong><span>{{post.type}} · {{classifiedAgo(post.created,now)}} · {{classifiedRemaining(post,now)}}</span></div></div>
            <p v-else class="projector-kicker"><Radio :size="15" aria-hidden="true"/> DOP Connect <span>·</span> Thread</p>
            <div class="projector-controls">
              <button v-if="hoverPreview" type="button" class="projector-close" aria-label="Ghim cửa sổ chi tiết" title="Ghim cửa sổ" @click="emit('pin')"><Pin :size="17" aria-hidden="true"/></button>
              <button ref="closeButton" type="button" class="projector-close" aria-label="Đóng chi tiết tin" @click="dismiss"><X :size="20" aria-hidden="true"/></button>
            </div>
          </header>
          <template v-if="post&&phase==='ready'">
            <div ref="scrollRegion" class="projector-scroll" role="region" tabindex="0" aria-label="Nội dung và bình luận" @scroll="measureScroll">
              <article class="projector-thread">
                <h2 :id="titleId">{{post.title}}</h2>
                <div class="projector-body">
                  <p ref="bodyEl" class="projector-description" :class="{'projector-description--clamped':!expanded}">{{post.body}}</p>
                  <button v-if="bodyOverflow||expanded" type="button" class="projector-link projector-expand" :aria-expanded="expanded" @click="toggleBody">{{expanded?'Thu gọn':'Xem thêm'}}</button>
                </div>
                <div v-if="currentPhoto" class="projector-photo">
                  <figure><img :key="currentPhoto.id" :src="classifiedImageSrc(currentPhoto)" :alt="'Ảnh '+(photo+1)+' của '+post.title" decoding="async"/></figure>
                  <div v-if="post.images.length>1" class="projector-photo-nav">
                    <button type="button" aria-label="Ảnh trước" :disabled="photo===0" @click="photo--"><ArrowLeft :size="18" aria-hidden="true"/></button>
                    <span aria-live="polite">{{photo+1}} / {{post.images.length}}</span>
                    <button type="button" aria-label="Ảnh sau" :disabled="photo===post.images.length-1" @click="photo++"><ArrowRight :size="18" aria-hidden="true"/></button>
                  </div>
                </div>
                <dl v-if="detail||showContact" class="projector-facts">
                  <div v-if="detail"><dt>{{detail.label}}</dt><dd class="projector-fact-value">{{detail.value}}</dd></div>
                  <div v-if="showContact"><dt>Liên hệ</dt><dd>{{post.contact}}</dd></div>
                </dl>
                <div class="projector-actions">
                  <template v-if="hoverPreview">
                    <span><Heart :size="18" aria-hidden="true"/> {{post.likeCount}} cảm xúc</span>
                    <span><MessageCircle :size="18" aria-hidden="true"/> {{post.commentCount}} bình luận</span>
                  </template>
                  <template v-else>
                    <button type="button" class="projector-action" :aria-pressed="reactionRecovery?undefined:!!post.reaction"  :aria-busy="writeBusy==='react'||writeBusy==='checking'||undefined" :disabled="!canWrite||!!writeBusy||commentsPhase==='loading'" @click="react(post.reaction??'heart')">
                      <LoaderCircle v-if="writeBusy==='react'||writeBusy==='checking'" class="dop-action-icon" :size="18" aria-hidden="true"/>
                      <span v-else-if="post.reaction" aria-hidden="true">{{CLASSIFIED_REACTIONS.find(r=>r.kind===post!.reaction)?.emoji}}</span><Heart v-else :size="18" aria-hidden="true"/>
                      {{reactionRecovery?'Kiểm tra cảm xúc':post.likeCount?post.likeCount+' cảm xúc':'Thả tim'}}
                    </button>
                    <div class="projector-reaction-picker">
                      <button type="button" class="projector-action" aria-label="Chọn cảm xúc khác" :aria-expanded="reactionPicker" :disabled="!canWrite||!!writeBusy||reactionRecovery||commentsPhase==='loading'" @click="reactionPicker=!reactionPicker"><SmilePlus :size="18" aria-hidden="true"/></button>
                      <div v-if="reactionPicker" class="projector-reaction-options" role="group" aria-label="Cảm xúc">
                        <button v-for="r in CLASSIFIED_REACTIONS" :key="r.kind" type="button" :aria-label="r.label" :aria-pressed="post.reaction===r.kind" @click="react(r.kind)">{{r.emoji}}</button>
                      </div>
                    </div>
                    <button type="button" class="projector-action" @click="wantComment"><MessageCircle :size="18" aria-hidden="true"/> {{post.commentCount}} bình luận</button>
                  </template>
                </div>
              </article>
              <section v-if="!hoverPreview||(!bodyOverflow&&post.title.length<=80&&!currentPhoto)" class="projector-comments" aria-label="Bình luận trên bài viết">
                <div class="projector-comments-head"><h3>Bình luận</h3><span v-if="commentsPhase==='ready'&&post.commentCount>visibleCount">{{visibleCount}} / {{post.commentCount}}</span></div>
                <p v-if="commentsPhase==='loading'" role="status" class="projector-thread-note">Đang tải bình luận…</p>
                <div v-else-if="commentsPhase==='error'" class="projector-thread-note" role="alert">Chưa tải được bình luận. <button type="button" class="projector-link" @click="load">Thử lại</button></div>
                <p v-else-if="!comments.length" class="projector-thread-note">Chưa có bình luận. Hãy bắt đầu cuộc trò chuyện.</p>
                <div v-else class="projector-thread-list">
                  <div v-for="thread in visibleThreads" :key="thread.comment.id" class="projector-comment-root">
                    <div v-for="(row,index) in [thread.comment,...thread.replies]" :key="row.id" class="projector-comment" :class="{'projector-reply':index>0}">
                      <span class="projector-avatar projector-avatar--small" aria-hidden="true">{{initial(row.author)}}</span>
                      <div>
                        <div class="projector-comment-meta"><strong>{{row.author}}</strong><span>{{classifiedAgo(row.created,now)}}</span></div>
                        <p>{{row.body}}</p>
                        <div v-if="!hoverPreview" class="projector-comment-actions">
                          <button type="button" class="projector-action" :aria-label="commentLikeRecovery===row.id?'Kiểm tra lượt thích':row.liked?'Bỏ thích bình luận':'Thích bình luận'" :aria-pressed="commentLikeRecovery===row.id?undefined:row.liked" :disabled="!canWrite||!!writeBusy||!!(commentLikeRecovery&&commentLikeRecovery!==row.id)" @click="likeComment(row)"><Heart :size="14" aria-hidden="true"/> {{commentLikeRecovery===row.id?'Kiểm tra':row.likeCount||'Thích'}}</button>
                          <button type="button" class="projector-action" :disabled="!canWrite||writeBusy==='comment'" @click="chooseReply(row)"><Reply :size="14" aria-hidden="true"/> Trả lời</button>
                        </div>
                        <span v-else-if="row.likeCount" class="projector-reply-count"><Heart :size="13" aria-hidden="true"/> {{row.likeCount}}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </div>
            <footer class="projector-footer">
              <template v-if="hoverPreview">
                <RouterLink :to="postRoute" class="projector-link" @click="followPost">Xem toàn bộ bài <ArrowUpRight :size="15" aria-hidden="true"/></RouterLink>
                <button type="button" class="projector-main" @click="wantComment"><MessageCircle :size="17" aria-hidden="true"/> Viết bình luận</button>
              </template>
              <template v-else>
                <div v-if="replyId" class="projector-reply-target"><span>Trả lời {{replyTarget?.author??'bình luận đã chọn'}}</span><button type="button" class="projector-action" :disabled="writeBusy==='comment'" aria-label="Bỏ trả lời" @click="replyId=null"><X :size="16" aria-hidden="true"/></button></div>
                <div class="projector-footer-meta"><p v-if="writeMessage" class="projector-write-status" role="status">{{writeMessage}}</p><span v-else-if="hasMoreScroll" class="projector-scroll-hint">Cuộn để xem thêm</span><RouterLink :to="postRoute" class="projector-link" @click="followPost">Xem toàn bộ bài <ArrowUpRight :size="15" aria-hidden="true"/></RouterLink></div>
                <form class="projector-composer" @submit.prevent="sendComment">
                  <div class="projector-input-wrap">
                    <label :for="composerId" class="commerce27-sr-only">Viết bình luận</label>
                    <input :id="composerId" ref="composer" v-model="commentText" :maxlength="CLASSIFIED_COMMENT_LIMIT" placeholder="Viết bình luận…" autocomplete="off" role="combobox" aria-autocomplete="list" :aria-expanded="mentionOptions(post).length>0" :aria-controls="mentionActiveId(post)?mentionListId(post):undefined" :aria-activedescendant="mentionActiveId(post)" :disabled="!canWrite||writeBusy==='comment'" @focus="mentionFocus(post,$event)" @blur="mentionBlur(post)" @beforeinput="mentionBeforeInput(post,$event)" @input="mentionInput(post,$event)" @keydown="mentionKey(post,$event)"/>
                    <ul v-if="mentionOptions(post).length" :id="mentionListId(post)" class="projector-mentions" role="listbox" aria-label="Nhắc đồng nghiệp">
                      <li v-for="(person,idx) in mentionOptions(post)" :id="mentionOptionId(post,idx)" :key="person.key" role="option" :aria-selected="idx===mentionIndex(post)" @mousedown.prevent @click="pickMention(post,person,composer)">{{person.name}}</li>
                    </ul>
                  </div>
                  <DopAsyncButton class="projector-send" type="submit" icon="none" :label="writeBusy==='comment'?'Đang gửi…':commentPending?'Gửi lại':'Gửi bình luận'" :phase="writeBusy==='comment'?'pending':'idle'" :disabled="!canWrite||!!writeBusy||!commentText.trim()||commentsPhase==='loading'" :reserve-labels="reserveSendCommentLabels" icon-position="end"><template #icon><Send :size="17" aria-hidden="true"/></template></DopAsyncButton>
                </form>
              </template>
            </footer>
          </template>
          <div v-else class="projector-state">
            <h2 :id="titleId">{{phase==='loading'?'Đang mở tin…':phase==='unavailable'?'Tin không còn khả dụng':'Chưa mở được tin'}}</h2>
            <p role="status" aria-live="polite">{{phase==='loading'?'Đang xác nhận bài viết.':phase==='unavailable'?'Bài viết đã hết hạn, kết thúc hoặc không còn được hiển thị.':'Kiểm tra kết nối và thử lại.'}}</p>
            <div v-if="phase==='loading'" class="projector-loading" aria-hidden="true"/>
            <button v-else-if="phase==='error'" type="button" class="projector-main" @click="load"><RefreshCw :size="17" aria-hidden="true"/> Thử lại</button>
            <RouterLink v-else :to="{name:'classifieds'}" class="projector-main" @click="followPost">Về bảng tin <ArrowRight :size="17" aria-hidden="true"/></RouterLink>
          </div>
        </div>
        <div class="projector-rail" aria-hidden="true"/>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
/* Stage 1: a fine optical line grows left-to-right. Stage 2: the glass
   expands upward from that exact line. Content is never stretched. */
.connect-projector {
  --projector-ink:color-mix(in srgb,var(--v1-logo-ink) 70%,var(--status-info-text));
  --projector-light:var(--status-info-bg);
  --projector-line:color-mix(in srgb,var(--projector-light) 25%,transparent);
  position:fixed;inset:0;margin:auto;padding:0;width:min(38rem,calc(100vw - var(--space-8)*2));max-width:none;
  max-height:min(44rem, var(--projector-modal-height,calc(100vh - var(--space-6)*2)));border:0;background:transparent;color:var(--text-on-brand);
  overflow:visible;font:var(--font-regular) var(--text-sm)/var(--leading-normal) var(--font-body);
}
.connect-projector[data-preview="hover"] {inset:auto auto var(--projector-bottom,16px) var(--projector-left,16px);width:var(--projector-width,38rem);max-height:var(--projector-max-height,32rem);margin:0;z-index:1000;}
.connect-projector::backdrop {background:color-mix(in srgb,var(--v1-logo-ink) 63%,transparent);backdrop-filter:blur(2px);}
.projector-frame {position:relative;isolation:isolate;}
.projector-glass {position:absolute;inset:0;z-index:-1;overflow:hidden;border-radius:var(--radius-lg);
  border:1px solid color-mix(in srgb,var(--projector-light) 70%,transparent);
  background-color:color-mix(in srgb,var(--projector-ink) 62%,transparent);
  background-image:linear-gradient(140deg,color-mix(in srgb,var(--projector-light) 13%,transparent),transparent 18%,transparent 81%,color-mix(in srgb,var(--projector-light) 7%,transparent));
  box-shadow:inset 0 1px 2px var(--projector-light),inset 1px 0 5px color-mix(in srgb,var(--projector-light) 40%,transparent),0 0 24px color-mix(in srgb,var(--status-info-text) 58%,transparent);
  backdrop-filter:blur(10px) saturate(140%);transform-origin:left bottom;animation:projector-unroll .62s cubic-bezier(.2,.7,.25,1) both;
}
[data-preview="hover"] .projector-glass {background-color:color-mix(in srgb,var(--projector-ink) 72%,transparent);}
.projector-glass::after {content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:linear-gradient(118deg,transparent 26%,color-mix(in srgb,var(--projector-light) 10%,transparent) 44%,transparent 61%);transform:translateX(100%);animation:projector-refraction .65s .26s ease-out both;}
.projector-glass i {position:absolute;inset-inline:1%;top:0;height:2px;background:linear-gradient(90deg,transparent,var(--projector-light),transparent);box-shadow:0 0 16px var(--projector-light);opacity:0;animation:projector-scan .44s .20s ease-out both;pointer-events:none;}
.projector-rail {position:absolute;inset-inline:0;bottom:0;height:2px;pointer-events:none;background:linear-gradient(90deg,var(--projector-light),color-mix(in srgb,var(--projector-light) 55%,transparent),var(--projector-light));box-shadow:0 0 12px var(--projector-light);transform-origin:left center;opacity:0;animation:projector-rail-grow .62s ease-out both;}
/* One internal scroll region; author/close and composer never disappear. */
.projector-content {position:relative;max-height:min(44rem,var(--projector-modal-height,calc(100vh - var(--space-6)*2)));overflow:hidden;
  padding:var(--space-4) var(--space-5);display:flex;flex-direction:column;gap:var(--space-3);}
[data-preview="hover"] .projector-content {max-height:var(--projector-max-height,32rem);}
.projector-header,.projector-footer {flex:none;}
.projector-scroll {display:grid;gap:var(--space-3);min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--projector-light) 52%,transparent) transparent;padding-inline-end:var(--space-1);scroll-padding-block:var(--space-2);}
.projector-scroll:focus-visible {outline:2px solid var(--accent);outline-offset:-2px;}
.projector-content>:not(.projector-header),[data-preview="hover"] .projector-header,.projector-kicker {animation:projector-content-in .24s .44s ease-out both;}
.projector-header {display:flex;align-items:center;justify-content:space-between;gap:var(--space-2);padding-block-end:var(--space-2);border-bottom:1px solid var(--projector-line);}
.projector-kicker {display:inline-flex;gap:var(--space-1-5);align-items:center;margin:0;color:var(--projector-light);font:var(--font-bold) var(--text-kicker)/var(--leading-snug) var(--font-body);letter-spacing:var(--tracking-kicker);text-transform:uppercase;}
.projector-controls {display:flex;gap:var(--space-1);}
.projector-close,.projector-photo-nav button {display:inline-grid;place-items:center;width:var(--btn-height-md);height:var(--btn-height-md);border:1px solid color-mix(in srgb,var(--projector-light) 50%,transparent);border-radius:var(--radius-sm);color:var(--text-on-brand);background:color-mix(in srgb,var(--projector-ink) 55%,transparent);cursor:pointer;}
.projector-close:hover,.projector-photo-nav button:hover:not(:disabled) {background:color-mix(in srgb,var(--status-info-text) 65%,var(--projector-ink));}
.projector-thread {display:grid;gap:var(--space-2);min-width:0;}
.projector-byline {display:flex;align-items:center;gap:var(--space-3);min-width:0;}
.projector-avatar {flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:var(--status-info-text);color:var(--text-on-brand);font-weight:var(--font-semibold);border:1px solid var(--projector-line);}
.projector-avatar--small {width:32px;height:32px;font-size:var(--text-label);}
.projector-byline>div {display:grid;gap:1px;min-width:0;overflow-wrap:anywhere;}
.projector-byline strong,.projector-comment-meta strong {font-weight:var(--font-semibold);color:var(--text-on-brand);}
.projector-byline>div>span,.projector-comment-meta>span {font-size:var(--text-xs);color:var(--projector-light);}
.projector-thread h2,.projector-state h2 {margin:0;font:var(--font-bold) var(--text-xl)/var(--leading-snug) var(--font-heading);color:var(--text-on-brand);overflow-wrap:anywhere;}
.projector-description {margin:0;white-space:pre-wrap;overflow-wrap:anywhere;line-height:var(--leading-normal);}
.projector-description--clamped {display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden;}
.projector-expand {padding:0;min-height:44px;}
[data-preview="hover"] .projector-description--clamped {-webkit-line-clamp:3;}
[data-preview="hover"] .projector-photo figure,[data-preview="hover"] .projector-photo img {max-height:128px;}

.projector-photo {min-width:0;display:grid;gap:var(--space-2);}
.projector-photo figure {display:grid;place-items:center;margin:0;max-height:220px;min-height:100px;background:color-mix(in srgb,var(--v1-logo-ink) 58%,transparent);border-radius:var(--radius-md);overflow:hidden;}
.projector-photo img {display:block;width:100%;height:100%;max-height:220px;min-height:0;object-fit:contain;}
.projector-photo-nav {display:flex;justify-content:center;align-items:center;gap:var(--space-3);font-size:var(--text-label);}
.projector-photo-nav button:disabled {opacity:.45;cursor:default;}
.projector-facts {display:flex;flex-wrap:wrap;gap:var(--space-3) var(--space-6);margin:0;padding-block:var(--space-2);border-block:1px solid var(--projector-line);}
.projector-facts>div {min-width:0;display:flex;align-items:baseline;flex-wrap:wrap;gap:var(--space-2);}
.projector-facts dt {font-size:var(--text-label);color:var(--projector-light);}
.projector-facts dd {margin:0;overflow-wrap:anywhere;}
.projector-facts dd.projector-fact-value {font-weight:var(--font-semibold);color:var(--accent);font-size:var(--text-base);}
.projector-actions {display:flex;align-items:center;gap:var(--space-3);flex-wrap:wrap;color:var(--projector-light);font-size:var(--text-label);}
.projector-actions>span {display:inline-flex;align-items:center;gap:var(--space-1);}
.projector-link {border:0;background:transparent;color:var(--projector-light);text-decoration:underline;text-underline-offset:.2em;display:inline-flex;align-items:center;gap:var(--space-1);min-height:var(--btn-height-md);font:inherit;cursor:pointer;}
.projector-actions .projector-link {margin-inline-start:auto;}
.projector-link:hover {color:var(--text-on-brand);}
.projector-comments {display:grid;gap:var(--space-2);border-top:1px solid var(--projector-line);padding-block-start:var(--space-3);min-width:0;}
.projector-comments-head {display:flex;align-items:center;justify-content:space-between;}
.projector-comments-head h3 {font-size:var(--text-base);font-weight:var(--font-bold);color:var(--text-on-brand);margin:0;}
.projector-comments-head span,.projector-thread-note {font-size:var(--text-label);color:var(--projector-light);margin:0;}
.projector-thread-list {display:grid;gap:var(--space-3);min-width:0;}
.projector-comment-root {display:grid;gap:var(--space-2);min-width:0;}
.projector-comment {display:grid;grid-template-columns:32px minmax(0,1fr);gap:var(--space-2);align-items:start;}
.projector-comment-meta {display:flex;align-items:baseline;flex-wrap:wrap;gap:var(--space-2);}
.projector-comment p {margin:2px 0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:var(--text-sm);}
.projector-reply {margin-inline-start:15px;padding-inline-start:var(--space-3);border-inline-start:1px solid var(--projector-line);}
.projector-reply-count {display:inline-flex;gap:var(--space-1);align-items:center;color:var(--projector-light);font-size:var(--text-xs);}
.projector-footer {border-top:1px solid var(--projector-line);padding-block-start:var(--space-2);display:flex;align-items:center;justify-content:space-between;gap:var(--space-2);min-width:0;}
[data-preview="modal"] .projector-footer {display:grid;grid-template-columns:minmax(0,1fr);justify-content:stretch;align-items:stretch;gap:var(--space-1);}
.projector-footer-meta {display:flex;align-items:center;justify-content:flex-end;gap:var(--space-2);min-width:0;}.projector-footer-meta p,.projector-scroll-hint{margin-inline-end:auto;}.projector-scroll-hint{font-size:var(--text-xs);color:var(--projector-light);}.projector-footer-meta .projector-link{flex:none;}
.projector-composer {display:flex;gap:var(--space-2);align-items:center;min-width:0;}
.projector-input-wrap {position:relative;flex:1;min-width:0;}
.projector-input-wrap input {width:100%;min-width:0;min-height:var(--btn-height-md);padding:0 var(--space-3);border:1px solid color-mix(in srgb,var(--projector-light) 48%,transparent);border-radius:var(--radius-sm);background:color-mix(in srgb,var(--projector-ink) 40%,transparent);color:var(--text-on-brand);font:inherit;}
.projector-input-wrap input::placeholder {color:var(--projector-light);opacity:1;}
.projector-input-wrap input:focus-visible {outline:2px solid var(--accent);outline-offset:1px;}
.projector-input-wrap input:disabled {opacity:.7;}
.projector-composer :deep(.projector-send) {display:inline-flex;align-items:center;justify-content:center;gap:var(--space-2);background:var(--accent);color:var(--text-primary);border:1px solid var(--accent);border-radius:var(--radius-sm);padding-inline:var(--space-4);min-height:var(--btn-height-md);flex:none;font:var(--font-semibold) var(--text-sm)/var(--leading-snug) var(--font-body);cursor:pointer;}
.projector-composer :deep(.projector-send .dop-action-copy) {display:inline-flex;align-items:center;gap:var(--space-2);}
.projector-composer :deep(.projector-send:not(:disabled):hover) {background:var(--badge-promo-bg);}
.projector-composer :deep(.projector-send:disabled) {opacity:.55;cursor:default;}
.projector-action {display:inline-flex;align-items:center;justify-content:center;gap:var(--space-1);min-height:44px;min-width:44px;border:0;background:transparent;color:var(--projector-light);font:inherit;cursor:pointer;padding:0 var(--space-1);}
.projector-action:hover:not(:disabled),.projector-action[aria-pressed="true"] {color:var(--accent);}
.projector-action:disabled {opacity:.6;cursor:default;}
.projector-comment-actions {display:flex;gap:var(--space-2);font-size:var(--text-xs);}
.projector-reaction-picker {position:relative;}
.projector-reaction-options {position:absolute;z-index:2;top:100%;left:0;display:flex;background:var(--projector-ink);border:1px solid var(--projector-line);border-radius:var(--radius-sm);box-shadow:0 8px 18px color-mix(in srgb,var(--v1-logo-ink) 45%,transparent);}
.projector-reaction-options button {display:grid;place-items:center;width:44px;height:44px;border:0;color:var(--text-on-brand);background:transparent;cursor:pointer;font-size:20px;}
.projector-reaction-options button:hover,.projector-reaction-options button[aria-pressed="true"] {background:color-mix(in srgb,var(--projector-light) 15%,transparent);}
.projector-reply-target {display:flex;align-items:center;justify-content:space-between;font-size:var(--text-label);color:var(--projector-light);}
.projector-write-status {margin:0;font-size:var(--text-label);color:var(--projector-light);}
.projector-mentions {position:absolute;bottom:100%;z-index:3;left:0;right:0;list-style:none;margin:0 0 var(--space-1);padding:var(--space-1);background:var(--projector-ink);border:1px solid var(--projector-line);border-radius:var(--radius-sm);}
.projector-mentions li {padding:var(--space-2);cursor:pointer;color:var(--text-on-brand);}
.projector-mentions li[aria-selected="true"] {background:color-mix(in srgb,var(--projector-light) 15%,transparent);}
[data-preview="hover"] .projector-comment p {display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;}

.projector-main {display:inline-flex;align-items:center;justify-content:center;gap:var(--space-2);min-height:var(--btn-height-md);padding-inline:var(--space-4);border:1px solid var(--accent);border-radius:var(--radius-sm);color:var(--text-primary);background:var(--accent);font:var(--font-semibold) var(--text-sm)/var(--leading-snug) var(--font-body);text-decoration:none;cursor:pointer;}
.projector-main:hover {background:var(--badge-promo-bg);}
.projector-state {display:grid;justify-items:start;align-content:center;min-height:12rem;gap:var(--space-3);padding-block:var(--space-5);}
.projector-state p {margin:0;color:var(--projector-light);}
.projector-loading {height:var(--space-1);width:min(14rem,100%);background:color-mix(in srgb,var(--projector-light) 15%,transparent);overflow:hidden;position:relative;}
.projector-loading::after {content:'';position:absolute;inset-block:0;width:35%;background:var(--projector-light);animation:projector-wait .9s ease-in-out infinite alternate;}
.connect-projector :is(button,a):focus-visible,.projector-composer :deep(.projector-send:focus-visible) {outline:3px solid var(--accent);outline-offset:2px;}
@keyframes projector-unroll {0%{transform:scale(.004,.004);opacity:.4;}34%{transform:scale(1,.004);opacity:1;}100%{transform:scale(1,1);opacity:1;}}
@keyframes projector-rail-grow {0%{transform:scaleX(0);opacity:1;}34%{transform:scaleX(1);opacity:1;}70%{transform:scaleX(1);opacity:.5;}100%{transform:scaleX(1);opacity:0;}}
@keyframes projector-refraction {from{transform:translateX(-100%);}to{transform:translateX(100%);}}
@keyframes projector-content-in {from{opacity:0;transform:translateY(var(--space-2));}to{opacity:1;transform:none;}}
@keyframes projector-scan {0%{top:100%;opacity:.65;}85%{opacity:.3;}100%{top:0;opacity:0;}}
@keyframes projector-wait {from{transform:translateX(0);}to{transform:translateX(185%);}}
@media(max-height:740px){.projector-content {padding:var(--space-4);gap:var(--space-3);}}
@media(prefers-reduced-motion:reduce){.projector-glass,.projector-rail, .projector-content>:not(.projector-header),[data-preview="hover"] .projector-header,.projector-kicker,.projector-glass i,.projector-glass::after,.projector-loading::after {animation:none;}.projector-glass i{display:none;}}
</style>
