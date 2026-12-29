<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { ArrowRight, Compass, Search, ShoppingBag } from '@lucide/vue';
import BreadcrumbTrail from '../components/common/BreadcrumbTrail.vue';

const route = useRoute();
const router = useRouter();
const query = shallowRef('');
const pathExpanded = shallowRef(false);
const longPath = computed(() => route.path.length > 80);
const displayPath = computed(() => longPath.value && !pathExpanded.value
  ? `${route.path.slice(0, 55)}…${route.path.slice(-24)}`
  : route.path);
watch(() => route.path, () => { pathExpanded.value = false; });

function submitSearch() {
  const term = query.value.trim();
  void router.push({ name: 'catalog', query: term ? { q: term } : {} });
}
</script>

<template>
  <main id="not-found-view" class="purchase-page v1-not-found-page" tabindex="-1" aria-labelledby="v1-not-found-title">
    <div class="container v1-not-found-shell">
      <BreadcrumbTrail current="Không tìm thấy trang" />
      <section class="purchase-panel v1-not-found-card">
        <span class="v1-not-found-badge" aria-hidden="true">
          <Compass :size="28" :stroke-width="1.75" />
        </span>
        <p class="v1-not-found-kicker">DOP MART · LỖI 404</p>
        <h1 id="v1-not-found-title" class="commerce-page-title">Không tìm thấy trang này</h1>
        <p class="v1-not-found-desc">
          Đường dẫn <code id="v1-not-found-path" class="v1-not-found-path">{{ displayPath }}</code> không tồn tại hoặc đã thay đổi.
          Bạn có thể tìm nhanh món đang cần hoặc quay về kệ hàng DOP Mart.
        </p>
        <button
          v-if="longPath"
          type="button"
          class="purchase-text-link v1-not-found-path-toggle"
          :aria-expanded="pathExpanded"
          aria-controls="v1-not-found-path"
          @click="pathExpanded = !pathExpanded"
        >{{ pathExpanded ? 'Thu gọn đường dẫn' : 'Xem đường dẫn đầy đủ' }}</button>

        <form class="v1-not-found-search" role="search" @submit.prevent="submitSearch">
          <label class="v1-not-found-label" for="v1-not-found-input">Tìm nhanh sản phẩm</label>
          <div class="v1-not-found-search-row">
            <input
              id="v1-not-found-input"
              v-model="query"
              type="search"
              maxlength="120"
              class="checkout-input v1-not-found-input"
              placeholder="Tên món, thương hiệu"
            />
            <button type="submit" class="purchase-btn purchase-btn-outline v1-not-found-submit">
              <Search :size="17" aria-hidden="true" />
              <span>Tìm món</span>
            </button>
          </div>
        </form>

        <div class="v1-not-found-actions">
          <RouterLink to="/" class="purchase-btn purchase-btn-primary">
            <span>Về trang chủ</span>
            <ArrowRight :size="16" aria-hidden="true" />
          </RouterLink>
          <RouterLink to="/products" class="purchase-btn purchase-btn-outline">
            <ShoppingBag :size="16" aria-hidden="true" />
            <span>Tất cả sản phẩm</span>
          </RouterLink>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.v1-not-found-page {
  padding-block: clamp(14px, 2.5vw, 34px) clamp(24px, 4vw, 48px);
}

.v1-not-found-shell {
  display: grid;
  gap: 14px;
}

.v1-not-found-card {
  max-width: 620px;
  width: 100%;
  margin-inline: auto;
  padding: clamp(22px, 3.5vw, 36px);
  display: grid;
  gap: 12px;
  justify-items: start;
}

.v1-not-found-badge {
  width: 54px;
  height: 54px;
  border-radius: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--v1-surface-tinted);
  border: 1.5px solid var(--v1-border);
  color: var(--v1-brand);
}

.v1-not-found-kicker {
  margin: 0;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: var(--v1-brand);
}

.v1-not-found-desc {
  margin: 0;
  color: var(--v1-muted);
  line-height: 1.55;
  max-width: 54ch;
}

.v1-not-found-path {
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--commerce-neutral);
  border: 1px solid var(--commerce-line);
  color: var(--v1-ink);
  font-size: 0.92em;
  overflow-wrap: anywhere;
}

.v1-not-found-card .v1-not-found-path-toggle {
  padding-inline: 0;
  margin-inline: 0;
  min-height: 44px;
  margin-block: -8px;
}

.v1-not-found-search {
  width: 100%;
  display: grid;
  gap: 6px;
  margin-top: 4px;
}

.v1-not-found-label {
  font-size: 13px;
  font-weight: 700;
  color: var(--v1-ink);
}

.v1-not-found-search-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.v1-not-found-input {
  flex: 1 1 220px;
  min-height: 44px;
}

.v1-not-found-submit {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  padding-inline: 16px;
}

.v1-not-found-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 6px;
}

.v1-not-found-actions .purchase-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 44px;
  padding-inline: 18px;
}

@media (max-width: 767px) {
  .v1-not-found-page {
    padding-block: 0;
  }
  .v1-not-found-shell {
    padding-inline: 0;
    gap: 0;
  }
  .v1-not-found-card {
    max-width: none;
    border-radius: 0;
    border-inline: 0;
    border-top: 0;
    padding: 20px var(--commerce-page-gutter, 14px) 26px;
  }
}
</style>
