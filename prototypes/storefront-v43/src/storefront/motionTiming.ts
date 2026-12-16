/** Showroom timing in ms. Asset/copy lead the slower colour curtain (HTML V43 reference). */
export const showroomTiming = {
 compactQuery:'(max-width:800px),(max-aspect-ratio:11/10)',
 ease:{artwork:'cubic-bezier(.24,.72,.24,1)',curtain:'cubic-bezier(.42,0,.26,1)',poster:'cubic-bezier(.22,.75,.2,1)'},
 shelf: {
  readyBudget:112,
  initial:{desktop:{duration:300,beat:60,x:20,y:5}, compact:{duration:246,beat:48,x:12,y:4}},
  scroll:{desktop:{duration:171,beat:28,x:8,y:2}, compact:{duration:146,beat:24,x:5,y:0}},
  lateArt:140,
 },
 detail:{
  photoBudget:280, waitingCue:90, fallback:200,
  desktop:{flight:450,wave:600,entryWave:660,packDelay:42,packIn:340,packDistance:42,oldDelay:54,oldOut:220,oldDistance:48,posterDelay:125,posterIn:350,infoDelay:115,infoIn:245},
  compact:{flight:390,wave:500,entryWave:540,packDelay:35,packIn:300,packDistance:24,oldDelay:46,oldOut:190,oldDistance:26,posterDelay:100,posterIn:300,infoDelay:95,infoIn:205},
  reduced:180,
 },
} as const

export function detailMotionPreset(compact:boolean) {
 return showroomTiming.detail[compact?'compact':'desktop']
}
