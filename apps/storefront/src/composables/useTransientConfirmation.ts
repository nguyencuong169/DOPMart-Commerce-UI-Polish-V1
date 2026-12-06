import { onScopeDispose, ref } from 'vue';

/** Success belongs to the initiating control, not to unrelated store refreshes. */
export function useTransientConfirmation(duration=1400){
  const confirmed=ref(false);
  let timer:ReturnType<typeof setTimeout>|undefined;
  function clear(){
    clearTimeout(timer);timer=undefined;confirmed.value=false;
  }
  function confirm(){
    clear();confirmed.value=true;
    timer=setTimeout(clear,duration);
  }
  onScopeDispose(clear);
  return {confirmed,confirm,clear};
}
