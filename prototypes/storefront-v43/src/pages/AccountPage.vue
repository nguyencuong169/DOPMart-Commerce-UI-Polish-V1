<script setup lang="ts">
import ContentPageTemplate from '../templates/ContentPageTemplate.vue'
import AppIcon from '../components/AppIcon.vue'
import { accountRoutes, type AccountTab } from '../storefront/routes'

defineProps<{ tab: AccountTab }>()
const emit=defineEmits<{ select:[tab:AccountTab] }>()
const entries=Object.entries(accountRoutes) as [AccountTab,(typeof accountRoutes)[AccountTab]][]
</script>

<template>
  <ContentPageTemplate title="Tài khoản" embedded>
    <div class="account-layout">
      <nav class="account-nav" aria-label="Các mục tài khoản">
        <a v-for="[key, entry] in entries" :key="key" :href="'#'+entry.slug"
          :aria-current="tab===key ? 'page' : undefined"
          @click.left.exact.prevent="key!==tab && emit('select',key)">
          <AppIcon :name="entry.icon" aria-hidden="true" />
          <span>{{ entry.title }}</span>
        </a>
      </nav>
      <section class="content-card account-card" aria-labelledby="account-tab-title">
        <h2 id="account-tab-title" tabindex="-1">{{ accountRoutes[tab].title }}</h2>
        <slot />
      </section>
    </div>
  </ContentPageTemplate>
</template>
