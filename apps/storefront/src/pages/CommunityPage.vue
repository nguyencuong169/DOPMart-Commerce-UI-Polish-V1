<script setup lang="ts">
import { onMounted, ref } from "vue";
import { request, uploadCommunityImage, communityImageUrl } from "../services/customer";
import { useRouter } from "vue-router";
const router = useRouter();
type Post = { id:string; category:string; title:string; body:string; status:string; createdAt:string; expiresAt:string; author:{name:string}; images?:{id:string;imagePath:string}[]; _count?:{comments:number;reactions:number} };
const posts=ref<Post[]>([]), loading=ref(true), error=ref(""), category=ref("");
const composing=ref(false), saving=ref(false), title=ref(""), body=ref(""), kind=ref("SHARE"), expiry=ref(7), images=ref<File[]>([]);
const labels:Record<string,string>={LOST_FOUND:"Tìm đồ",SHARE:"Chia sẻ",PASS_EXCHANGE:"Pass đồ",MESSAGE:"Lời nhắn",OTHER:"Khác"};
async function load(){loading.value=true;error.value="";try{posts.value=await request<Post[]>("/community/posts"+(category.value?"?category="+category.value:""));}catch{error.value="Không thể tải bảng rao vặt. Vui lòng thử lại.";}finally{loading.value=false;}}
async function publish(){if(saving.value)return;saving.value=true;try{const created=await request<{id:string}>("/community/posts","POST",{category:kind.value,title:title.value,body:body.value,expiryDays:expiry.value});for(const file of images.value)await uploadCommunityImage(created.id,file);title.value="";body.value="";images.value=[];composing.value=false;await load();}catch{error.value="Đăng tin chưa thành công. Hãy kiểm tra nội dung và thử lại.";}finally{saving.value=false;}}
function chooseImages(event:Event){const selected=Array.from((event.target as HTMLInputElement).files||[]);if(selected.length>4){error.value="Chỉ được chọn tối đa 4 ảnh.";return;}if(selected.some(f=>f.size>5*1024*1024)){error.value="Mỗi ảnh tối đa 5 MB.";return;}images.value=selected;}
function openPost(id:string){void router.push({name:"community-detail",params:{id}});}
onMounted(load);
</script>
<template>
<main class="community-page">
  <header class="community-head"><div><p class="community-eyebrow">DOP MART · CỘNG ĐỒNG</p><h1>Bảng Rao Vặt DOP</h1><p>Chia sẻ điều dễ thương, tìm đồ thất lạc và trao gửi những món đồ hữu ích.</p></div><button class="community-primary" @click="composing=!composing">{{composing?"Đóng":"＋ Đăng tin"}}</button></header>
  <section v-if="composing" class="community-compose">
    <h2>Tạo tin mới</h2>
    <label>Danh mục<select v-model="kind"><option v-for="(label,key) in labels" :key="key" :value="key">{{label}}</option></select></label>
    <label>Tiêu đề<input v-model="title" maxlength="100" placeholder="Bạn muốn chia sẻ điều gì?"></label>
    <label>Nội dung<textarea v-model="body" maxlength="1000" rows="4" placeholder="Viết nội dung tin của bạn..."></textarea></label>
    <label>Thời hạn<select v-model.number="expiry"><option :value="1">1 ngày</option><option :value="3">3 ngày</option><option :value="7">7 ngày</option><option :value="14">14 ngày</option><option :value="30">30 ngày</option></select></label>
    <label>Ảnh đính kèm<input type="file" accept="image/jpeg,image/png,image/webp" multiple @change="chooseImages"></label><p class="community-hint">Đã chọn {{images.length}}/4 ảnh · JPEG, PNG hoặc WebP · tối đa 5 MB/ảnh. Tiêu đề 5–100 ký tự · Nội dung 10–1.000 ký tự.</p>
    <button class="community-primary" :disabled="saving" @click="publish">{{saving?"Đang đăng...":"Đăng tin"}}</button>
  </section>
  <nav class="community-filters" aria-label="Lọc danh mục"><button :class="{active:!category}" @click="category='';load()">Tất cả</button><button v-for="(label,key) in labels" :key="key" :class="{active:category===key}" @click="category=key;load()">{{label}}</button></nav>
  <p v-if="error" class="community-error" role="alert">{{error}}</p>
  <div v-if="loading" class="community-empty">Đang tải tin...</div>
  <div v-else-if="!posts.length" class="community-empty"><strong>Chưa có tin nào ở đây</strong><p>Hãy là người đầu tiên đăng tin nhé!</p></div>
  <section v-else class="community-list">
    <article v-for="post in posts" :key="post.id" class="community-card" @click="openPost(post.id)" tabindex="0" @keydown.enter="openPost(post.id)">
      <div class="community-card-meta"><span class="community-tag">{{labels[post.category]||"Khác"}}</span><span v-if="post.status!=='ACTIVE'" class="community-unavailable">Unavailable · Không còn khả dụng</span><span>{{post.author?.name||"Thành viên DOP"}}</span><span>{{new Date(post.createdAt).toLocaleDateString("vi-VN")}}</span></div>
      <h2>{{post.title}}</h2><p>{{post.body}}</p><div v-if="post.images?.length" class="community-thumbs"><img v-for="img in post.images" :key="img.id" :src="communityImageUrl(img.imagePath)" alt="Ảnh đính kèm"></div>
      <footer><span v-if="post.status==='ACTIVE'">♡ {{post._count?.reactions||0}} cảm xúc</span><span v-if="post.status==='ACTIVE'">▢ {{post._count?.comments||0}} bình luận</span><span v-else>Tin đã đóng</span><span>Hết hạn {{new Date(post.expiresAt).toLocaleDateString("vi-VN")}}</span></footer>
    </article>
  </section>
</main>
</template>
<style scoped>
.community-page{max-width:1040px;margin:0 auto;padding:32px 20px 72px;color:var(--commerce-ink,inherit)}
.community-head{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;margin-bottom:26px}.community-eyebrow{font-size:12px;letter-spacing:.12em;font-weight:700;opacity:.7}.community-head h1{font-size:clamp(28px,5vw,40px);margin:8px 0}.community-head p{margin:0;opacity:.75;max-width:620px}
.community-primary{border:0;border-radius:999px;padding:12px 20px;min-height:44px;background:var(--commerce-action);color:white;font-weight:700;cursor:pointer}.community-primary:disabled{opacity:.55}
.community-compose,.community-card{border:1px solid var(--commerce-line, #ddd);border-radius:18px;padding:20px;background:var(--commerce-paper,white);margin-bottom:16px}.community-compose{display:grid;gap:14px}.community-compose h2{margin:0}.community-compose label{display:grid;gap:6px;font-weight:600}.community-compose input,.community-compose textarea,.community-compose select{width:100%;border:1px solid var(--commerce-line,#ddd);border-radius:10px;padding:12px;background:var(--commerce-canvas,white);color:inherit;font:inherit}.community-hint{font-size:13px;opacity:.7;margin:0}
.community-filters{display:flex;gap:8px;overflow-x:auto;padding:4px 0 18px}.community-filters button{white-space:nowrap;border:1px solid var(--commerce-line,#ddd);border-radius:999px;padding:9px 14px;background:transparent;color:inherit}.community-filters button.active{background:var(--commerce-action);color:white;border-color:transparent}
.community-card{cursor:pointer;transition:transform .15s}.community-card:hover{transform:translateY(-2px)}.community-card-meta,.community-card footer{display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:13px;opacity:.72}.community-unavailable{font-size:12px;font-weight:700;color:#a15b37}.community-tag{background:var(--commerce-canvas,#f5f5f5);padding:5px 9px;border-radius:999px;opacity:1}.community-thumbs{display:flex;gap:8px;overflow:auto}.community-thumbs img{width:84px;height:84px;object-fit:cover;border-radius:10px}.community-card h2{font-size:19px;margin:14px 0 8px}.community-card p{white-space:pre-wrap;line-height:1.55}.community-card footer{border-top:1px solid var(--commerce-line,#ddd);padding-top:12px}.community-empty{text-align:center;padding:48px 16px;opacity:.75}.community-error{padding:12px;border-radius:10px;background:var(--commerce-canvas);}.community-card:focus-visible,.community-filters button:focus-visible,.community-primary:focus-visible{outline:2px solid var(--commerce-focus);outline-offset:3px}
@media(max-width:600px){.community-page{padding:24px 14px 56px}.community-head{align-items:flex-start;flex-direction:column}.community-head .community-primary{width:100%}.community-card{padding:16px}}
</style>
