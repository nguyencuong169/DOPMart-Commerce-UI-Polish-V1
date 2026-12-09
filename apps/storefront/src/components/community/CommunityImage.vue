<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";
import { loadCommunityImage } from "../../services/customer";

const props = defineProps<{ imageId: string; alt?: string }>();
const src = ref("");
let objectUrl = "";
let revision = 0;

async function load() {
  const current = ++revision;
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = "";
  src.value = "";
  try {
    const nextUrl = await loadCommunityImage(props.imageId);
    if (current !== revision) {
      URL.revokeObjectURL(nextUrl);
      return;
    }
    objectUrl = nextUrl;
    src.value = nextUrl;
  } catch {
    src.value = "";
  }
}

watch(() => props.imageId, () => { void load(); }, { immediate: true });
onBeforeUnmount(() => {
  revision++;
  if (objectUrl) URL.revokeObjectURL(objectUrl);
});
</script>

<template>
  <img v-if="src" :src="src" :alt="alt || 'Ảnh đính kèm'" />
  <span v-else class="community-image-placeholder" role="img" :aria-label="alt || 'Ảnh không tải được'">Ảnh không tải được</span>
</template>
