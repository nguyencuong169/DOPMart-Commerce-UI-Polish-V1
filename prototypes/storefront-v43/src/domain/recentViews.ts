const storageKey='dop-v43-recent-views'
const valid=(value:unknown):value is string=>typeof value==='string'&&value.length<=160&&/^[a-z0-9:_-]+$/i.test(value)

export function readRecentViews(storage:Pick<Storage,'getItem'>):string[]{
 try{
  const values=JSON.parse(storage.getItem(storageKey)??'[]')
  return Array.isArray(values)?[...new Set(values.filter(valid))].slice(0,12):[]
 }catch{return []}
}
export function rememberRecentView(storage:Pick<Storage,'getItem'|'setItem'>,id:unknown){
 if(!valid(id))return
 try{storage.setItem(storageKey,JSON.stringify([id,...readRecentViews(storage).filter(value=>value!==id)].slice(0,12)))}catch{/* Browsing remains available without storage. */}
}
export function clearRecentViews(storage:Pick<Storage,'removeItem'>){
 try{storage.removeItem(storageKey)}catch{/* Storage is optional. */}
}
