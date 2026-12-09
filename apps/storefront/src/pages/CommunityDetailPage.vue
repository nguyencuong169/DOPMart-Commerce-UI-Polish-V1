<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { request, communityImageUrl } from "../services/customer";
const route=useRoute(),router=useRouter();
const post=ref<any>(null),comment=ref(""),error=ref(""),busy=ref(false);
const reactions=[{type:"LIKE",label:"👍 Thích"},{type:"LOVE",label:"❤️ Yêu thích"},{type:"HAHA",label:"😂 Haha"},{type:"WOW",label:"😮 Wow"},{type:"CARE",label:"🤗 Quan tâm"}];
async function load(){try{post.value=await request<any>("/community/posts/"+route.params.id);}catch{error.value="Không thể tải tin này.";}}
async function sendComment(){if(!comment.value.trim()||busy.value)return;busy.value=true;error.value="";try{await request("/community/posts/"+route.params.id+"/comments","POST",{body:comment.value});comment.value="";await load();}catch{error.value="Không thể gửi bình luận. Tin có thể đã đóng hoặc hết hạn.";}finally{busy.value=false;}}
async function react(type:string){error.value="";try{await request("/community/posts/"+route.params.id+"/reactions","POST",{type});await load();}catch{error.value="Không thể gửi cảm xúc. Tin có thể đã đóng hoặc hết hạn.";}}
async function save(){error.value="";try{await request("/community/posts/"+route.params.id+"/save",post.value.saved?"DELETE":"POST");await load();}catch{error.value="Không thể cập nhật tin đã lưu.";}}
async function deleteComment(id:string){if(!window.confirm("Xóa bình luận này?"))return;try{await request("/community/comments/"+id,"DELETE");await load();}catch{error.value="Không thể xóa bình luận.";}}
async function copyLink(){try{await navigator.clipboard.writeText(window.location.href);}catch{error.value="Không thể sao chép liên kết.";}}
async function closePost(){if(!window.confirm("Đóng tin này? Người khác sẽ không thể bình luận hoặc thả cảm xúc."))return;try{await request("/community/posts/"+route.params.id+"/close","POST");await load();}catch{error.value="Không thể đóng tin này.";}}
onMounted(load);
</script>
<template>
<main class="community-page">
  <button class="community-back" @click="router.push('/community')">← Bảng rao vặt</button>
  <p v-if="error" class="community-error" role="alert">{{error}}</p>
  <article v-if="post" class="community-detail">
    <span class="community-tag">{{post.category}}</span><h1>{{post.title}}</h1>
    <p class="community-author">{{post.author?.name}} · {{new Date(post.createdAt).toLocaleString("vi-VN")}}</p>
    <p class="community-body">{{post.body}}</p>
    <div v-if="post.images?.length" class="community-images"><img v-for="img in post.images" :key="img.id" :src="communityImageUrl(img.imagePath)" alt="Ảnh đính kèm"></div>
    <p :class="post.status==='ACTIVE'?'community-active':'community-state'">{{post.status==="ACTIVE"?"Đang hoạt động":post.status==="CLOSED"?"Unavailable · Không còn khả dụng · Đã đóng":"Unavailable · Không còn khả dụng · Đã hết hạn"}}</p>
    <div class="community-actions">
      <template v-if="post.status==='ACTIVE'">
        <button v-for="r in reactions" :key="r.type" :class="{selected:post.myReaction===r.type}" :aria-pressed="post.myReaction===r.type" @click="react(r.type)">{{r.label}}</button>
        <button @click="save">{{post.saved?"✓ Đã lưu":"☆ Lưu tin"}}</button>
      </template>
      <button @click="copyLink">Chia sẻ liên kết</button>
      <button v-if="post.isOwner && post.status==='ACTIVE'" class="close-button" @click="closePost">Đóng tin</button>
    </div>
    <h2>Bình luận ({{post.comments?.length||0}})</h2>
    <div v-for="item in post.comments" :key="item.id" class="community-comment">
      <div class="comment-heading"><strong>{{item.author?.name}}</strong><button v-if="post.status==='ACTIVE' && (item.isMine || post.isOwner)" class="delete-comment" @click="deleteComment(item.id)">Xóa</button></div>
      <p>{{item.body}}</p>
    </div>
    <p v-if="post.status!=='ACTIVE'" class="readonly-note">Bài đăng đã đóng hoặc hết hạn. Bạn vẫn có thể xem nội dung và chia sẻ liên kết, nhưng không thể tương tác.</p>
    <form v-if="post.status==='ACTIVE'" @submit.prevent="sendComment"><textarea v-model="comment" maxlength="500" minlength="1" placeholder="Viết bình luận..." required></textarea><button :disabled="busy || !comment.trim()">{{busy?"Đang gửi...":"Gửi bình luận"}}</button></form>
  </article>
  <p v-else-if="!error" class="loading">Đang tải tin...</p>
</main>
</template>
<style scoped>
.community-page{max-width:860px;margin:auto;padding:28px 18px 64px}.community-back{border:0;background:transparent;padding:10px 0;color:inherit}.community-detail{border:1px solid var(--commerce-line,#ddd);border-radius:18px;padding:24px;background:var(--commerce-paper,white)}.community-detail h1{font-size:clamp(25px,5vw,36px)}.community-author,.community-state{opacity:.65;font-size:14px}.community-active{font-size:14px;color:#28744a;font-weight:700}.community-body{white-space:pre-wrap;line-height:1.7;margin:28px 0}.community-tag{display:inline-block;border-radius:99px;padding:6px 10px;background:var(--commerce-canvas,#eee)}.community-images{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}.community-images img{width:100%;max-height:420px;object-fit:contain;border-radius:12px;background:var(--commerce-canvas,#f4f4f4)}.community-actions{display:flex;flex-wrap:wrap;gap:8px;margin:20px 0}.community-actions button,.community-detail form button{border:1px solid var(--commerce-line,#ddd);border-radius:99px;padding:10px 14px;background:transparent;color:inherit;min-height:42px}.community-actions button.selected{border-color:var(--commerce-action);background:var(--commerce-canvas);font-weight:700}.community-actions .close-button{color:#a15b37}.community-comment{padding:12px 0;border-bottom:1px solid var(--commerce-line,#ddd)}.comment-heading{display:flex;justify-content:space-between;align-items:center}.delete-comment{border:0;background:transparent;color:#a15b35}.community-detail form{display:grid;gap:10px;margin-top:18px}.community-detail textarea{min-height:90px;padding:12px;border:1px solid var(--commerce-line,#ddd);border-radius:12px;font:inherit}.community-detail form button{background:var(--commerce-action);color:white;justify-self:start}.readonly-note,.community-error{padding:12px;border-radius:10px;background:var(--commerce-canvas)}.loading{padding:40px;text-align:center}
</style>