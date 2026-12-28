<script setup lang="ts">
import { computed } from 'vue'
import QuantityControl from './common/QuantityControl.vue'
import IconButton from './common/IconButton.vue'
import ItemPhoto from './ItemPhoto.vue'
import { allocations, type Member } from '../domain/cart'
import { itemFor } from '../domain/catalog'
import { money } from '../domain/format'

const props = defineProps<{ members: Member[]; discount: number; team: boolean; locked: boolean }>()
const groups = computed(() => {
  const shares = allocations(props.members, props.discount, true)
  return props.members.map(({ name, items }, index) => ({
    name, index, share: shares[index],
    lines: Object.entries(items).map(([id, count]) => ({ id, count, product: itemFor(id) })),
  })).filter(group => group.lines.length)
})
</script>

<template>
  <div class="cart-lines">
    <template v-for="{ name, index, share, lines } in groups" :key="index">
      <div v-if="team" class="member-head">
        <div><strong>{{ name }}</strong><small v-if="discount">{{ money(share.subtotal) }} − {{ money(share.off) }}</small></div>
        <strong>{{ money(share.net) }}</strong>
      </div>
      <div v-for="{ id, count, product } in lines" :key="id" class="row cart-line">
        <ItemPhoto :item="id" />
        <div class="line-text">
          <b>{{ product.name }}</b>
          <small class="cart-line-meta">
            <span class="cart-unit-pill">{{ product.unit }}</span>
            <span v-if="count > 1" class="cart-unit-price">{{ money(product.price) }}/phần</span>
          </small>
          <small v-if="locked" class="cart-locked-qty">{{ count }} phần</small>
          <div v-else class="qty">
            <QuantityControl :name="product.name" :quantity="count" :item="id" :member="index" />
          </div>
        </div>
        <div class="row-buttons">
          <strong>{{ money(product.price * count) }}</strong>
          <IconButton v-if="!locked" icon="trash" action="remove" :data-id="id" :data-member="index"
            :label="'Xóa ' + product.name" />
        </div>
      </div>
    </template>
  </div>
</template>
