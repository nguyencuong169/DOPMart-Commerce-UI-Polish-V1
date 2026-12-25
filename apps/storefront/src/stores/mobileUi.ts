import {ref} from 'vue';

export const drawerOpen=ref(false);
export function setDrawerOpen(open:boolean){drawerOpen.value=open;}

export const accountMenuOpen=ref(false);
export function setAccountMenuOpen(open:boolean){accountMenuOpen.value=open;}
