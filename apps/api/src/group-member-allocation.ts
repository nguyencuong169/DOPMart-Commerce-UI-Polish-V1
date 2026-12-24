import { lineIdentity } from './sale-unit.ts';
import { managedComboId } from './combo-domain.ts';

export type GroupAllocationComponent = {productId:string;unitId:string;productName:string;unitName:string|null;unitMultiplier:number|null;quantity:number;imagePath:string|null};
export type GroupAllocationItem = {
  groupItemId: string;
  productId: string;
  unitId: string;
  productName: string;
  unitName: string | null;
  unitMultiplier: number | null;
  quantity: number;
  unitPrice: number | null;
  imagePath: string | null;
  comboId?: string;
  components?: GroupAllocationComponent[];
  sellerStoreId: string | null;
  sellerName: string | null;
  sellerOrderId: string | null;
  /** False on legacy selections when some metadata cannot be proven from the sale. */
  metadataAtSale: boolean;
};
export type GroupMemberAllocation = {
  memberId: string;
  customerId: string;
  customerName: string;
  subtotal: number | null;
  items: GroupAllocationItem[];
};
export type PlannedGroupSelection = Omit<GroupAllocationItem, 'sellerOrderId' | 'metadataAtSale'> & { memberId: string };
type Member = {
  id: string;
  customerId: string;
  customer: {name: string};
  items?: Array<{id:string;productId:string;unitId:string;quantity:number;product:{name:string;imagePath?:string|null}}>;
};
type HistoricalOrder = {
  subtotal: number;
  items: Array<{productId:string;unitId?:string|null;quantity:number;unitPrice:number;unitName?:string|null;
    unitMultiplier?:number|null;productNameAtSale?:string|null;sourceComboId?:string|null;sellerOrderId?:string|null}>;
  combos: Array<{comboId:string;name:string;quantity:number;unitPrice:number}>;
  sellerOrders: Array<{id:string;partnerStoreId:string|null;sellerName:string}>;
};

function memberAllocations(members: readonly Member[], selections: readonly (GroupAllocationItem & {memberId:string})[]) {
  return members.map(m => {
    const items = selections.filter(i => i.memberId === m.id).map(({memberId: _memberId,...item}) => item);
    return {
      memberId:m.id,customerId:m.customerId,customerName:m.customer.name,
      subtotal:items.some(i=>i.unitPrice===null)?null:items.reduce((sum,i)=>sum+i.quantity*i.unitPrice!,0),
      items,
    };
  });
}

/** Build a checkout-time snapshot exclusively from the same planned sale lines
 * and combo face prices that generated the receipt (before order-level voucher). */
export function createGroupMemberSnapshot(members: readonly Member[], planned: readonly PlannedGroupSelection[], order: HistoricalOrder) {
  if(planned.some(item=>!members.some(m=>m.id===item.memberId)||item.unitPrice===null))
    throw Error('Group member allocation invalid');
  const allocations=memberAllocations(members,planned.map(i=>{
    const part=order.sellerOrders.find(s=>s.partnerStoreId===i.sellerStoreId);
    if(order.sellerOrders.length&&!part)throw Error('Missing member seller allocation');
    return {...i,sellerName:part?.sellerName??i.sellerName,sellerOrderId:part?.id??null,metadataAtSale:true};
  }));
  if(allocations.reduce((sum,m)=>sum+(m.subtotal??0),0)!==order.subtotal)
    throw Error('Group member subtotal does not reconcile with receipt');
  return {version:1,allocations};
}

function one<T>(values: T[]): T | null {
  return values.length && values.every(x=>x===values[0])?values[0]:null;
}
function legacyComponents(order:HistoricalOrder,comboId:string,comboQuantity:number,memberQuantity:number) {
  const rows=order.items.filter(i=>i.sourceComboId===comboId);
  if(!rows.length||comboQuantity<1)return undefined;
  const identities=new Map<string,HistoricalOrder['items']>();
  for(const row of rows){const key=lineIdentity(row.productId,row.unitId);identities.set(key,[...(identities.get(key)??[]),row]);}
  const components:GroupAllocationComponent[]=[];
  for(const selected of identities.values()){
    const total=selected.reduce((n,i)=>n+i.quantity,0),name=one(selected.map(i=>i.productNameAtSale??null));
    const unitMultiplier=one(selected.map(i=>i.unitMultiplier??null)), unitName=one(selected.map(i=>i.unitName??null));
    if(!name||!unitMultiplier||total%comboQuantity!==0)return undefined;
    components.push({productId:selected[0].productId,unitId:selected[0].unitId??'',productName:name,unitName,
      unitMultiplier,quantity:total/comboQuantity*memberQuantity,imagePath:null});
  }
  return components;
}
function legacySeller(order:HistoricalOrder,ids: Array<string|null|undefined>) {
  const id=one(ids.map(x=>x??null));
  const part=order.sellerOrders.find(s=>s.id===id);
  return {sellerOrderId:part?.id??null,sellerStoreId:part?.partnerStoreId??null,
    sellerName:part?.sellerName??(order.sellerOrders.length?null:'DOP Mart')};
}

/** Old completed groups may still retain selections, but never use today's
 * prices to reconstruct them. Only uniform, quantity-reconciled receipt lines
 * establish a legacy unit price. Preserve selected quantity as legacy evidence
 * otherwise; no guessed money. */
export function legacyGroupMemberAllocations(members: readonly Member[], order: HistoricalOrder): GroupMemberAllocation[] | null {
  const retained=members.flatMap(m=>(m.items??[]).map(item=>({memberId:m.id,...item})));
  if(!retained.length)return null;
  const byUnit=new Map<string,HistoricalOrder['items']>();
  for(const item of order.items) {
    if(item.sourceComboId)continue;
    const key=lineIdentity(item.productId,item.unitId);
    const rows=byUnit.get(key)??[];rows.push(item);byUnit.set(key,rows);
  }
  // Old defaults could omit the unit ID. Only map that omission when the
  // receipt contains exactly one unit for the product.
  const matchedKey=(item:typeof retained[number])=>{
    const exact=lineIdentity(item.productId,item.unitId);
    if(byUnit.has(exact))return exact;
    if(item.unitId)return null;
    const keys=[...byUnit.entries()].filter(([,rows])=>rows[0].productId===item.productId).map(([key])=>key);
    return keys.length===1?keys[0]:null;
  };
  const selectedCounts=new Map<string,number>();
  const comboCounts=new Map<string,number>();
  for (const item of retained) {
    const comboId=managedComboId(item.productId);
    if(comboId!==null)comboCounts.set(comboId,(comboCounts.get(comboId)??0)+item.quantity);
    else {const key=matchedKey(item);if(key)selectedCounts.set(key,(selectedCounts.get(key)??0)+item.quantity);}
  }
  const allocations=memberAllocations(members,retained.map(item=>{
    const comboId=managedComboId(item.productId);
    if(comboId!==null){
      const combo=order.combos.find(c=>c.comboId===comboId);
      const certain=!!combo&&combo.quantity===comboCounts.get(comboId);
      const part=order.sellerOrders.find(s=>s.partnerStoreId===null);
      return {memberId:item.memberId,groupItemId:item.id,productId:item.productId,unitId:'',
        productName:combo?.name??item.product.name,unitName:'gói',unitMultiplier:1,quantity:item.quantity,
        unitPrice:certain?combo!.unitPrice:null,imagePath:null,comboId,
        ...(certain?{components:legacyComponents(order,comboId,combo!.quantity,item.quantity)}:{}),
        sellerOrderId:part?.id??null,sellerStoreId:null,sellerName:'DOP Mart',metadataAtSale:certain};
    }
    const key=matchedKey(item), rows=key?byUnit.get(key)??[]:[];
    const certain=!!key&&rows.length>0&&rows.reduce((sum,r)=>sum+r.quantity,0)===selectedCounts.get(key);
    const historicalName=one(rows.map(r=>r.productNameAtSale??null));
    const unitName=one(rows.map(r=>r.unitName??null));
    const unitMultiplier=one(rows.map(r=>r.unitMultiplier??null));
    const unitPrice=certain?one(rows.map(r=>r.unitPrice)):null;
    return {memberId:item.memberId,groupItemId:item.id,productId:item.productId,unitId:key?rows[0].unitId??'':item.unitId,
      productName:historicalName??item.product.name,unitName,unitMultiplier,quantity:item.quantity,unitPrice,
      imagePath:item.product.imagePath??null,...legacySeller(order,rows.map(r=>r.sellerOrderId)),
      metadataAtSale:historicalName!==null&&unitPrice!==null&&unitMultiplier!==null};
  }));
  return allocations;
}

export function groupAllocationFor(group: {memberAllocationSnapshot?:unknown;members:readonly Member[]},order: HistoricalOrder | null) {
  const snapshot=group.memberAllocationSnapshot as {version?:number;allocations?:GroupMemberAllocation[]}|null|undefined;
  if(snapshot?.version===1&&Array.isArray(snapshot.allocations))
    return {allocationSource:'snapshot' as const,memberAllocations:snapshot.allocations};
  if(order){
    const allocations=legacyGroupMemberAllocations(group.members,order);
    if(allocations)return {allocationSource:'legacy' as const,memberAllocations:allocations};
  }
  return {allocationSource:'unavailable' as const,memberAllocations:null};
}

/** Old storefronts still get frozen rows, but omit ambiguous legacy prices
 * rather than present zero/this morning's catalog price as a sale price. */
export function compatibilityGroupItems(groupId:string,allocations:readonly GroupMemberAllocation[]|null) {
  return (allocations??[]).flatMap(m=>m.items.filter(i=>i.unitPrice!==null).map(i=>({
    id:i.groupItemId,groupId,memberId:m.memberId,productId:i.productId,unitId:i.unitId,quantity:i.quantity,
    unitMultiplier:i.unitMultiplier,member:{customerId:m.customerId},product:{id:i.productId,name:i.productName,
      price:i.unitPrice!,unit:i.unitName??'',imagePath:i.imagePath,active:false,
      category:i.comboId?'combo':'',inventory:{quantity:0},partnerStoreId:i.sellerStoreId,
      partnerStore:i.sellerStoreId?{id:i.sellerStoreId,name:i.sellerName}:null},
  })));
}
