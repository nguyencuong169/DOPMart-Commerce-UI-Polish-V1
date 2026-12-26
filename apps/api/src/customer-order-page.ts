import { Prisma } from '@prisma/client';

export function customerOrderPage(page:unknown,limit:unknown):{skip:number;take:number} {
 const integer=(raw:unknown,fallback:number,max:number)=>{
   if(raw===undefined)return fallback;
   if(typeof raw!=='string'||!/^\d+$/.test(raw))throw new Error('Invalid order history page');
   const n=Number(raw);
   if(!Number.isSafeInteger(n)||n<1||n>max)throw new Error('Invalid order history page');
   return n;
 };
 const take=integer(limit,20,100),p=integer(page,1,Math.floor(2147483647/take)+1);
 return {skip:(p-1)*take,take};
}
const active=['pending','confirmed','shipping'];
const delivered=['delivered','completed'];
const statuses=['all','active',...active,...delivered,'cancelled'];
const marks=Array.from({length:0x370-0x300},(_,i)=>String.fromCharCode(0x300+i)).join('');
export function customerOrderFilter(input:Record<string,unknown>){
 const value=(key:string,max:number)=>{
   const raw=input[key];
   if(raw===undefined)return '';
   if(typeof raw!=='string'||raw.length>max)throw Error('Invalid order history filter');
   return raw;
 };
 const id=value('id',256),checkoutKey=value('checkoutKey',256),status=value('status',32)||'all',sort=value('sort',8)||'new',meta=value('meta',1);
 const q=value('q',256).trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase();
 if(!statuses.includes(status)||!['old','new'].includes(sort)||!['','1'].includes(meta)||(id&&checkoutKey))throw Error('Invalid order history filter');
 return {id,checkoutKey,status,sort,meta:meta==='1',q,...customerOrderPage(input.page,input.limit)};
}
export function customerOrderCounts(groups:{status:string;count:number}[]){
 const counts:Record<string,number>=Object.fromEntries(statuses.map(s=>[s,0]));
 for(const {status,count} of groups){
   counts.all+=count;
   if(active.includes(status))counts.active+=count;
   if(delivered.includes(status)){counts.delivered+=count;counts.completed+=count;}
   else if(statuses.includes(status))counts[status]+=count;
 }
 return counts;
}
export async function customerOrderIds(tx:Prisma.TransactionClient,customerId:string,options:ReturnType<typeof customerOrderFilter>){
 const {q,status,sort,skip,take}=options;
 const statusList=status==='active'?active:delivered.includes(status)?delivered:[status];
 const scope=Prisma.sql`o."customerId"=${customerId}
   ${status==='all'?Prisma.empty:Prisma.sql`AND o.status IN (${Prisma.join(statusList)})`}
   ${q?Prisma.sql`AND strpos(translate(lower(normalize(concat_ws(' ', o.id,
     (SELECT concat_ws(' ', g.name,
       (SELECT string_agg(concat_ws(' ',a->>'customerName',(SELECT string_agg(it->>'productName',' ') FROM jsonb_array_elements(CASE WHEN jsonb_typeof(a->'items')='array' THEN a->'items' ELSE '[]'::jsonb END) it)),' ') FROM jsonb_array_elements(CASE WHEN jsonb_typeof(g."memberAllocationSnapshot"->'allocations')='array' THEN g."memberAllocationSnapshot"->'allocations' ELSE '[]'::jsonb END) a),
       (SELECT string_agg(concat_ws(' ',c.name,p.name),' ' ORDER BY m.id,i.id) FROM "GroupOrderMember" m JOIN "Customer" c ON m."customerId"=c.id LEFT JOIN "GroupOrderItem" i ON i."memberId"=m.id LEFT JOIN "Product" p ON i."productId"=p.id WHERE m."groupId"=g.id)) FROM "GroupOrder" g WHERE g."orderId"=o.id),
     (SELECT string_agg(coalesce(oi."productNameAtSale",p.name,oi."productId"),' ' ORDER BY oi.id) FROM "OrderItem" oi LEFT JOIN "Product" p ON oi."productId"=p.id WHERE oi."orderId"=o.id),
     (SELECT string_agg(oc.name,' ' ORDER BY oc."comboId") FROM "OrderCombo" oc WHERE oc."orderId"=o.id)
   ),NFD)),${'đĐ'+marks},'dd'),${q})>0`:Prisma.empty}`;
 const order=sort==='old'?Prisma.sql`ASC`:Prisma.sql`DESC`;
 const ids=await tx.$queryRaw<{id:string}[]>`SELECT o.id FROM "Order" o WHERE ${scope} ORDER BY o."createdAt" ${order},o.id ${order} OFFSET ${skip} LIMIT ${take}`;
 const total=options.meta?Number((await tx.$queryRaw<{count:bigint}[]>`SELECT count(*) FROM "Order" o WHERE ${scope}`)[0]?.count??0):0;
 return {ids:ids.map(row=>row.id),total};
}
