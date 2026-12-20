<script setup lang="ts">
import CommercePageHeading from "./CommercePageHeading.vue";
import PurchaseSteps from "./PurchaseSteps.vue";

defineProps<{
  step?: "cart" | "checkout" | "review";
  reviewFlow?: boolean;
  groupSteps?: boolean;
  visibleTitle?: boolean;
  kicker: string;
  title: string;
  description: string;
}>();
</script>

<template>
  <div class="purchase-panel purchase-page-header" :class="{ 'purchase-page-header--stepped': step }">
    <template v-if="step">
      <div class="purchase-stepped-bar">
        <h1 v-if="!visibleTitle" class="sr-only">{{ title }}</h1>
        <PurchaseSteps :current="step" :review-flow="reviewFlow" :group="groupSteps" />
        <div v-if="$slots.action" class="purchase-stepped-action">
          <slot name="action" />
        </div>
      </div>
      <div v-if="visibleTitle" class="v2-purchase-heading">
        <h1>{{ title }}</h1>
        <p>{{ description }}</p>
      </div>
    </template>
    <template v-else>
      <CommercePageHeading
        :kicker="kicker"
        :title="title"
        :description="description"
      >
        <template v-if="$slots.action" #action>
          <slot name="action" />
        </template>
      </CommercePageHeading>
    </template>
  </div>
</template>
