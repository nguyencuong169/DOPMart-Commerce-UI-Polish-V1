import { ref } from 'vue'

// Storefront parity: while shopping for an editable group, add buttons say "vào giỏ nhóm".
export const addsToGroup = ref(false)
// Group mode and verified that the group can't take this member's items (already ready, locked): adds are disabled.
export const groupPaused = ref(false)
export const cartWord = () => (addsToGroup.value ? 'vào giỏ nhóm' : 'vào giỏ')
