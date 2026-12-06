/** Use actual viewport occlusion, not focus alone: hardware keyboards and desktop
 * emulation must not hide purchase controls. Ignore pinch zoom. */
export function mobileKeyboardVisible(input:{
  width:number; layoutHeight:number; visibleHeight:number; baselineHeight:number; scale:number; editing:boolean;
}):boolean{
  if(input.width>=768||!input.editing||Math.abs(input.scale-1)>.05)return false;
  return Math.max(input.layoutHeight,input.baselineHeight)-input.visibleHeight>=Math.max(120,input.baselineHeight*.18);
}
export function searchDropdownSpace(visibleBottom:number,fieldBottom:number):number {
  return Math.max(48,Math.floor(visibleBottom-fieldBottom-12));
}
