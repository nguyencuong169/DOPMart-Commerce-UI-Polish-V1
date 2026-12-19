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
.customer-workspace{display:grid;grid-template-columns:clamp(168px,18vw,216px) minmax(0,1fr);gap:clamp(16px,3vw,42px);align-items:start}
.customer-workspace-main{min-width:0;overflow-wrap:anywhere}
.customer-workspace-nav{display:grid;gap:4px;border-inline-end:1px solid var(--divider);padding-inline-end:12px}
:is(.customer-workspace-nav,.customer-shortcuts) a,.customer-shortcuts summary{min-block-size:var(--hit);display:flex;align-items:center;gap:9px;padding:5px 10px;border:1px solid transparent;border-radius:10px;font-size:.9rem;line-height:1.25;text-decoration:none}
:is(.customer-workspace-nav,.customer-shortcuts) .ico{inline-size:19px;block-size:19px;flex:none}
:is(.customer-workspace-nav,.customer-shortcuts) a:hover,.customer-shortcuts summary:hover{background:var(--soft);border-color:var(--divider)}
:is(.customer-workspace-nav,.customer-shortcuts) [aria-current],.customer-shortcuts .has-current summary{font-weight:700;border-color:currentColor;background:var(--base)}
.customer-shortcuts{display:none}
@media(max-width:760px){
 .customer-workspace{grid-template-columns:minmax(0,1fr);gap:14px}
 .customer-workspace-nav{display:none}
 .customer-shortcuts{display:block;border-block-end:1px solid var(--divider);padding-block-end:9px}
 .customer-shortcut-bar{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;position:relative}
 .customer-shortcut-bar>a,.customer-shortcut-bar summary{justify-content:center;gap:5px;padding-inline:2px;font-size:clamp(.775rem,2.9vw,.9rem);white-space:nowrap;background:var(--control-fill)}
 .customer-shortcut-bar>a .ico{inline-size:clamp(13px,3.8vw,17px);block-size:clamp(13px,3.8vw,17px)}
 .customer-shortcut-bar summary{cursor:pointer;list-style:none}
 .customer-shortcut-bar summary::-webkit-details-marker{display:none}
 .customer-shortcut-bar summary::after{content:'';inline-size:6px;block-size:6px;border:solid currentColor;border-width:0 1px 1px 0;transform:translateY(-1px) rotate(45deg)}
 .customer-shortcut-bar details[open] summary::after{transform:translateY(2px) rotate(225deg)}
 .customer-shortcut-list{position:absolute;z-index:2;inset:calc(100% + 6px) 0 auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;padding:7px;background:var(--base);border:1px solid var(--divider);border-radius:12px;box-shadow:0 12px 32px var(--shelf-shadow)}
 .customer-shortcut-list a{gap:7px;padding-inline:7px;font-size:.825rem}
}
</style>
