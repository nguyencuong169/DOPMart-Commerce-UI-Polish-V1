/** Local art settles from upper-left along the 10→4 o’clock studio axis. */
export function showroomApproach(distance:number){
 const drop=Math.round(distance*.577)
 return {transform:`translate3d(${-distance}px,${-drop}px,0)`}
}

/** V43 live detail photo readiness timing in ms. */
export const showroomTiming = {
 detail:{photoBudget:280,waitingCue:90},
} as const
