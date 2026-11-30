<script setup lang="ts">
import { actions } from "../runtime/storefront";
const { scrollToSection, switchView } = actions;
</script>
<template>
<footer class="site-footer">
<div class="footer-inner">
<div class="footer-brand-group">
<a class="brand-logo" href="#top" @click.prevent="switchView('storefront'); scrollToSection('top')">
<span class="brand-dop" style="font-size: 13px; padding: 4px 7px;">DOP</span>
<span class="brand-mart" style="font-size: 15px;">Mart</span>
</a>
<span class="footer-tagline">Tiện lợi mỗi ngày • Chính hãng 100%</span>
<span class="footer-pill-badge">⚡ Giao nhanh 2h Hà Nội</span>
<span class="footer-pill-badge">🚚 Freeship từ 199.000đ</span>
</div>
<div class="footer-meta-group">
<span>CSKH: <strong style="color: var(--text-main);">1900 6335</strong> (7:00 – 22:00)</span>
<span>|</span>
<span>Powered by <strong style="color: var(--primary);">DOP Mart SaaS</strong></span>
<span>|</span>
<span>© 2026 DOP Mart Việt Nam</span>
</div>
</div>
</footer>
</template>