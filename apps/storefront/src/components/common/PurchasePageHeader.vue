<script setup lang="ts">
import CommercePageHeading from "./CommercePageHeading.vue";
import PurchaseSteps from "./PurchaseSteps.vue";

defineProps<{
  step?: "cart" | "checkout";
  kicker: string;
  title: string;
  description: string;
}>();
</script>

<template>
  <div class="purchase-panel purchase-page-header">
    <PurchaseSteps v-if="step" :current="step" />
    <CommercePageHeading
      :kicker="kicker"
      :title="title"
      :description="description"
    >
      <template v-if="$slots.action" #action>
        <slot name="action" />
      </template>
    </CommercePageHeading>
  </div>
</template>
