import { Prisma } from '@prisma/client';
import { customerOrderPage } from './customer-order-page';

// One record per historical candidate as resolved against today's sale units,
// not one record per order. The same order may contain multiple representations
// of a unit; count it once and sum its requested quantity, retaining the newest
// source order. Legacy combo snapshots include standalone lines only where
// sourceComboId proves which recorded lines came from a combo.
export async function customerRebuySummary(tx:Prisma.TransactionClient, customerId:string, page:unknown, limit:unknown){
 const {skip,take}=customerOrderPage(page, limit??'100');
 type SummaryRow={orderId:string;createdAt:Date;productId:string;unitId:string|null;unitName:string|null;unitMultiplier:number|null;nameAtSale:string|null;quantity:bigint;purchases:bigint;total:bigint};
 const rows=await tx.$queryRaw<SummaryRow[]>`
 WITH delivered AS (
   SELECT o.id,o."createdAt",
     EXISTS (SELECT 1 FROM "OrderCombo" c WHERE c."orderId"=o.id) AS combos,
     EXISTS (SELECT 1 FROM "OrderItem" i WHERE i."orderId"=o.id AND coalesce(i."sourceComboId",'')<>'') AS provenance
   FROM "Order" o WHERE o."customerId"=${customerId} AND o.status IN ('completed','delivered')
 ), raw AS (
   SELECT d.id AS "orderId",d."createdAt",'1:'||i.id AS position,
     i."productId",i."unitId",i."unitName",i."unitMultiplier",i."productNameAtSale" AS "nameAtSale",i.quantity,false AS combo
   FROM delivered d JOIN "OrderItem" i ON i."orderId"=d.id
   WHERE i.quantity>0 AND (
     NOT EXISTS (SELECT 1 FROM "SellerOrder" s WHERE s."orderId"=d.id)
     OR EXISTS (SELECT 1 FROM "SellerOrder" s WHERE s.id=i."sellerOrderId" AND s."orderId"=d.id AND s.status IN ('completed','delivered'))
   ) AND (NOT d.combos OR (d.provenance AND coalesce(i."sourceComboId",'')=''))
   UNION ALL
   SELECT d.id,d."createdAt",'0:'||c."comboId",'combo:'||c."comboId",
      NULL::text,NULL::text,NULL::integer,NULL::text,c.quantity,true
   FROM delivered d JOIN "OrderCombo" c ON c."orderId"=d.id
   WHERE c.quantity>0 AND (
     NOT EXISTS (SELECT 1 FROM "SellerOrder" s WHERE s."orderId"=d.id)
     OR (EXISTS (SELECT 1 FROM "OrderItem" i WHERE i."orderId"=d.id AND i."sourceComboId"=c."comboId")
         AND NOT EXISTS (SELECT 1 FROM "OrderItem" i
           WHERE i."orderId"=d.id AND i."sourceComboId"=c."comboId"
           AND NOT EXISTS (SELECT 1 FROM "SellerOrder" s WHERE s.id=i."sellerOrderId" AND s."orderId"=d.id AND s.status IN ('completed','delivered'))))
     OR (NOT d.provenance AND EXISTS (SELECT 1 FROM "SellerOrder" s
       WHERE s."orderId"=d.id AND s."partnerStoreId" IS NULL AND s.status IN ('completed','delivered')))
   )
 ), identities AS (
   SELECT DISTINCT "productId","unitId","unitName","unitMultiplier",combo FROM raw
 ), identities_with_units AS (
   SELECT x.*,u."unitCount",u."matchingCount",u."matchedId"
   FROM identities x
   CROSS JOIN LATERAL (
     SELECT count(*) AS "unitCount",
       count(*) FILTER (WHERE
        (x."unitMultiplier" IS NULL OR p.multiplier=x."unitMultiplier") AND
        CASE WHEN coalesce(x."unitId",'')<>'' THEN p.id=x."unitId"
             WHEN coalesce(x."unitName",'')<>'' THEN p.name=x."unitName"
             ELSE true END
       ) AS "matchingCount",
       max(p.id) FILTER (WHERE
        (x."unitMultiplier" IS NULL OR p.multiplier=x."unitMultiplier") AND
        CASE WHEN coalesce(x."unitId",'')<>'' THEN p.id=x."unitId"
             WHEN coalesce(x."unitName",'')<>'' THEN p.name=x."unitName"
             ELSE true END
       ) AS "matchedId"
     FROM "ProductUnit" p WHERE NOT x.combo AND p."productId"=x."productId"
   ) u
 ), keys AS (
   SELECT x.*,
     CASE
       WHEN x.combo THEN x."productId"
       WHEN x."matchingCount"=1 AND (coalesce(x."unitId",'')<>'' OR coalesce(x."unitName",'')<>'' OR x."unitCount"=1)
         THEN x."productId"||':'||x."matchedId"
       WHEN (coalesce(x."unitId",'')<>'' OR x."unitCount">0 OR coalesce(x."unitMultiplier",1)>1)
             AND (coalesce(x."unitId",'')<>'' OR coalesce(x."unitName",'')<>'')
         THEN jsonb_build_array(x."productId",x."unitId",x."unitName",x."unitMultiplier")::text
       ELSE x."productId" END AS candidate
   FROM identities_with_units x
 ), per_order AS (
   SELECT k.candidate,r."orderId",r."createdAt",min(r.position) AS position,
    (array_agg(r."productId" ORDER BY r.position))[1] AS "productId",
    (array_agg(r."unitId" ORDER BY r.position))[1] AS "unitId",
    (array_agg(r."unitName" ORDER BY r.position))[1] AS "unitName",
    (array_agg(r."unitMultiplier" ORDER BY r.position))[1] AS "unitMultiplier",
    (array_agg(r."nameAtSale" ORDER BY r.position))[1] AS "nameAtSale",
    sum(r.quantity)::bigint AS quantity
   FROM raw r JOIN keys k ON r."productId"=k."productId" AND r.combo=k.combo
    AND r."unitId" IS NOT DISTINCT FROM k."unitId" AND r."unitName" IS NOT DISTINCT FROM k."unitName"
    AND r."unitMultiplier" IS NOT DISTINCT FROM k."unitMultiplier"
   GROUP BY k.candidate,r."orderId",r."createdAt"
 ), ranked AS (
   SELECT p.*,count(*) OVER (PARTITION BY candidate) AS purchases,
     row_number() OVER (PARTITION BY candidate ORDER BY "createdAt" DESC,"orderId" DESC) AS rn
   FROM per_order p
 )
 SELECT "orderId","createdAt","productId","unitId","unitName","unitMultiplier","nameAtSale",quantity,purchases,
   count(*) OVER() AS total
 FROM ranked WHERE rn=1 ORDER BY "createdAt" DESC,"orderId" DESC,position,candidate
 OFFSET ${skip} LIMIT ${take}`;
 return {
  items:rows.map(row=>({orderId:row.orderId,createdAt:row.createdAt,purchases:Number(row.purchases),
   item:{id:row.productId,qty:Number(row.quantity),unitId:row.unitId,unitName:row.unitName,unitMultiplier:row.unitMultiplier,nameAtSale:row.nameAtSale}})),
  hasMore:rows.length>0 && skip+rows.length<Number(rows[0].total),
 };
}
