import {ref, shallowRef} from 'vue';

export const drawerOpen=ref(false);
export function setDrawerOpen(open:boolean){drawerOpen.value=open;}

export const accountMenuOpen=ref(false);
export function setAccountMenuOpen(open:boolean){accountMenuOpen.value=open;}

export type GroupDockAction={id:string;label:string;disabled:boolean;run:()=>void};
export const groupDock=shallowRef<{code:string;roomId:string;session:number;actions:GroupDockAction[]}|null>(null);
