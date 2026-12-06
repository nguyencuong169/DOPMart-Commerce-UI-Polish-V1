import { reactive } from 'vue';
export type FeedbackTone='success'|'error'|'info';
export type FeedbackAction='cart';
export const feedback=reactive<{message:string;tone:FeedbackTone;visible:boolean;sequence:number;action:FeedbackAction|null}>({message:'',tone:'info',visible:false,sequence:0,action:null});
let timeout:ReturnType<typeof setTimeout>|undefined;
export function dismissFeedback(){clearTimeout(timeout);feedback.visible=false;feedback.action=null;}
export function pauseFeedback(){clearTimeout(timeout);}
export function resumeFeedback(){clearTimeout(timeout);if(feedback.visible)timeout=setTimeout(dismissFeedback,feedback.action?8000:feedback.tone==='error'?6000:4200);}
export function notify(message:string,tone:FeedbackTone='info',action:FeedbackAction|null=null){
  Object.assign(feedback,{message,tone,action,visible:true,sequence:feedback.sequence+1});
  resumeFeedback();
}
