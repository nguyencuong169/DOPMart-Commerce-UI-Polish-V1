<script setup lang="ts">
import { actions } from "../runtime/storefront";
const { scrollToSection, switchView } = actions;
</script>
<template>
<footer class="site-footer commerce-footer">
<div class="footer-inner">
<section class="footer-intro">
<a class="brand-logo" href="#top" @click.prevent="switchView('storefront'); scrollToSection('top')"><span class="brand-dop">DOP</span><span class="brand-mart">Mart</span></a>
<h2>Small Money. Big Happy.</h2>
<p>Niềm vui nhỏ cho mỗi ngày làm việc.</p>
</section>
<nav aria-label="Mua sắm" class="footer-column">
<h2>Mua sắm</h2>
<a href="#products" @click.prevent="switchView('catalog')">Tất cả sản phẩm</a>
<a href="#deals" @click.prevent="switchView('deals')">Combo &amp; ưu đãi</a>
</nav>
<nav aria-label="Tài khoản" class="footer-column">
<h2>Tài khoản</h2>
<a href="#login" @click.prevent="switchView('login')">Đăng nhập</a>
<a href="#cart" @click.prevent="actions.openCart()">Giỏ hàng</a>
<a href="#wishlist" @click.prevent="actions.openWishlist()">Sản phẩm yêu thích</a>
</nav>
<section class="footer-column">
<h2>DOP Mart</h2>
<p>Tiện lợi mỗi ngày</p>
<a href="#top" @click.prevent="switchView('storefront'); scrollToSection('top')">Về trang chủ</a>
</section>
<div class="footer-bottom">© 2026 DOP Mart Việt Nam</div>
</div>
</footer>
</template>
<style scoped>
.commerce-footer .footer-inner{display:grid;grid-template-columns:1.5fr repeat(3,1fr);gap:32px;align-items:start}
.footer-intro,.footer-column{display:flex;flex-direction:column;align-items:flex-start;gap:12px}
.footer-intro h2,.footer-column h2{color:#fff;font-size:16px;font-weight:700;margin:0}
.footer-intro p,.footer-column p,.footer-column a{font-size:14px;line-height:1.6;margin:0;color:#ded8d3}
.footer-column a:hover{text-decoration:underline;color:#fff}
.footer-bottom{grid-column:1/-1;border-top:1px solid #ffffff25;padding-top:20px;font-size:12px}
@media(max-width:900px){.commerce-footer .footer-inner{grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}}
@media(max-width:480px){.footer-intro{grid-column:1/-1}.commerce-footer .footer-inner{gap:24px 16px}}
</style>
