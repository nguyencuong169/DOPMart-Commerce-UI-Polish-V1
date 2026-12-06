import { reactive } from 'vue';
import {searchTokens} from '../utils/smartSearch';
const KEY='dop_v28_discovery';
const MAX_VIEWS=12,MAX_QUERIES=5;
function read():{viewed:string[];queries:string[]} {
  try{
    const data=JSON.parse(sessionStorage.getItem(KEY)??'{}');
    const list=(value:unknown,max:number)=>Array.isArray(value)?[...new Set(value.filter((x):x is string=>typeof x==='string'&&x.trim().length>0&&x.length<=120))].slice(0,max):[];
    return {viewed:list(data.viewed,MAX_VIEWS),queries:list(data.queries,MAX_QUERIES)};
  }catch{return {viewed:[],queries:[]};}
}
export const discovery=reactive(read());
function save(){try{sessionStorage.setItem(KEY,JSON.stringify(discovery));}catch{}}
function remember(list:string[],value:string,max:number){return [value,...list.filter(x=>x!==value)].slice(0,max);}
export function recordProductView(id:string){if(!id)return;discovery.viewed=remember(discovery.viewed,id,MAX_VIEWS);save();}
export function recordSearch(value:string){const query=value.trim().slice(0,120);if(!query)return;const key=searchTokens(query);if(!key)return;discovery.queries=remember(discovery.queries.filter(term=>searchTokens(term)!==key),query,MAX_QUERIES);save();}
export function clearViewed(){discovery.viewed=[];save();}
export function clearSearchHistory(){discovery.queries=[];save();}
export function clearDiscovery(){discovery.viewed=[];discovery.queries=[];try{sessionStorage.removeItem(KEY);}catch{}}
