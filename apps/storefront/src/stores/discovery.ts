import { reactive, watch } from 'vue';
import { connected, sessionReady, checkoutOwner } from '../services/customer';
import {searchTokens} from '../utils/smartSearch';
const KEY='dop_v28_discovery';
const MAX_VIEWS=12,MAX_QUERIES=5;
type DiscoveryState={viewed:string[];queries:string[]};
type SavedDiscovery=DiscoveryState & {owner?:string};
function read():SavedDiscovery {
  try{
    const data=JSON.parse(sessionStorage.getItem(KEY)??'{}');
    const list=(value:unknown,max:number)=>Array.isArray(value)?[...new Set(value.filter((x):x is string=>typeof x==='string'&&x.trim().length>0&&x.length<=120))].slice(0,max):[];
    return {viewed:list(data.viewed,MAX_VIEWS),queries:list(data.queries,MAX_QUERIES),owner:typeof data.owner==='string'?data.owner:undefined};
  }catch{return {viewed:[],queries:[]};}
}
const scoped = typeof window !== 'undefined' && typeof __STOREFRONT_DESIGN__ !== 'undefined' && __STOREFRONT_DESIGN__ === 'v1';
// Keep history intentionally tab-local; don't broadcast private terms or ids.
// V1 exposes it only for the verified account (or anonymous tab guest).
let currentOwner:string|null = scoped ? null : 'legacy';
const initial= scoped ? {viewed:[],queries:[]} : read();
export const discovery=reactive<DiscoveryState>({viewed:initial.viewed,queries:initial.queries});
function save(){
  if(scoped && currentOwner===null)return;
  try{sessionStorage.setItem(KEY,JSON.stringify({...discovery,...(scoped?{owner:currentOwner}:{})}));}catch{}
}
function scope(owner:string|null) {
  if(currentOwner===owner)return;
  currentOwner=owner;
  discovery.viewed=[];discovery.queries=[];
  if(owner===null)return;
  const saved=read();
  // Unknown legacy snapshots have no verified owner. Discard them on first
  // V1 use rather than risk revealing another customer's private history.
  if(saved.owner===owner){
    discovery.viewed=saved.viewed;discovery.queries=saved.queries;
  }
  save();
}
if(scoped){
  watch([sessionReady,connected,checkoutOwner],()=>{
    const owner=!sessionReady.value?null:connected.value?(checkoutOwner.value?'customer:'+checkoutOwner.value:null):'guest';
    scope(owner);
  },{immediate:true});
}
function remember(list:string[],value:string,max:number){return [value,...list.filter(x=>x!==value)].slice(0,max);}
export function recordProductView(id:string){if(!id||scoped&&currentOwner===null)return;discovery.viewed=remember(discovery.viewed,id,MAX_VIEWS);save();}
export function recordSearch(value:string){const query=value.trim().slice(0,120);if(!query||scoped&&currentOwner===null)return;const key=searchTokens(query);if(!key)return;discovery.queries=remember(discovery.queries.filter(term=>searchTokens(term)!==key),query,MAX_QUERIES);save();}
export function clearViewed(){discovery.viewed=[];save();}
export function clearSearchHistory(){discovery.queries=[];save();}
export function clearDiscovery(){discovery.viewed=[];discovery.queries=[];try{sessionStorage.removeItem(KEY);}catch{}if(scoped&&currentOwner!==null)save();}
