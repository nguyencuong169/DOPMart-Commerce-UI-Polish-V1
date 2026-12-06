import {ref} from 'vue';

export const drawerOpen=ref(false);
export function setDrawerOpen(open:boolean){drawerOpen.value=open;}
