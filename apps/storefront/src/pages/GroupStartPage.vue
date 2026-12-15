<script setup lang="ts">
import { RouterLink } from 'vue-router';
import GroupOrderBanner from '../components/home/GroupOrderBanner.vue';
import GroupStudioShell from '../components/common/GroupStudioShell.vue';
</script>

<template>
  <GroupStudioShell title="Đặt hàng nhóm" back="/products" back-label="Về danh mục">
    <GroupOrderBanner />
    <template #footer>
      <RouterLink to="/group-orders" class="gs-button gs-primary">Nhóm của tôi</RouterLink>
    </template>
  </GroupStudioShell>
</template>
