export function usesLightStage(screen?:HTMLElement|null){
 return screen?.dataset.detailBackdrop?.startsWith('light')===true
}
export function refreshStageContrast(screen:HTMLElement){
 const origin=screen.dataset.stageFromLight
 if(origin===undefined)return
 screen.toggleAttribute('data-stage-mixed',(origin==='true')!==usesLightStage(screen))
}
