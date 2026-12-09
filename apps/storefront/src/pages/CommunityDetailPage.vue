<script setup lang="ts">
import { ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { request, uploadCommunityImage } from "../services/customer";
import CommunityImage from "../components/community/CommunityImage.vue";
const route=useRoute(),router=useRouter();
const post=ref<any>(null),comment=ref(""),error=ref(""),busy=ref(false);
let loadSequence=0;
const reactions=[{type:"LIKE",label:"👍 Thích"},{type:"LOVE",label:"❤️ Yêu thích"},{type:"HAHA",label:"😂 Haha"},{type:"WOW",label:"😮 Wow"},{type:"CARE",label:"🤗 Quan tâm"}];
async function load(){const sequence=++loadSequence;try{const result=await request<any>("/community/posts/"+route.params.id);if(sequence===loadSequence)post.value=result;}catch{if(sequence===loadSequence)error.value="Không thể tải tin này.";}}
async function sendComment(){if(!comment.value.trim()||busy.value)return;busy.value=true;error.value="";try{await request("/community/posts/"+route.params.id+"/comments","POST",{body:comment.value});comment.value="";await load();}catch{error.value="Không thể gửi bình luận. Tin có thể đã đóng hoặc hết hạn.";}finally{busy.value=false;}}
async function react(type:string){error.value="";try{await request("/community/posts/"+route.params.id+"/reactions","POST",{type});await load();}catch{error.value="Không thể gửi cảm xúc. Tin có thể đã đóng hoặc hết hạn.";}}
async function save(){error.value="";try{await request("/community/posts/"+route.params.id+"/save",post.value.saved?"DELETE":"POST");await load();}catch{error.value="Không thể cập nhật tin đã lưu.";}}
async function deleteComment(id:string){if(!window.confirm("Xóa bình luận này?"))return;try{await request("/community/comments/"+id,"DELETE");await load();}catch{error.value="Không thể xóa bình luận.";}}
async function addImages(event:Event){
  const input=event.target as HTMLInputElement,files=Array.from(input.files||[]);
  if(files.length+(post.value?.images?.length||0)>4){error.value="Mỗi bài đăng tối đa 4 ảnh.";input.value="";return;}
  if(files.some(file=>file.size>5*1024*1024||!["image/jpeg","image/png","image/webp"].includes(file.type))){error.value="Chỉ nhận JPEG, PNG hoặc WebP, tối đa 5 MB/ảnh.";input.value="";return;}
  try{for(const file of files)await uploadCommunityImage(String(route.params.id),file);await load();}
  catch{error.value="Một số ảnh chưa tải lên được. Bạn có thể thử lại với số ảnh còn thiếu.";}
  finally{input.value="";}
}
async function copyLink(){try{await navigator.clipboard.writeText(window.location.href);}catch{error.value="Không thể sao chép liên kết.";}}
async function closePost(){if(!window.confirm("Đóng tin này? Người khác sẽ không thể bình luận hoặc thả cảm xúc."))return;try{await request("/community/posts/"+route.params.id+"/close","POST");await load();}catch{error.value="Không thể đóng tin này.";}}
watch(()=>route.params.id,()=>{post.value=null;error.value="";void load();},{immediate:true});
</script>
<template>
<main class="community-page">
  <button class="community-back" @click="router.push('/community')">← Bảng rao vặt</button>
  <p v-if="error" class="community-error" role="alert">{{error}}</p>
  <article v-if="post" class="community-detail">
    <span class="community-tag">{{post.category}}</span><h1>{{post.title}}</h1>
    <p class="community-author">{{post.author?.name}} · {{new Date(post.createdAt).toLocaleString("vi-VN")}}</p>
    <p class="community-body">{{post.body}}</p>
    <div v-if="post.images?.length" class="community-images"><CommunityImage v-for="img in post.images" :key="img.id" :image-id="img.id" alt="Ảnh đính kèm" /></div>
    <label v-if="post.isOwner && post.status==='ACTIVE' && (post.images?.length||0)<4" class="add-images">＋ Thêm ảnh ({{post.images?.length||0}}/4)<input type="file" accept="image/jpeg,image/png,image/webp" multiple @change="addImages"></label>
    <p :class="post.status==='ACTIVE'?'community-active':'community-state'">{{post.status==="ACTIVE"?"Đang hoạt động":post.status==="CLOSED"?"Unavailable · Không còn khả dụng · Đã đóng":post.status==="EXPIRED"?"Unavailable · Không còn khả dụng · Đã hết hạn":"Đã ẩn bởi quản trị viên"}}</p>
    <div class="community-actions">
      <template v-if="post.status==='ACTIVE'">
        <button v-for="r in reactions" :key="r.type" :class="{selected:post.myReaction===r.type}" :aria-pressed="post.myReaction===r.type" @click="react(r.type)">{{r.label}}</button>
        <button @click="save">{{post.saved?"✓ Đã lưu":"☆ Lưu tin"}}</button>
      </template>
      <button v-if="post.status!=='ACTIVE' && post.saved" @click="save">Bỏ lưu tin</button>
      <button @click="copyLink">Chia sẻ liên kết</button>
      <button v-if="post.isOwner && post.status==='ACTIVE'" class="close-button" @click="closePost">Đóng tin</button>
    </div>
    <h2>Bình luận ({{post.comments?.length||0}})</h2>
    <div v-for="item in post.comments" :key="item.id" class="community-comment">
      <div class="comment-heading"><strong>{{item.author?.name}}</strong><button v-if="post.status==='ACTIVE' && (item.isMine || post.isOwner)" class="delete-comment" @click="deleteComment(item.id)">Xóa</button></div>
      <p>{{item.body}}</p>
    </div>
    <p v-if="post.status!=='ACTIVE'" class="readonly-note">{{post.status==='HIDDEN'?'Bài đăng đã được quản trị viên ẩn. Chỉ bạn với tư cách chủ tin mới xem được nội dung.':'Bài đăng đã đóng hoặc hết hạn. Bạn vẫn có thể xem nội dung và chia sẻ liên kết, nhưng không thể tương tác.'}}</p>
    <form v-if="post.status==='ACTIVE'" @submit.prevent="sendComment"><textarea v-model="comment" maxlength="500" minlength="1" placeholder="Viết bình luận..." required></textarea><button :disabled="busy || !comment.trim()">{{busy?"Đang gửi...":"Gửi bình luận"}}</button></form>
  </article>
  <p v-else-if="!error" class="loading">Đang tải tin...</p>
</main>
</template>
<style scoped>
.community-page{max-width:860px;margin:auto;padding:28px 18px 64px}.community-back{border:0;background:transparent;padding:10px 0;color:inherit}.community-detail{border:1px solid var(--commerce-line,#ddd);border-radius:18px;padding:24px;background:var(--commerce-paper,white)}.community-detail h1{font-size:clamp(25px,5vw,36px)}.community-author,.community-state{opacity:.65;font-size:14px}.community-active{font-size:14px;color:#28744a;font-weight:700}.community-body{white-space:pre-wrap;line-height:1.7;margin:28px 0}.community-tag{display:inline-block;border-radius:99px;padding:6px 10px;background:var(--commerce-canvas,#eee)}.community-images{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}.community-images img{width:100%;max-height:420px;object-fit:contain;border-radius:12px;background:var(--commerce-canvas,#f4f4f4)}.add-images{display:inline-flex;align-items:center;gap:8px;margin:12px 0;padding:9px 13px;border:1px dashed var(--commerce-line,#ddd);border-radius:12px;font-size:13px;cursor:pointer}.add-images input{max-width:190px}.community-actions{display:flex;flex-wrap:wrap;gap:8px;margin:20px 0}.community-actions button,.community-detail form button{border:1px solid var(--commerce-line,#ddd);border-radius:99px;padding:10px 14px;background:transparent;color:inherit;min-height:42px}.community-actions button.selected{border-color:var(--commerce-action);background:var(--commerce-canvas);font-weight:700}.community-actions .close-button{color:#a15b37}.community-comment{padding:12px 0;border-bottom:1px solid var(--commerce-line,#ddd)}.comment-heading{display:flex;justify-content:space-between;align-items:center}.delete-comment{border:0;background:transparent;color:#a15b35}.community-detail form{display:grid;gap:10px;margin-top:18px}.community-detail textarea{min-height:90px;padding:12px;border:1px solid var(--commerce-line,#ddd);border-radius:12px;font:inherit}.community-detail form button{background:var(--commerce-action);color:white;justify-self:start}.readonly-note,.community-error{padding:12px;border-radius:10px;background:var(--commerce-canvas)}.loading{padding:40px;text-align:center}
</style>