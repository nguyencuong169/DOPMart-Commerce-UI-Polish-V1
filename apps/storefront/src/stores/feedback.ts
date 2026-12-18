import { reactive } from 'vue';
export type FeedbackTone='success'|'error'|'info';
export type FeedbackAction='cart'|'wishlist';
export const feedback=reactive<{message:string;tone:FeedbackTone;visible:boolean;sequence:number;action:FeedbackAction|null;undo:boolean}>({message:'',tone:'info',visible:false,sequence:0,action:null,undo:false});
// Kept outside the reactive state: a callback is not display data.
let undoHandler:(()=>unknown)|null=null;
let timeout:ReturnType<typeof setTimeout>|undefined;
let remaining=0,deadline=0;
const pausedReasons=new Set<string>();
function stopClock(){
  if(timeout!==undefined){clearTimeout(timeout);timeout=undefined;remaining=Math.max(0,deadline-Date.now());}
}
export function dismissFeedback(){
  stopClock();remaining=0;feedback.visible=false;feedback.action=null;feedback.undo=false;undoHandler=null;
}
/** Runs the pending undo once, then closes the toast. */
export async function undoFeedback(){
  const run=undoHandler;dismissFeedback();
  if(run)await run();
}
function startClock(){
  if(!feedback.visible||pausedReasons.size||timeout!==undefined)return;
  deadline=Date.now()+remaining;
  timeout=setTimeout(()=>{timeout=undefined;dismissFeedback();},remaining);
}
/** Multiple independent reasons may overlap (keyboard focus, hover, hidden tab). */
export function pauseFeedback(reason='interaction'){pausedReasons.add(reason);stopClock();}
export function resumeFeedback(reason='interaction'){pausedReasons.delete(reason);startClock();}
export function notify(message:string,tone:FeedbackTone='info',action:FeedbackAction|null=null,undo:(()=>unknown)|null=null){
  stopClock();remaining=action||undo?8000:tone==='error'?6000:4200;
  undoHandler=undo;
  Object.assign(feedback,{message,tone,action,undo:!!undo,visible:true,sequence:feedback.sequence+1});
  startClock();
}
