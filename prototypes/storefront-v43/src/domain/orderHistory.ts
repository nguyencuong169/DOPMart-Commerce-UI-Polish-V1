export type OrderHistoryFilters = {filter:string;search:string;sort:string;page:number}
export const ORDER_HISTORY_SIZE=5
export const defaultOrderHistoryFilters=(filter='all'):OrderHistoryFilters=>({filter,search:'',sort:'new',page:1})
export function orderHistoryPath(filters:OrderHistoryFilters,limit=ORDER_HISTORY_SIZE,meta=true){
 const params=new URLSearchParams({page:String(filters.page),limit:String(limit),status:filters.filter,sort:filters.sort})
 if(meta)params.set('meta','1')
 if(filters.search.trim())params.set('q',filters.search.trim())
 return '/orders?'+params.toString()
}
export function exactOrderPath(kind:'id'|'checkoutKey',value:string){
 return '/orders?'+new URLSearchParams({[kind]:value}).toString()
}
