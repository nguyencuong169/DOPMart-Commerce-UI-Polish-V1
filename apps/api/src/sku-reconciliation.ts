import { Prisma } from '@prisma/client';
import { dopOrderItemFilter, dopOrderSource } from './dop-order-scope';
import { orderRevenueBreakdown, type SavedOrderAmounts } from './order-revenue-breakdown';
import { allocateSkuDiscount } from './sku-discount-allocation';

type SourceLine = SavedOrderAmounts & {
  orderId: string; recognizedAt: Date; lineId: string | null; productId: string | null;
  productName: string | null; quantity: number | null; unitMultiplier: number | null;
  unitPrice: number | null; unitCostAtSale: number | null; sourceComboId: string | null; adjustment: bigint;
};
type Amounts = { gross: bigint | null; discount: bigint | null; net: bigint | null; originalCost: bigint | null; adjustment: bigint; cost: bigint | null; profit: bigint | null };
type Line = Amounts & { orderId: string; recognizedAt: Date; lineId: string | null; productId: string | null; productName: string; quantity: bigint | null; sourceComboId: string | null };
const validInt = (value: number | null): value is number => value !== null && Number.isSafeInteger(value) && value >= 0;
const sum = (values: (bigint | null)[]) => values.some(v=>v===null) ? null : values.reduce<bigint>((n,v)=>n+(v??0n),0n);
const moneyDiff = (a: bigint | null,b: bigint | null) => a===null || b===null ? null : a-b;

export function reconcileSkuLines(rows: SourceLine[]): Line[] {
  const grouped=new Map<string,SourceLine[]>();
  for(const row of rows){const order=grouped.get(row.orderId)??[];order.push(row);grouped.set(row.orderId,order);}
  const result:Line[]=[];
  for(const order of grouped.values()){
    const first=order[0]; const gross=order.map(r=>r.lineId && validInt(r.quantity) && r.quantity>0 && validInt(r.unitPrice)?BigInt(r.quantity)*BigInt(r.unitPrice):null);
    const totalGross=sum(gross), net=orderRevenueBreakdown(first).netMerchandiseRevenue;
    const canAllocate=totalGross!==null && validInt(first.subtotal) && totalGross===BigInt(first.subtotal) && validInt(net) && net<=first.subtotal;
    const discounts=canAllocate?allocateSkuDiscount(gross as bigint[],BigInt(first.subtotal-net!),order.map(r=>r.lineId!)):null;
    for(const [i,row] of order.entries()){
      const quantity=row.lineId&&validInt(row.quantity)&&row.quantity>0&&validInt(row.unitMultiplier)&&row.unitMultiplier>0?BigInt(row.quantity)*BigInt(row.unitMultiplier):null;
      const originalCost=row.lineId&&validInt(row.unitCostAtSale)&&validInt(row.quantity)&&row.quantity>0?BigInt(row.unitCostAtSale)*BigInt(row.quantity):null;
      const cost=originalCost===null?null:originalCost+row.adjustment;
      const discount=discounts?.[i]??null;
      const lineNet=moneyDiff(gross[i],discount);
      result.push({orderId:row.orderId,recognizedAt:row.recognizedAt,lineId:row.lineId,productId:row.productId,
        productName:row.productName||row.productId||'Đơn thiếu dòng hàng',quantity,sourceComboId:row.sourceComboId,
        gross:gross[i],discount,net:lineNet,originalCost,adjustment:row.adjustment,cost,profit:moneyDiff(lineNet,cost)});
    }
  }
  return result;
}
const stringify = (value: bigint | null) => value===null?null:String(value);
function amounts(lines: Line[]) {
  const originalCost=sum(lines.map(l=>l.originalCost)), adjustment=lines.reduce((n,l)=>n+l.adjustment,0n), net=sum(lines.map(l=>l.net)), cost=sum(lines.map(l=>l.cost));
  return { gross:stringify(sum(lines.map(l=>l.gross))), discount:stringify(sum(lines.map(l=>l.discount))), net:stringify(net), originalCost:stringify(originalCost), adjustment:String(adjustment), cost:stringify(cost), profit:stringify(moneyDiff(net,cost)) };
}
export function summarizeSku(lines: Line[]) {
  const grouped=new Map<string|null,Line[]>();
  for(const line of lines){const list=grouped.get(line.productId)??[];list.push(line);grouped.set(line.productId,list);}
  return [...grouped.entries()].map(([productId,items])=>({productId,productName:items[0].productName,
    quantity:stringify(sum(items.map(l=>l.quantity))),orderCount:new Set(items.map(l=>l.orderId)).size,lineCount:items.length,
    incompleteLines:items.filter(l=>l.net===null||l.cost===null||l.quantity===null).length,...amounts(items)}));
}
const serializeLine=(line:Line)=>({...line,recognizedAt:line.recognizedAt.toISOString(),quantity:stringify(line.quantity),gross:stringify(line.gross),discount:stringify(line.discount),net:stringify(line.net),originalCost:stringify(line.originalCost),adjustment:String(line.adjustment),cost:stringify(line.cost),profit:stringify(line.profit)});

export async function loadSkuReconciliation(tx:Prisma.TransactionClient,period:{gte:Date;lt:Date},options:{page:number; q:string; sort:string; incomplete:boolean; all:boolean; productId?:string}){
  const raw=await tx.$queryRaw<SourceLine[]>`
    SELECT o.id AS "orderId",COALESCE(o."completedAt",o."createdAt") AS "recognizedAt",o.subtotal,o."merchandiseDiscount",o."shippingFee",o."shippingDiscount",o.total,
      i.id AS "lineId",i."productId",i."productNameAtSale" AS "productName",i.quantity,i."unitMultiplier",i."unitPrice",i."unitCostAtSale",i."sourceComboId",
      COALESCE((SELECT SUM(a.amount) FROM "OrderCostAdjustment" a WHERE a."orderItemId"=i.id),0)::bigint AS adjustment
    FROM ${dopOrderSource} o LEFT JOIN "OrderItem" i ON i."orderId"=o.id AND ${dopOrderItemFilter}
    WHERE o.status='completed' AND COALESCE(o."completedAt",o."createdAt") >= (${period.gte}::timestamptz AT TIME ZONE 'UTC')
      AND COALESCE(o."completedAt",o."createdAt") < (${period.lt}::timestamptz AT TIME ZONE 'UTC')
    ORDER BY COALESCE(o."completedAt",o."createdAt") DESC,o.id,i.id`;
  const lines=reconcileSkuLines(raw);
  const pageSize=20, start=(options.page-1)*pageSize;
  if(options.productId!==undefined){
    const selected=lines.filter(l=>l.productId===options.productId);
    const page=selected.slice(start,start+pageSize);
    const ids=page.flatMap(l=>l.lineId?[l.lineId]:[]);
    const entries=await tx.orderCostAdjustment.findMany({where:{orderItemId:{in:ids}},include:{receiptItem:{select:{receipt:{select:{id:true,reference:true}}}},audit:{select:{action:true,staff:{select:{name:true}}}}},orderBy:[{createdAt:'desc'},{id:'desc'}]});
    const byLine=new Map<string,unknown[]>();
    for(const entry of entries){const receipt=entry.receiptItem.receipt;const prefix='STOCK_RECEIPT_CORRECT_COST:'+receipt.id+':';let reason:string|null=null;
      try {if(entry.audit.action.startsWith(prefix)){const parsed=JSON.parse(entry.audit.action.slice(prefix.length));if(typeof parsed.reason==='string')reason=parsed.reason;}}catch{/* keep unknown reason */}
      const list=byLine.get(entry.orderItemId)??[];list.push({id:entry.id,receiptId:receipt.id,receiptReference:receipt.reference,amount:String(entry.amount),previousCost:String(entry.previousCost),correctedCost:String(entry.correctedCost),createdAt:entry.createdAt.toISOString(),reason,staffName:entry.audit.staff?.name??null});byLine.set(entry.orderItemId,list);
    }
    return {page:options.page,pageSize,total:selected.length,rows:page.map(l=>({...serializeLine(l),adjustments:byLine.get(l.lineId!)??[]})),summary:summarizeSku(selected)[0]??null};
  }
  const all=summarizeSku(lines);
  const normalize=(s:string)=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/đ/gi,'d').toLowerCase();
  const q=normalize(options.q.trim());
  const filtered=all.filter(r=>(!q||normalize(r.productName+' '+(r.productId??'')).includes(q))&&(!options.incomplete||r.incompleteLines>0));
  const key=options.sort==='profit'?'profit':'net';
  filtered.sort((a,b)=>{
    const x=a[key],y=b[key];if(x===null&&y!==null)return 1;if(y===null&&x!==null)return -1;
    if(x!==null&&y!==null&&x!==y)return BigInt(x)>BigInt(y)?-1:1;return (a.productId??'').localeCompare(b.productId??'');
  });
  const orderMap=new Map(raw.map(r=>[r.orderId,r]));
  const orderNet=sum([...orderMap.values()].map(r=>{const n=orderRevenueBreakdown(r).netMerchandiseRevenue;return n===null?null:BigInt(n);}));
  const totalAmounts=amounts(lines);
  return {page:options.page,pageSize,total:filtered.length,rows:options.all?filtered:filtered.slice(start,start+pageSize),summary:{...totalAmounts,skuCount:all.filter(r=>r.productId!==null).length,orderCount:orderMap.size,incompleteLines:lines.filter(l=>l.net===null||l.cost===null||l.quantity===null).length,unallocatedOrders:new Set(lines.filter(l=>l.net===null).map(l=>l.orderId)).size,orderNet:stringify(orderNet),revenueReconciled:orderNet!==null&&totalAmounts.net===String(orderNet)}};
}
