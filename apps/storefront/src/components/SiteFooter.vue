<script setup lang="ts">
import { actions } from "../runtime/storefront";
const { scrollToSection, switchView } = actions;
</script>
<template>
<footer class="site-footer">
<div class="footer-inner">
<div class="footer-brand-group">
<a class="brand-logo" href="#top" @click.prevent="switchView('storefront'); scrollToSection('top')">
  <span class="brand-dop footer-brand-dop">DOP</span>
  <span class="brand-mart footer-brand-mart">Mart</span>
</a>
<span class="footer-tagline">Tiện lợi mỗi ngày • Chính hãng 100%</span>
<span class="footer-pill-badge">⚡ Giao nhanh 2h Hà Nội</span>
<span class="footer-pill-badge">🚚 Freeship từ 199.000đ</span>
</div>
<div class="footer-meta-group">
  <span>CSKH: <strong class="footer-phone">1900 6335</strong> (7:00 – 22:00)</span>
  <span>|</span>
  <span>Powered by <strong class="footer-powered">DOP Mart SaaS</strong></span>
  <span>|</span>
  <span>© 2026 DOP Mart Việt Nam</span>
</div>
</div>
</footer>
</template>