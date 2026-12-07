import { ref, provide, inject, onMounted, onBeforeUnmount, watch, type Ref } from 'vue';
export interface HeaderAction {type:'chip'|'button';label:string;variant?:'filter'|'action'|'primary';active?:boolean;disabled?:boolean;onClick:()=>void;class?:string}
export interface PeriodGroupAction {type:'period-group';label?:string;periods:{label:string;value:string}[];activeValue:string;onChange:(value:string)=>void}
export type HeaderActionItem=HeaderAction|PeriodGroupAction;
const key=Symbol('headerActions');
type Root={actions:Ref<HeaderActionItem[]>;owner:symbol|null};
export function provideHeaderRoot(){const root:Root={actions:ref([]),owner:null};provide(key,root);}
export function provideHeaderActions(initialActions:HeaderActionItem[]=[]){const root=inject<Root|null>(key,null);const owner=Symbol();const actions=ref(initialActions);const sync=()=>{if(root?.owner===owner)root.actions.value=actions.value;};onMounted(()=>{if(root){root.owner=owner;sync();}});watch(actions,sync,{flush:'sync'});const clearActions=()=>{actions.value=[];if(root?.owner===owner){root.owner=null;root.actions.value=[];}};onBeforeUnmount(clearActions);return {actions,setActions:(a:HeaderActionItem[])=>{actions.value=a;},clearActions};}
export function useHeaderActions(){return {actions:inject<Root|null>(key,null)?.actions??ref<HeaderActionItem[]>([])};}
