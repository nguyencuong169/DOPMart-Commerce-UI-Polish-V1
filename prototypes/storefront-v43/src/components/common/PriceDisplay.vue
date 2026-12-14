<script setup lang="ts">
import { money, compactMoney } from '../../domain/format'
defineProps<{ amount:number; compact?:boolean }>()
</script>
<template>
 <span class="shop-price"><template v-if="compact"><span class="full-amount">{{ money(amount) }}</span><span class="short-amount">{{ compactMoney(amount) }}</span></template><template v-else>{{ money(amount) }}</template></span>
</template>
