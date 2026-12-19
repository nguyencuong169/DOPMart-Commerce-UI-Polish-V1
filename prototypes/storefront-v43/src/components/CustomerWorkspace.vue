<script setup lang="ts">
import AppIcon from './AppIcon.vue'
import ContentPageTemplate from '../templates/ContentPageTemplate.vue'
import { customerSections } from '../storefront/routes'

defineProps<{ current:string }>()
defineEmits<{ navigate:[section:string] }>()
const shortcuts=customerSections.slice(0,2)
const more=customerSections.slice(2)
function closeOnBlur(event:FocusEvent){
 const details=event.currentTarget as HTMLDetailsElement
 if(event.relatedTarget instanceof Node&&!details.contains(event.relatedTarget))details.open=false
}
function closeMore(event:MouseEvent){
 const details=(event.currentTarget as HTMLElement).closest('details')
 if(details){details.open=false;details.querySelector('summary')?.focus({preventScroll:true})}
}
</script>

<template>
 <ContentPageTemplate embedded>
  <div class="customer-workspace">
   <nav class="customer-workspace-nav" aria-label="Quản lý tài khoản">
    <a v-for="section in customerSections" :key="section.id" :href="'#'+section.slug"
     :aria-current="section.id===current?'page':undefined"
     @click.exact.prevent="$emit('navigate',section.id)">
     <AppIcon :name="section.icon" /><span>{{ section.title }}</span>
    </a>
   </nav>
   <nav class="customer-shortcuts" aria-label="Quản lý tài khoản">
    <div class="customer-shortcut-bar">
     <a v-for="section in shortcuts" :key="section.id" :href="'#'+section.slug"
      :aria-label="section.title" :aria-current="section.id===current?'page':undefined"
      @click.exact.prevent="$emit('navigate',section.id)">
      <AppIcon :name="section.icon" /><span>{{ section.id==='orders'?'Đơn hàng':section.title }}</span>
     </a>
     <details data-customer-more @focusout="closeOnBlur" :class="{'has-current': more.some(section=>section.id===current)}">
      <summary>Mục khác</summary>
      <div class="customer-shortcut-list">
       <a v-for="section in more" :key="section.id" :href="'#'+section.slug"
        :aria-current="section.id===current?'page':undefined"
        @click.exact.prevent="closeMore($event); $emit('navigate',section.id)">
        <AppIcon :name="section.icon" /><span>{{ section.title }}</span>
       </a>
      </div>
     </details>
    </div>
   </nav>
   <div class="customer-workspace-main"><slot /></div>
  </div>
 </ContentPageTemplate>
</template>

<style scoped>
.customer-workspace{display:grid;grid-template-columns:clamp(210px,21.5vw,246px) minmax(0,1fr);gap:clamp(16px,2.5vw,30px);align-items:start}
.customer-workspace-main{min-width:0;overflow-wrap:anywhere}
.customer-workspace-nav{position:sticky;top:14px;display:grid;gap:2px;padding:8px;border-radius:16px;border:1px solid var(--va-border,var(--divider));background:var(--va-glass,var(--control-fill));box-shadow:0 12px 30px color-mix(in srgb,var(--shelf-shadow) 18%,transparent)}
:is(.customer-workspace-nav,.customer-shortcuts) a,.customer-shortcuts summary{min-block-size:var(--hit);display:flex;align-items:center;gap:10px;padding:7px 12px;border:1px solid transparent;border-radius:13px;color:var(--secondary);font-size:.895rem;font-weight:500;line-height:1.25;text-decoration:none}
:is(.customer-workspace-nav,.customer-shortcuts) .ico{inline-size:18px;block-size:18px;flex:none;opacity:.88}
@media(hover:hover) and (pointer:fine){
 :is(.customer-workspace-nav,.customer-shortcuts) a:not([aria-current]):hover,.customer-shortcuts details:not(.has-current) summary:hover{color:var(--on-brand);background:var(--va-glass-hover,var(--control-fill));border-color:var(--divider)}
}
:is(.customer-workspace-nav,.customer-shortcuts) [aria-current],.customer-shortcuts .has-current summary{font-weight:700;color:var(--va-ink-pill,var(--reference-banner-ink));border-color:var(--on-brand);background:var(--on-brand);box-shadow:0 6px 16px color-mix(in srgb,var(--shelf-shadow) 22%,transparent)}
:is(.customer-workspace-nav,.customer-shortcuts) [aria-current] .ico,.customer-shortcuts .has-current summary .ico{opacity:1}
.customer-shortcuts{display:none}
@media(max-width:760px){
 .customer-workspace{grid-template-columns:minmax(0,1fr);gap:10px}
 .customer-workspace-nav{display:none}
 .customer-shortcuts{display:block;padding:3px;border-radius:14px;border:1px solid var(--va-border,var(--divider));background:var(--va-glass-deep,var(--soft))}
 .customer-shortcut-bar{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;position:relative}
 .customer-shortcut-bar>a,.customer-shortcut-bar summary{justify-content:center;gap:6px;padding-inline:4px;border-radius:12px;font-size:clamp(.76rem,2.85vw,.88rem);white-space:nowrap;background:transparent}
 .customer-shortcut-bar>a .ico{inline-size:clamp(14px,3.8vw,17px);block-size:clamp(14px,3.8vw,17px)}
 .customer-shortcut-bar summary{cursor:pointer;list-style:none}
 .customer-shortcut-bar summary::-webkit-details-marker{display:none}
 .customer-shortcut-bar summary::after{content:'';inline-size:6px;block-size:6px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:translateY(-1px) rotate(45deg);transition:transform .18s ease}
 .customer-shortcut-bar details[open] summary{background:var(--control-fill);color:var(--on-brand);border-color:var(--va-border-strong,var(--divider))}
 .customer-shortcut-bar details.has-current[open] summary{background:var(--on-brand);color:var(--va-ink-pill,var(--reference-banner-ink));border-color:var(--on-brand)}
 .customer-shortcut-bar details[open] summary::after{transform:translateY(2px) rotate(225deg)}
 .customer-shortcut-list{position:absolute;z-index:5;inset:calc(100% + 8px) 0 auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:8px;background:color-mix(in srgb,var(--base) 96%,var(--shelf-shadow));backdrop-filter:blur(18px);border:1px solid var(--va-border-strong,var(--divider));border-radius:16px;box-shadow:0 18px 42px color-mix(in srgb,var(--shelf-shadow) 48%,transparent)}
 .customer-shortcut-list a{gap:8px;padding-inline:8px;border-radius:11px;font-size:clamp(.76rem,2.7vw,.83rem);background:var(--va-glass-soft,var(--control-fill))}
 .customer-shortcut-list a[aria-current]{background:var(--on-brand);color:var(--va-ink-pill,var(--reference-banner-ink))}
}
</style>
