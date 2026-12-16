/** V43 shelf and live-photo readiness timing in ms. */
export const showroomTiming = {
 shelf: {
  readyBudget:112,
  initial:{desktop:{duration:300,beat:60,x:20,y:5}, compact:{duration:246,beat:48,x:12,y:4}},
  scroll:{desktop:{duration:171,beat:28,x:8,y:2}, compact:{duration:146,beat:24,x:5,y:0}},
  lateArt:140,
 },
 detail:{photoBudget:280,waitingCue:90},
} as const
