/** Local art settles from upper-left along the 10→4 o’clock studio axis. */
export function showroomApproach(distance:number){
 const drop=Math.round(distance*.577)
 return {transform:`translate3d(${-distance}px,${-drop}px,0)`}
}

/** V43 shelf and live-photo readiness timing in ms. */
export const showroomTiming = {
 shelf: {
  readyBudget:112,
  initial:{desktop:{duration:300,beat:60,travel:20}, compact:{duration:246,beat:48,travel:12}},
  scroll:{desktop:{duration:171,beat:28,travel:8}, compact:{duration:146,beat:24,travel:5}},
  lateArt:140,
 },
 detail:{photoBudget:280,waitingCue:90},
} as const
