// Observe only groups the current screen already obtained from the authenticated API.
// An event is an invalidation, not order data: every view rereads its authorized snapshot.
type Stream = (id:string,signal:AbortSignal,event:(kind:'sync'|'heartbeat')=>void)=>Promise<void>
export function watchOrderUpdates({
 alive, stream, refresh,
}: {alive:()=>boolean;stream:Stream;refresh:()=>Promise<void>}) {
 type Connection={controller:AbortController;started:number;retry:number;online:boolean;timer?:number}
 const running=new Map<string,Connection>()
 let ids=new Set<string>(),disposed=false,busy=false,queued=false,lastRefresh=Date.now()
 const visible=()=>document.visibilityState==='visible'
 const current=()=>!disposed&&alive()
 async function schedule(){
  if(!current()||!visible())return
  if(busy){queued=true;return}
  busy=true;lastRefresh=Date.now()
  try{await refresh()}catch{/* Keep the last authorized snapshot; focus/poll/reconnect tries again. */}
  finally{
   busy=false
   if(queued){queued=false;void schedule()}
  }
 }
 function remove(id:string){
  const entry=running.get(id)
  if(!entry)return
  running.delete(id)
  entry.controller.abort()
  if(entry.timer!==undefined)window.clearTimeout(entry.timer)
 }
 function connect(id:string,retry=1000){
  if(!current()||!ids.has(id)||running.has(id))return
  const entry:Connection={controller:new AbortController(),started:Date.now(),retry,online:false}
  running.set(id,entry)
  void stream(id,entry.controller.signal,kind=>{
   if(running.get(id)!==entry||!current())return
   entry.started=Date.now();entry.retry=1000;entry.online=true
   if(kind==='sync')void schedule()
  }).catch(()=>{}).finally(()=>{
   if(running.get(id)!==entry||!current())return
   entry.online=false
   void schedule()
   entry.timer=window.setTimeout(()=>{
    remove(id);connect(id,Math.min(entry.retry*2,15000))
   },entry.retry)
  })
 }
 function setGroups(groupIds:readonly string[]){
  // Bound connections per tab. The remaining group rows still refresh by the normal order poll.
  ids=new Set([...new Set(groupIds.filter(Boolean))].slice(0,4))
  for(const id of running.keys())if(!ids.has(id))remove(id)
  for(const id of ids)connect(id)
 }
 const poll=window.setInterval(()=>{
  if(!current()){stop();return}
  if(Date.now()-lastRefresh>=15000||[...running.values()].some(entry=>!entry.online))void schedule()
 },2500)
 const watchdog=window.setInterval(()=>{
  if(!current())return
  for(const [id,entry] of [...running]){
   if(entry.timer===undefined&&Date.now()-entry.started>35000){remove(id);connect(id);void schedule()}
  }
 },5000)
 const resume=()=>{if(current()&&visible()){for(const id of ids)connect(id);void schedule()}}
 window.addEventListener('online',resume)
 window.addEventListener('focus',resume)
 document.addEventListener('visibilitychange',resume)
 function stop(){
  if(disposed)return
  disposed=true;queued=false
  for(const id of [...running.keys()])remove(id)
  window.clearInterval(poll);window.clearInterval(watchdog)
  window.removeEventListener('online',resume)
  window.removeEventListener('focus',resume)
  document.removeEventListener('visibilitychange',resume)
 }
 return {setGroups,stop}
}
