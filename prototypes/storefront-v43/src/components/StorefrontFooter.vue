<script setup lang="ts">

const emit=defineEmits<{ navigate:[path:string] }>()
const links=[
 {path:'san-pham',label:'Sản phẩm'},
 {path:'khuyen-mai',label:'Khuyến mãi'},
 {path:'dat-hang-nhom',label:'Đặt hàng nhóm'},
 {path:'gioi-thieu',label:'Giới thiệu & Hỏi đáp'},
]
</script>

<template>
  <footer id="v43-site-footer" class="v43-site-footer">
    <a href="#trang-chu" class="v43-footer-brand" aria-label="DOP Mart, Trang chủ" @click.left.exact.prevent="emit('navigate','trang-chu')">
      <svg viewBox="0 0 246 56" aria-hidden="true"><use href="#logo" /></svg>
    </a>
    <nav aria-label="Điều hướng cuối trang">
      <a v-for="link in links" :key="link.path" :href="'#'+link.path" @click.left.exact.prevent="emit('navigate',link.path)">{{ link.label }}</a>
    </nav>
  </footer>
</template>
