<script setup lang="ts">
import { actions } from "../runtime/storefront";
const { toggleDrawer } = actions;
</script>
<template>
<div class="drawer-backdrop" id="drawer-backdrop" @click="toggleDrawer(false)"></div>
</template>