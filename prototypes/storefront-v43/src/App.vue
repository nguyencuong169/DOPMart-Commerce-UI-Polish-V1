<script setup lang="ts">
import AppIcon from './components/AppIcon.vue'
import IconButton from './components/common/IconButton.vue'
import type { StorefrontView } from './storefront/routes'
import IconSprite from './components/IconSprite.vue'

export interface Chrome {
  view: StorefrontView
  department: number
  panel: string
  count: number
  group: boolean
  locked: boolean
  member: string
  groupName: string
}

defineProps<{ chrome: Chrome }>()

const navigation: {action: string; name: string; label: string; caption?: string; section?: number; views: string[]; dialog?: boolean}[] = [
  { action: 'browse', name: 'grid', label: 'Sản phẩm', section: 0, views: [] },
  { action: 'shop-section', name: 'discount', label: 'Khuyến mãi', section: 2, views: [] },
  { action: 'shop-section', name: 'bundle', label: 'Combo', section: 4, views: [] },
  { action: 'group', name: 'people', label: 'Đặt hàng nhóm', views: ['group'] },
  { action: 'ads', name: 'board', label: 'Rao vặt văn phòng', caption: 'Rao vặt', dialog: true, views: [] },
  { action: 'stores', name: 'store', label: 'Gian hàng liên kết', caption: 'Gian hàng', dialog: true, views: [] },
]
</script>

<template>
  <IconSprite />
  <div id="viewport" data-view="home">
    <header id="topbar">
      <div class="bar-start">
        <IconButton class="mobile-menu" action="menu" icon="menu-icon" label="Mở menu" dialog />
        <button data-act="home" class="brand" aria-label="DOP Mart – Trang chủ">
          <svg aria-hidden="true" viewBox="0 0 246 56"><use href="#logo" /></svg>
        </button>
        <button class="home-person" data-act="group" :hidden="!chrome.group"
          :aria-label="chrome.group ? (chrome.locked ? 'Đã khóa giỏ nhóm' : 'Đang chọn cho ' + chrome.member) + '. Quản lý nhóm' : 'Đặt hàng nhóm'"
          :title="chrome.group ? (chrome.locked ? 'Đã khóa giỏ nhóm' : 'Đang chọn cho ' + chrome.member) : undefined">
          <AppIcon :name="chrome.locked ? 'lock' : 'people'" />
          <span>{{ chrome.locked ? 'Đã khóa' : 'Cho ' + chrome.member }}</span>
        </button>
      </div>
      <nav id="nav" aria-label="Điều hướng chính">
        <button v-for="item in navigation" :key="item.name" class="icon-btn" :data-id="item.section"
          :data-act="item.action" :aria-label="item.label"
          :aria-haspopup="item.dialog ? 'dialog' : undefined"
          :aria-current="(chrome.panel ? item.action === chrome.panel : item.section === chrome.department || item.views.includes(chrome.view)) ? 'page' : undefined">
          <AppIcon :name="item.name" /><span>{{ item.caption ?? item.label }}</span>
        </button>
      </nav>
      <div class="bar-end">
        <IconButton class="share-trigger" action="share" icon="share" label="Chia sẻ" />
        <IconButton action="find" icon="search" label="Tìm món" dialog />
        <button class="icon-btn cart-trigger" :class="{'group-cart-trigger': chrome.groupName}" data-act="cart" aria-haspopup="dialog"
          :title="chrome.groupName ? (chrome.locked ? 'Giỏ nhóm đã chốt · ' : 'Đang mua cho nhóm · ') + chrome.groupName : undefined"
          :aria-label="(chrome.group ? 'Giỏ nhóm' : 'Giỏ hàng') + (chrome.count ? ', ' + chrome.count + ' món' : '')">
          <AppIcon :name="chrome.groupName && chrome.locked ? 'lock' : 'cart'" />
          <span v-if="chrome.groupName" class="group-cart-caption" aria-hidden="true">Giỏ nhóm</span>
          <span class="cart-count" aria-hidden="true" :hidden="!chrome.count">{{ chrome.count > 99 ? '99+' : chrome.count }}</span>
        </button>
        <IconButton class="desktop-account" action="menu" icon="person" label="Tài khoản và tiện ích" dialog />
      </div>
    </header>
    <main id="stage" tabindex="-1"></main>
    <span class="sr" id="live" aria-live="polite"></span>
  </div>
  <div class="toast-wrap"><div id="toast" hidden role="status"></div></div>
  <div id="drawer-host"></div>
  <div id="group-checkout-host" hidden></div>
</template>
