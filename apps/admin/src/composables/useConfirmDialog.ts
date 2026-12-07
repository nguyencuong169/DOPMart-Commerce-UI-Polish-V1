import { ref, onUnmounted } from 'vue';
import type { TicketTone } from '../types/admin';
export function useConfirmDialog(){
 const confirmOpen=ref(false), confirmTitle=ref(''), confirmMessage=ref(''), confirmTone=ref<TicketTone>('coral');
 let resolve:((value:boolean)=>void)|undefined;
 function finishConfirm(value:boolean){const pending=resolve;resolve=undefined;confirmOpen.value=false;pending?.(value);}
 function askConfirm(title:string,message:string,tone:TicketTone='coral'):Promise<boolean>{
  if(resolve)return Promise.resolve(false);
  confirmTitle.value=title;confirmMessage.value=message;confirmTone.value=tone;confirmOpen.value=true;
  return new Promise(done=>{resolve=done;});
 }
 onUnmounted(()=>finishConfirm(false));
 return {confirmOpen,confirmTitle,confirmMessage,confirmTone,askConfirm,finishConfirm};
}
