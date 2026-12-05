import { reactive } from 'vue';
export type FeedbackTone='success'|'error'|'info';
export const feedback=reactive<{message:string;tone:FeedbackTone;visible:boolean;sequence:number}>({message:'',tone:'info',visible:false,sequence:0});
let timeout:ReturnType<typeof setTimeout>|undefined;
export function dismissFeedback(){clearTimeout(timeout);feedback.visible=false;}
export function notify(message:string,tone:FeedbackTone='info'){
  clearTimeout(timeout);
  Object.assign(feedback,{message,tone,visible:true,sequence:feedback.sequence+1});
  timeout=setTimeout(dismissFeedback,tone==='error'?6000:4200);
}
