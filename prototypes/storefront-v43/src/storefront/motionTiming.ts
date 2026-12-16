/** One timing sheet for the showroom. Values are milliseconds. */
export const showroomTiming = {
 shelf: {
  readyBudget:112,
  initial:{desktop:{duration:300,beat:60,x:20,y:5}, compact:{duration:246,beat:48,x:12,y:4}},
  scroll:{desktop:{duration:171,beat:28,x:8,y:2}, compact:{duration:146,beat:24,x:5,y:0}},
  lateArt:140,
 },
 detail:{
  photoBudget:280, waitingCue:90, sharedFlight:450,
  desktop:{wave:650,packDelay:77,packIn:450,packDistance:43,oldDelay:85,oldOut:250,posterDelay:152,posterIn:410,infoDelay:155,infoIn:312},
  compact:{wave:480,packDelay:50,packIn:350,packDistance:29,oldDelay:57,oldOut:190,posterDelay:113,posterIn:300,infoDelay:112,infoIn:247},
  reduced:180,
 },
} as const
