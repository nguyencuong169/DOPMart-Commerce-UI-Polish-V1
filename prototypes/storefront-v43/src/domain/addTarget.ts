import { ref } from 'vue'

// Storefront parity: while shopping for an editable group, add buttons say "vào giỏ nhóm".
export const addsToGroup = ref(false)
export const cartWord = () => (addsToGroup.value ? 'vào giỏ nhóm' : 'vào giỏ')
