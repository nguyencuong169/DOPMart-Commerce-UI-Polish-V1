<script setup lang="ts">
import { drawerOpen, setDrawerOpen } from "../stores/mobileUi";
</script>
<template>
  <div class="drawer-backdrop" :class="{open:drawerOpen}" id="drawer-backdrop" aria-hidden="true" @click="setDrawerOpen(false)"></div>
</template>
