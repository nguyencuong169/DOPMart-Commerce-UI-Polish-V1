import type { Prisma } from '@prisma/client';
import { partnerStoreAvailability } from './partner-store';
import { publicVoucherCard, voucherAvailability } from './voucher-catalog';

export const partnerWalletInclude={partnerStore:{select:{id:true,name:true,logoPath:true,status:true,ownerCustomerId:true,ownerPaused:true,dailyHours:true}}} satisfies Prisma.PartnerVoucherInclude;
export type PartnerWalletVoucher=Prisma.PartnerVoucherGetPayload<{include:typeof partnerWalletInclude}>;
const pair=(storeId:string,code:string)=>JSON.stringify([storeId,code]);
const effective={partnerStoreId:{not:null},voucherCode:{not:null},status:{not:'cancelled'},discount:{gt:0}} satisfies Prisma.SellerOrderWhereInput;
const counts=(rows: {partnerStoreId:string|null;voucherCode:string|null;_count:{_all:number}}[])=>new Map(rows.flatMap(r=>r.partnerStoreId&&r.voucherCode?[[pair(r.partnerStoreId,r.voucherCode),r._count._all] as const]:[]));
export async function partnerVoucherCards(db:Pick<Prisma.TransactionClient,'sellerOrder'>,offers:PartnerWalletVoucher[],customerId:string|null,saved:Set<string>,now:Date){
  const clauses=offers.map(p=>({partnerStoreId:p.partnerStoreId,voucherCode:p.code}));
  const by=['partnerStoreId','voucherCode'] as const;
  const where={...effective,OR:clauses};
  const [global,own]=clauses.length?await Promise.all([
    db.sellerOrder.groupBy({by:[...by],where,_count:{_all:true}}),
    customerId?db.sellerOrder.groupBy({by:[...by],where:{...where,order:{customerId}},_count:{_all:true}}):[],
  ]):[[],[]];
  const g=counts(global),o=counts(own);
  return offers.map(p=>{
    const key=pair(p.partnerStoreId,p.code), store=p.partnerStore;
    const card=publicVoucherCard(p,g.get(key)??0,customerId?o.get(key)??0:null,saved.has(p.id),now);
    const status=card.status==='available'&&(!store.ownerCustomerId||store.status==='ARCHIVED'||store.status==='PENDING')?'paused':card.status;
    return {...card,status,id:p.id,partnerStoreId:store.id,issuerName:store.name,logoPath:store.logoPath,storeOpen:partnerStoreAvailability(store,now)==='open'};
  });
}

/** Stable offer ID identifies saved cards; historical orders resolve only exact issuer+code. */
export async function partnerVoucherCatalog(tx:Prisma.TransactionClient,customerId:string|null,now:Date){
  const [wallet,orders]=customerId?await Promise.all([
    tx.savedPartnerVoucher.findMany({where:{customerId},select:{partnerVoucherId:true}}),
    tx.sellerOrder.findMany({where:{...effective,order:{customerId}},distinct:['partnerStoreId','voucherCode'],
      orderBy:[{createdAt:'desc'},{id:'desc'}],select:{partnerStoreId:true,voucherCode:true,sellerName:true,discount:true}}),
  ]):[[],[]];
  const saved=new Set(wallet.map(w=>w.partnerVoucherId));
  const orderPairs=orders.flatMap(r=>r.partnerStoreId&&r.voucherCode?[{partnerStoreId:r.partnerStoreId,code:r.voucherCode}]:[]);
  const offers=await tx.partnerVoucher.findMany({
    where:{OR:[
      {active:true,partnerStore:{status:{in:['ACTIVE','PAUSED']},ownerCustomerId:{not:null}},AND:[{OR:[{startsAt:null},{startsAt:{lte:now}}]},{OR:[{endsAt:null},{endsAt:{gt:now}}]}]},
      ...(saved.size?[{id:{in:[...saved]}}]:[]),...orderPairs,
    ]},include:partnerWalletInclude,orderBy:[{partnerStoreId:'asc'},{code:'asc'}],
  });
  const cards=await partnerVoucherCards(tx,offers,customerId,saved,now);
  const known=new Set(offers.map(p=>pair(p.partnerStoreId,p.code)));
  const historical=orders.filter(r=>r.partnerStoreId&&r.voucherCode&&!known.has(pair(r.partnerStoreId,r.voucherCode)));
  const archivedRows=historical.length&&customerId?await tx.sellerOrder.groupBy({
    by:['partnerStoreId','voucherCode'],where:{...effective,order:{customerId},OR:historical.map(r=>({partnerStoreId:r.partnerStoreId,voucherCode:r.voucherCode}))},_count:{_all:true},
  }):[];
  const archivedCounts=counts(archivedRows);
  // Existing receipts retain actual discount and seller name; never attach to a different issuer.
  return [...cards,...historical.map(r=>({id:'archived:'+encodeURIComponent(pair(r.partnerStoreId!,r.voucherCode!)),
    code:r.voucherCode!,partnerStoreId:r.partnerStoreId!,issuerName:r.sellerName,logoPath:null,storeOpen:false,
    kind:null,value:null,minimum:null,startsAt:null,endsAt:null,status:'archived',isNew:false,ownUses:archivedCounts.get(pair(r.partnerStoreId!,r.voucherCode!))??1,accountLimit:0,saved:false,lastDiscount:r.discount}))];
}

export async function availableWalletCount(tx:Prisma.TransactionClient,customerId:string,now:Date){
  // Both types read the same two predicates inside the SERIALIZABLE save.
  const [dop,seller]=await Promise.all([
    tx.savedVoucher.findMany({where:{customerId},include:{promotion:true}}),
    tx.savedPartnerVoucher.findMany({where:{customerId},include:{voucher:{include:partnerWalletInclude}}}),
  ]);
  const [dc,sc]=await Promise.all([
    voucherAvailability(tx,customerId,dop.map(r=>r.promotion),now),
    partnerVoucherCards(tx,seller.map(r=>r.voucher),customerId,new Set(seller.map(r=>r.partnerVoucherId)),now),
  ]);
  return dc.filter(p=>p.status==='available'||p.status==='daily-limit').length+sc.filter(p=>p.status==='available').length;
}
