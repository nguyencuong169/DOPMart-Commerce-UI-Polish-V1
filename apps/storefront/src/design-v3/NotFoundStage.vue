<script setup lang="ts">
import { RouterLink } from 'vue-router';

defineProps<{ product?: boolean }>();
</script>

<template>
  <component :is="product ? 'section' : 'main'" class="v2-not-found" :class="{ 'v2-not-found-page': !product }"
    aria-labelledby="v2-not-found-title">
    <div class="v2-pdp-missing">
      <div class="v2-not-found-copy">
        <p class="v2-not-found-kicker">Lỗi 404</p>
        <h1 id="v2-not-found-title">
          <template v-if="product">Món này không<br /> có trên kệ.</template>
          <template v-else>Không tìm thấy<br /> trang này.</template>
        </h1>
        <p class="v2-not-found-note">{{ product
          ? 'Đường dẫn có thể đã cũ hoặc sản phẩm đã ngừng bán.'
          : 'Đường dẫn có thể đã cũ hoặc trang đã được chuyển đi.' }}</p>
        <div class="v2-not-found-actions">
          <RouterLink to="/" class="purchase-btn purchase-btn-primary">Về trang chủ</RouterLink>
          <RouterLink :to="{ name: 'catalog' }" class="purchase-btn purchase-btn-outline">Xem sản phẩm</RouterLink>
        </div>
      </div>
      <div class="v2-not-found-art" aria-hidden="true"><span>404</span><i></i></div>
    </div>
  </component>
</template>

<style scoped>
.v2-not-found {
  padding:clamp(12px,3vw,36px) clamp(14px,4vw,36px) clamp(30px,5vw,76px);
}
.v2-not-found-page { background:var(--v2-stage-shelf-paper); }
.v2-pdp-missing {
  width:min(100%,600px); min-height:520px; box-sizing:border-box; margin-inline:auto;
  padding:clamp(22px,4vw,40px); border-radius:var(--v2-stage-radius-feature);
  position:relative; isolation:isolate; overflow:hidden;
  background:var(--v2-stage-yellow); color:var(--v2-stage-navy);
}
.v2-not-found-copy { position:relative; z-index:1; }
.v2-not-found-kicker {
  margin:0; font:var(--v2-weight-bold) .75rem/1.4 var(--font-body); letter-spacing:.24em; text-transform:uppercase;
}
.v2-pdp-missing h1 {
  margin:10px 0 12px; font:italic var(--v2-weight-bold) clamp(2rem,5vw,3.25rem)/1.1 var(--font-heading); letter-spacing:-.01em;
}
.v2-not-found-note { margin:0 0 22px; max-width:340px; line-height:1.55; }
.v2-not-found-actions { display:flex; flex-wrap:wrap; gap:10px; }
.v2-not-found-actions .purchase-btn { min-height:52px; border-radius:var(--v2-stage-radius-pill); padding-inline:22px; }
.v2-not-found-actions .purchase-btn-outline { color:var(--v2-stage-cocoa); border:2px solid currentColor; background:transparent; }
.v2-not-found-actions .purchase-btn-outline:hover { background:var(--v2-stage-gold); }
.v2-not-found-actions .purchase-btn:focus-visible { outline:3px solid var(--v2-stage-navy); outline-offset:3px; }
.v2-not-found-art { position:absolute; inset:0; pointer-events:none; }
.v2-not-found-art span {
  position:absolute; inset:auto -.08em -.16em auto;
  font:italic var(--v2-weight-bold) clamp(10rem,27vw,18.75rem)/.8 var(--font-heading); letter-spacing:-.06em;
  color:color-mix(in srgb,var(--v2-stage-yellow) 83%,var(--v2-stage-cocoa));
}
.v2-not-found-art i {
  position:absolute; width:190px; height:190px; inset:auto 40px 80px auto; transform:rotate(-28deg);
  /* Byte-identical Red Bull art reused from the Claude export's States and Auth artboards. */
  background:url("../assets/styles-v3/artwork/auth-oishi.webp") center / contain no-repeat;
  filter:drop-shadow(0 24px 18px color-mix(in srgb,var(--v2-stage-navy) 35%,transparent));
}
@media(max-width:640px) {
  .v2-pdp-missing { min-height:0; padding-bottom:0; border-radius:var(--v2-stage-radius-card); }
  .v2-not-found-actions .purchase-btn { min-height:44px; padding-inline:14px; }
  .v2-not-found-art { position:relative; margin-inline:-22px; height:clamp(156px,48vw,244px); }
  .v2-not-found-art span { inset-inline-end:.06em; font-size:clamp(7rem,34vw,12rem); }
  .v2-not-found-art i {
    width:clamp(132px,35vw,210px); height:clamp(104px,29vw,158px); inset:auto 7% 22px auto;
  }
}
</style>
