<script setup lang="ts">
import AppIcon from './components/AppIcon.vue'
import IconButton from './components/common/IconButton.vue'
import type { StorefrontView } from './storefront/routes'
import IconSprite from './components/IconSprite.vue'
import { catalogState } from './domain/catalog'

const comingSoon = () => catalogState !== 'demo'

const skipToStage = () => {
  const stage = document.getElementById('stage')
  if (!stage) return
  stage.focus({ preventScroll: true })
  stage.scrollIntoView({ block: 'start' })
}

export interface Chrome {
  view: StorefrontView
  department: number
  panel: string
  count: number
  group: boolean
  locked: boolean
  member: string
  groupShortcut: { code: string; label: string } | null
}

defineProps<{ chrome: Chrome }>()

const navigation: {action: string; name: string; label: string; caption?: string; section?: number; views: string[]; dialog?: boolean; soon?: boolean}[] = [
  { action: 'browse', name: 'grid', label: 'Sản phẩm', section: 0, views: [] },
  { action: 'shop-section', name: 'discount', label: 'Khuyến mãi', section: 2, views: [] },
  { action: 'shop-section', name: 'bundle', label: 'Combo', section: 4, views: [] },
  { action: 'group', name: 'people', label: 'Đặt hàng nhóm', views: ['group'] },
  { action: 'ads', name: 'board', label: 'Rao vặt văn phòng', caption: 'Rao vặt', dialog: true, soon: true, views: [] },
  { action: 'stores', name: 'store', label: 'Gian hàng liên kết', caption: 'Gian hàng', dialog: true, soon: true, views: [] },
]
</script>

<template>
  <IconSprite />
  <div id="viewport" data-view="home">
    <a class="skip-link" href="#stage" @click.prevent="skipToStage">Bỏ qua nội dung chính</a>
    <header id="topbar">
      <div class="bar-start">
        <IconButton class="mobile-menu" action="menu" icon="menu-icon" label="Mở menu" dialog />
        <button data-act="home" class="brand" aria-label="DOP Mart – Trang chủ">
          <svg aria-hidden="true" viewBox="0 0 246 56"><use href="#logo" /></svg>
        </button>
        <button v-if="chrome.groupShortcut && ['home','shelf','shop','detail','combo'].includes(chrome.view)"
          type="button" data-act="browse-group" class="browse-group-link" data-testid="browse-group-shortcut"
          :aria-label="'Giỏ nhóm · ' + chrome.groupShortcut.label" :title="'Giỏ nhóm · ' + chrome.groupShortcut.label">
          <AppIcon name="people" />
          <span>Giỏ nhóm · {{ chrome.groupShortcut.label }}</span>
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
          :data-act="item.action" :aria-label="item.soon && comingSoon() ? item.label + ' – sắp có' : item.label"
          :aria-haspopup="item.dialog ? 'dialog' : undefined"
          :aria-current="(chrome.panel ? item.action === chrome.panel : item.section === chrome.department || item.views.includes(chrome.view)) ? 'page' : undefined">
          <span class="nav-label">{{ item.caption ?? item.label }}<em v-if="item.soon && comingSoon()" class="soon-tag" aria-hidden="true">Sắp có</em></span>
        </button>
      </nav>
      <div class="bar-end">
        <IconButton class="share-trigger" action="share" icon="share" label="Chia sẻ" />
        <IconButton action="find" icon="search" label="Tìm món" dialog />
        <button class="icon-btn cart-trigger" data-act="cart" aria-haspopup="dialog"
          :aria-label="(chrome.group ? 'Giỏ nhóm' : 'Giỏ hàng') + (chrome.count ? ', ' + chrome.count + ' món' : '')">
          <AppIcon name="cart" />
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
